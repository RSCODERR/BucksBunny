import './testEnvironment';
import assert from 'node:assert/strict';
import { Server } from 'node:http';
import { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { startTestDatabase } from './testDatabase';

export const TEST_PASSWORD = 'first-password';

export interface ApiReply {
  status: number;
  data: any;
  message: string;
}

/** `me` is the signed-in user. Every amount is in paise. */
export type Shares = Record<string, number>;

export interface SplitOptions {
  paidBy?: string;
  rule?: 'EQUAL' | 'CUSTOM' | 'PERCENTAGE';
  percentages?: Record<string, number>;
  totalInPaise?: number;
}

export function splitExpense(shares: Shares, options: SplitOptions = {}): Record<string, unknown> {
  const { paidBy, rule = 'CUSTOM', percentages } = options;
  const total = options.totalInPaise ?? Object.values(shares).reduce((sum, share) => sum + share, 0);
  return {
    amount: total / 100,
    title: 'Dinner',
    category: 'Food & Dining',
    merchant: 'Cafe',
    item: 'Meal',
    isSplit: true,
    splitDetails: {
      payerType: paidBy ? 'OTHER' : 'YOU',
      payerName: paidBy ?? 'You',
      allocationRule: rule,
      participants: Object.entries(shares).map(([name, shareInPaise]) => ({
        name: name === 'me' ? 'You' : name,
        isCurrentUser: name === 'me',
        shareInPaise,
        percentage: percentages?.[name],
      })),
    },
  };
}

export class TestUser {
  constructor(
    readonly id: string,
    private readonly baseUrl: string,
    private readonly token: string
  ) {}

  /** The same account on a device that holds another token. */
  withToken(token: string): TestUser {
    return new TestUser(this.id, this.baseUrl, token);
  }

  async request(method: string, path: string, body?: unknown): Promise<ApiReply> {
    const response = await fetch(this.baseUrl + path, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json: any = await response.json();
    return { status: response.status, data: json.data, message: json.error?.message ?? '' };
  }

  /** Sends a request that must work, and returns its data. */
  async send(method: string, path: string, body?: unknown): Promise<any> {
    const reply = await this.request(method, path, body);
    assert.ok(reply.status < 300, `${method} ${path} failed with ${reply.status}: ${reply.message}`);
    return reply.data;
  }

  async addSplit(shares: Shares, options?: SplitOptions): Promise<string> {
    return (await this.send('POST', '/expenses', splitExpense(shares, options))).expense.id;
  }

  overview(): Promise<any> {
    return this.send('GET', '/expenses/overview');
  }

  /** What each person's balance is on the dashboard. Positive: they owe the user. Settled people are left out. */
  async balances(): Promise<Record<string, number>> {
    const result: Record<string, number> = {};
    for (const debt of (await this.overview()).debts) {
      const name: string = debt.isReceivable ? debt.debtorName : debt.creditorName;
      assert.ok(!(name in result), `${name} has more than one open balance`);
      result[name] = debt.isReceivable ? debt.amountInPaise : -debt.amountInPaise;
    }
    return result;
  }

  async debtId(name: string): Promise<string> {
    const debt = (await this.overview()).debts.find((d: any) => [d.debtorName, d.creditorName].includes(name));
    assert.ok(debt, `${name} has no open balance`);
    return debt.id;
  }

  /** Records a payment and returns its id. */
  async repay(name: string, amountInPaise: number): Promise<string> {
    const path = `/expenses/debts/${await this.debtId(name)}/repay`;
    return (await this.send('POST', path, { amount: amountInPaise / 100 })).repayment.id;
  }

  /** Every saved record for this user, to prove that a refused change left nothing behind. */
  async savedRecords(): Promise<string> {
    const userId = new mongoose.Types.ObjectId(this.id);
    const records = ['expenses', 'debts', 'repayments', 'people'].map((name) =>
      mongoose.connection.collection(name).find({ userId }).sort({ _id: 1 }).toArray()
    );
    return JSON.stringify(await Promise.all(records));
  }
}

export interface TestApp {
  createUser: () => Promise<TestUser>;
  /** Makes the next write of this kind fail inside MongoDB. */
  failNextWrite: (command: 'insert' | 'update', collection: string) => Promise<void>;
  stop: () => Promise<void>;
}

/** Runs the real API against a private, empty database. */
export async function startTestApp(): Promise<TestApp> {
  const database = await startTestDatabase();
  process.env.MONGODB_URI = database.uri;

  // Loaded only now, because the app reads its settings once, when first imported
  const { default: app } = await import('../../src/app');
  const { connectToDatabase, disconnectFromDatabase } = await import('../../src/config/database');
  const { User } = await import('../../src/models/User');
  const { hashPassword } = await import('../../src/utils/password');
  const { generateAuthToken } = await import('../../src/utils/auth.token');

  await connectToDatabase();
  assert.equal(mongoose.connection.name, 'bucksbunny_tests', 'Tests must only use their own database');

  const server: Server = await new Promise((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  let userCount = 0;

  return {
    createUser: async () => {
      const username = `tester${++userCount}`;
      const user = await User.create({
        name: username,
        username,
        email: `${username}@example.test`,
        password: hashPassword(TEST_PASSWORD),
        agreedToTerms: true,
        isEmailVerified: true,
      });
      const id = String(user._id);
      return new TestUser(id, baseUrl, generateAuthToken({ id, email: user.email, sessionVersion: 0 }));
    },
    failNextWrite: async (command, collection) => {
      await mongoose.connection.db!.admin().command({
        configureFailPoint: 'failCommand',
        mode: { times: 1 },
        data: { failCommands: [command], namespace: `bucksbunny_tests.${collection}`, errorCode: 8 },
      });
    },
    stop: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await disconnectFromDatabase();
      await database.stop();
    },
  };
}

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import mongoose from 'mongoose';
import { startTestApp, TEST_PASSWORD, TestApp, TestUser } from './support/testApp';

const NEW_PASSWORD = 'second-password';

let app: TestApp;
let user: TestUser;

before(async () => {
  app = await startTestApp();
});
after(() => app?.stop());
beforeEach(async () => {
  user = await app.createUser();
});

const account = () =>
  mongoose.connection.collection('users').findOne({ _id: new mongoose.Types.ObjectId(user.id) });

const change = (currentPassword: unknown, newPassword: unknown, as = user) =>
  as.request('PATCH', '/auth/password', { currentPassword, newPassword });

const signInStatus = async (password: string) =>
  (await user.request('POST', '/auth/signin', { identifier: (await account())!.username, password })).status;

describe('changing the password', () => {
  test('the new password works and the old one stops working', async () => {
    assert.equal((await change(TEST_PASSWORD, NEW_PASSWORD)).status, 200);
    assert.equal(await signInStatus(NEW_PASSWORD), 200);
    assert.equal(await signInStatus(TEST_PASSWORD), 401);
  });

  test('this device stays signed in with its new token, and every other session ends', async () => {
    const other = await app.createUser();
    const { data } = await change(TEST_PASSWORD, NEW_PASSWORD);
    assert.equal((await user.withToken(data.token).request('GET', '/expenses')).status, 200);
    assert.equal((await user.request('GET', '/expenses')).status, 401);
    assert.equal((await other.request('GET', '/expenses')).status, 200);
  });

  test('a reset code or email change that was waiting is cancelled', async () => {
    const soon = new Date(Date.now() + 600000);
    await mongoose.connection.collection('users').updateOne(
      { _id: new mongoose.Types.ObjectId(user.id) },
      {
        $set: {
          resetPasswordCode: '111111', resetPasswordExpires: soon,
          pendingEmail: 'new@example.test', emailChangeCode: '222222', emailChangeExpires: soon,
        },
      }
    );
    assert.equal((await change(TEST_PASSWORD, NEW_PASSWORD)).status, 200);
    const saved = (await account())!;
    assert.deepEqual([saved.resetPasswordCode, saved.pendingEmail, saved.emailChangeCode], [null, null, null]);
  });

  test('refused requests change nothing, and the session stays open', async () => {
    const before = JSON.stringify(await account());
    for (const [current, next, status] of [
      ['wrong-password', NEW_PASSWORD, 403],
      [TEST_PASSWORD, TEST_PASSWORD, 400],
      [TEST_PASSWORD, 'short12', 400],
      [undefined, NEW_PASSWORD, 400],
      [{ $ne: null }, NEW_PASSWORD, 400],
      [TEST_PASSWORD, ['second-password'], 400],
    ] as const) {
      assert.equal((await change(current, next)).status, status, JSON.stringify([current, next]));
    }
    assert.equal(JSON.stringify(await account()), before);
    assert.equal((await user.request('GET', '/expenses')).status, 200);
  });

  test('nobody can change it without signing in', async () => {
    assert.equal((await change(TEST_PASSWORD, NEW_PASSWORD, user.withToken('not-a-token'))).status, 401);
    assert.equal(await signInStatus(TEST_PASSWORD), 200);
  });

  test('only one of two changes made at the same moment is saved', async () => {
    const replies = await Promise.all([change(TEST_PASSWORD, 'choice-number-1'), change(TEST_PASSWORD, 'choice-number-2')]);
    assert.deepEqual(replies.map((reply) => reply.status).sort(), [200, 401]);
    const winner = replies[0].status === 200 ? 'choice-number-1' : 'choice-number-2';
    assert.equal(await signInStatus(winner), 200);
  });

  test('guessing the current password is stopped after 6 tries, for that account only', async () => {
    for (let i = 0; i < 6; i++) assert.equal((await change(`guess-number-${i}`, NEW_PASSWORD)).status, 403);
    assert.equal((await change(TEST_PASSWORD, NEW_PASSWORD)).status, 429);
    const other = await app.createUser();
    assert.equal((await change(TEST_PASSWORD, NEW_PASSWORD, other)).status, 200);
  });
});

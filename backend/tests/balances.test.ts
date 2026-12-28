import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { Shares, splitExpense, startTestApp, TestApp, TestUser } from './support/testApp';

let app: TestApp;
let user: TestUser;

before(async () => {
  app = await startTestApp();
});
after(() => app?.stop());
beforeEach(async () => {
  user = await app.createUser();
});

describe('adding a split', () => {
  test('when you paid, each person owes you their share', async () => {
    await user.addSplit({ me: 10000, Ravi: 12000, Meena: 8000 });
    assert.deepEqual(await user.balances(), { Ravi: 12000, Meena: 8000 });
  });

  test('when someone else paid, you owe them your share', async () => {
    await user.addSplit({ me: 10000, Ravi: 12000, Meena: 8000 }, { paidBy: 'Ravi' });
    assert.deepEqual(await user.balances(), { Ravi: -10000 });
  });

  test('an uneven split keeps every paisa', async () => {
    await user.addSplit({ me: 3334, Ravi: 3333, Meena: 3333 }, { rule: 'EQUAL' });
    assert.deepEqual(await user.balances(), { Ravi: 3333, Meena: 3333 });
  });

  test('a percentage split is saved with the shares it was sent', async () => {
    await user.addSplit({ me: 5000, Ravi: 3000, Meena: 2000 }, { rule: 'PERCENTAGE', percentages: { me: 50, Ravi: 30, Meena: 20 } });
    assert.deepEqual(await user.balances(), { Ravi: 3000, Meena: 2000 });
  });

  test('several splits with one person become one balance, in any letter case', async () => {
    await user.addSplit({ me: 100, Ravi: 200 });
    await user.addSplit({ me: 100, RAVI: 350 });
    assert.deepEqual(await user.balances(), { Ravi: 550 });
  });

  test('people with similar names keep separate balances', async () => {
    await user.addSplit({ me: 100, Ravi: 200, Ravindra: 300, 'Ravi (work)': 400 });
    assert.deepEqual(await user.balances(), { Ravi: 200, Ravindra: 300, 'Ravi (work)': 400 });
  });

  test('the dashboard totals match the balances', async () => {
    await user.addSplit({ me: 10000, Ravi: 12000, Meena: 8000 });
    await user.addSplit({ me: 4000, Kiran: 6000 }, { paidBy: 'Kiran' });
    const overview = await user.overview();
    assert.equal(overview.moneyOwedToUserInPaise, 20000);
    assert.equal(overview.moneyUserOwesInPaise, 4000);
    assert.equal(overview.personalShareInPaise, 14000);
    assert.equal(overview.totalSpendingInPaise, 40000);
  });
});

describe('splits that must be refused', () => {
  const refused: Array<[string, Record<string, unknown>]> = [
    ['shares 1 paisa below the total', splitExpense({ me: 5000, Ravi: 4999 }, { totalInPaise: 10000 })],
    ['shares 1 paisa above the total', splitExpense({ me: 5000, Ravi: 5001 }, { totalInPaise: 10000 })],
    ['a negative share', splitExpense({ me: 15000, Ravi: -5000 })],
    ['only one participant', splitExpense({ me: 10000 })],
    ['the same person twice', splitExpense({ me: 5000, Ravi: 2500, ravi: 2500 })],
    ['percentages that do not reach 100', splitExpense({ me: 5000, Ravi: 5000 }, { rule: 'PERCENTAGE', percentages: { me: 50, Ravi: 40 } })],
  ];

  for (const [name, body] of refused) {
    test(`${name}: neither a new expense nor an edit saves anything`, async () => {
      const id = await user.addSplit({ me: 100, Ravi: 200 });
      const before = await user.savedRecords();
      assert.equal((await user.request('POST', '/expenses', body)).status, 400);
      assert.equal((await user.request('PUT', `/expenses/${id}`, body)).status, 400);
      assert.equal(await user.savedRecords(), before);
    });
  }
});

describe('opposing balances', () => {
  test('are reduced to the difference', async () => {
    await user.addSplit({ me: 100, Ravi: 30000 });
    await user.addSplit({ me: 12000, Ravi: 100 }, { paidBy: 'Ravi' });
    assert.deepEqual(await user.balances(), { Ravi: 18000 });
  });

  test('can change direction', async () => {
    await user.addSplit({ me: 100, Ravi: 5000 });
    await user.addSplit({ me: 12000, Ravi: 100 }, { paidBy: 'Ravi' });
    assert.deepEqual(await user.balances(), { Ravi: -7000 });
  });

  test('cancel out when equal, and come back when one side is deleted', async () => {
    await user.addSplit({ me: 100, Ravi: 5000 });
    const second = await user.addSplit({ me: 5000, Ravi: 100 }, { paidBy: 'Ravi' });
    assert.deepEqual(await user.balances(), {});
    await user.send('DELETE', `/expenses/${second}`);
    assert.deepEqual(await user.balances(), { Ravi: 5000 });
  });

  test('an automatic offset entry cannot be deleted on its own', async () => {
    await user.addSplit({ me: 100, Ravi: 5000 });
    await user.addSplit({ me: 2000, Ravi: 100 }, { paidBy: 'Ravi' });
    const [offset] = (await user.send('GET', '/expenses/repayments')).repayments;
    assert.equal((await user.request('DELETE', `/expenses/repayments/${offset.id}`)).status, 400);
    assert.deepEqual(await user.balances(), { Ravi: 3000 });
  });
});

describe('editing and deleting a split', () => {
  test('raising or lowering a share moves the balance by the difference', async () => {
    const id = await user.addSplit({ me: 100, Ravi: 20000 });
    await user.addSplit({ me: 100, Ravi: 1000 });
    await user.send('PUT', `/expenses/${id}`, splitExpense({ me: 100, Ravi: 30000 }));
    assert.deepEqual(await user.balances(), { Ravi: 31000 });
    await user.send('PUT', `/expenses/${id}`, splitExpense({ me: 100, Ravi: 500 }));
    assert.deepEqual(await user.balances(), { Ravi: 1500 });
  });

  test('replacing a person moves the balance to the new one', async () => {
    const id = await user.addSplit({ me: 100, Ravi: 20000 });
    await user.send('PUT', `/expenses/${id}`, splitExpense({ me: 100, Meena: 20000 }));
    assert.deepEqual(await user.balances(), { Meena: 20000 });
  });

  test('changing who paid reverses the balance', async () => {
    const id = await user.addSplit({ me: 8000, Ravi: 20000 });
    await user.send('PUT', `/expenses/${id}`, splitExpense({ me: 8000, Ravi: 20000 }, { paidBy: 'Ravi' }));
    assert.deepEqual(await user.balances(), { Ravi: -8000 });
  });

  test('saving without changes leaves balances alone', async () => {
    const id = await user.addSplit({ me: 100, Ravi: 20000 });
    await user.repay('Ravi', 5000);
    await user.send('PUT', `/expenses/${id}`, splitExpense({ me: 100, Ravi: 20000 }));
    assert.deepEqual(await user.balances(), { Ravi: 15000 });
  });

  test('after changing who paid, people who are not contacts yet owe you too', async () => {
    const id = await user.addSplit({ me: 100, Ravi: 200, Meena: 300 }, { paidBy: 'Ravi' });
    await user.send('PUT', `/expenses/${id}`, splitExpense({ me: 100, Ravi: 200, Meena: 300 }));
    assert.deepEqual(await user.balances(), { Ravi: 200, Meena: 300 });
  });

  test('raising a new person from a zero share records what they owe', async () => {
    const id = await user.addSplit({ me: 100, Ravi: 200, Meena: 0 });
    await user.send('PUT', `/expenses/${id}`, splitExpense({ me: 100, Ravi: 200, Meena: 300 }));
    assert.deepEqual(await user.balances(), { Ravi: 200, Meena: 300 });
  });

  test('editing never brings back a contact who was settled and then deleted', async () => {
    const id = await user.addSplit({ me: 100, Ravi: 200 });
    await user.send('PATCH', `/expenses/debts/${await user.debtId('Ravi')}/settle`);
    const ravi = (await user.send('GET', '/people')).people.find((person: any) => person.name === 'Ravi');
    await user.send('DELETE', `/people/${ravi.id}`);
    await user.send('PUT', `/expenses/${id}`, splitExpense({ me: 100, Ravi: 300 }));
    assert.deepEqual(await user.balances(), {});
    assert.deepEqual((await user.send('GET', '/people')).people, []);
  });

  test('turning off the split, or deleting the expense, clears its balance', async () => {
    const first = await user.addSplit({ me: 100, Ravi: 20000 });
    const second = await user.addSplit({ me: 100, Meena: 700 });
    await user.send('PUT', `/expenses/${first}`, { isSplit: false });
    assert.deepEqual(await user.balances(), { Meena: 700 });
    await user.send('DELETE', `/expenses/${second}`);
    assert.deepEqual(await user.balances(), {});
  });
});

describe('repayments', () => {
  test('a part payment lowers the balance, and deleting it puts the balance back', async () => {
    await user.addSplit({ me: 100, Ravi: 20000 });
    const payment = await user.repay('Ravi', 7550);
    assert.deepEqual(await user.balances(), { Ravi: 12450 });
    await user.send('DELETE', `/expenses/repayments/${payment}`);
    assert.deepEqual(await user.balances(), { Ravi: 20000 });
  });

  test('paying what you owe works the same way', async () => {
    await user.addSplit({ me: 20000, Ravi: 100 }, { paidBy: 'Ravi' });
    await user.repay('Ravi', 7550);
    assert.deepEqual(await user.balances(), { Ravi: -12450 });
  });

  test('an overpayment becomes a balance the other way, and deleting it undoes both', async () => {
    await user.addSplit({ me: 100, Ravi: 20000 });
    const payment = await user.repay('Ravi', 25000);
    assert.deepEqual(await user.balances(), { Ravi: -5000 });
    await user.send('DELETE', `/expenses/repayments/${payment}`);
    assert.deepEqual(await user.balances(), { Ravi: 20000 });
  });

  test('settling clears the balance once', async () => {
    await user.addSplit({ me: 100, Ravi: 20000 });
    const id = await user.debtId('Ravi');
    await user.send('PATCH', `/expenses/debts/${id}/settle`);
    assert.deepEqual(await user.balances(), {});
    assert.equal((await user.request('PATCH', `/expenses/debts/${id}/settle`)).status, 404);
    assert.equal((await user.send('GET', '/expenses/repayments')).count, 1);
  });

  test('zero, negative and unreadable amounts are refused', async () => {
    await user.addSplit({ me: 100, Ravi: 20000 });
    const id = await user.debtId('Ravi');
    const before = await user.savedRecords();
    for (const amount of [0, -50, '50abc', null]) {
      assert.equal((await user.request('POST', `/expenses/debts/${id}/repay`, { amount })).status, 400, String(amount));
    }
    assert.equal(await user.savedRecords(), before);
  });
});

describe('keeping records safe', () => {
  test("another user cannot see or change someone's records", async () => {
    const expense = await user.addSplit({ me: 100, Ravi: 20000 });
    const payment = await user.repay('Ravi', 1000);
    const debt = await user.debtId('Ravi');
    const before = await user.savedRecords();
    const stranger = await app.createUser();
    for (const [method, path, body] of [
      ['GET', `/expenses/${expense}`, undefined],
      ['PUT', `/expenses/${expense}`, splitExpense({ me: 100, Ravi: 1 })],
      ['DELETE', `/expenses/${expense}`, undefined],
      ['POST', `/expenses/debts/${debt}/repay`, { amount: 5 }],
      ['PATCH', `/expenses/debts/${debt}/settle`, undefined],
      ['DELETE', `/expenses/debts/${debt}`, undefined],
      ['DELETE', `/expenses/repayments/${payment}`, undefined],
    ] as const) {
      assert.equal((await stranger.request(method, path, body)).status, 404, `${method} ${path}`);
    }
    assert.deepEqual(await stranger.balances(), {});
    assert.equal(await user.savedRecords(), before);
  });

  test('if the database fails halfway through a change, none of it is saved', async () => {
    const expense = await user.addSplit({ me: 100, Ravi: 20000 });
    const debt = await user.debtId('Ravi');
    const before = await user.savedRecords();
    for (const [command, collection, method, path, body] of [
      ['insert', 'debts', 'POST', '/expenses', splitExpense({ me: 100, Meena: 500 })],
      ['update', 'expenses', 'PUT', `/expenses/${expense}`, splitExpense({ me: 100, Ravi: 30000 })],
      ['update', 'debts', 'DELETE', `/expenses/${expense}`, undefined],
      ['insert', 'repayments', 'POST', `/expenses/debts/${debt}/repay`, { amount: 50 }],
      ['update', 'debts', 'PATCH', `/expenses/debts/${debt}/settle`, undefined],
    ] as const) {
      await app.failNextWrite(command, collection);
      assert.equal((await user.request(method, path, body)).status, 500, `${method} ${path}`);
      assert.equal(await user.savedRecords(), before, `${method} ${path} left something behind`);
    }
  });

  test('changes made at the same moment are all counted', async () => {
    await Promise.all(Array.from({ length: 8 }, () => user.addSplit({ me: 100, Ravi: 2000 })));
    assert.deepEqual(await user.balances(), { Ravi: 16000 });
    const id = await user.debtId('Ravi');
    await Promise.all(Array.from({ length: 5 }, () => user.send('POST', `/expenses/debts/${id}/repay`, { amount: 10 })));
    assert.deepEqual(await user.balances(), { Ravi: 11000 });
  });
});

describe('long mixed histories', () => {
  /** Repeatable random numbers, so a failure can be run again with the same seed. */
  function randomFrom(seed: number): (max: number) => number {
    let state = seed;
    return (max) => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return Math.floor((state / 2 ** 32) * max);
    };
  }

  for (const seed of [1, 2, 3, 4, 5]) {
    test(`balances always equal the sum of the remaining splits (seed ${seed})`, async () => {
      const random = randomFrom(seed);
      const people = ['Ravi', 'Meena', 'Kiran'];
      const splits = new Map<string, { shares: Shares; paidBy?: string }>();
      const history: string[] = [];

      const randomSplit = () => {
        const shares: Shares = { me: random(5000) + 1 };
        const first = random(3);
        for (let i = 0; i <= random(3); i++) shares[people[(first + i) % 3]] = random(5000) + 1;
        const others = Object.keys(shares).slice(1);
        return { shares, paidBy: random(2) ? others[random(others.length)] : undefined };
      };

      for (let step = 0; step < 40; step++) {
        const ids = [...splits.keys()];
        const id = ids[random(ids.length || 1)];
        const action = id ? random(4) : 0;
        if (action <= 1) {
          const next = randomSplit();
          splits.set(await user.addSplit(next.shares, next), next);
          history.push(`add ${JSON.stringify(next)}`);
        } else if (action === 2) {
          const next = randomSplit();
          await user.send('PUT', `/expenses/${id}`, splitExpense(next.shares, next));
          history.push(`change ${JSON.stringify(splits.get(id))} to ${JSON.stringify(next)}`);
          splits.set(id, next);
        } else {
          await user.send('DELETE', `/expenses/${id}`);
          history.push(`delete ${JSON.stringify(splits.get(id))}`);
          splits.delete(id);
        }

        const expected: Record<string, number> = {};
        for (const { shares, paidBy } of splits.values()) {
          for (const [name, share] of Object.entries(shares)) {
            if (name === 'me') continue;
            const change = paidBy ? (name === paidBy ? -shares.me : 0) : share;
            expected[name] = (expected[name] ?? 0) + change;
          }
        }
        for (const name of Object.keys(expected)) if (expected[name] === 0) delete expected[name];
        assert.deepEqual(await user.balances(), expected, `Wrong after:\n${history.join('\n')}`);
      }
    });
  }
});

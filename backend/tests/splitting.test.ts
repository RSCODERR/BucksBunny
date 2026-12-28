import './support/testEnvironment';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ISplitDetails } from '../src/models/Expense';
import {
  assertUniqueParticipants,
  exactName,
  getSplitContributions,
  isSelfName,
  parseRupeesToPaise,
} from '../src/services/ledger.service';

function split(payerName: string | null, shares: Record<string, number>): ISplitDetails {
  return {
    payerType: payerName ? 'OTHER' : 'YOU',
    payerName: payerName ?? 'You',
    allocationRule: 'CUSTOM',
    participants: Object.entries(shares).map(([name, shareInPaise]) => ({
      name,
      isCurrentUser: name === 'You',
      shareInPaise,
    })),
    personalExpenseInPaise: shares.You ?? 0,
    owedToUserInPaise: 0,
    userOwesInPaise: 0,
  };
}

const owed = (details: ISplitDetails | null) =>
  Object.fromEntries([...getSplitContributions(details).values()].map(({ name, paise }) => [name, paise]));

describe('turning rupees into paise', () => {
  for (const [rupees, paise] of [
    [1, 100],
    ['250', 25000],
    ['  99.90 ', 9990],
    [0.01, 1],
    [0.29, 29], // 0.29 * 100 is 28.999999999999996
    [1.1, 110], // 1.1 * 100 is 110.00000000000001
    [19.99, 1999],
    [1000000000, 100000000000],
  ] as const) {
    test(`${JSON.stringify(rupees)} is ${paise} paise`, () => assert.equal(parseRupeesToPaise(rupees), paise));
  }

  for (const value of [0, -5, 0.001, 1000000000.01, '', '  ', '12abc', 'abc', NaN, Infinity, null, undefined, {}, [5]]) {
    test(`${typeof value === 'number' ? value : JSON.stringify(value)} is refused`, () =>
      assert.throws(() => parseRupeesToPaise(value), { statusCode: 400 }));
  }
});

describe('who owes whom after a split', () => {
  test('when you paid, everyone else owes you their share', () => {
    assert.deepEqual(owed(split(null, { You: 10000, Ravi: 12000, Meena: 8000 })), { Ravi: 12000, Meena: 8000 });
  });

  test('when someone else paid, you owe only them, and only your share', () => {
    assert.deepEqual(owed(split('Ravi', { You: 10000, Ravi: 12000, Meena: 8000 })), { Ravi: -10000 });
  });

  test('a share of zero changes no balance', () => {
    assert.deepEqual(owed(split(null, { You: 5000, Ravi: 0 })), {});
    assert.deepEqual(owed(split('Ravi', { You: 0, Ravi: 5000 })), {});
  });

  test('an expense that is not split changes no balance', () => assert.deepEqual(owed(null), {}));
});

describe('telling people apart', () => {
  test('only the "You" labels mean the current user', () => {
    for (const name of ['You', 'you', ' You ', 'You (asha)']) assert.equal(isSelfName(name), true, name);
    for (const name of ['Yousuf', 'Youhana (work)', 'Not You']) assert.equal(isSelfName(name), false, name);
  });

  test('names match in any letter case, but never partly', () => {
    assert.ok(exactName('Ravi').test('RAVI'));
    assert.ok(!exactName('Ravi').test('Ravindra'));
  });

  test('symbols in a name are treated as plain text', () => {
    assert.ok(exactName('A.J. (work)').test('A.J. (work)'));
    assert.ok(!exactName('A.J').test('ABJ'));
  });

  test('the same person cannot be in a split twice', () => {
    const person = (name: string, isCurrentUser = false) => ({ name, isCurrentUser });
    assert.throws(() => assertUniqueParticipants([person('Ravi'), person(' ravi ')]), { statusCode: 400 });
    assert.throws(() => assertUniqueParticipants([person('You', true), person('Asha', true)]), { statusCode: 400 });
    assert.doesNotThrow(() => assertUniqueParticipants([person('You', true), person('Ravi'), person('Ravindra')]));
  });
});

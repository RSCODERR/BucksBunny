import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// Vite loads the real app code, so the tests need no separate TypeScript setup
let vite;
let calculateEqualSplitInPaise;
let calculatePercentageSplitInPaise;
let isFullPercentage;
let parsePercentage;

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  });
  ({ calculateEqualSplitInPaise, calculatePercentageSplitInPaise, isFullPercentage, parsePercentage } =
    await vite.ssrLoadModule('/src/services/expenseService.ts'));
});

after(() => vite?.close());

describe('splitting a bill equally', () => {
  test('an even amount gives everyone the same', () => {
    assert.deepEqual(calculateEqualSplitInPaise(30000, 3), [10000, 10000, 10000]);
  });

  test('leftover paise go to the first people, one each', () => {
    assert.deepEqual(calculateEqualSplitInPaise(10000, 3), [3334, 3333, 3333]);
    assert.deepEqual(calculateEqualSplitInPaise(2, 3), [1, 1, 0]);
  });

  test('nobody to split with gives no shares', () => {
    assert.deepEqual(calculateEqualSplitInPaise(10000, 0), []);
  });

  test('shares always add up to the bill and never differ by more than 1 paisa', () => {
    const totals = [1, 7, 99, 100, 101, 9999, 10000, 123457, 100000000000];
    for (const total of totals) {
      for (let people = 1; people <= 30; people++) {
        const shares = calculateEqualSplitInPaise(total, people);
        const label = `${total} paise between ${people}`;
        assert.equal(shares.length, people, label);
        assert.equal(shares.reduce((sum, share) => sum + share, 0), total, label);
        assert.ok(shares.every(Number.isInteger), label);
        assert.ok(Math.max(...shares) - Math.min(...shares) <= 1, label);
      }
    }
  });
});

describe('splitting a bill by percentage', () => {
  const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

  test('each person pays their percentage', () => {
    assert.deepEqual(calculatePercentageSplitInPaise(100000, [50, 30, 20]), [50000, 30000, 20000]);
    assert.deepEqual(calculatePercentageSplitInPaise(100000, [100, 0]), [100000, 0]);
  });

  test('33.33% each is a full split into thirds', () => {
    assert.ok(isFullPercentage(33.33 + 33.33 + 33.33));
    assert.deepEqual(calculatePercentageSplitInPaise(100000, [33.33, 33.33, 33.33]), [33334, 33333, 33333]);
  });

  test('leftover paise are spread out instead of falling on one person', () => {
    const eighths = calculatePercentageSplitInPaise(10020, Array(8).fill(12.5));
    assert.deepEqual(eighths, [1253, 1253, 1253, 1253, 1252, 1252, 1252, 1252]);
    assert.deepEqual(calculatePercentageSplitInPaise(2, [25, 25, 25, 25]), [1, 1, 0, 0]);
  });

  test('only totals within 0.01 of 100 count as full', () => {
    assert.deepEqual([99.99, 100, 100.01].map(isFullPercentage), [true, true, true]);
    assert.deepEqual([0, 99.9, 99.98, 100.02, 150].map(isFullPercentage), [false, false, false, false, false]);
  });

  test('an unfinished split shows each percentage of the bill as it is', () => {
    assert.deepEqual(calculatePercentageSplitInPaise(100000, [50, 0]), [50000, 0]);
  });

  test('empty, invalid and negative percentages count as 0', () => {
    assert.deepEqual(['', 'abc', '-50', '33.33'].map(parsePercentage), [0, 0, 0, 33.33]);
  });

  test('shares always add up to the bill and are within 1 paisa of exact', () => {
    let seed = 1;
    const random = (limit) => (seed = (seed * 48271) % 2147483647) % limit;
    for (let i = 0; i < 20000; i++) {
      const cuts = Array.from({ length: 1 + random(9) }, () => random(10001)).sort((a, b) => a - b);
      const percentages = [...cuts, 10000].map((cut, index) => (cut - (cuts[index - 1] ?? 0)) / 100);
      const total = 1 + random(i % 2 ? 1000 : 2147483646);
      const shares = calculatePercentageSplitInPaise(total, percentages);
      const label = `${total} paise by ${percentages.join(', ')}`;
      assert.equal(sum(shares), total, label);
      shares.forEach((share, index) => {
        assert.ok(Number.isInteger(share) && share >= 0, label);
        assert.ok(Math.abs(share - (total * percentages[index]) / 100) < 1.001, label);
      });
    }
  });
});

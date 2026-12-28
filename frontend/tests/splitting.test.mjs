import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// Vite loads the real app code, so the tests need no separate TypeScript setup
let vite;
let calculateEqualSplitInPaise;

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  });
  ({ calculateEqualSplitInPaise } = await vite.ssrLoadModule('/src/services/expenseService.ts'));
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

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let vite;
let expensesToCsv;

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  });
  ({ expensesToCsv } = await vite.ssrLoadModule('/src/utils/expenseCsv.ts'));
});

after(() => vite?.close());

const expense = (changes = {}) => ({
  type: 'EXPENSE',
  date: '2026-12-05T00:00:00.000Z',
  time: '14:05',
  merchant: 'Cafe',
  item: 'Meal',
  notes: '',
  category: 'Food & Dining',
  paymentMethod: 'UPI',
  isSplit: false,
  totalAmountInPaise: 12345,
  yourShareInPaise: 12345,
  ...changes,
});

const split = (payerType, payerName) =>
  expense({
    isSplit: true,
    totalAmountInPaise: 10000,
    yourShareInPaise: 3334,
    splitDetails: {
      payerType,
      payerName,
      participants: [
        { name: 'You', isCurrentUser: true, shareInPaise: 3334 },
        { name: 'Ravi', isCurrentUser: false, shareInPaise: 3333 },
        { name: 'Meena', isCurrentUser: false, shareInPaise: 3333 },
      ],
    },
  });

/** The lines after the header, without the marker at the start of the file. */
const rows = (...transactions) => expensesToCsv(transactions).slice(1).split('\r\n').slice(1, -1);

describe('exporting expenses', () => {
  test('a personal expense has the full amount as your share', () => {
    assert.deepEqual(rows(expense()), [
      '2026-12-05,"2:05 PM","Cafe","Meal","Food & Dining","UPI",123.45,123.45,"You","",""',
    ]);
  });

  test('a split shows who paid and what each other person owes', () => {
    const [youPaid, raviPaid] = rows(split('YOU', 'You'), split('OTHER', 'Ravi'));
    assert.ok(youPaid.endsWith(',100.00,33.34,"You","Ravi (33.33); Meena (33.33)",""'), youPaid);
    assert.ok(raviPaid.endsWith(',100.00,33.34,"Ravi","Ravi (33.33); Meena (33.33)",""'), raviPaid);
  });

  test('repayments are left out, and the order is kept', () => {
    const lines = rows(expense({ merchant: 'B' }), expense({ type: 'DEBT_SETTLEMENT' }), expense({ merchant: 'A' }));
    assert.deepEqual(lines.map((line) => line.split(',')[2]), ['"B"', '"A"']);
  });

  test('commas, quotes and new lines stay inside their column', () => {
    const [line] = rows(expense({ merchant: 'Joe\'s "Best", Pune' }));
    assert.ok(line.includes(',"Joe\'s ""Best"", Pune",'), line);
    assert.ok(expensesToCsv([expense({ notes: 'one\ntwo' })]).includes('"one\ntwo"'));
  });

  test('text that looks like a formula is not run by a spreadsheet', () => {
    for (const text of ['=1+1', '+91 98', '-5', '@SUM(A1)', ' =1+1', '\t=1+1']) {
      assert.ok(rows(expense({ merchant: text }))[0].includes(`,"'${text}",`), text);
    }
  });

  test('the file starts with the marker Excel needs to read ₹ and other languages', () => {
    const csv = expensesToCsv([expense({ merchant: 'चाय' })]);
    assert.ok(csv.startsWith('\uFEFFDate,Time,Merchant,'));
    assert.ok(csv.includes('"चाय"'));
  });
});

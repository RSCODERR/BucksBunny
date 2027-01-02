import type { UnifiedTransaction } from '../services/expenseService';
import { csvRupees, csvText, toCsv } from './csv';
import { formatTime, storedDateToInput } from './dateTime';

const HEADERS = [
  'Date',
  'Time',
  'Merchant',
  'Item',
  'Category',
  'Payment Method',
  'Total (INR)',
  'Your Share (INR)',
  'Paid By',
  'Split With',
  'Notes',
];

/** The expenses in a list of transactions as CSV text, in the same order. Repayments are left out. */
export function expensesToCsv(transactions: UnifiedTransaction[]): string {
  const rows = transactions
    .filter((t) => t.type === 'EXPENSE')
    .map((t) => {
      const split = t.isSplit ? t.splitDetails : null;
      const others = (split?.participants ?? []).filter((p) => !p.isCurrentUser);
      return [
        storedDateToInput(t.date),
        csvText(formatTime(t.time)),
        csvText(t.merchant),
        csvText(t.item),
        csvText(t.category),
        csvText(t.paymentMethod),
        csvRupees(t.totalAmountInPaise),
        csvRupees(t.yourShareInPaise),
        csvText(split?.payerType === 'OTHER' ? split.payerName : 'You'),
        csvText(others.map((p) => `${p.name} (${csvRupees(p.shareInPaise)})`).join('; ')),
        csvText(t.notes),
      ];
    });
  return toCsv(HEADERS, rows);
}

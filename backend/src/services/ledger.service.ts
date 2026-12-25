import mongoose from 'mongoose';
import { canUseTransactions } from '../config/database';
import { Debt } from '../models/Debt';
import { Expense, ISplitDetails } from '../models/Expense';
import { IRepayment, Repayment } from '../models/Repayment';
import { Person } from '../models/Person';
import { User } from '../models/User';
import { AppError } from '../errors/AppError';

/** Channel used for entries the system writes when opposing balances cancel out. */
export const OFFSET_CHANNEL = 'Mutual Ledger Offset';

const MAX_AMOUNT_IN_PAISE = 100_000_000_000;

/** Shorter than the app's 8 second request limit, so a save never lands after the user was told it failed. */
const LEDGER_WAIT_MS = 5000;

/** Makes any other balance change for this user wait, or retry, until the current one finishes. */
async function lockLedger(userId: unknown): Promise<void> {
  const locked = await User.updateOne(
    { _id: String(userId) },
    { $inc: { ledgerRevision: 1 } },
    { timestamps: false }
  );
  if (locked.matchedCount === 0) {
    throw new AppError('This account no longer exists.', 404);
  }
}

/**
 * Saves everything `work` writes, or nothing if any part of it fails.
 * `work` can run more than once when changes collide, so it must load the records it edits
 * itself, and must not send notifications or call other services.
 */
export async function runLedgerChange<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const giveUpAt = Date.now() + LEDGER_WAIT_MS;
  const run = async (): Promise<T> => {
    // The driver retries for up to 2 minutes, for example while MongoDB drops a crashed server's change
    if (Date.now() > giveUpAt) {
      throw new AppError('Your last change is still being processed, so this one was not saved. Please try again in a minute.', 503);
    }
    await lockLedger(userId);
    return work();
  };
  if (!canUseTransactions()) return run();
  return mongoose.connection.transaction(run, {
    readConcern: { level: 'snapshot' },
    writeConcern: { w: 'majority' },
    readPreference: 'primary',
  });
}

export function escapeRegex(text: string): string {
  return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
}

/** Case-insensitive exact match for a contact name, safe for names containing regex characters. */
export function exactName(name: string): RegExp {
  return new RegExp(`^${escapeRegex(name.trim())}$`, 'i');
}

/** True only for the current-user label ("You" or "You (username)"), not names like "Yousuf". */
export function isSelfName(name: string): boolean {
  return /^you(\s*\(.*\))?$/i.test(name.trim());
}

/** Strictly converts a rupee amount to integer paise. Rejects partial parses such as "12abc". */
export function parseRupeesToPaise(value: unknown, label = 'Amount'): number {
  const text = typeof value === 'number' || typeof value === 'string' ? String(value).trim() : '';
  const rupees = text === '' ? NaN : Number(text);
  if (!Number.isFinite(rupees) || rupees <= 0) {
    throw new AppError(`${label} must be a positive number in INR.`, 400);
  }
  const paise = Math.round(rupees * 100);
  if (paise < 1) {
    throw new AppError(`${label} must be at least 1 paisa (₹0.01).`, 400);
  }
  if (paise > MAX_AMOUNT_IN_PAISE) {
    throw new AppError(`${label} exceeds the maximum permissible limit.`, 400);
  }
  return paise;
}

/** Rejects participant lists that would corrupt per-person balances. */
export function assertUniqueParticipants(participants: Array<{ name: string; isCurrentUser: boolean }>): void {
  const seen = new Set<string>();
  for (const p of participants) {
    if (p.name.length > 100) {
      throw new AppError('Participant names cannot exceed 100 characters.', 400);
    }
    const key = p.isCurrentUser ? 'current-user' : p.name.trim().toLowerCase();
    if (seen.has(key)) {
      throw new AppError(`"${p.name}" is listed more than once in this split.`, 400);
    }
    seen.add(key);
  }
}

/**
 * What a split adds to each person's balance, keyed by normalized name.
 * Positive: they owe the user. Negative: the user owes them.
 */
export function getSplitContributions(
  split?: ISplitDetails | null
): Map<string, { name: string; paise: number }> {
  const result = new Map<string, { name: string; paise: number }>();
  if (!split) return result;

  const add = (name: string, paise: number) => {
    if (paise === 0 || isSelfName(name)) return;
    const key = name.trim().toLowerCase();
    const current = result.get(key);
    result.set(key, { name: name.trim(), paise: (current?.paise || 0) + paise });
  };

  if (split.payerType === 'YOU') {
    for (const p of split.participants || []) {
      if (!p.isCurrentUser) add(p.name, p.shareInPaise);
    }
  } else if (split.payerName) {
    add(split.payerName, -(split.personalExpenseInPaise || 0));
  }
  return result;
}

export async function ensurePerson(userId: string, name: string): Promise<void> {
  const normalizedName = name.trim().toLowerCase();
  await Person.findOneAndUpdate(
    { userId, normalizedName },
    { $setOnInsert: { userId, name: name.trim(), normalizedName, origin: 'manual' } },
    { upsert: true }
  );
}

function findActiveDebt(userId: string, name: string, isReceivable: boolean) {
  return Debt.findOne({
    userId,
    [isReceivable ? 'debtorName' : 'creditorName']: { $regex: exactName(name) },
    isReceivable,
    isSettled: false,
  });
}

/** Adds a signed amount to a person's balance (positive: they owe the user). */
export async function addToBalance(
  userId: string,
  name: string,
  signedPaise: number,
  meta: { notes: string; expenseId?: mongoose.Types.ObjectId | null }
): Promise<void> {
  if (signedPaise === 0) return;
  const isReceivable = signedPaise > 0;
  const amount = Math.abs(signedPaise);
  const notes = meta.notes.slice(0, 500);

  const debt = await findActiveDebt(userId, name, isReceivable);
  if (debt) {
    debt.initialAmountInPaise =
      (debt.initialAmountInPaise || debt.amountInPaise + (debt.totalPaidInPaise || 0)) + amount;
    debt.amountInPaise += amount;
    debt.notes = notes;
    if (meta.expenseId) debt.set('expenseId', meta.expenseId);
    await debt.save();
    return;
  }

  await Debt.create({
    userId,
    expenseId: meta.expenseId || null,
    debtorName: isReceivable ? name.trim() : 'You',
    creditorName: isReceivable ? 'You' : name.trim(),
    isReceivable,
    amountInPaise: amount,
    initialAmountInPaise: amount,
    totalPaidInPaise: 0,
    notes,
    isSettled: false,
  });
}

/**
 * Takes a previously added share back out of a person's balance.
 * Any part that had been cancelled against an opposing balance restores that opposing balance.
 * Any part already repaid in real money stays settled.
 */
export async function removeFromBalance(userId: string, name: string, signedPaise: number): Promise<void> {
  if (signedPaise === 0) return;
  const isReceivable = signedPaise > 0;
  let outstanding = Math.abs(signedPaise);

  const debt = await findActiveDebt(userId, name, isReceivable);
  if (debt) {
    const reduction = Math.min(debt.amountInPaise, outstanding);
    const paid = debt.totalPaidInPaise || 0;
    const initial = debt.initialAmountInPaise || debt.amountInPaise + paid;
    debt.amountInPaise -= reduction;
    debt.initialAmountInPaise = Math.max(debt.amountInPaise + paid, initial - reduction);
    if (debt.amountInPaise === 0) debt.isSettled = true;
    await debt.save();
    outstanding -= reduction;
  }
  if (outstanding === 0) return;

  const offsets = await Repayment.find({
    userId,
    counterpartyName: { $regex: exactName(name) },
    channel: OFFSET_CHANNEL,
  }).sort({ createdAt: -1 });

  let restored = 0;
  for (const offset of offsets) {
    const portion = Math.min(offset.amountInPaise, outstanding - restored);
    if (portion === 0) break;
    if (portion === offset.amountInPaise) {
      await Repayment.deleteOne({ _id: offset._id });
    } else {
      offset.amountInPaise -= portion;
      await offset.save();
    }
    restored += portion;
  }

  await addToBalance(userId, name, isReceivable ? -restored : restored, {
    notes: 'Balance restored after a shared expense was changed',
  });
}

/** Applies the difference between an expense's old and new split to each person's balance. */
export async function reconcileSplitChange(
  userId: string,
  previous: ISplitDetails | null | undefined,
  next: ISplitDetails | null | undefined,
  meta: { notes: string; expenseId: mongoose.Types.ObjectId | null }
): Promise<void> {
  const before = getSplitContributions(previous);
  const after = getSplitContributions(next);
  const previousNames = new Set(
    [previous?.payerName, ...(previous?.participants || []).map((p) => p.name)]
      .filter((n): n is string => Boolean(n))
      .map((n) => n.trim().toLowerCase())
  );

  for (const [key, { name, paise }] of before) {
    const target = after.get(key)?.paise || 0;
    const kept = Math.sign(target) === Math.sign(paise) ? Math.min(Math.abs(target), Math.abs(paise)) : 0;
    await removeFromBalance(userId, name, Math.sign(paise) * (Math.abs(paise) - kept));
  }

  for (const [key, { name, paise }] of after) {
    const existing = before.get(key)?.paise || 0;
    const kept = Math.sign(existing) === Math.sign(paise) ? Math.min(Math.abs(existing), Math.abs(paise)) : 0;
    const increase = Math.sign(paise) * (Math.abs(paise) - kept);
    if (increase === 0) continue;

    if (previousNames.has(key)) {
      // The contact was part of this split and has since been deleted: never bring it back.
      const stillExists = await Person.exists({ userId, normalizedName: key });
      if (!stillExists) continue;
    } else {
      await ensurePerson(userId, name);
    }
    await addToBalance(userId, name, increase, meta);
  }
}

/** Deletes a repayment and puts the balance back to what it was before it was recorded. */
export async function undoRepayment(userId: string, repayment: IRepayment): Promise<void> {
  if (repayment.channel === OFFSET_CHANNEL) {
    throw new AppError(
      'This entry was created automatically when two opposing balances cancelled out, so it cannot be deleted. Edit or delete the shared expense instead.',
      400
    );
  }

  const deleted = await Repayment.deleteOne({ _id: repayment._id, userId });
  if (deleted.deletedCount === 0) {
    throw new AppError('Repayment record not found or unauthorized.', 404);
  }

  const debt = await Debt.findOne({ _id: repayment.debtId, userId });
  if (!debt) return;

  const appliedToDebt = Math.min(repayment.amountInPaise, repayment.previousBalanceInPaise);
  let toRestore = repayment.amountInPaise;

  // An overpayment created credit in the opposite direction: take that back first.
  const overpaid = repayment.amountInPaise - appliedToDebt;
  if (overpaid > 0) {
    const credit = await findActiveDebt(userId, repayment.counterpartyName, !repayment.isReceivable);
    if (credit) {
      const reversed = Math.min(credit.amountInPaise, overpaid);
      const paid = credit.totalPaidInPaise || 0;
      const initial = credit.initialAmountInPaise || credit.amountInPaise + paid;
      credit.amountInPaise -= reversed;
      credit.initialAmountInPaise = Math.max(credit.amountInPaise + paid, initial - reversed);
      if (credit.amountInPaise === 0) credit.isSettled = true;
      await credit.save();
      toRestore -= reversed;
    }
  }

  debt.amountInPaise += toRestore;
  debt.totalPaidInPaise = Math.max(0, (debt.totalPaidInPaise || 0) - appliedToDebt);
  debt.isSettled = debt.amountInPaise === 0;
  await debt.save();
}

/** Renames a contact and every record that refers to it by name, so its balance stays attached. */
export async function renameContactForLinkedUser(
  linkedUserId: mongoose.Types.ObjectId,
  oldName: string,
  newName: string
): Promise<void> {
  const contacts = await Person.find({ linkedUserId, normalizedName: oldName.trim().toLowerCase() });

  for (const contact of contacts) {
    const userId = contact.userId;
    const nameTaken = await Person.exists({ userId, normalizedName: newName.toLowerCase() });
    if (nameTaken) continue;
    await lockLedger(userId);

    const match = { $regex: exactName(oldName) };
    await Debt.updateMany({ userId, isReceivable: true, debtorName: match }, { debtorName: newName });
    await Debt.updateMany({ userId, isReceivable: false, creditorName: match }, { creditorName: newName });
    await Repayment.updateMany({ userId, counterpartyName: match }, { counterpartyName: newName });
    await Expense.updateMany(
      { userId, 'splitDetails.payerType': 'OTHER', 'splitDetails.payerName': match },
      { 'splitDetails.payerName': newName }
    );
    await Expense.updateMany(
      { userId, 'splitDetails.participants.name': match },
      { $set: { 'splitDetails.participants.$[p].name': newName } },
      { arrayFilters: [{ 'p.name': match, 'p.isCurrentUser': { $ne: true } }] }
    );

    contact.name = newName;
    contact.normalizedName = newName.toLowerCase();
    await contact.save();
  }
}

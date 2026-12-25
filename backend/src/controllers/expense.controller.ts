import { Request, Response, NextFunction } from 'express';
import {
  Expense,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  ExpenseCategory,
  PaymentMethod,
  ISplitDetails,
  ISplitParticipant,
} from '../models/Expense';
import { Debt } from '../models/Debt';
import { Person } from '../models/Person';
import { Repayment } from '../models/Repayment';
import { AppError } from '../errors/AppError';
import { notificationService } from '../services/notification.service';
import { evaluateAndDispatchBudgetAlerts } from '../services/budgetAlert.service';
import {
  OFFSET_CHANNEL,
  addToBalance,
  assertUniqueParticipants,
  ensurePerson,
  exactName,
  getSplitContributions,
  isSelfName,
  parseRupeesToPaise,
  reconcileSplitChange,
  runLedgerChange,
  undoRepayment,
} from '../services/ledger.service';

/**
 * Net mutual debts between authenticated user and a counterparty (or all counterparties).
 * If a person has both receivables (they owe user) and payables (user owes them),
 * this cancels out opposing amounts and retains only the net remaining balance.
 * If net balance is 0, both debts are marked settled.
 * Call it inside runLedgerChange.
 */
const netMutualDebts = async (userId: string, targetPersonName?: string): Promise<void> => {
  const query: Record<string, unknown> = { userId, isSettled: false, amountInPaise: { $gt: 0 } };
  if (targetPersonName && targetPersonName.trim()) {
    const safeRegex = exactName(targetPersonName);
    query.$or = [
      { debtorName: { $regex: safeRegex } },
      { creditorName: { $regex: safeRegex } },
    ];
  }

  const unsettledDebts = await Debt.find(query);
  if (unsettledDebts.length === 0) return;

  // Group by counterparty name
  const personDebts = new Map<string, { receivables: typeof unsettledDebts; payables: typeof unsettledDebts }>();

  for (const d of unsettledDebts) {
    const counterparty = (d.isReceivable ? d.debtorName : d.creditorName).trim().toLowerCase();
    if (isSelfName(counterparty)) continue;

    if (!personDebts.has(counterparty)) {
      personDebts.set(counterparty, { receivables: [], payables: [] });
    }
    const entry = personDebts.get(counterparty)!;
    if (d.isReceivable) {
      entry.receivables.push(d);
    } else {
      entry.payables.push(d);
    }
  }

  for (const [_, { receivables, payables }] of personDebts.entries()) {
    // 1. If multiple debts in the same direction, consolidate them first
    if (receivables.length > 1) {
      const primary = receivables[0];
      const sumAmount = receivables.reduce((sum, item) => sum + item.amountInPaise, 0);
      const sumPaid = receivables.reduce((sum, item) => sum + (item.totalPaidInPaise || 0), 0);
      const sumInitial = receivables.reduce(
        (sum, item) => sum + (item.initialAmountInPaise || item.amountInPaise + (item.totalPaidInPaise || 0)),
        0
      );
      primary.amountInPaise = sumAmount;
      primary.totalPaidInPaise = sumPaid;
      primary.initialAmountInPaise = sumInitial;
      await primary.save();
      const dupIds = receivables.slice(1).map((item) => item._id);
      // Repoint any repayments to the primary debt before cleaning duplicates
      await Repayment.updateMany({ debtId: { $in: dupIds } }, { debtId: primary._id });
      await Debt.deleteMany({ _id: { $in: dupIds } });
      receivables.splice(1, receivables.length - 1);
    }

    if (payables.length > 1) {
      const primary = payables[0];
      const sumAmount = payables.reduce((sum, item) => sum + item.amountInPaise, 0);
      const sumPaid = payables.reduce((sum, item) => sum + (item.totalPaidInPaise || 0), 0);
      const sumInitial = payables.reduce(
        (sum, item) => sum + (item.initialAmountInPaise || item.amountInPaise + (item.totalPaidInPaise || 0)),
        0
      );
      primary.amountInPaise = sumAmount;
      primary.totalPaidInPaise = sumPaid;
      primary.initialAmountInPaise = sumInitial;
      await primary.save();
      const dupIds = payables.slice(1).map((item) => item._id);
      // Repoint any repayments to the primary debt before cleaning duplicates
      await Repayment.updateMany({ debtId: { $in: dupIds } }, { debtId: primary._id });
      await Debt.deleteMany({ _id: { $in: dupIds } });
      payables.splice(1, payables.length - 1);
    }

    // 2. If both receivables and payables exist, net them out
    if (receivables.length > 0 && payables.length > 0) {
      const rec = receivables[0];
      const pay = payables[0];
      const recPaise = rec.amountInPaise;
      const payPaise = pay.amountInPaise;
      const counterpartyName = rec.debtorName || pay.creditorName;

      if (recPaise === payPaise) {
        // Exactly cancel out to zero
        rec.amountInPaise = 0;
        rec.isSettled = true;
        rec.totalPaidInPaise = (rec.totalPaidInPaise || 0) + recPaise;
        await rec.save();

        pay.amountInPaise = 0;
        pay.isSettled = true;
        pay.totalPaidInPaise = (pay.totalPaidInPaise || 0) + payPaise;
        await pay.save();

        await Repayment.create({
          userId,
          debtId: rec._id,
          counterpartyName,
          isReceivable: true,
          amountInPaise: recPaise,
          previousBalanceInPaise: recPaise,
          newBalanceInPaise: 0,
          channel: OFFSET_CHANNEL,
          memo: `Mutual settlement: Opposing balances of ₹${(recPaise / 100).toFixed(2)} cancelled out to ₹0.00`,
          date: new Date(),
        });
      } else if (recPaise > payPaise) {
        // Receivable is larger: pay is fully cleared, rec is reduced
        pay.amountInPaise = 0;
        pay.isSettled = true;
        pay.totalPaidInPaise = (pay.totalPaidInPaise || 0) + payPaise;
        await pay.save();

        const remainingRecPaise = recPaise - payPaise;
        rec.amountInPaise = remainingRecPaise;
        rec.totalPaidInPaise = (rec.totalPaidInPaise || 0) + payPaise;
        await rec.save();

        await Repayment.create({
          userId,
          debtId: pay._id,
          counterpartyName,
          isReceivable: false,
          amountInPaise: payPaise,
          previousBalanceInPaise: payPaise,
          newBalanceInPaise: 0,
          channel: OFFSET_CHANNEL,
          memo: `Mutual offset: Paid ₹${(payPaise / 100).toFixed(2)} against ₹${(recPaise / 100).toFixed(2)} receivable. Remaining due: ₹${(remainingRecPaise / 100).toFixed(2)}`,
          date: new Date(),
        });
      } else {
        // Payable is larger: rec is fully cleared, pay is reduced
        rec.amountInPaise = 0;
        rec.isSettled = true;
        rec.totalPaidInPaise = (rec.totalPaidInPaise || 0) + recPaise;
        await rec.save();

        const remainingPayPaise = payPaise - recPaise;
        pay.amountInPaise = remainingPayPaise;
        pay.totalPaidInPaise = (pay.totalPaidInPaise || 0) + recPaise;
        await pay.save();

        await Repayment.create({
          userId,
          debtId: rec._id,
          counterpartyName,
          isReceivable: true,
          amountInPaise: recPaise,
          previousBalanceInPaise: recPaise,
          newBalanceInPaise: 0,
          channel: OFFSET_CHANNEL,
          memo: `Mutual offset: Received ₹${(recPaise / 100).toFixed(2)} against ₹${(payPaise / 100).toFixed(2)} payable. Remaining liability: ₹${(remainingPayPaise / 100).toFixed(2)}`,
          date: new Date(),
        });
      }
    }
  }
};

/** Nets balances before they are shown. Pages with nothing to net only read. */
export const tidyBalances = async (userId: string, targetPersonName?: string): Promise<void> => {
  const open = await Debt.find(
    { userId, isSettled: false, amountInPaise: { $gt: 0 } },
    'debtorName creditorName isReceivable'
  ).lean();
  const target = targetPersonName?.trim().toLowerCase();
  const seen = new Set<string>();
  const needsNetting = open.some((d) => {
    const name = (d.isReceivable ? d.debtorName : d.creditorName).trim().toLowerCase();
    if (isSelfName(name) || (target && name !== target)) return false;
    if (seen.has(name)) return true;
    seen.add(name);
    return false;
  });
  if (needsNetting) {
    await runLedgerChange(userId, () => netMutualDebts(userId, targetPersonName));
  }
};

export const createExpense = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to create an expense.', 401);
    }

    const {
      amount,
      title,
      category,
      date,
      time,
      paymentMethod,
      merchant,
      item,
      notes,
      isSplit,
      splitDetails,
    } = req.body;

    // 1. Amount validation and conversion to integer paise
    if (amount === undefined || amount === null || amount === '') {
      throw new AppError('Amount is required.', 400);
    }

    const amountInPaise = parseRupeesToPaise(amount);

    // 2. Title validation
    if (!title || typeof title !== 'string' || !title.trim()) {
      throw new AppError('Expense title or description is required.', 400);
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle.length > 100) {
      throw new AppError('Expense title cannot exceed 100 characters.', 400);
    }

    // 3. Category validation
    if (!category || typeof category !== 'string' || !category.trim()) {
      throw new AppError('Category is required.', 400);
    }

    const trimmedCategory = category.trim() as ExpenseCategory;
    if (!EXPENSE_CATEGORIES.includes(trimmedCategory)) {
      throw new AppError(
        `Invalid category "${category}". Allowed categories are: ${EXPENSE_CATEGORIES.join(', ')}.`,
        400
      );
    }

    // 4. Date validation (default to current date)
    let expenseDate: Date;
    if (date) {
      expenseDate = new Date(date);
      if (isNaN(expenseDate.getTime())) {
        throw new AppError('Invalid expense date format.', 400);
      }
    } else {
      expenseDate = new Date();
    }

    // Optional time
    let trimmedTime: string | null = null;
    if (time && typeof time === 'string' && time.trim()) {
      trimmedTime = time.trim();
    }

    // 5. Payment method validation (optional)
    let validPaymentMethod: PaymentMethod | null = null;
    if (paymentMethod && typeof paymentMethod === 'string' && paymentMethod.trim()) {
      const trimmedPayment = paymentMethod.trim() as PaymentMethod;
      if (!PAYMENT_METHODS.includes(trimmedPayment)) {
        throw new AppError(
          `Invalid payment method "${paymentMethod}". Allowed options are: ${PAYMENT_METHODS.join(', ')}.`,
          400
        );
      }
      validPaymentMethod = trimmedPayment;
    }

    // 6. Merchant or payee validation (compulsory)
    if (!merchant || typeof merchant !== 'string' || !merchant.trim()) {
      throw new AppError('Merchant or payee name is required.', 400);
    }
    const trimmedMerchant = merchant.trim();
    if (trimmedMerchant.length > 100) {
      throw new AppError('Merchant name cannot exceed 100 characters.', 400);
    }

    // 7. Specific item spent on validation (compulsory)
    if (!item || typeof item !== 'string' || !item.trim()) {
      throw new AppError('Item spent on is required.', 400);
    }
    const trimmedItem = item.trim();
    if (trimmedItem.length > 100) {
      throw new AppError('Item name cannot exceed 100 characters.', 400);
    }

    // 8. Notes validation (optional)
    let trimmedNotes: string | null = null;
    if (notes && typeof notes === 'string' && notes.trim()) {
      const noteStr = notes.trim();
      if (noteStr.length > 500) {
        throw new AppError('Notes cannot exceed 500 characters.', 400);
      }
      trimmedNotes = noteStr;
    }

    // 9. Split expense validation & financial calculations
    let validatedSplitDetails: ISplitDetails | null = null;

    if (isSplit === true) {
      if (!splitDetails || typeof splitDetails !== 'object') {
        throw new AppError('Split details are required when split expense is enabled.', 400);
      }

      const { payerType, payerName, allocationRule, participants } = splitDetails;

      if (payerType !== 'YOU' && payerType !== 'OTHER') {
        throw new AppError('Invalid payer type. Must be "YOU" or "OTHER".', 400);
      }

      if (!payerName || typeof payerName !== 'string' || !payerName.trim()) {
        throw new AppError('Payer name is required for split expense.', 400);
      }
      const trimmedPayerName = payerName.trim();

      if (!['EQUAL', 'CUSTOM', 'PERCENTAGE'].includes(allocationRule)) {
        throw new AppError('Invalid allocation rule. Allowed: EQUAL, CUSTOM, PERCENTAGE.', 400);
      }

      if (!Array.isArray(participants) || participants.length < 2) {
        throw new AppError('A split expense must have at least 2 participants.', 400);
      }

      let totalSharesInPaise = 0;
      let totalPercentage = 0;
      const validatedParticipants: ISplitParticipant[] = [];

      for (const p of participants) {
        if (!p || typeof p !== 'object' || !p.name || typeof p.name !== 'string' || !p.name.trim()) {
          throw new AppError('Each participant must have a valid name.', 400);
        }

        const rawShare = typeof p.shareInPaise === 'number' ? p.shareInPaise : Math.round((parseFloat(p.shareInRupees) || 0) * 100);
        if (isNaN(rawShare) || rawShare < 0) {
          throw new AppError(`Invalid share for participant "${p.name}". Share cannot be negative.`, 400);
        }

        const shareInPaise = Math.round(rawShare);
        totalSharesInPaise += shareInPaise;

        if (allocationRule === 'PERCENTAGE' && typeof p.percentage === 'number') {
          totalPercentage += p.percentage;
        }

        validatedParticipants.push({
          name: p.name.trim(),
          isCurrentUser: Boolean(p.isCurrentUser),
          shareInPaise,
          percentage: typeof p.percentage === 'number' ? p.percentage : undefined,
        });
      }

      assertUniqueParticipants(validatedParticipants);

      // Check sum of shares equals total expense in paise
      if (totalSharesInPaise !== amountInPaise) {
        const diffRupees = ((amountInPaise - totalSharesInPaise) / 100).toFixed(2);
        throw new AppError(
          `Sum of participant shares (₹${(totalSharesInPaise / 100).toFixed(2)}) must equal total expense amount (₹${(amountInPaise / 100).toFixed(2)}). Discrepancy: ₹${diffRupees}.`,
          400
        );
      }

      if (allocationRule === 'PERCENTAGE' && Math.abs(totalPercentage - 100) > 0.1) {
        throw new AppError(
          `Sum of percentages must equal 100%. Current total: ${totalPercentage.toFixed(1)}%.`,
          400
        );
      }

      // Find current user share
      const currentUserParticipant = validatedParticipants.find((p) => p.isCurrentUser);
      const personalExpenseInPaise = currentUserParticipant ? currentUserParticipant.shareInPaise : 0;

      let owedToUserInPaise = 0;
      let userOwesInPaise = 0;

      if (payerType === 'YOU') {
        // Current user paid full amount upfront
        // All other participants owe the current user their shares
        for (const p of validatedParticipants) {
          if (!p.isCurrentUser && p.shareInPaise > 0) {
            owedToUserInPaise += p.shareInPaise;
          }
        }
      } else {
        // Someone else paid upfront
        // Current user owes the payer their personal expense share
        if (personalExpenseInPaise > 0) {
          userOwesInPaise = personalExpenseInPaise;
        }
      }

      validatedSplitDetails = {
        payerType,
        payerName: trimmedPayerName,
        allocationRule,
        participants: validatedParticipants,
        personalExpenseInPaise,
        owedToUserInPaise,
        userOwesInPaise,
      };
    }

    // The expense and every balance it touches are saved together, or not at all
    const userId = req.user.id;
    const newExpense = await runLedgerChange(userId, async () => {
      // Persist expense under authenticated user ID
      const newExpense = await Expense.create({
        userId,
        amountInPaise,
        title: trimmedTitle,
        category: trimmedCategory,
        date: expenseDate,
        time: trimmedTime,
        paymentMethod: validPaymentMethod,
        merchant: trimmedMerchant,
        item: trimmedItem,
        notes: trimmedNotes,
        isSplit: Boolean(isSplit),
        splitDetails: validatedSplitDetails,
      });

      // Apply each person's share to their running balance (one balance per person, never duplicates)
      if (validatedSplitDetails) {
        for (const { name, paise } of getSplitContributions(validatedSplitDetails).values()) {
          await ensurePerson(userId, name);
          await addToBalance(userId, name, paise, {
            notes: `Share for ${trimmedTitle}`,
            expenseId: newExpense._id,
          });
        }

        // Net any mutual opposing debts across all counterparties
        await netMutualDebts(userId);
      }

      return newExpense;
    });

    // Evaluate monthly budget thresholds and dispatch alerts if crossed
    await evaluateAndDispatchBudgetAlerts(req.user.id, newExpense.date);

    // Notify eligible friend participants about the shared expense
    await notificationService.notifyExpenseCreated(newExpense, req.user.id);

    res.status(201).json({
      success: true,
      data: {
        message: 'Expense saved successfully.',
        expense: {
          id: newExpense._id,
          userId: newExpense.userId,
          amountInPaise: newExpense.amountInPaise,
          amountInRupees: newExpense.amountInPaise / 100,
          title: newExpense.title,
          category: newExpense.category,
          date: newExpense.date,
          time: newExpense.time,
          paymentMethod: newExpense.paymentMethod,
          merchant: newExpense.merchant,
          item: newExpense.item,
          notes: newExpense.notes,
          isSplit: newExpense.isSplit,
          splitDetails: newExpense.splitDetails,
          createdAt: newExpense.createdAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getAllTransactions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to retrieve transactions.', 401);
    }

    const userId = req.user.id;

    // Fetch user expenses and repayments
    const [expenses, repayments] = await Promise.all([
      Expense.find({ userId }).sort({ date: -1, createdAt: -1 }),
      Repayment.find({ userId }).sort({ date: -1, createdAt: -1 }),
    ]);

    type UnifiedTx = {
      id: string;
      type: 'EXPENSE' | 'DEBT_SETTLEMENT';
      rawId: string;
      date: string;
      formattedDate: string;
      time: string;
      merchant: string;
      title: string;
      item: string;
      notes: string;
      category: string;
      paymentMethod: string;
      isSplit: boolean;
      totalAmountInPaise: number;
      totalAmountInRupees: number;
      yourShareInPaise: number;
      yourShareInRupees: number;
      isCredit: boolean;
      splitResponsibility: {
        kind: 'PERSONAL' | 'SPLIT_PAID' | 'SPLIT_OWE' | 'SETTLEMENT';
        headline: string;
        subline: string;
        accentColor: 'neutral' | 'emerald' | 'amber' | 'rose';
      };
      splitDetails?: ISplitDetails;
      rawExpense?: any;
    };

    const unifiedList: UnifiedTx[] = [];

    for (const exp of expenses) {
      const expDate = new Date(exp.date);
      const formattedDate = expDate.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const timeStr = exp.time || '';

      let yourShareInPaise = exp.amountInPaise;
      let splitHeadline = '• Personal';
      let splitSubline = '';
      let accentColor: 'neutral' | 'emerald' | 'amber' | 'rose' = 'neutral';
      let kind: 'PERSONAL' | 'SPLIT_PAID' | 'SPLIT_OWE' | 'SETTLEMENT' = 'PERSONAL';

      if (exp.isSplit && exp.splitDetails) {
        if (exp.splitDetails.payerType === 'YOU') {
          kind = 'SPLIT_PAID';
          accentColor = 'emerald';
          yourShareInPaise = exp.splitDetails.personalExpenseInPaise;
          const otherParticipants = exp.splitDetails.participants.filter((p) => !p.isCurrentUser);
          const ruleLabel = { EQUAL: 'Equal', CUSTOM: 'Custom', PERCENTAGE: 'By percentage' }[
            exp.splitDetails.allocationRule
          ];
          splitHeadline =
            otherParticipants.length === 1
              ? `Split with ${otherParticipants[0].name}`
              : `Split ${exp.splitDetails.participants.length} ways`;
          splitSubline = `(${ruleLabel}) • You paid`;
        } else {
          kind = 'SPLIT_OWE';
          accentColor = 'rose';
          yourShareInPaise = exp.splitDetails.personalExpenseInPaise;
          splitHeadline = `${exp.splitDetails.payerName} paid full`;
          splitSubline = `(You owe ₹${(exp.splitDetails.personalExpenseInPaise / 100).toFixed(2)})`;
        }
      }

      unifiedList.push({
        id: String(exp._id),
        type: 'EXPENSE',
        rawId: String(exp._id),
        date: exp.date.toISOString(),
        formattedDate,
        time: timeStr,
        merchant: exp.merchant || exp.title,
        title: exp.title,
        item: exp.item || exp.notes || '',
        notes: exp.notes || '',
        category: exp.category,
        paymentMethod: exp.paymentMethod || 'Not recorded',
        isSplit: Boolean(exp.isSplit),
        totalAmountInPaise: exp.amountInPaise,
        totalAmountInRupees: exp.amountInPaise / 100,
        yourShareInPaise,
        yourShareInRupees: yourShareInPaise / 100,
        isCredit: false,
        splitResponsibility: {
          kind,
          headline: splitHeadline,
          subline: splitSubline,
          accentColor,
        },
        splitDetails: exp.splitDetails || undefined,
        rawExpense: {
          id: String(exp._id),
          amountInRupees: exp.amountInPaise / 100,
          amountInPaise: exp.amountInPaise,
          title: exp.title,
          category: exp.category,
          date: exp.date.toISOString(),
          time: exp.time,
          paymentMethod: exp.paymentMethod,
          merchant: exp.merchant,
          item: exp.item,
          notes: exp.notes,
          isSplit: exp.isSplit,
          splitDetails: exp.splitDetails,
        },
      });
    }

    for (const r of repayments) {
      const repDate = new Date(r.date);
      const formattedDate = repDate.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const timeStr = repDate.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });

      const isRec = r.isReceivable;
      const settledLabel = r.newBalanceInPaise === 0 ? 'Settled fully' : 'Part payment';
      const splitHeadline = isRec
        ? `• ${settledLabel} by ${r.counterpartyName}`
        : `• ${settledLabel} to ${r.counterpartyName}`;

      unifiedList.push({
        id: String(r._id),
        type: 'DEBT_SETTLEMENT',
        rawId: String(r._id),
        date: r.date.toISOString(),
        formattedDate,
        time: timeStr,
        merchant: isRec ? `Repayment from ${r.counterpartyName}` : `Repayment to ${r.counterpartyName}`,
        title: isRec ? `Repayment from ${r.counterpartyName}` : `Repayment to ${r.counterpartyName}`,
        item: r.memo || (isRec ? `Direct transfer from ${r.counterpartyName}` : `Direct transfer to ${r.counterpartyName}`),
        notes: r.memo || '',
        category: 'Debt Settlement',
        paymentMethod: r.channel || 'Direct Transfer',
        isSplit: false,
        totalAmountInPaise: r.amountInPaise,
        totalAmountInRupees: r.amountInPaise / 100,
        yourShareInPaise: r.amountInPaise,
        yourShareInRupees: (isRec ? r.amountInPaise : -r.amountInPaise) / 100,
        isCredit: isRec,
        splitResponsibility: {
          kind: 'SETTLEMENT',
          headline: splitHeadline,
          subline: '',
          accentColor: isRec ? 'emerald' : 'rose',
        },
      });
    }

    // Sort all transactions by date descending
    unifiedList.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const totalTurnoverInPaise = unifiedList.reduce((sum, item) => sum + item.totalAmountInPaise, 0);

    res.status(200).json({
      success: true,
      data: {
        transactions: unifiedList,
        count: unifiedList.length,
        totalTurnoverInRupees: totalTurnoverInPaise / 100,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getExpenseById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to retrieve expense.', 401);
    }

    const expense = await Expense.findOne({ _id: req.params.id, userId: req.user.id });
    if (!expense) {
      throw new AppError('Expense record not found.', 404);
    }

    res.status(200).json({
      success: true,
      data: {
        expense: {
          id: String(expense._id),
          amountInRupees: expense.amountInPaise / 100,
          amountInPaise: expense.amountInPaise,
          title: expense.title,
          category: expense.category,
          date: expense.date.toISOString(),
          time: expense.time,
          paymentMethod: expense.paymentMethod,
          merchant: expense.merchant,
          item: expense.item,
          notes: expense.notes,
          isSplit: expense.isSplit,
          splitDetails: expense.splitDetails,
          createdAt: expense.createdAt.toISOString(),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateExpense = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to update expense.', 401);
    }

    const expenseId = String(req.params.id || '');
    if (!expenseId) {
      throw new AppError('Expense ID is required.', 400);
    }

    // The expense and every balance it touches are saved together, or not at all
    const userId = req.user.id;
    const { existingExpense, previousDate, previousParticipants } = await runLedgerChange(userId, async () => {
      const existingExpense = await Expense.findOne({ _id: expenseId, userId });
      if (!existingExpense) {
        throw new AppError('Expense record not found or unauthorized.', 404);
      }

      const previousDate = new Date(existingExpense.date);

      const previousParticipants = existingExpense.splitDetails?.participants
        ? existingExpense.splitDetails.participants.map((p) => ({ name: p.name, shareInPaise: p.shareInPaise }))
        : [];

      const {
        amount,
        amountInRupees,
        amountInPaise: rawPaise,
        title,
        category,
        date,
        time,
        paymentMethod,
        merchant,
        item,
        notes,
        isSplit,
        splitDetails,
      } = req.body;

      // Determine updated amount
      let newAmountInPaise = existingExpense.amountInPaise;
      if (rawPaise !== undefined) {
        if (typeof rawPaise !== 'number' || !Number.isInteger(rawPaise)) {
          throw new AppError('Amount in paise must be a whole integer.', 400);
        }
        newAmountInPaise = parseRupeesToPaise(rawPaise / 100);
      } else if (amount !== undefined || amountInRupees !== undefined) {
        newAmountInPaise = parseRupeesToPaise(amount !== undefined ? amount : amountInRupees);
      }

      const trimmedTitle = typeof title === 'string' && title.trim() ? title.trim() : existingExpense.title;
      if (trimmedTitle.length > 100) {
        throw new AppError('Expense title cannot exceed 100 characters.', 400);
      }

      if (category !== undefined && !EXPENSE_CATEGORIES.includes(category as ExpenseCategory)) {
        throw new AppError(`Invalid category. Allowed categories are: ${EXPENSE_CATEGORIES.join(', ')}.`, 400);
      }
      const trimmedCategory: ExpenseCategory = category !== undefined ? category : existingExpense.category;

      if (paymentMethod && !PAYMENT_METHODS.includes(paymentMethod as PaymentMethod)) {
        throw new AppError(`Invalid payment method. Allowed options are: ${PAYMENT_METHODS.join(', ')}.`, 400);
      }
      const validPaymentMethod: PaymentMethod | null | undefined = paymentMethod || existingExpense.paymentMethod;

      const expenseDate = date ? new Date(date) : existingExpense.date;
      if (isNaN(expenseDate.getTime())) {
        throw new AppError('Invalid expense date format.', 400);
      }
      const trimmedTime = typeof time === 'string' ? time.trim() : existingExpense.time;

      let finalMerchant = existingExpense.merchant;
      if (merchant !== undefined) {
        if (typeof merchant !== 'string' || !merchant.trim()) {
          throw new AppError('Merchant or payee name is required.', 400);
        }
        finalMerchant = merchant.trim();
      }
      if (!finalMerchant) {
        throw new AppError('Merchant or payee name is required.', 400);
      }
      if (finalMerchant.length > 100) {
        throw new AppError('Merchant name cannot exceed 100 characters.', 400);
      }

      let finalItem = existingExpense.item;
      if (item !== undefined) {
        if (typeof item !== 'string' || !item.trim()) {
          throw new AppError('Item spent on is required.', 400);
        }
        finalItem = item.trim();
      }
      if (!finalItem) {
        throw new AppError('Item spent on is required.', 400);
      }
      if (finalItem.length > 100) {
        throw new AppError('Item name cannot exceed 100 characters.', 400);
      }

      const trimmedNotes = typeof notes === 'string' ? notes.trim() || null : existingExpense.notes;
      if (trimmedNotes && trimmedNotes.length > 500) {
        throw new AppError('Notes cannot exceed 500 characters.', 400);
      }

      // 1. VALIDATE NEW SPLIT DETAILS (IF SPLIT)
      let validatedSplitDetails: ISplitDetails | undefined = undefined;

      if (Boolean(isSplit)) {
        if (!splitDetails) {
          throw new AppError('Split details are required when isSplit is true.', 400);
        }

        const { payerType, payerName, allocationRule, participants } = splitDetails;

        if (!['YOU', 'SOMEONE_ELSE', 'OTHER'].includes(payerType)) {
          throw new AppError('Invalid payerType.', 400);
        }

        const normalizedPayerType = payerType === 'OTHER' ? 'SOMEONE_ELSE' : payerType;
        const trimmedPayerName = typeof payerName === 'string' && payerName.trim()
          ? payerName.trim()
          : normalizedPayerType === 'YOU' ? 'You' : 'Someone Else';

        const normRule = allocationRule === 'CUSTOM' ? 'EXACT' : allocationRule;
        if (!['EQUAL', 'EXACT', 'PERCENTAGE'].includes(normRule)) {
          throw new AppError('Invalid allocationRule. Must be EQUAL, EXACT, or PERCENTAGE.', 400);
        }

        if (!Array.isArray(participants) || participants.length < 2) {
          throw new AppError('A split expense must have at least 2 participants.', 400);
        }

        const validatedParticipants: ISplitParticipant[] = [];
        let totalSharesInPaise = 0;
        let totalPercentage = 0;

        for (const p of participants) {
          if (!p || typeof p.name !== 'string' || !p.name.trim()) {
            throw new AppError('Each participant must have a valid name.', 400);
          }

          let pShareInPaise = 0;
          if (typeof p.shareInPaise === 'number' && Number.isInteger(p.shareInPaise)) {
            pShareInPaise = p.shareInPaise;
          } else if (typeof p.shareInRupees === 'number') {
            pShareInPaise = Math.round(p.shareInRupees * 100);
          }

          if (pShareInPaise < 0) {
            throw new AppError(`Invalid share for participant "${p.name}". Share cannot be negative.`, 400);
          }

          totalSharesInPaise += pShareInPaise;
          if (typeof p.percentage === 'number') {
            totalPercentage += p.percentage;
          }

          validatedParticipants.push({
            name: p.name.trim(),
            isCurrentUser: Boolean(p.isCurrentUser),
            shareInPaise: pShareInPaise,
            percentage: typeof p.percentage === 'number' ? p.percentage : undefined,
          });
        }

        assertUniqueParticipants(validatedParticipants);

        if (normRule === 'PERCENTAGE' && Math.abs(totalPercentage - 100) > 0.1) {
          throw new AppError(
            `Sum of percentages must equal 100%. Current total: ${totalPercentage.toFixed(1)}%.`,
            400
          );
        }

        if (totalSharesInPaise !== newAmountInPaise) {
          const diffRupees = ((newAmountInPaise - totalSharesInPaise) / 100).toFixed(2);
          throw new AppError(
            `Sum of participant shares (₹${(totalSharesInPaise / 100).toFixed(2)}) must equal total expense amount (₹${(newAmountInPaise / 100).toFixed(2)}). Discrepancy: ₹${diffRupees}.`,
            400
          );
        }

        const currentUserParticipant = validatedParticipants.find((p) => p.isCurrentUser);
        const personalExpenseInPaise = currentUserParticipant ? currentUserParticipant.shareInPaise : 0;
        let owedToUserInPaise = 0;
        let userOwesInPaise = 0;

        if (normalizedPayerType === 'YOU') {
          for (const p of validatedParticipants) {
            if (!p.isCurrentUser && p.shareInPaise > 0) {
              owedToUserInPaise += p.shareInPaise;
            }
          }
        } else {
          if (personalExpenseInPaise > 0) {
            userOwesInPaise = personalExpenseInPaise;
          }
        }

        validatedSplitDetails = {
          payerType: normalizedPayerType === 'YOU' ? 'YOU' : 'OTHER',
          payerName: trimmedPayerName,
          allocationRule: normRule === 'PERCENTAGE' ? 'PERCENTAGE' : (normRule === 'EXACT' ? 'CUSTOM' : 'EQUAL'),
          participants: validatedParticipants,
          personalExpenseInPaise,
          owedToUserInPaise,
          userOwesInPaise,
        };
      }

      // 2. RECONCILE BALANCES WITH THE NEW SPLIT
      // Only the difference is applied, so an edit that leaves shares alone leaves balances alone.
      if (trimmedTitle !== existingExpense.title) {
        await Debt.updateMany(
          { expenseId: existingExpense._id, userId },
          { notes: `Share for ${trimmedTitle}` }
        );
      }
      await reconcileSplitChange(
        userId,
        existingExpense.isSplit ? existingExpense.splitDetails : null,
        validatedSplitDetails,
        { notes: `Share for ${trimmedTitle}`, expenseId: existingExpense._id }
      );
      await netMutualDebts(userId);

      // 3. SAVE UPDATED EXPENSE
      existingExpense.amountInPaise = newAmountInPaise;
      existingExpense.title = trimmedTitle;
      existingExpense.category = trimmedCategory;
      existingExpense.date = expenseDate;
      existingExpense.time = trimmedTime;
      existingExpense.paymentMethod = validPaymentMethod;
      existingExpense.merchant = finalMerchant;
      existingExpense.item = finalItem;
      existingExpense.notes = trimmedNotes;
      existingExpense.isSplit = Boolean(isSplit);
      existingExpense.splitDetails = validatedSplitDetails;

      await existingExpense.save();

      return { existingExpense, previousDate, previousParticipants };
    });

    // Evaluate budget thresholds for both previous and updated month if date moved
    await evaluateAndDispatchBudgetAlerts(req.user.id, existingExpense.date);
    if (
      previousDate.getFullYear() !== existingExpense.date.getFullYear() ||
      previousDate.getMonth() !== existingExpense.date.getMonth()
    ) {
      await evaluateAndDispatchBudgetAlerts(req.user.id, previousDate);
    }

    // Notify affected friend participants about share or expense updates
    await notificationService.notifyExpenseUpdated(existingExpense, req.user.id, previousParticipants);

    res.status(200).json({
      success: true,
      data: {
        message: 'Expense updated successfully.',
        expense: {
          id: existingExpense._id,
          userId: existingExpense.userId,
          amountInPaise: existingExpense.amountInPaise,
          amountInRupees: existingExpense.amountInPaise / 100,
          title: existingExpense.title,
          category: existingExpense.category,
          date: existingExpense.date,
          time: existingExpense.time,
          paymentMethod: existingExpense.paymentMethod,
          merchant: existingExpense.merchant,
          item: existingExpense.item,
          notes: existingExpense.notes,
          isSplit: existingExpense.isSplit,
          splitDetails: existingExpense.splitDetails,
          updatedAt: existingExpense.updatedAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getExpenseOverview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to retrieve overview.', 401);
    }

    const userId = req.user.id;

    // Net mutual opposing debts and consolidate duplicates cleanly
    await tidyBalances(userId);

    // Fetch cleanly consolidated active user debts
    const debts = await Debt.find({ userId, isSettled: false, amountInPaise: { $gt: 0 } }).sort({ createdAt: -1 });

    // Fetch user expenses
    const expenses = await Expense.find({ userId }).sort({ date: -1, createdAt: -1 });

    // Real calculations from user live data
    let totalSpendingInPaise = 0;
    let personalShareInPaise = 0;
    const categoryTotals: Record<string, number> = {};

    for (const exp of expenses) {
      totalSpendingInPaise += exp.amountInPaise;
      if (exp.isSplit && exp.splitDetails) {
        personalShareInPaise += exp.splitDetails.personalExpenseInPaise;
      } else {
        personalShareInPaise += exp.amountInPaise;
      }

      const cat = exp.category || 'Other';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + exp.amountInPaise;
    }

    // Receivable and payable calculations from active debts
    let moneyOwedToUserInPaise = 0;
    let moneyUserOwesInPaise = 0;
    const debtorSet = new Set<string>();
    const creditorSet = new Set<string>();

    const debtList = debts.map((d) => {
      if (d.isReceivable) {
        moneyOwedToUserInPaise += d.amountInPaise;
        debtorSet.add(d.debtorName);
      } else {
        moneyUserOwesInPaise += d.amountInPaise;
        creditorSet.add(d.creditorName);
      }

      const initialPaise = d.initialAmountInPaise || d.amountInPaise + (d.totalPaidInPaise || 0);
      const totalPaidPaise = d.totalPaidInPaise || 0;
      const status = totalPaidPaise > 0 ? 'Partially Repaid' : 'Unsettled';

      return {
        id: String(d._id),
        debtorName: d.debtorName,
        creditorName: d.creditorName,
        isReceivable: d.isReceivable,
        amountInPaise: d.amountInPaise,
        amountInRupees: d.amountInPaise / 100,
        initialAmountInPaise: initialPaise,
        initialAmountInRupees: initialPaise / 100,
        totalPaidInPaise: totalPaidPaise,
        totalPaidInRupees: totalPaidPaise / 100,
        status,
        notes: d.notes || '',
        upiId: d.upiId || null,
        dueDate: d.dueDate ? d.dueDate.toISOString() : null,
        createdAt: d.createdAt ? d.createdAt.toISOString() : null,
        isSettled: false,
      };
    });

    // Category colors
    const categoryColorMap: Record<string, string> = {
      'Food & Dining': '#064E3B',
      'Food': '#064E3B',
      'Rent & Bills': '#10B981',
      'Bills & Utilities': '#10B981',
      'Bills': '#10B981',
      'Groceries': '#10B981',
      'Transport': '#6EE7B7',
      'Shopping': '#1E3A8A',
      'Entertainment': '#818CF8',
      'Health': '#F59E0B',
      'Education': '#8B5CF6',
      'Other': '#CBD5E1',
    };

    const categoryBreakdown = Object.entries(categoryTotals).map(([cat, totalPaise]) => {
      const pct = totalSpendingInPaise > 0 ? Math.round((totalPaise / totalSpendingInPaise) * 100) : 0;
      return {
        category: cat,
        totalInPaise: totalPaise,
        totalInRupees: totalPaise / 100,
        percentage: pct,
        color: categoryColorMap[cat] || '#CBD5E1',
      };
    });

    categoryBreakdown.sort((a, b) => b.totalInPaise - a.totalInPaise);

    // Compute monthly trend from actual expenses
    const now = new Date();
    const monthlyTrend = [];
    const monthlyTable = [];
    for (let i = 2; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthShort = d.toLocaleString('default', { month: 'short' }) + ' ' + d.getFullYear();
      const monthFull = d.toLocaleString('default', { month: 'long' }) + ' ' + d.getFullYear();
      const mExpenses = expenses.filter((e) => {
        const ed = new Date(e.date);
        return ed.getFullYear() === d.getFullYear() && ed.getMonth() === d.getMonth();
      });
      const mTotal = mExpenses.reduce((acc, curr) => acc + curr.amountInPaise, 0);
      const isCurrentMonth = i === 0;

      monthlyTrend.push({
        month: monthShort,
        label: (mTotal / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        amountInPaise: mTotal,
        amountInRupees: mTotal / 100,
      });

      monthlyTable.push({
        period: monthFull,
        spending: mTotal / 100,
        status: isCurrentMonth ? 'Active' : 'Closed',
      });
    }

    // Map recent transactions
    const recentTransactions = expenses.slice(0, 10).map((exp) => {
      let splitStatus = '• Personal';
      if (exp.isSplit && exp.splitDetails) {
        if (exp.splitDetails.payerType === 'YOU') {
          const otherParticipants = exp.splitDetails.participants.filter((p) => !p.isCurrentUser);
          if (otherParticipants.length === 1) {
            splitStatus = `Split with ${otherParticipants[0].name} (Your share ₹${(exp.splitDetails.personalExpenseInPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })})`;
          } else {
            splitStatus = `Split ${exp.splitDetails.participants.length} ways (Your share ₹${(exp.splitDetails.personalExpenseInPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })})`;
          }
        } else {
          splitStatus = `${exp.splitDetails.payerName} paid (You owe ₹${(exp.splitDetails.personalExpenseInPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })})`;
        }
      }

      const formattedDate = new Date(exp.date).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      return {
        id: String(exp._id),
        title: exp.title,
        merchant: exp.merchant || exp.title,
        category: exp.category,
        date: formattedDate,
        splitStatus,
        amountInRupees: exp.amountInPaise / 100,
        amountInPaise: exp.amountInPaise,
        isSplit: Boolean(exp.isSplit),
      };
    });

    res.status(200).json({
      success: true,
      data: {
        isSampleData: false,
        totalSpendingInPaise,
        totalSpendingInRupees: totalSpendingInPaise / 100,
        transactionCount: expenses.length,
        personalShareInPaise,
        personalShareInRupees: personalShareInPaise / 100,
        moneyOwedToUserInPaise,
        moneyOwedToUserInRupees: moneyOwedToUserInPaise / 100,
        peopleOwedToUserCount: debtorSet.size,
        moneyUserOwesInPaise,
        moneyUserOwesInRupees: moneyUserOwesInPaise / 100,
        peopleUserOwesCount: creditorSet.size,
        categoryBreakdown,
        debts: debtList,
        monthlyTrend,
        monthlyTable,
        recentTransactions,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const settleDebt = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to settle debt.', 401);
    }

    const debtId = String(req.params.id || '');
    if (!debtId) {
      throw new AppError('Debt ID is required.', 400);
    }

    const userId = req.user.id;
    const { debt, counterparty, repayment } = await runLedgerChange(userId, async () => {
      const debt = await Debt.findOne({ _id: debtId, userId, isSettled: false });
      if (!debt) {
        throw new AppError('Debt record not found or already settled.', 404);
      }

      const counterparty = debt.isReceivable ? debt.debtorName : debt.creditorName;
      const amountSettledInPaise = debt.amountInPaise;

      // Log the full repayment into the audit ledger
      const repayment = await Repayment.create({
        userId,
        debtId: debt._id,
        counterpartyName: counterparty,
        isReceivable: debt.isReceivable,
        amountInPaise: amountSettledInPaise,
        previousBalanceInPaise: amountSettledInPaise,
        newBalanceInPaise: 0,
        channel: 'UPI Transfer',
        memo: 'Settled in full',
        date: new Date(),
      });

      debt.totalPaidInPaise = (debt.totalPaidInPaise || 0) + amountSettledInPaise;
      debt.amountInPaise = 0;
      debt.isSettled = true;
      await debt.save();

      await netMutualDebts(userId, counterparty);

      return { debt, counterparty, repayment };
    });

    // Notify counterparty friend about settlement
    await notificationService.notifyRepaymentRecorded(repayment, req.user.id, counterparty);

    res.status(200).json({
      success: true,
      data: {
        message: 'Balance settled in full. Final standing: All settled up (₹0.00).',
        debtId: String(debt._id),
        isSettled: true,
        finalStanding: {
          direction: 'SETTLED',
          amountInPaise: 0,
          amountInRupees: 0,
          statusText: 'All settled up (₹0.00)',
          counterpartyName: counterparty,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const repayDebt = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to record repayment.', 401);
    }

    const debtId = String(req.params.id || '');
    const { amount, channel, memo, date } = req.body;

    if (!debtId) {
      throw new AppError('Debt ID is required.', 400);
    }

    const userId = req.user.id;
    const {
      debt,
      counterparty,
      repayment,
      repayPaise,
      previousBalanceInPaise,
      excessPaise,
      newBalanceInPaise,
    } = await runLedgerChange(userId, async () => {
      const debt = await Debt.findOne({ _id: debtId, userId, isSettled: false });
      if (!debt) {
        throw new AppError('Active debt record not found or already settled.', 404);
      }

      const repayPaise = parseRupeesToPaise(amount, 'Repayment amount');
      const previousBalanceInPaise = debt.amountInPaise;
      const excessPaise = repayPaise > previousBalanceInPaise ? repayPaise - previousBalanceInPaise : 0;
      const newBalanceInPaise = Math.max(0, previousBalanceInPaise - repayPaise);
      const counterparty = debt.isReceivable ? debt.debtorName : debt.creditorName;

      if (!debt.initialAmountInPaise || debt.initialAmountInPaise < previousBalanceInPaise) {
        debt.initialAmountInPaise = previousBalanceInPaise + (debt.totalPaidInPaise || 0);
      }

      if (excessPaise > 0) {
        // Overpayment: fully settle the original debt, then create or increase reverse debt
        debt.totalPaidInPaise = (debt.totalPaidInPaise || 0) + previousBalanceInPaise;
        debt.amountInPaise = 0;
        debt.isSettled = true;
        await debt.save();

        // The excess becomes a balance in the opposite direction
        await addToBalance(userId, counterparty, debt.isReceivable ? -excessPaise : excessPaise, {
          notes: 'Overpayment credit from settlement',
        });
      } else {
        debt.totalPaidInPaise = (debt.totalPaidInPaise || 0) + repayPaise;
        debt.amountInPaise = newBalanceInPaise;
        if (newBalanceInPaise === 0) {
          debt.isSettled = true;
        }
        await debt.save();
      }

      const repaymentDate = date ? new Date(date) : new Date();
      let resolvedMemo = memo && typeof memo === 'string' && memo.trim() ? memo.trim().slice(0, 500) : '';
      if (!resolvedMemo) {
        if (excessPaise > 0) {
          resolvedMemo = `Overpayment: Settled ₹${(previousBalanceInPaise / 100).toFixed(2)} with ₹${(excessPaise / 100).toFixed(2)} balance carried forward`;
        } else if (newBalanceInPaise === 0) {
          resolvedMemo = 'Settled in full';
        } else {
          resolvedMemo = 'Partial settlement';
        }
      }

      const repayment = await Repayment.create({
        userId,
        debtId: debt._id,
        counterpartyName: counterparty,
        isReceivable: debt.isReceivable,
        amountInPaise: repayPaise,
        previousBalanceInPaise,
        newBalanceInPaise: excessPaise > 0 ? 0 : newBalanceInPaise,
        channel: channel && typeof channel === 'string' && channel.trim() ? channel.trim() : 'UPI Transfer',
        memo: resolvedMemo,
        date: isNaN(repaymentDate.getTime()) ? new Date() : repaymentDate,
      });

      // Ensure bilateral netting is up to date
      await netMutualDebts(userId, counterparty);

      return {
        debt,
        counterparty,
        repayment,
        repayPaise,
        previousBalanceInPaise,
        excessPaise,
        newBalanceInPaise,
      };
    });

    // Notify counterparty friend about repayment
    await notificationService.notifyRepaymentRecorded(repayment, req.user.id, counterparty);

    let statusMessage = '';
    let finalDirection: 'OWED_TO_USER' | 'USER_OWES' | 'SETTLED' = 'SETTLED';
    let finalStatusText = '';
    let finalAmountInPaise = 0;

    if (excessPaise > 0) {
      finalAmountInPaise = excessPaise;
      if (debt.isReceivable) {
        finalDirection = 'USER_OWES';
        finalStatusText = `You now owe ${counterparty} ₹${(excessPaise / 100).toFixed(2)}`;
        statusMessage = `Recorded payment of ₹${(repayPaise / 100).toFixed(2)}. Previous due of ₹${(previousBalanceInPaise / 100).toFixed(2)} settled. Final standing: You owe ${counterparty} ₹${(excessPaise / 100).toFixed(2)}.`;
      } else {
        finalDirection = 'OWED_TO_USER';
        finalStatusText = `${counterparty} now owes you ₹${(excessPaise / 100).toFixed(2)}`;
        statusMessage = `Recorded payment of ₹${(repayPaise / 100).toFixed(2)}. Previous liability of ₹${(previousBalanceInPaise / 100).toFixed(2)} settled. Final standing: ${counterparty} owes you ₹${(excessPaise / 100).toFixed(2)}.`;
      }
    } else if (newBalanceInPaise === 0) {
      finalDirection = 'SETTLED';
      finalStatusText = 'All settled up (₹0.00)';
      statusMessage = 'Balance settled in full. Final standing: All settled up (₹0.00). Neither party owes anything.';
    } else {
      finalAmountInPaise = newBalanceInPaise;
      if (debt.isReceivable) {
        finalDirection = 'OWED_TO_USER';
        finalStatusText = `${counterparty} owes you ₹${(newBalanceInPaise / 100).toFixed(2)}`;
        statusMessage = `Partial payment of ₹${(repayPaise / 100).toFixed(2)} recorded. Final standing: ${counterparty} owes you ₹${(newBalanceInPaise / 100).toFixed(2)}.`;
      } else {
        finalDirection = 'USER_OWES';
        finalStatusText = `You owe ${counterparty} ₹${(newBalanceInPaise / 100).toFixed(2)}`;
        statusMessage = `Partial payment of ₹${(repayPaise / 100).toFixed(2)} recorded. Final standing: You owe ${counterparty} ₹${(newBalanceInPaise / 100).toFixed(2)}.`;
      }
    }

    res.status(200).json({
      success: true,
      data: {
        message: statusMessage,
        debt: {
          id: String(debt._id),
          debtorName: debt.debtorName,
          creditorName: debt.creditorName,
          isReceivable: debt.isReceivable,
          amountInPaise: debt.amountInPaise,
          amountInRupees: debt.amountInPaise / 100,
          initialAmountInRupees: (debt.initialAmountInPaise || debt.amountInPaise) / 100,
          totalPaidInRupees: (debt.totalPaidInPaise || 0) / 100,
          isSettled: debt.isSettled,
          status: debt.isSettled ? 'Settled' : (debt.totalPaidInPaise || 0) > 0 ? 'Partially Repaid' : 'Unsettled',
        },
        repayment: {
          id: String(repayment._id),
          debtId: String(debt._id),
          counterpartyName: repayment.counterpartyName,
          isReceivable: repayment.isReceivable,
          amountInPaise: repayment.amountInPaise,
          amountInRupees: repayment.amountInPaise / 100,
          previousBalanceInRupees: repayment.previousBalanceInPaise / 100,
          newBalanceInRupees: repayment.newBalanceInPaise / 100,
          channel: repayment.channel,
          memo: repayment.memo,
          date: repayment.date.toISOString(),
        },
        finalStanding: {
          direction: finalDirection,
          amountInPaise: finalAmountInPaise,
          amountInRupees: finalAmountInPaise / 100,
          statusText: finalStatusText,
          counterpartyName: counterparty,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getRepayments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to retrieve repayment audit log.', 401);
    }

    const repayments = await Repayment.find({ userId: req.user.id }).sort({ date: -1, createdAt: -1 });

    const formatted = repayments.map((r) => ({
      id: String(r._id),
      debtId: String(r.debtId),
      counterpartyName: r.counterpartyName,
      isReceivable: r.isReceivable,
      amountInPaise: r.amountInPaise,
      amountInRupees: r.amountInPaise / 100,
      previousBalanceInPaise: r.previousBalanceInPaise,
      previousBalanceInRupees: r.previousBalanceInPaise / 100,
      newBalanceInPaise: r.newBalanceInPaise,
      newBalanceInRupees: r.newBalanceInPaise / 100,
      channel: r.channel,
      memo: r.memo,
      date: r.date.toISOString(),
    }));

    res.status(200).json({
      success: true,
      data: {
        repayments: formatted,
        count: formatted.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteExpense = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to delete expense.', 401);
    }

    const expenseId = String(req.params.id || '');
    if (!expenseId) {
      throw new AppError('Expense ID is required.', 400);
    }

    // Check if it's an Expense
    const userId = req.user.id;
    const deletedExpense = await runLedgerChange(userId, async () => {
      const deletedExpense = await Expense.findOneAndDelete({ _id: expenseId, userId });
      if (!deletedExpense) return null;

      // Take this expense's shares back out of each person's balance
      await reconcileSplitChange(
        userId,
        deletedExpense.isSplit ? deletedExpense.splitDetails : null,
        null,
        { notes: `Share for ${deletedExpense.title}`, expenseId: null }
      );

      // Re-net debts after deletion
      await netMutualDebts(userId);

      return deletedExpense;
    });
    if (deletedExpense) {
      // Re-evaluate budget alert state silently after expense removal
      await evaluateAndDispatchBudgetAlerts(req.user.id, deletedExpense.date);

      // Notify previously eligible friend participants that shared expense was removed
      await notificationService.notifyExpenseDeleted(deletedExpense, req.user.id);

      res.status(200).json({
        success: true,
        data: {
          message: 'Expense and associated records removed from database successfully.',
          id: String(deletedExpense._id),
        },
      });
      return;
    }

    // If not found in Expense, check if it's a Repayment
    const deletedRepayment = await runLedgerChange(userId, async () => {
      const repayment = await Repayment.findOne({ _id: expenseId, userId });
      if (!repayment) return null;
      await undoRepayment(userId, repayment);
      await netMutualDebts(userId);
      return repayment;
    });
    if (deletedRepayment) {
      res.status(200).json({
        success: true,
        data: {
          message: 'Repayment record removed from database successfully.',
          id: String(deletedRepayment._id),
        },
      });
      return;
    }

    throw new AppError('Transaction record not found or unauthorized.', 404);
  } catch (error) {
    next(error);
  }
};

export const deleteDebt = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to delete debt.', 401);
    }

    const debtId = String(req.params.id || '');
    if (!debtId) {
      throw new AppError('Debt ID is required.', 400);
    }

    const userId = req.user.id;
    const deletedDebt = await runLedgerChange(userId, async () => {
      // Permanently delete debt from MongoDB
      const deletedDebt = await Debt.findOneAndDelete({ _id: debtId, userId });
      if (!deletedDebt) {
        throw new AppError('Debt record not found or unauthorized.', 404);
      }

      // Cascade delete any repayments linked to this deleted debt
      await Repayment.deleteMany({ debtId: deletedDebt._id });

      await netMutualDebts(userId);

      return deletedDebt;
    });

    res.status(200).json({
      success: true,
      data: {
        message: 'Debt and linked repayments removed from database successfully.',
        debtId: String(deletedDebt._id),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteRepayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to delete repayment.', 401);
    }

    const repaymentId = String(req.params.id || '');
    if (!repaymentId) {
      throw new AppError('Repayment ID is required.', 400);
    }

    const userId = req.user.id;
    const repayment = await runLedgerChange(userId, async () => {
      const repayment = await Repayment.findOne({ _id: repaymentId, userId });
      if (!repayment) {
        throw new AppError('Repayment record not found or unauthorized.', 404);
      }

      await undoRepayment(userId, repayment);
      await netMutualDebts(userId);

      return repayment;
    });

    res.status(200).json({
      success: true,
      data: {
        message: 'Repayment record deleted successfully.',
        id: String(repayment._id),
      },
    });
  } catch (error) {
    next(error);
  }
};



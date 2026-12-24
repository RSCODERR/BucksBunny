import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import {
  QuickAddItem,
  MAX_QUICK_ADD_ITEMS,
  IQuickAddItem,
} from '../models/QuickAddItem';
import {
  Expense,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  ExpenseCategory,
  PaymentMethod,
} from '../models/Expense';
import { AppError } from '../errors/AppError';
import { invalidateUserAiInsights } from '../services/ai.service';
import { invalidateUserBudgetCache } from '../services/budgetAi.service';
import { evaluateAndDispatchBudgetAlerts } from '../services/budgetAlert.service';

export const MAX_QUICK_ADD_AMOUNT_PAISE = 1_000_000_000; // ₹1,00,00,000 (₹1 Cr)

function formatQuickAddItem(doc: IQuickAddItem) {
  return {
    id: String(doc._id),
    label: doc.label,
    amountInPaise: doc.amountInPaise,
    amountInRupees: doc.amountInPaise / 100,
    category: doc.category,
    merchant: doc.merchant,
    item: doc.item,
    paymentMethod: doc.paymentMethod || 'UPI',
    usageCount: doc.usageCount || 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function assertValidObjectId(id: string | string[]): string {
  const raw = Array.isArray(id) ? id[0] : id;
  if (!raw || !mongoose.Types.ObjectId.isValid(raw)) {
    throw new AppError('Invalid Quick Add shortcut ID.', 400);
  }
  return raw;
}

function parseAmountInPaise(rawAmount: unknown, rawPaise?: unknown): number {
  if (rawPaise !== undefined) {
    if (typeof rawPaise !== 'number' || !Number.isInteger(rawPaise)) {
      throw new AppError('Amount in paise must be a whole integer.', 400);
    }
    if (rawPaise < 1 || rawPaise > MAX_QUICK_ADD_AMOUNT_PAISE) {
      throw new AppError('Amount must be between ₹0.01 and ₹1,00,00,000.', 400);
    }
    return rawPaise;
  }

  let numeric: number;
  if (typeof rawAmount === 'number') {
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      throw new AppError('Amount must be a positive number in INR.', 400);
    }
    const asString = String(rawAmount);
    if (asString.includes('.') && asString.split('.')[1].length > 2 && !asString.includes('e')) {
      throw new AppError('Amount can have at most 2 decimal places.', 400);
    }
    numeric = rawAmount;
  } else if (typeof rawAmount === 'string') {
    const cleaned = rawAmount.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
      throw new AppError('Enter a valid positive amount with up to 2 decimal places.', 400);
    }
    numeric = Number(cleaned);
  } else {
    throw new AppError('Amount must be a positive number in INR.', 400);
  }

  if (!Number.isFinite(numeric) || numeric <= 0) {
    throw new AppError('Amount must be a positive number in INR.', 400);
  }

  const paise = Math.round(numeric * 100);
  if (!Number.isInteger(paise) || paise < 1 || paise > MAX_QUICK_ADD_AMOUNT_PAISE) {
    throw new AppError('Amount must be between ₹0.01 and ₹1,00,00,000.', 400);
  }
  return paise;
}

function parsePaymentMethod(rawPaymentMethod: unknown, requiredDefault = false): PaymentMethod | undefined {
  if (rawPaymentMethod === undefined || rawPaymentMethod === null || rawPaymentMethod === '') {
    return requiredDefault ? 'UPI' : undefined;
  }
  if (typeof rawPaymentMethod !== 'string') {
    throw new AppError(`Invalid payment method. Allowed: ${PAYMENT_METHODS.join(', ')}.`, 400);
  }
  const trimmed = rawPaymentMethod.trim();
  if (!PAYMENT_METHODS.includes(trimmed as PaymentMethod)) {
    throw new AppError(`Invalid payment method. Allowed: ${PAYMENT_METHODS.join(', ')}.`, 400);
  }
  return trimmed as PaymentMethod;
}

/**
 * GET /api/v1/quick-adds
 * Returns the authenticated user's saved quick-add presets (up to 5).
 */
export const getQuickAddItems = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required.', 401);
    }

    const items = await QuickAddItem.find({ userId: req.user.id }).sort({ createdAt: 1 });

    res.status(200).json({
      success: true,
      data: {
        items: items.map(formatQuickAddItem),
        maxItems: MAX_QUICK_ADD_ITEMS,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/quick-adds
 * Creates a new quick-add preset (enforcing maximum 5 per user).
 */
export const createQuickAddItem = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required.', 401);
    }

    const userId = req.user.id;
    const existingCount = await QuickAddItem.countDocuments({ userId });
    if (existingCount >= MAX_QUICK_ADD_ITEMS) {
      throw new AppError(
        `You can save up to ${MAX_QUICK_ADD_ITEMS} Quick Add items maximum. Delete or edit an existing shortcut first.`,
        400
      );
    }

    const { label, amount, amountInPaise, category, merchant, item, paymentMethod } = req.body || {};

    if (!label || typeof label !== 'string' || !label.trim()) {
      throw new AppError('Item name is required.', 400);
    }
    const trimmedLabel = label.trim().slice(0, 60);

    const paise = parseAmountInPaise(amount, amountInPaise);

    const catStr = typeof category === 'string' ? category.trim() : '';
    if (!EXPENSE_CATEGORIES.includes(catStr as ExpenseCategory)) {
      throw new AppError(
        `Invalid category. Allowed categories: ${EXPENSE_CATEGORIES.join(', ')}.`,
        400
      );
    }

    const validPm = parsePaymentMethod(paymentMethod, true) as PaymentMethod;

    const trimmedMerchant =
      typeof merchant === 'string' && merchant.trim()
        ? merchant.trim().slice(0, 100)
        : trimmedLabel;
    const trimmedItem =
      typeof item === 'string' && item.trim()
        ? item.trim().slice(0, 100)
        : trimmedLabel;

    const created = await QuickAddItem.create({
      userId,
      label: trimmedLabel,
      amountInPaise: paise,
      category: catStr as ExpenseCategory,
      merchant: trimmedMerchant,
      item: trimmedItem,
      paymentMethod: validPm,
    });

    // Guard against concurrent POST requests overshooting MAX_QUICK_ADD_ITEMS
    const totalAfterInsert = await QuickAddItem.countDocuments({ userId });
    if (totalAfterInsert > MAX_QUICK_ADD_ITEMS) {
      await QuickAddItem.deleteOne({ _id: created._id, userId });
      throw new AppError(
        `You can save up to ${MAX_QUICK_ADD_ITEMS} Quick Add items maximum. Delete or edit an existing shortcut first.`,
        400
      );
    }

    res.status(201).json({
      success: true,
      data: {
        item: formatQuickAddItem(created),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/v1/quick-adds/:id
 * Updates an existing quick-add preset owned by the authenticated user.
 */
export const updateQuickAddItem = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required.', 401);
    }

    const id = assertValidObjectId(req.params.id);
    const existing = await QuickAddItem.findOne({
      _id: id,
      userId: req.user.id,
    });
    if (!existing) {
      throw new AppError('Quick Add shortcut not found.', 404);
    }

    const { label, amount, amountInPaise, category, merchant, item, paymentMethod } = req.body || {};

    if (label !== undefined) {
      if (typeof label !== 'string' || !label.trim()) {
        throw new AppError('Item name cannot be empty.', 400);
      }
      existing.label = label.trim().slice(0, 60);
    }

    if (amount !== undefined || amountInPaise !== undefined) {
      existing.amountInPaise = parseAmountInPaise(amount, amountInPaise);
    }

    if (category !== undefined) {
      const catStr = typeof category === 'string' ? category.trim() : '';
      if (!EXPENSE_CATEGORIES.includes(catStr as ExpenseCategory)) {
        throw new AppError('Invalid category.', 400);
      }
      existing.category = catStr as ExpenseCategory;
    }

    if (paymentMethod !== undefined) {
      const parsedPm = parsePaymentMethod(paymentMethod, false);
      if (parsedPm) {
        existing.paymentMethod = parsedPm;
      }
    }

    if (merchant !== undefined) {
      existing.merchant =
        typeof merchant === 'string' && merchant.trim()
          ? merchant.trim().slice(0, 100)
          : existing.label;
    }

    if (item !== undefined) {
      existing.item =
        typeof item === 'string' && item.trim()
          ? item.trim().slice(0, 100)
          : existing.label;
    }

    await existing.save();

    res.status(200).json({
      success: true,
      data: {
        item: formatQuickAddItem(existing),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/v1/quick-adds/:id
 * Deletes a quick-add preset owned by the authenticated user.
 */
export const deleteQuickAddItem = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required.', 401);
    }

    const id = assertValidObjectId(req.params.id);
    const deleted = await QuickAddItem.findOneAndDelete({
      _id: id,
      userId: req.user.id,
    });

    if (!deleted) {
      throw new AppError('Quick Add shortcut not found.', 404);
    }

    res.status(200).json({
      success: true,
      data: {
        id: String(deleted._id),
        message: 'Quick Add shortcut removed.',
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/quick-adds/:id/trigger
 * One-tap creation of an actual personal Expense from a saved Quick Add preset.
 */
export const triggerQuickAddItem = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required.', 401);
    }

    const userId = req.user.id;
    const id = assertValidObjectId(req.params.id);

    const preset = await QuickAddItem.findOneAndUpdate(
      { _id: id, userId },
      { $inc: { usageCount: 1 } },
      { new: true }
    );

    if (!preset) {
      throw new AppError('Quick Add shortcut not found.', 404);
    }

    const now = new Date();
    // The user's local time comes from the client, because the server may run in another timezone
    const clientTime = typeof req.body?.time === 'string' ? req.body.time.trim() : '';
    const formattedTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(clientTime) ? clientTime : null;

    let newExpense;
    try {
      newExpense = await Expense.create({
        userId,
        amountInPaise: preset.amountInPaise,
        title: preset.label,
        category: preset.category,
        date: now,
        time: formattedTime,
        paymentMethod: preset.paymentMethod || 'UPI',
        merchant: preset.merchant || preset.label,
        item: preset.item || preset.label,
        notes: 'Added via Quick Add',
        isSplit: false,
        splitDetails: null,
      });
    } catch (createErr) {
      // Roll back usageCount increment if expense creation fails
      await QuickAddItem.updateOne({ _id: id, userId }, { $inc: { usageCount: -1 } });
      throw createErr;
    }

    invalidateUserAiInsights(userId);
    invalidateUserBudgetCache(userId);

    try {
      await evaluateAndDispatchBudgetAlerts(userId, newExpense.date);
    } catch (alertErr) {
      console.error('[QuickAdd] Budget alert evaluation failed:', alertErr);
    }

    res.status(201).json({
      success: true,
      data: {
        message: `Logged "${preset.label}" (₹${(preset.amountInPaise / 100).toFixed(2)}) to your expenses.`,
        expense: {
          id: String(newExpense._id),
          title: newExpense.title,
          amountInPaise: newExpense.amountInPaise,
          amountInRupees: newExpense.amountInPaise / 100,
          category: newExpense.category,
          date: newExpense.date,
        },
        preset: formatQuickAddItem(preset),
      },
    });
  } catch (error) {
    next(error);
  }
};

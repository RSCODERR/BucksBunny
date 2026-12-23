import { Request, Response, NextFunction } from 'express';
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

function parseAmountInPaise(rawAmount: unknown, rawPaise?: unknown): number {
  if (typeof rawPaise === 'number' && Number.isInteger(rawPaise)) {
    if (rawPaise < 1 || rawPaise > 100000000000) {
      throw new AppError('Amount must be between ₹0.01 and ₹10,00,00,000.', 400);
    }
    return rawPaise;
  }

  const parsed = typeof rawAmount === 'number' ? rawAmount : parseFloat(String(rawAmount ?? ''));
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new AppError('Amount must be a positive number in INR.', 400);
  }
  const paise = Math.round(parsed * 100);
  if (!Number.isInteger(paise) || paise < 1 || paise > 100000000000) {
    throw new AppError('Amount must be at least ₹0.01.', 400);
  }
  return paise;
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

    const validPm: PaymentMethod =
      typeof paymentMethod === 'string' && PAYMENT_METHODS.includes(paymentMethod.trim() as PaymentMethod)
        ? (paymentMethod.trim() as PaymentMethod)
        : 'UPI';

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

    const existing = await QuickAddItem.findOne({
      _id: req.params.id,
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
      if (
        typeof paymentMethod === 'string' &&
        PAYMENT_METHODS.includes(paymentMethod.trim() as PaymentMethod)
      ) {
        existing.paymentMethod = paymentMethod.trim() as PaymentMethod;
      }
    }

    existing.merchant =
      typeof merchant === 'string' && merchant.trim()
        ? merchant.trim().slice(0, 100)
        : existing.label;
    existing.item =
      typeof item === 'string' && item.trim()
        ? item.trim().slice(0, 100)
        : existing.label;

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

    const deleted = await QuickAddItem.findOneAndDelete({
      _id: req.params.id,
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
    const preset = await QuickAddItem.findOne({
      _id: req.params.id,
      userId,
    });

    if (!preset) {
      throw new AppError('Quick Add shortcut not found.', 404);
    }

    const now = new Date();
    const formattedTime = now.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });

    const newExpense = await Expense.create({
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

    preset.usageCount = (preset.usageCount || 0) + 1;
    await preset.save();

    invalidateUserAiInsights(userId);
    invalidateUserBudgetCache(userId);
    await evaluateAndDispatchBudgetAlerts(userId, newExpense.date);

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

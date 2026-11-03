import { Request, Response, NextFunction } from 'express';
import { Budget } from '../models/Budget';
import { Expense } from '../models/Expense';
import { AppError } from '../errors/AppError';
import { invalidateUserAiInsights } from '../services/ai.service';

/**
 * GET /api/v1/budgets
 * Retrieves configured budget and calculates real consumption for the requested or current month.
 */
export const getBudget = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to access budget.', 401);
    }

    const userId = req.user.id;
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const monthKey = typeof req.query.monthKey === 'string' ? req.query.monthKey.trim() : currentMonthKey;

    // Look for exact month budget or fallback to "default" persistent budget
    let budgetRecord = await Budget.findOne({ userId, monthKey, category: null });
    if (!budgetRecord) {
      budgetRecord = await Budget.findOne({ userId, monthKey: 'default', category: null });
    }

    if (!budgetRecord) {
      res.status(200).json({
        success: true,
        data: {
          isConfigured: false,
          monthKey,
          budgetLimitInPaise: 0,
          budgetLimitInRupees: 0,
          spentInPaise: 0,
          spentInRupees: 0,
          remainingInPaise: 0,
          remainingInRupees: 0,
          percentageConsumed: 0,
          status: 'none',
        },
      });
      return;
    }

    // Calculate actual eligible spending share for this calendar month
    const [yearStr, monthStr] = monthKey === 'default' ? currentMonthKey.split('-') : monthKey.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10) - 1; // 0-indexed

    const start = new Date(year, month, 1, 0, 0, 0, 0);
    const end = new Date(year, month + 1, 0, 23, 59, 59, 999);

    const monthExpenses = await Expense.find({
      userId,
      date: { $gte: start, $lte: end },
    });

    let spentInPaise = 0;
    for (const exp of monthExpenses) {
      const personalPaise =
        exp.isSplit && exp.splitDetails && typeof exp.splitDetails.personalExpenseInPaise === 'number'
          ? exp.splitDetails.personalExpenseInPaise
          : exp.amountInPaise;
      spentInPaise += personalPaise;
    }

    const budgetLimitInPaise = budgetRecord.amountInPaise;
    const remainingInPaise = budgetLimitInPaise - spentInPaise;
    const percentageConsumed =
      budgetLimitInPaise > 0
        ? Math.round((spentInPaise / budgetLimitInPaise) * 1000) / 10
        : 0;

    let status: 'within' | 'warning' | 'exceeded' = 'within';
    if (spentInPaise > budgetLimitInPaise) {
      status = 'exceeded';
    } else if (percentageConsumed >= 80) {
      status = 'warning';
    }

    res.status(200).json({
      success: true,
      data: {
        isConfigured: true,
        id: String(budgetRecord._id),
        monthKey,
        budgetLimitInPaise,
        budgetLimitInRupees: budgetLimitInPaise / 100,
        spentInPaise,
        spentInRupees: spentInPaise / 100,
        remainingInPaise,
        remainingInRupees: remainingInPaise / 100,
        percentageConsumed,
        status,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/budgets
 * Configures or updates monthly budget limit in integer paise.
 */
export const upsertBudget = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to configure budget.', 401);
    }

    const userId = req.user.id;
    const { amountInRupees, amountInPaise, monthKey = 'default', category = null } = req.body;

    let targetPaise = 0;
    if (typeof amountInPaise === 'number' && Number.isInteger(amountInPaise)) {
      targetPaise = amountInPaise;
    } else if (typeof amountInRupees === 'number' && amountInRupees > 0) {
      targetPaise = Math.round(amountInRupees * 100);
    } else {
      throw new AppError('A valid positive budget amount is required.', 400);
    }

    if (targetPaise < 100) {
      throw new AppError('Minimum budget is ₹1.00 (100 paise).', 400);
    }

    const budget = await Budget.findOneAndUpdate(
      { userId, monthKey, category },
      { amountInPaise: targetPaise },
      { upsert: true, new: true, runValidators: true }
    );

    // Invalidate cached AI insights so new budget bounds are reflected immediately
    invalidateUserAiInsights(userId);

    res.status(200).json({
      success: true,
      data: {
        id: String(budget._id),
        monthKey: budget.monthKey,
        amountInPaise: budget.amountInPaise,
        amountInRupees: budget.amountInPaise / 100,
        category: budget.category,
      },
    });
  } catch (error) {
    next(error);
  }
};

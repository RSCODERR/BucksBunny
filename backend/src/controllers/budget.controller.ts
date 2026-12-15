import { Request, Response, NextFunction } from 'express';
import { Budget, IFixedExpenseItem, IBudgetGoal, IBudgetAllocationMeta } from '../models/Budget';
import { Expense, EXPENSE_CATEGORIES, ExpenseCategory } from '../models/Expense';
import { AppError } from '../errors/AppError';
import { invalidateUserAiInsights } from '../services/ai.service';
import {
  analyzeSpendingHistory,
  calculateActualSpendingFromExpenses,
  calculatePeriodTiming,
  evaluateConsumptionStatus,
  normalizeExpenseCategory,
  parseMonthPeriod,
  toMonthKey,
  validateAndNormalizeAllocations,
} from '../services/budget.service';
import {
  generateBudgetRecommendation,
  getBudgetAdviceForPlan,
  invalidateUserBudgetCache,
} from '../services/budgetAi.service';
import { evaluateAndDispatchBudgetAlerts } from '../services/budgetAlert.service';

function parseOverallPaise(body: Record<string, unknown>): number {
  const { amountInPaise, overallBudgetInPaise, amountInRupees, overallBudgetInRupees } = body;

  let targetPaise = 0;
  if (typeof overallBudgetInPaise === 'number' && Number.isInteger(overallBudgetInPaise)) {
    targetPaise = overallBudgetInPaise;
  } else if (typeof amountInPaise === 'number' && Number.isInteger(amountInPaise)) {
    targetPaise = amountInPaise;
  } else if (typeof overallBudgetInRupees === 'number' && Number.isFinite(overallBudgetInRupees) && overallBudgetInRupees > 0) {
    targetPaise = Math.round(overallBudgetInRupees * 100);
  } else if (typeof amountInRupees === 'number' && Number.isFinite(amountInRupees) && amountInRupees > 0) {
    targetPaise = Math.round(amountInRupees * 100);
  } else {
    throw new AppError('A valid positive overall monthly budget amount is required.', 400);
  }

  if (targetPaise < 100) {
    throw new AppError('Minimum monthly budget is ₹1.00 (100 paise).', 400);
  }
  if (targetPaise > 100000000000) {
    throw new AppError('Budget amount exceeds the maximum supported limit.', 400);
  }

  return targetPaise;
}

function sanitizeFixedExpenses(raw: unknown): IFixedExpenseItem[] {
  if (!Array.isArray(raw)) return [];

  const sanitized: IFixedExpenseItem[] = [];
  for (let i = 0; i < Math.min(raw.length, 25); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;

    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 100) : '';
    if (!label) {
      throw new AppError('Each fixed expense must include a label.', 400);
    }

    let amountInPaise = 0;
    if (typeof obj.amountInPaise === 'number' && Number.isInteger(obj.amountInPaise)) {
      amountInPaise = obj.amountInPaise;
    } else if (typeof obj.amountInRupees === 'number' && Number.isFinite(obj.amountInRupees)) {
      amountInPaise = Math.round(obj.amountInRupees * 100);
    }

    if (amountInPaise <= 0) {
      throw new AppError(`Fixed expense "${label}" must have a positive amount.`, 400);
    }

    const category = normalizeExpenseCategory(
      typeof obj.category === 'string' ? obj.category : 'Bills & Utilities'
    );

    sanitized.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 40) : `fx_${i + 1}`,
      label,
      amountInPaise,
      category,
      isFromDetectedRecurring: Boolean(obj.isFromDetectedRecurring),
    });
  }

  return sanitized;
}

function sanitizeGoal(raw: unknown): IBudgetGoal | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const type = typeof obj.type === 'string' && obj.type.trim() ? obj.type.trim().slice(0, 80) : null;
  const notes = typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim().slice(0, 400) : null;

  let targetSavingsInPaise: number | null = null;
  if (typeof obj.targetSavingsInPaise === 'number' && Number.isInteger(obj.targetSavingsInPaise)) {
    if (obj.targetSavingsInPaise < 0) {
      throw new AppError('Target savings cannot be negative.', 400);
    }
    targetSavingsInPaise = obj.targetSavingsInPaise;
  } else if (typeof obj.targetSavingsInRupees === 'number' && Number.isFinite(obj.targetSavingsInRupees)) {
    if (obj.targetSavingsInRupees < 0) {
      throw new AppError('Target savings cannot be negative.', 400);
    }
    targetSavingsInPaise = Math.round(obj.targetSavingsInRupees * 100);
  }

  if (!type && targetSavingsInPaise === null && !notes) {
    return null;
  }

  return {
    type,
    targetSavingsInPaise,
    notes,
  };
}

/**
 * Builds the full deterministic budget workspace payload for a user and monthKey.
 */
async function buildBudgetWorkspacePayload(
  userId: string,
  rawMonthKey?: string,
  allowLegacyDefaultFallback = false
) {
  let period;
  try {
    period = parseMonthPeriod(rawMonthKey);
  } catch (err) {
    throw new AppError((err as Error).message, 400);
  }

  const periodTiming = calculatePeriodTiming(period);

  // Look up explicit budget for the requested YYYY-MM period
  let budgetRecord = await Budget.findOne({
    userId,
    monthKey: period.monthKey,
    category: null,
  });

  // Legacy Insights compatibility only when monthKey was omitted or 'default'
  if (!budgetRecord && allowLegacyDefaultFallback) {
    budgetRecord = await Budget.findOne({
      userId,
      monthKey: 'default',
      category: null,
    });
  }

  // Fetch all user expenses up to end of target period for deterministic actuals & history
  const expensesUpToEnd = await Expense.find({
    userId,
    date: { $lte: period.end },
  }).sort({ date: -1, createdAt: -1 });

  const monthExpenses = expensesUpToEnd.filter((exp) => {
    const t = new Date(exp.date).getTime();
    return t >= period.start.getTime() && t <= period.end.getTime();
  });

  const actualSpending = calculateActualSpendingFromExpenses(period.monthKey, monthExpenses);
  const history = analyzeSpendingHistory(period.monthKey, expensesUpToEnd);

  const historySummary = {
    monthsAnalyzedCount: history.monthsAnalyzedCount,
    analyzedMonthKeys: history.analyzedMonthKeys,
    totalExpenseCount: history.totalExpenseCount,
    averageMonthlyTotalInPaise: history.averageMonthlyTotalPaise,
    averageMonthlyTotalRupees: history.averageMonthlyTotalRupees,
    confidence: history.confidence,
    hasSufficientHistory: history.hasSufficientHistory,
    categories: EXPENSE_CATEGORIES.map((cat) => history.categories[cat]),
  };

  if (!budgetRecord) {
    return {
      isConfigured: false,
      monthKey: period.monthKey,
      budgetLimitInPaise: 0,
      budgetLimitInRupees: 0,
      spentInPaise: actualSpending.totalSpentInPaise,
      spentInRupees: actualSpending.totalSpentInRupees,
      remainingInPaise: 0,
      remainingInRupees: 0,
      percentageConsumed: 0,
      status: 'none' as const,
      period: {
        monthKey: period.monthKey,
        year: period.year,
        month: period.month,
        label: period.label,
      },
      periodTiming,
      budget: null,
      actualSpending,
      historySummary,
      detectedRecurring: history.detectedRecurring,
    };
  }

  const budgetLimitInPaise = budgetRecord.amountInPaise;
  const overallEval = evaluateConsumptionStatus(budgetLimitInPaise, actualSpending.totalSpentInPaise);

  const allocMap = new Map(
    (budgetRecord.allocations || []).map((a) => [a.category, a])
  );
  const hasCategoryAllocations = allocMap.size > 0;

  const categoryBreakdown = EXPENSE_CATEGORIES.map((cat) => {
    const savedAlloc = allocMap.get(cat);
    const allocatedInPaise = savedAlloc ? savedAlloc.allocatedInPaise : 0;
    const spentSummary = actualSpending.byCategory[cat];
    const catEval = evaluateConsumptionStatus(allocatedInPaise, spentSummary.spentInPaise);
    const histMetric = history.categories[cat];

    return {
      category: cat,
      allocatedInPaise,
      allocatedInRupees: allocatedInPaise / 100,
      spentInPaise: spentSummary.spentInPaise,
      spentInRupees: spentSummary.spentInRupees,
      remainingInPaise: catEval.remainingInPaise,
      remainingInRupees: catEval.remainingInRupees,
      percentageConsumed: catEval.percentageConsumed,
      status: catEval.status,
      transactionCount: spentSummary.transactionCount,
      source: savedAlloc?.source || 'manual',
      rationale: savedAlloc?.rationale || null,
      historicalAverageInRupees: histMetric.averageMonthlyRupees,
      lastMonthInRupees: histMetric.lastMonthRupees,
      trendDirection: histMetric.trendDirection,
      trendPercentage: histMetric.trendPercentage,
    };
  });

  const fixedExpensesFormatted = (budgetRecord.fixedExpenses || []).map((fx) => ({
    id: fx.id,
    label: fx.label,
    amountInPaise: fx.amountInPaise,
    amountInRupees: fx.amountInPaise / 100,
    category: fx.category,
    isFromDetectedRecurring: Boolean(fx.isFromDetectedRecurring),
  }));

  const goalFormatted = budgetRecord.goal
    ? {
        type: budgetRecord.goal.type || null,
        targetSavingsInPaise: budgetRecord.goal.targetSavingsInPaise ?? null,
        targetSavingsInRupees:
          typeof budgetRecord.goal.targetSavingsInPaise === 'number'
            ? budgetRecord.goal.targetSavingsInPaise / 100
            : null,
        notes: budgetRecord.goal.notes || null,
      }
    : null;

  return {
    isConfigured: true,
    id: String(budgetRecord._id),
    monthKey: period.monthKey,
    budgetLimitInPaise,
    budgetLimitInRupees: budgetLimitInPaise / 100,
    spentInPaise: actualSpending.totalSpentInPaise,
    spentInRupees: actualSpending.totalSpentInRupees,
    remainingInPaise: overallEval.remainingInPaise,
    remainingInRupees: overallEval.remainingInRupees,
    percentageConsumed: overallEval.percentageConsumed,
    status: overallEval.status,
    period: {
      monthKey: period.monthKey,
      year: period.year,
      month: period.month,
      label: period.label,
    },
    periodTiming,
    budget: {
      id: String(budgetRecord._id),
      monthKey: budgetRecord.monthKey,
      month: budgetRecord.month || period.month,
      year: budgetRecord.year || period.year,
      overallLimitInPaise: budgetLimitInPaise,
      overallLimitInRupees: budgetLimitInPaise / 100,
      hasCategoryAllocations,
      categoryBreakdown,
      fixedExpenses: fixedExpensesFormatted,
      goal: goalFormatted,
      allocationMeta: budgetRecord.allocationMeta || null,
      version: budgetRecord.version || 1,
      createdAt: budgetRecord.createdAt,
      updatedAt: budgetRecord.updatedAt,
    },
    actualSpending,
    historySummary,
    detectedRecurring: history.detectedRecurring,
  };
}

/**
 * GET /api/v1/budgets
 * Retrieves configured budget, category allocations, deterministic actual spending,
 * historical context, and period timing for the requested or current month.
 */
export const getBudget = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to access budget.', 401);
    }

    const hasExplicitMonth =
      typeof req.query.monthKey === 'string' &&
      req.query.monthKey.trim().length > 0 &&
      req.query.monthKey.trim() !== 'default';

    const rawMonthKey = hasExplicitMonth ? String(req.query.monthKey).trim() : undefined;

    const payload = await buildBudgetWorkspacePayload(
      req.user.id,
      rawMonthKey,
      !hasExplicitMonth // Only fallback to 'default' for legacy callers omitting monthKey
    );

    res.status(200).json({
      success: true,
      data: payload,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/budgets/recommend
 * Analyzes spending history + user inputs and proposes validated category allocations.
 * Never saves automatically to the database.
 */
export const recommendBudgetAllocations = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to generate recommendations.', 401);
    }

    const overallBudgetInPaise = parseOverallPaise(req.body || {});
    let period;
    try {
      period = parseMonthPeriod(req.body?.monthKey);
    } catch (err) {
      throw new AppError((err as Error).message, 400);
    }

    const fixedExpenses = sanitizeFixedExpenses(req.body?.fixedExpenses);
    const goal = sanitizeGoal(req.body?.goal);
    const forceRegenerate = Boolean(req.body?.forceRegenerate);

    const expensesUpToEnd = await Expense.find({
      userId: req.user.id,
      date: { $lte: period.end },
    }).sort({ date: -1 });

    const history = analyzeSpendingHistory(period.monthKey, expensesUpToEnd);

    const recommendation = await generateBudgetRecommendation({
      userId: req.user.id,
      monthKey: period.monthKey,
      overallBudgetInPaise,
      history,
      fixedExpenses,
      goal,
      forceRegenerate,
    });

    res.status(200).json({
      success: true,
      data: {
        ...recommendation,
        isApproved: false,
        detectedRecurring: history.detectedRecurring,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/budgets or PUT /api/v1/budgets
 * Saves or updates a user-confirmed monthly budget plan.
 * Requires allocations to sum exactly to overall limit when allocations are provided.
 */
export const upsertBudget = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to configure budget.', 401);
    }

    const userId = req.user.id;
    const body = req.body || {};
    const targetPaise = parseOverallPaise(body);
    const rawMonthKey = typeof body.monthKey === 'string' ? body.monthKey.trim() : '';

    // Legacy quick scalar update support (used by Insights quick budget modal)
    const hasAllocationsPayload = Array.isArray(body.allocations);

    if (!hasAllocationsPayload && (rawMonthKey === 'default' || !rawMonthKey)) {
      const monthKey = rawMonthKey || 'default';
      const budget = await Budget.findOneAndUpdate(
        { userId, monthKey, category: null },
        { amountInPaise: targetPaise },
        { upsert: true, new: true, runValidators: true }
      );

      invalidateUserAiInsights(userId);
      invalidateUserBudgetCache(userId);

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
      return;
    }

    let period;
    try {
      period = parseMonthPeriod(rawMonthKey);
    } catch (err) {
      throw new AppError((err as Error).message, 400);
    }

    if (!hasAllocationsPayload) {
      throw new AppError(
        'Category allocations are required when saving a monthly budget plan.',
        400
      );
    }

    const validation = validateAndNormalizeAllocations(targetPaise, body.allocations);
    if (!validation.valid) {
      throw new AppError(validation.error, 400);
    }

    const fixedExpenses = sanitizeFixedExpenses(body.fixedExpenses);
    const goal = sanitizeGoal(body.goal);

    const rawMeta = body.allocationMeta && typeof body.allocationMeta === 'object'
      ? (body.allocationMeta as Record<string, unknown>)
      : {};

    const validModes = ['ai', 'manual', 'starter', 'hybrid'] as const;
    const mode = validModes.includes(String(rawMeta.mode) as any)
      ? (String(rawMeta.mode) as IBudgetAllocationMeta['mode'])
      : 'manual';

    const allocationMeta: IBudgetAllocationMeta = {
      mode,
      isAiRecommended: Boolean(rawMeta.isAiRecommended),
      hasManualEdits: Boolean(rawMeta.hasManualEdits),
      summary:
        typeof rawMeta.summary === 'string'
          ? rawMeta.summary.replace(/—/g, ', ').trim().slice(0, 600)
          : null,
      adviceNotes: Array.isArray(rawMeta.adviceNotes)
        ? rawMeta.adviceNotes
            .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
            .slice(0, 6)
            .map((n) => n.replace(/—/g, ', ').trim().slice(0, 260))
        : [],
      promptVersion: typeof rawMeta.promptVersion === 'string' ? rawMeta.promptVersion.slice(0, 20) : null,
      generatedAt: rawMeta.generatedAt ? new Date(String(rawMeta.generatedAt)) : new Date(),
    };

    const existing = await Budget.findOne({
      userId,
      monthKey: period.monthKey,
      category: null,
    });

    const nextVersion = existing ? (existing.version || 1) + 1 : 1;

    await Budget.findOneAndUpdate(
      { userId, monthKey: period.monthKey, category: null },
      {
        $set: {
          month: period.month,
          year: period.year,
          amountInPaise: targetPaise,
          allocations: validation.allocations,
          fixedExpenses,
          goal,
          allocationMeta,
          status: 'active',
          version: nextVersion,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    invalidateUserAiInsights(userId);
    invalidateUserBudgetCache(userId);

    // Evaluate current spending against newly saved thresholds
    await evaluateAndDispatchBudgetAlerts(userId, period.monthKey);

    const workspace = await buildBudgetWorkspacePayload(userId, period.monthKey, false);

    res.status(200).json({
      success: true,
      data: workspace,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/budgets/advice?monthKey=YYYY-MM
 * Returns grounded "Bunny's Budget Advice" for an active saved monthly budget.
 */
export const getBudgetAdvice = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to retrieve budget advice.', 401);
    }

    const userId = req.user.id;
    let period;
    try {
      period = parseMonthPeriod(
        typeof req.query.monthKey === 'string' ? req.query.monthKey : undefined
      );
    } catch (err) {
      throw new AppError((err as Error).message, 400);
    }

    const budgetRecord = await Budget.findOne({
      userId,
      monthKey: period.monthKey,
      category: null,
    });

    if (!budgetRecord || !budgetRecord.allocations || budgetRecord.allocations.length === 0) {
      res.status(200).json({
        success: true,
        data: { advice: null },
      });
      return;
    }

    const expensesUpToEnd = await Expense.find({
      userId,
      date: { $lte: period.end },
    }).sort({ date: -1 });

    const monthExpenses = expensesUpToEnd.filter((exp) => {
      const t = new Date(exp.date).getTime();
      return t >= period.start.getTime() && t <= period.end.getTime();
    });

    const actual = calculateActualSpendingFromExpenses(period.monthKey, monthExpenses);
    const history = analyzeSpendingHistory(period.monthKey, expensesUpToEnd);

    const advice = await getBudgetAdviceForPlan({
      userId,
      monthKey: period.monthKey,
      overallBudgetInPaise: budgetRecord.amountInPaise,
      allocations: budgetRecord.allocations,
      actual,
      history,
      fixedExpenses: budgetRecord.fixedExpenses || [],
      goal: budgetRecord.goal,
    });

    res.status(200).json({
      success: true,
      data: { advice },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/budgets/history
 * Returns historical monthly budgets with actual vs allocated performance and repeat overspend insights.
 */
export const getBudgetHistory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to access budget history.', 401);
    }

    const userId = req.user.id;
    const savedBudgets = await Budget.find({
      userId,
      category: null,
      monthKey: { $ne: 'default' },
    }).sort({ monthKey: -1 });

    if (savedBudgets.length === 0) {
      res.status(200).json({
        success: true,
        data: {
          history: [],
          mostExceededCategories: [],
        },
      });
      return;
    }

    // Parse all valid YYYY-MM periods
    const validBudgets = savedBudgets
      .map((b) => {
        try {
          const period = parseMonthPeriod(b.monthKey);
          return { doc: b, period };
        } catch {
          return null;
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (validBudgets.length === 0) {
      res.status(200).json({
        success: true,
        data: { history: [], mostExceededCategories: [] },
      });
      return;
    }

    const minStart = new Date(
      Math.min(...validBudgets.map((x) => x.period.start.getTime()))
    );
    const maxEnd = new Date(
      Math.max(...validBudgets.map((x) => x.period.end.getTime()))
    );

    const allExpenses = await Expense.find({
      userId,
      date: { $gte: minStart, $lte: maxEnd },
    });

    const expensesByMonth = new Map<string, typeof allExpenses>();
    for (const exp of allExpenses) {
      const mk = toMonthKey(new Date(exp.date));
      if (!expensesByMonth.has(mk)) expensesByMonth.set(mk, []);
      expensesByMonth.get(mk)!.push(exp);
    }

    const categoryExceedCounts: Record<string, { exceededCount: number; monthsTracked: number }> = {};

    const historyItems = validBudgets.map(({ doc, period }) => {
      const mExpenses = expensesByMonth.get(period.monthKey) || [];
      const actual = calculateActualSpendingFromExpenses(period.monthKey, mExpenses);
      const overallEval = evaluateConsumptionStatus(doc.amountInPaise, actual.totalSpentInPaise);

      const allocMap = new Map((doc.allocations || []).map((a) => [a.category, a]));
      let exceededCategoriesCount = 0;

      const categories = EXPENSE_CATEGORIES.map((cat) => {
        const allocatedInPaise = allocMap.get(cat)?.allocatedInPaise || 0;
        const spentInPaise = actual.byCategory[cat].spentInPaise;
        const catEval = evaluateConsumptionStatus(allocatedInPaise, spentInPaise);

        if (allocatedInPaise > 0) {
          if (!categoryExceedCounts[cat]) {
            categoryExceedCounts[cat] = { exceededCount: 0, monthsTracked: 0 };
          }
          categoryExceedCounts[cat].monthsTracked += 1;
          if (catEval.status === 'exceeded') {
            categoryExceedCounts[cat].exceededCount += 1;
            exceededCategoriesCount += 1;
          }
        }

        return {
          category: cat as ExpenseCategory,
          allocatedInPaise,
          allocatedInRupees: allocatedInPaise / 100,
          spentInPaise,
          spentInRupees: spentInPaise / 100,
          remainingInPaise: catEval.remainingInPaise,
          remainingInRupees: catEval.remainingInRupees,
          percentageConsumed: catEval.percentageConsumed,
          status: catEval.status,
        };
      });

      return {
        id: String(doc._id),
        monthKey: period.monthKey,
        label: period.label,
        budgetLimitInPaise: doc.amountInPaise,
        budgetLimitInRupees: doc.amountInPaise / 100,
        spentInPaise: actual.totalSpentInPaise,
        spentInRupees: actual.totalSpentInRupees,
        remainingInPaise: overallEval.remainingInPaise,
        remainingInRupees: overallEval.remainingInRupees,
        percentageConsumed: overallEval.percentageConsumed,
        status: overallEval.status,
        exceededCategoriesCount,
        allocationMode: doc.allocationMeta?.mode || 'manual',
        categories,
        updatedAt: doc.updatedAt,
      };
    });

    const mostExceededCategories = Object.entries(categoryExceedCounts)
      .filter(([, stats]) => stats.exceededCount > 0)
      .map(([category, stats]) => ({
        category,
        exceededCount: stats.exceededCount,
        monthsTracked: stats.monthsTracked,
      }))
      .sort((a, b) => b.exceededCount - a.exceededCount)
      .slice(0, 4);

    res.status(200).json({
      success: true,
      data: {
        history: historyItems,
        mostExceededCategories,
      },
    });
  } catch (error) {
    next(error);
  }
};

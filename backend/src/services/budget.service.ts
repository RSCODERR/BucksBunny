import {
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  IExpense,
} from '../models/Expense';
import {
  AllocationSource,
  BudgetAlertLevel,
  ICategoryAllocation,
  IFixedExpenseItem,
  IBudgetGoal,
} from '../models/Budget';

export const BUDGET_WARNING_THRESHOLD_PCT = 80;
export const BUDGET_EXCEEDED_THRESHOLD_PCT = 100;

export interface ParsedMonthPeriod {
  monthKey: string; // YYYY-MM
  year: number;
  month: number; // 1..12
  label: string;
  start: Date;
  end: Date;
}

export interface PeriodTiming {
  isCurrentMonth: boolean;
  isPastMonth: boolean;
  isFutureMonth: boolean;
  daysElapsed: number;
  totalDaysInMonth: number;
  daysRemaining: number;
  todayIsoDate: string;
}

export interface CategorySpendSummary {
  category: ExpenseCategory;
  spentInPaise: number;
  spentInRupees: number;
  transactionCount: number;
}

export interface MonthlyActualSpending {
  monthKey: string;
  totalSpentInPaise: number;
  totalSpentInRupees: number;
  transactionCount: number;
  byCategory: Record<ExpenseCategory, CategorySpendSummary>;
}

export interface CategoryHistoryMetric {
  category: ExpenseCategory;
  totalHistoricalPaise: number;
  averageMonthlyPaise: number;
  averageMonthlyRupees: number;
  lastMonthPaise: number;
  lastMonthRupees: number;
  previousMonthPaise: number;
  trendDirection: 'up' | 'down' | 'stable';
  trendPercentage: number | null;
  transactionCount: number;
}

export interface DetectedRecurringCandidate {
  id: string;
  label: string;
  category: ExpenseCategory;
  estimatedAmountInPaise: number;
  estimatedAmountInRupees: number;
  occurrenceMonthsCount: number;
  lastSeenDate: string;
}

export type HistoryConfidence = 'none' | 'low' | 'moderate' | 'high';

export interface SpendingHistoryAnalysis {
  targetMonthKey: string;
  monthsAnalyzedCount: number;
  analyzedMonthKeys: string[];
  totalExpenseCount: number;
  averageMonthlyTotalPaise: number;
  averageMonthlyTotalRupees: number;
  confidence: HistoryConfidence;
  hasSufficientHistory: boolean;
  categories: Record<ExpenseCategory, CategoryHistoryMetric>;
  detectedRecurring: DetectedRecurringCandidate[];
}

export interface DeterministicAllocationItem {
  category: ExpenseCategory;
  allocatedInPaise: number;
  allocatedInRupees: number;
  historicalAverageInPaise: number;
  historicalAverageInRupees: number;
  source: AllocationSource;
  action: 'increase' | 'reduce' | 'maintain' | 'starter';
  rationale: string;
}

export interface ValidatedAllocationInput {
  category: ExpenseCategory;
  allocatedInPaise: number;
  source?: AllocationSource;
  rationale?: string | null;
}

const STARTER_WEIGHTS: Record<ExpenseCategory, number> = {
  'Food & Dining': 28,
  'Bills & Utilities': 22,
  'Transport': 14,
  'Shopping': 12,
  'Health': 7,
  'Entertainment': 7,
  'Education': 5,
  'Other': 5,
};

/**
 * Formats a Date into YYYY-MM using its local year and month.
 */
export function toMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Parses and validates YYYY-MM monthKey strings. Falls back to current local month if omitted.
 */
export function parseMonthPeriod(rawMonthKey?: string | null, referenceDate: Date = new Date()): ParsedMonthPeriod {
  const key =
    typeof rawMonthKey === 'string' && rawMonthKey.trim() && rawMonthKey.trim() !== 'default'
      ? rawMonthKey.trim()
      : toMonthKey(referenceDate);

  const match = key.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) {
    throw new Error(`Invalid monthKey "${key}". Expected YYYY-MM format.`);
  }

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 0, 23, 59, 59, 999);
  const label = start.toLocaleString('en-US', { month: 'long', year: 'numeric' });

  return {
    monthKey: `${year}-${String(month).padStart(2, '0')}`,
    year,
    month,
    label,
    start,
    end,
  };
}

/**
 * Calculates local calendar timing details (days elapsed and days remaining) for a budget period.
 */
export function calculatePeriodTiming(
  period: ParsedMonthPeriod,
  now: Date = new Date()
): PeriodTiming {
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const totalDaysInMonth = new Date(period.year, period.month, 0).getDate();

  const isCurrentMonth = period.year === currentYear && period.month === currentMonth;
  const isPastMonth =
    period.year < currentYear || (period.year === currentYear && period.month < currentMonth);
  const isFutureMonth =
    period.year > currentYear || (period.year === currentYear && period.month > currentMonth);

  let daysElapsed = 0;
  let daysRemaining = 0;

  if (isCurrentMonth) {
    daysElapsed = now.getDate();
    daysRemaining = Math.max(0, totalDaysInMonth - now.getDate());
  } else if (isPastMonth) {
    daysElapsed = totalDaysInMonth;
    daysRemaining = 0;
  } else {
    daysElapsed = 0;
    daysRemaining = totalDaysInMonth;
  }

  const todayIsoDate = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  return {
    isCurrentMonth,
    isPastMonth,
    isFutureMonth,
    daysElapsed,
    totalDaysInMonth,
    daysRemaining,
    todayIsoDate,
  };
}

/**
 * Normalizes any category value into one of BucksBunny's approved EXPENSE_CATEGORIES.
 * Uncategorized or unknown labels map safely to 'Other'.
 */
export function normalizeExpenseCategory(category?: string | null): ExpenseCategory {
  if (typeof category === 'string') {
    const trimmed = category.trim();
    if ((EXPENSE_CATEGORIES as readonly string[]).includes(trimmed)) {
      return trimmed as ExpenseCategory;
    }
    const lower = trimmed.toLowerCase();
    const matched = EXPENSE_CATEGORIES.find((cat) => cat.toLowerCase() === lower);
    if (matched) return matched;
  }
  return 'Other';
}

/**
 * Extracts the authenticated user's true personal expense share in integer paise.
 * Split expenses contribute only the user's allocated share, never the full upfront bill.
 */
export function getUserPersonalExpenseShareInPaise(
  expense: Pick<IExpense, 'amountInPaise' | 'isSplit' | 'splitDetails'>
): number {
  if (
    expense.isSplit &&
    expense.splitDetails &&
    typeof expense.splitDetails.personalExpenseInPaise === 'number'
  ) {
    return Math.max(0, Math.round(expense.splitDetails.personalExpenseInPaise));
  }
  return Math.max(0, Math.round(expense.amountInPaise));
}

/**
 * Computes deterministic actual spending by category and total for a list of expense documents.
 * Debts and repayments are never included here.
 */
export function calculateActualSpendingFromExpenses(
  monthKey: string,
  expenses: Array<Pick<IExpense, 'amountInPaise' | 'category' | 'isSplit' | 'splitDetails'>>
): MonthlyActualSpending {
  const byCategory = {} as Record<ExpenseCategory, CategorySpendSummary>;

  for (const cat of EXPENSE_CATEGORIES) {
    byCategory[cat] = {
      category: cat,
      spentInPaise: 0,
      spentInRupees: 0,
      transactionCount: 0,
    };
  }

  let totalSpentInPaise = 0;

  for (const exp of expenses) {
    const personalPaise = getUserPersonalExpenseShareInPaise(exp);
    const cat = normalizeExpenseCategory(exp.category);

    byCategory[cat].spentInPaise += personalPaise;
    byCategory[cat].transactionCount += 1;
    totalSpentInPaise += personalPaise;
  }

  for (const cat of EXPENSE_CATEGORIES) {
    byCategory[cat].spentInRupees = byCategory[cat].spentInPaise / 100;
  }

  return {
    monthKey,
    totalSpentInPaise,
    totalSpentInRupees: totalSpentInPaise / 100,
    transactionCount: expenses.length,
    byCategory,
  };
}

/**
 * Determines consumption percentage (rounded to 2 decimal places) and budget alert status.
 */
export function evaluateConsumptionStatus(
  allocatedInPaise: number,
  spentInPaise: number
): {
  remainingInPaise: number;
  remainingInRupees: number;
  percentageConsumed: number;
  status: 'within' | 'warning' | 'exceeded';
  alertLevel: BudgetAlertLevel;
} {
  const remainingInPaise = allocatedInPaise - spentInPaise;

  if (allocatedInPaise <= 0) {
    const exceeded = spentInPaise > 0;
    return {
      remainingInPaise,
      remainingInRupees: remainingInPaise / 100,
      percentageConsumed: exceeded ? 100 : 0,
      status: exceeded ? 'exceeded' : 'within',
      alertLevel: exceeded ? 'exceeded' : 'none',
    };
  }

  const percentageConsumed = Math.round((spentInPaise / allocatedInPaise) * 10000) / 100;

  if (spentInPaise > allocatedInPaise) {
    return {
      remainingInPaise,
      remainingInRupees: remainingInPaise / 100,
      percentageConsumed,
      status: 'exceeded',
      alertLevel: 'exceeded',
    };
  }

  if (percentageConsumed >= BUDGET_WARNING_THRESHOLD_PCT) {
    return {
      remainingInPaise,
      remainingInRupees: remainingInPaise / 100,
      percentageConsumed,
      status: 'warning',
      alertLevel: 'warning',
    };
  }

  return {
    remainingInPaise,
    remainingInRupees: remainingInPaise / 100,
    percentageConsumed,
    status: 'within',
    alertLevel: 'none',
  };
}

/**
 * Validates that category allocations cover valid categories without duplicates,
 * contain only non-negative integer paise values, and sum exactly to overallLimitInPaise.
 */
export function validateAndNormalizeAllocations(
  overallLimitInPaise: number,
  rawAllocations: Array<{
    category: string;
    allocatedInPaise?: number;
    allocatedInRupees?: number;
    source?: AllocationSource;
    rationale?: string | null;
  }>
): { valid: true; allocations: ICategoryAllocation[] } | { valid: false; error: string } {
  if (!Number.isInteger(overallLimitInPaise) || overallLimitInPaise < 100) {
    return {
      valid: false,
      error: 'Overall monthly budget must be at least ₹1.00 (100 integer paise).',
    };
  }

  if (!Array.isArray(rawAllocations) || rawAllocations.length === 0) {
    return {
      valid: false,
      error: 'Category allocations are required and must equal the overall budget.',
    };
  }

  const seen = new Set<ExpenseCategory>();
  const map = new Map<ExpenseCategory, ICategoryAllocation>();

  for (const item of rawAllocations) {
    if (!item || typeof item !== 'object') {
      return { valid: false, error: 'Each category allocation must be a valid object.' };
    }

    const catRaw = typeof item.category === 'string' ? item.category.trim() : '';
    if (!(EXPENSE_CATEGORIES as readonly string[]).includes(catRaw)) {
      return {
        valid: false,
        error: `Unknown expense category "${catRaw}". Must be one of: ${EXPENSE_CATEGORIES.join(', ')}.`,
      };
    }

    const cat = catRaw as ExpenseCategory;
    if (seen.has(cat)) {
      return { valid: false, error: `Duplicate allocation provided for category "${cat}".` };
    }
    seen.add(cat);

    let paise: number;
    if (typeof item.allocatedInPaise === 'number') {
      if (!Number.isFinite(item.allocatedInPaise) || !Number.isInteger(item.allocatedInPaise)) {
        return {
          valid: false,
          error: `Allocation for "${cat}" in paise must be a whole integer.`,
        };
      }
      paise = item.allocatedInPaise;
    } else if (typeof item.allocatedInRupees === 'number') {
      if (!Number.isFinite(item.allocatedInRupees)) {
        return { valid: false, error: `Invalid rupee allocation for "${cat}".` };
      }
      paise = Math.round(item.allocatedInRupees * 100);
    } else {
      return {
        valid: false,
        error: `Missing allocation amount for category "${cat}".`,
      };
    }

    if (paise < 0) {
      return {
        valid: false,
        error: `Allocation for "${cat}" cannot be negative.`,
      };
    }

    const source: AllocationSource =
      item.source && ['ai', 'manual', 'starter'].includes(item.source) ? item.source : 'manual';

    map.set(cat, {
      category: cat,
      allocatedInPaise: paise,
      source,
      rationale: typeof item.rationale === 'string' ? item.rationale.trim().slice(0, 300) : null,
    });
  }

  // Ensure every canonical category has an explicit entry (defaulting omitted categories to 0 only if all provided still reconcile)
  const normalized: ICategoryAllocation[] = EXPENSE_CATEGORIES.map((cat) => {
    return (
      map.get(cat) || {
        category: cat,
        allocatedInPaise: 0,
        source: 'manual',
        rationale: null,
      }
    );
  });

  const totalAllocatedInPaise = normalized.reduce((sum, a) => sum + a.allocatedInPaise, 0);
  if (totalAllocatedInPaise !== overallLimitInPaise) {
    const diffRupees = ((overallLimitInPaise - totalAllocatedInPaise) / 100).toFixed(2);
    return {
      valid: false,
      error: `Category allocations total ₹${(totalAllocatedInPaise / 100).toFixed(2)}, which must exactly equal your monthly budget of ₹${(overallLimitInPaise / 100).toFixed(2)} (difference: ₹${diffRupees}).`,
    };
  }

  return { valid: true, allocations: normalized };
}

/**
 * Distributes targetPaise across categories proportionally using non-negative weights
 * via largest-remainder method so that sum(result) === targetPaise exactly in integer paise.
 */
export function distributePaiseProportionally(
  targetPaise: number,
  weights: Record<ExpenseCategory, number>,
  minimumFloors: Partial<Record<ExpenseCategory, number>> = {}
): Record<ExpenseCategory, number> {
  const result = {} as Record<ExpenseCategory, number>;

  let floorTotal = 0;
  for (const cat of EXPENSE_CATEGORIES) {
    const floorVal = Math.max(0, Math.round(minimumFloors[cat] || 0));
    result[cat] = floorVal;
    floorTotal += floorVal;
  }

  // If fixed floors alone meet or exceed targetPaise, scale floors proportionally down to targetPaise
  if (floorTotal >= targetPaise && floorTotal > 0) {
    const floorWeights = {} as Record<ExpenseCategory, number>;
    for (const cat of EXPENSE_CATEGORIES) {
      floorWeights[cat] = result[cat];
      result[cat] = 0;
    }
    return distributePaiseProportionally(targetPaise, floorWeights, {});
  }

  const remainingToDistribute = targetPaise - floorTotal;
  if (remainingToDistribute === 0) {
    return result;
  }

  const totalWeight = EXPENSE_CATEGORIES.reduce(
    (sum, cat) => sum + Math.max(0, weights[cat] || 0),
    0
  );

  const effectiveWeights = {} as Record<ExpenseCategory, number>;
  if (totalWeight <= 0) {
    for (const cat of EXPENSE_CATEGORIES) {
      effectiveWeights[cat] = STARTER_WEIGHTS[cat];
    }
  } else {
    for (const cat of EXPENSE_CATEGORIES) {
      effectiveWeights[cat] = Math.max(0, weights[cat] || 0);
    }
  }

  const effectiveTotalWeight = EXPENSE_CATEGORIES.reduce(
    (sum, cat) => sum + effectiveWeights[cat],
    0
  );

  const remainders: Array<{ cat: ExpenseCategory; rem: number }> = [];
  let distributed = 0;

  for (const cat of EXPENSE_CATEGORIES) {
    const exact = (remainingToDistribute * effectiveWeights[cat]) / effectiveTotalWeight;
    const floored = Math.floor(exact);
    result[cat] += floored;
    distributed += floored;
    remainders.push({ cat, rem: exact - floored });
  }

  let leftover = remainingToDistribute - distributed;
  remainders.sort((a, b) => b.rem - a.rem);

  let idx = 0;
  while (leftover > 0 && remainders.length > 0) {
    const targetCat = remainders[idx % remainders.length].cat;
    result[targetCat] += 1;
    leftover -= 1;
    idx += 1;
  }

  return result;
}

/**
 * Analyzes up to 6 prior calendar months (plus earlier history if needed) of expense records
 * for category averages, trends, coverage reliability, and reviewable recurring candidates.
 */
export function analyzeSpendingHistory(
  targetMonthKey: string,
  allUserExpenses: Array<
    Pick<IExpense, 'amountInPaise' | 'category' | 'date' | 'title' | 'merchant' | 'item' | 'isSplit' | 'splitDetails'>
  >
): SpendingHistoryAnalysis {
  const targetPeriod = parseMonthPeriod(targetMonthKey);

  // Build list of the 6 calendar months immediately preceding the target budget month
  const priorMonthKeys: string[] = [];
  for (let i = 1; i <= 6; i++) {
    const d = new Date(targetPeriod.year, targetPeriod.month - 1 - i, 1);
    priorMonthKeys.push(toMonthKey(d));
  }
  const priorMonthSet = new Set(priorMonthKeys);
  const lastMonthKey = priorMonthKeys[0];
  const prevMonthKey = priorMonthKeys[1];

  // Filter historical expenses strictly before target period end (prior 6 months preferred; fallback to target month if user only recorded this month)
  const priorExpenses = allUserExpenses.filter((exp) => {
    const mk = toMonthKey(new Date(exp.date));
    return priorMonthSet.has(mk);
  });

  // Include current target month data ONLY if there are zero prior months, so brand-new users with current-month entries still get context
  const activeHistoryExpenses =
    priorExpenses.length > 0
      ? priorExpenses
      : allUserExpenses.filter((exp) => toMonthKey(new Date(exp.date)) === targetPeriod.monthKey);

  const activeMonthKeysSet = new Set<string>();
  const categoryMonthMap = new Map<string, number>(); // `${cat}:${mk}` -> paise
  const categoryTotals = {} as Record<ExpenseCategory, { paise: number; count: number }>;

  for (const cat of EXPENSE_CATEGORIES) {
    categoryTotals[cat] = { paise: 0, count: 0 };
  }

  // Group potential recurring patterns by normalized label + category
  const recurringGroups = new Map<
    string,
    {
      label: string;
      category: ExpenseCategory;
      amounts: number[];
      months: Set<string>;
      lastDate: Date;
    }
  >();

  let totalHistoryPaise = 0;

  for (const exp of activeHistoryExpenses) {
    const d = new Date(exp.date);
    const mk = toMonthKey(d);
    activeMonthKeysSet.add(mk);

    const personalPaise = getUserPersonalExpenseShareInPaise(exp);
    const cat = normalizeExpenseCategory(exp.category);

    totalHistoryPaise += personalPaise;
    categoryTotals[cat].paise += personalPaise;
    categoryTotals[cat].count += 1;

    const cmKey = `${cat}:${mk}`;
    categoryMonthMap.set(cmKey, (categoryMonthMap.get(cmKey) || 0) + personalPaise);

    // Track recurring candidate patterns using personal share > 0
    if (personalPaise > 0) {
      const rawLabel = (exp.merchant || exp.title || exp.item || '').trim();
      const normLabel = rawLabel.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (normLabel.length >= 2) {
        const groupKey = `${cat}::${normLabel}`;
        if (!recurringGroups.has(groupKey)) {
          recurringGroups.set(groupKey, {
            label: rawLabel.slice(0, 60),
            category: cat,
            amounts: [],
            months: new Set<string>(),
            lastDate: d,
          });
        }
        const g = recurringGroups.get(groupKey)!;
        g.amounts.push(personalPaise);
        g.months.add(mk);
        if (d.getTime() > g.lastDate.getTime()) {
          g.lastDate = d;
        }
      }
    }
  }

  const analyzedMonthKeys = Array.from(activeMonthKeysSet).sort();
  const monthsAnalyzedCount = analyzedMonthKeys.length;
  const divisorMonths = Math.max(1, monthsAnalyzedCount);

  const categories = {} as Record<ExpenseCategory, CategoryHistoryMetric>;
  for (const cat of EXPENSE_CATEGORIES) {
    const totalCatPaise = categoryTotals[cat].paise;
    const avgPaise = Math.round(totalCatPaise / divisorMonths);
    const lastMPaise = categoryMonthMap.get(`${cat}:${lastMonthKey}`) || 0;
    const prevMPaise = categoryMonthMap.get(`${cat}:${prevMonthKey}`) || 0;

    let trendDirection: 'up' | 'down' | 'stable' = 'stable';
    let trendPercentage: number | null = null;
    if (prevMPaise > 0 && lastMPaise > 0) {
      trendPercentage = Math.round(((lastMPaise - prevMPaise) / prevMPaise) * 1000) / 10;
      if (trendPercentage >= 5) trendDirection = 'up';
      else if (trendPercentage <= -5) trendDirection = 'down';
    } else if (lastMPaise > 0 && prevMPaise === 0 && monthsAnalyzedCount >= 2) {
      trendDirection = 'up';
    }

    categories[cat] = {
      category: cat,
      totalHistoricalPaise: totalCatPaise,
      averageMonthlyPaise: avgPaise,
      averageMonthlyRupees: avgPaise / 100,
      lastMonthPaise: lastMPaise,
      lastMonthRupees: lastMPaise / 100,
      previousMonthPaise: prevMPaise,
      trendDirection,
      trendPercentage,
      transactionCount: categoryTotals[cat].count,
    };
  }

  // Identify candidate recurring expenses (seen in >= 2 distinct calendar months with consistent amounts)
  const detectedRecurring: DetectedRecurringCandidate[] = [];
  let recIdx = 0;
  for (const [, group] of recurringGroups.entries()) {
    if (group.months.size >= 2) {
      const avgAmt = Math.round(
        group.amounts.reduce((s, v) => s + v, 0) / group.amounts.length
      );
      const maxDeviation = Math.max(
        ...group.amounts.map((a) => (avgAmt > 0 ? Math.abs(a - avgAmt) / avgAmt : 0))
      );

      // Consistent within 25% across months or in Bills & Utilities / Education / Health
      if (maxDeviation <= 0.25 || group.category === 'Bills & Utilities') {
        recIdx += 1;
        detectedRecurring.push({
          id: `rec_${recIdx}`,
          label: group.label,
          category: group.category,
          estimatedAmountInPaise: avgAmt,
          estimatedAmountInRupees: avgAmt / 100,
          occurrenceMonthsCount: group.months.size,
          lastSeenDate: group.lastDate.toISOString().split('T')[0],
        });
      }
    }
  }
  detectedRecurring.sort((a, b) => b.estimatedAmountInPaise - a.estimatedAmountInPaise);

  let confidence: HistoryConfidence = 'none';
  if (activeHistoryExpenses.length >= 12 && monthsAnalyzedCount >= 3) {
    confidence = 'high';
  } else if (activeHistoryExpenses.length >= 5 && monthsAnalyzedCount >= 2) {
    confidence = 'moderate';
  } else if (activeHistoryExpenses.length >= 3 && monthsAnalyzedCount >= 1) {
    confidence = 'low';
  }

  const hasSufficientHistory =
    activeHistoryExpenses.length >= 3 && monthsAnalyzedCount >= 1 && totalHistoryPaise > 0;

  const averageMonthlyTotalPaise = Math.round(totalHistoryPaise / divisorMonths);

  return {
    targetMonthKey: targetPeriod.monthKey,
    monthsAnalyzedCount,
    analyzedMonthKeys,
    totalExpenseCount: activeHistoryExpenses.length,
    averageMonthlyTotalPaise,
    averageMonthlyTotalRupees: averageMonthlyTotalPaise / 100,
    confidence,
    hasSufficientHistory,
    categories,
    detectedRecurring: detectedRecurring.slice(0, 8),
  };
}

/**
 * Produces a deterministic recommended allocation across all EXPENSE_CATEGORIES
 * guaranteed to sum exactly to overallBudgetInPaise.
 * Respects explicit user-provided fixed expenses as category floors where possible.
 */
export function computeDeterministicAllocation(
  overallBudgetInPaise: number,
  history: SpendingHistoryAnalysis,
  fixedExpenses: IFixedExpenseItem[] = [],
  goal?: IBudgetGoal | null
): {
  allocations: DeterministicAllocationItem[];
  isStarterSuggestion: boolean;
  summary: string;
  adviceNotes: string[];
} {
  // Aggregate user-provided fixed expenses per category
  const fixedFloors = {} as Partial<Record<ExpenseCategory, number>>;
  let totalFixedPaise = 0;

  for (const fx of fixedExpenses) {
    const cat = normalizeExpenseCategory(fx.category);
    const amt = Math.max(0, Math.round(fx.amountInPaise));
    fixedFloors[cat] = (fixedFloors[cat] || 0) + amt;
    totalFixedPaise += amt;
  }

  const isStarter = !history.hasSufficientHistory;
  const weights = {} as Record<ExpenseCategory, number>;

  if (isStarter) {
    for (const cat of EXPENSE_CATEGORIES) {
      weights[cat] = STARTER_WEIGHTS[cat];
    }
  } else {
    const totalAvg = EXPENSE_CATEGORIES.reduce(
      (sum, cat) => sum + history.categories[cat].averageMonthlyPaise,
      0
    );

    for (const cat of EXPENSE_CATEGORIES) {
      const catAvg = history.categories[cat].averageMonthlyPaise;
      // Blend 85% historical share with 15% balanced baseline so zeroed categories keep modest flexibility when appropriate
      const histShare = totalAvg > 0 ? (catAvg / totalAvg) * 100 : STARTER_WEIGHTS[cat];
      const blended = catAvg > 0 ? histShare * 0.85 + STARTER_WEIGHTS[cat] * 0.15 : STARTER_WEIGHTS[cat] * 0.25;
      weights[cat] = Math.max(1, Math.round(blended * 10));
    }
  }

  const distributed = distributePaiseProportionally(
    overallBudgetInPaise,
    weights,
    fixedFloors
  );

  const source: AllocationSource = isStarter ? 'starter' : 'manual';

  const allocations: DeterministicAllocationItem[] = EXPENSE_CATEGORIES.map((cat) => {
    const allocatedInPaise = distributed[cat];
    const histAvgPaise = history.categories[cat]?.averageMonthlyPaise || 0;
    const fixedCatPaise = fixedFloors[cat] || 0;

    let action: 'increase' | 'reduce' | 'maintain' | 'starter' = isStarter ? 'starter' : 'maintain';
    let rationale = '';

    if (isStarter) {
      rationale =
        fixedCatPaise > 0
          ? `Includes ₹${(fixedCatPaise / 100).toLocaleString('en-IN')} in user-entered fixed obligations plus a starter buffer.`
          : `Starter suggestion (${STARTER_WEIGHTS[cat]}% baseline) until more spending history is recorded.`;
    } else if (histAvgPaise === 0) {
      action = 'maintain';
      rationale =
        fixedCatPaise > 0
          ? `Allocated around your ₹${(fixedCatPaise / 100).toLocaleString('en-IN')} fixed obligation.`
          : 'No prior spending recorded in this category; small reserve kept for flexibility.';
    } else if (allocatedInPaise > histAvgPaise * 1.1) {
      action = 'increase';
      rationale = `Above your ₹${Math.round(histAvgPaise / 100).toLocaleString('en-IN')}/mo historical average to fit overall headroom.`;
    } else if (allocatedInPaise < histAvgPaise * 0.9) {
      action = 'reduce';
      rationale = `Trimmed below your ₹${Math.round(histAvgPaise / 100).toLocaleString('en-IN')}/mo average to stay within ₹${Math.round(overallBudgetInPaise / 100).toLocaleString('en-IN')}.`;
    } else {
      action = 'maintain';
      rationale = `Aligned with your ₹${Math.round(histAvgPaise / 100).toLocaleString('en-IN')}/mo historical average.`;
    }

    return {
      category: cat,
      allocatedInPaise,
      allocatedInRupees: allocatedInPaise / 100,
      historicalAverageInPaise: histAvgPaise,
      historicalAverageInRupees: histAvgPaise / 100,
      source,
      action,
      rationale,
    };
  });

  const adviceNotes: string[] = [];

  if (isStarter) {
    adviceNotes.push(
      `Only ${history.totalExpenseCount} expense record(s) found across ${history.monthsAnalyzedCount} month(s). This is a starting suggestion you can customize freely.`
    );
  } else {
    adviceNotes.push(
      `Distributed using ${history.monthsAnalyzedCount} month(s) of recorded spending (${history.totalExpenseCount} transactions, averaging ₹${Math.round(history.averageMonthlyTotalRupees).toLocaleString('en-IN')}/mo).`
    );
  }

  if (totalFixedPaise > overallBudgetInPaise) {
    adviceNotes.push(
      `Your entered fixed obligations (₹${(totalFixedPaise / 100).toLocaleString('en-IN')}) exceed your ₹${(overallBudgetInPaise / 100).toLocaleString('en-IN')} budget. Review fixed costs or raise the overall limit.`
    );
  } else if (totalFixedPaise > 0) {
    const discretionaryPaise = overallBudgetInPaise - totalFixedPaise;
    const fixedPct = Math.round((totalFixedPaise / overallBudgetInPaise) * 100);
    adviceNotes.push(
      `Fixed obligations take ₹${(totalFixedPaise / 100).toLocaleString('en-IN')} (${fixedPct}% of budget), leaving ₹${(discretionaryPaise / 100).toLocaleString('en-IN')} for discretionary categories.`
    );
  }

  if (goal?.targetSavingsInPaise && goal.targetSavingsInPaise > 0) {
    adviceNotes.push(
      `Keep discretionary categories within their limits to protect your stated ₹${(goal.targetSavingsInPaise / 100).toLocaleString('en-IN')} target.`
    );
  }

  const summary = isStarter
    ? `Starting ₹${(overallBudgetInPaise / 100).toLocaleString('en-IN')} distribution across ${EXPENSE_CATEGORIES.length} categories. Recommendations will become personalized as you record more months of expenses.`
    : `Allocation grounded in ${history.monthsAnalyzedCount} month(s) of your actual expense shares, balancing historical habits with your ₹${(overallBudgetInPaise / 100).toLocaleString('en-IN')} limit.`;

  return {
    allocations,
    isStarterSuggestion: isStarter,
    summary,
    adviceNotes,
  };
}

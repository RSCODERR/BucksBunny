import { Request, Response, NextFunction } from 'express';
import { Expense, EXPENSE_CATEGORIES, ExpenseCategory } from '../models/Expense';
import { Budget } from '../models/Budget';
import { AppError } from '../errors/AppError';
import {
  parseItemDescription,
  formatItemDisplayName,
  calculateEffectiveItemQuantity,
  isDiscreteItem,
  formatQuantityWithItem,
  ItemConsumptionRecord,
} from '../utils/itemParser';
import { generateAiInsights, AiInsightItem } from '../services/ai.service';

// Curated financial palette matching BucksBunny brand rules (forest green & dark neutrals)
const CATEGORY_COLORS: Record<string, string> = {
  'Food & Dining': '#064E3B',
  'Transport': '#0D9488',
  'Shopping': '#0284C7',
  'Bills & Utilities': '#059669',
  'Entertainment': '#475569',
  'Health': '#D97706',
  'Education': '#047857',
  'Other': '#64748B',
};

interface DatePeriodBoundaries {
  start: Date;
  end: Date;
  prevStart: Date;
  prevEnd: Date;
  periodLabel: string;
  prevPeriodLabel: string;
  isPartial: boolean;
  partialNotice?: string;
  elapsedDays: number;
}

/**
 * Calculates start, end, and preceding equivalent period boundaries for date range filtering.
 */
function calculatePeriodBoundaries(
  range: string,
  customStart?: string,
  customEnd?: string
): DatePeriodBoundaries {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-indexed

  if (range === 'last-month') {
    // Current period = Last calendar month
    const start = new Date(currentYear, currentMonth - 1, 1, 0, 0, 0, 0);
    const end = new Date(currentYear, currentMonth, 0, 23, 59, 59, 999);

    // Preceding period = Two months ago
    const prevStart = new Date(currentYear, currentMonth - 2, 1, 0, 0, 0, 0);
    const prevEnd = new Date(currentYear, currentMonth - 1, 0, 23, 59, 59, 999);

    const periodLabel = start.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const prevPeriodLabel = prevStart.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));

    return {
      start,
      end,
      prevStart,
      prevEnd,
      periodLabel,
      prevPeriodLabel,
      isPartial: false,
      elapsedDays: totalDays,
    };
  }

  if (range === 'last-3-months' || range === '3-months') {
    // Current period = Past 3 months including current month to date
    const start = new Date(currentYear, currentMonth - 2, 1, 0, 0, 0, 0);
    const end = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

    // Preceding equivalent 3-month period
    const prevStart = new Date(currentYear, currentMonth - 5, 1, 0, 0, 0, 0);
    const prevEnd = new Date(currentYear, currentMonth - 2, 0, 23, 59, 59, 999);

    const periodLabel = `${start.toLocaleString('en-US', { month: 'short' })} - ${now.toLocaleString('en-US', { month: 'short', year: 'numeric' })}`;
    const prevPeriodLabel = `${prevStart.toLocaleString('en-US', { month: 'short' })} - ${prevEnd.toLocaleString('en-US', { month: 'short', year: 'numeric' })}`;
    const elapsedDays = Math.max(1, Math.ceil((Math.min(now.getTime(), end.getTime()) - start.getTime()) / (1000 * 60 * 60 * 24)));

    return {
      start,
      end,
      prevStart,
      prevEnd,
      periodLabel,
      prevPeriodLabel,
      isPartial: true,
      partialNotice: 'Includes current month to date',
      elapsedDays,
    };
  }

  if (range === 'last-6-months' || range === '6-months') {
    // Current period = Past 6 months including current month to date
    const start = new Date(currentYear, currentMonth - 5, 1, 0, 0, 0, 0);
    const end = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

    // Preceding equivalent 6-month period
    const prevStart = new Date(currentYear, currentMonth - 11, 1, 0, 0, 0, 0);
    const prevEnd = new Date(currentYear, currentMonth - 5, 0, 23, 59, 59, 999);

    const periodLabel = `${start.toLocaleString('en-US', { month: 'short', year: 'numeric' })} - ${now.toLocaleString('en-US', { month: 'short', year: 'numeric' })}`;
    const prevPeriodLabel = `${prevStart.toLocaleString('en-US', { month: 'short', year: 'numeric' })} - ${prevEnd.toLocaleString('en-US', { month: 'short', year: 'numeric' })}`;
    const elapsedDays = Math.max(1, Math.ceil((Math.min(now.getTime(), end.getTime()) - start.getTime()) / (1000 * 60 * 60 * 24)));

    return {
      start,
      end,
      prevStart,
      prevEnd,
      periodLabel,
      prevPeriodLabel,
      isPartial: true,
      partialNotice: 'Includes past 6 months to date',
      elapsedDays,
    };
  }

  if (range === 'custom') {
    if (!customStart || !customEnd) {
      throw new AppError('Both startDate and endDate are required for custom range.', 400);
    }

    const start = new Date(customStart);
    start.setHours(0, 0, 0, 0);

    const end = new Date(customEnd);
    end.setHours(23, 59, 59, 999);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new AppError('Invalid startDate or endDate format. Please use YYYY-MM-DD.', 400);
    }

    if (start.getTime() > end.getTime()) {
      throw new AppError('Start date cannot be after end date.', 400);
    }

    const durationMs = end.getTime() - start.getTime() + 1;
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - durationMs + 1);

    const formatDate = (d: Date) =>
      d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    const elapsedDays = Math.max(1, Math.ceil((Math.min(now.getTime(), end.getTime()) - start.getTime()) / (1000 * 60 * 60 * 24)));

    return {
      start,
      end,
      prevStart,
      prevEnd,
      periodLabel: `${formatDate(start)} - ${formatDate(end)}`,
      prevPeriodLabel: `${formatDate(prevStart)} - ${formatDate(prevEnd)}`,
      isPartial: false,
      elapsedDays,
    };
  }

  // Default: 'this-month'
  const start = new Date(currentYear, currentMonth, 1, 0, 0, 0, 0);
  const end = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

  // Preceding period = Full previous month
  const prevStart = new Date(currentYear, currentMonth - 1, 1, 0, 0, 0, 0);
  const prevEnd = new Date(currentYear, currentMonth, 0, 23, 59, 59, 999);

  const periodLabel = start.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const prevPeriodLabel = prevStart.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const elapsedDays = Math.max(1, now.getDate());

  return {
    start,
    end,
    prevStart,
    prevEnd,
    periodLabel,
    prevPeriodLabel,
    isPartial: true,
    partialNotice: 'Month to date (in progress)',
    elapsedDays,
  };
}

/**
 * GET /api/v1/insights
 * Full detailed insights with deterministic metrics, category breakdowns, item habit analysis,
 * budget performance, and grounded AI-powered explanations.
 */
export const getInsights = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to retrieve insights.', 401);
    }

    const userId = req.user.id;
    const rangeParam = typeof req.query.range === 'string' ? req.query.range.trim().toLowerCase() : 'this-month';
    const startDateParam = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : undefined;
    const endDateParam = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : undefined;

    const boundaries = calculatePeriodBoundaries(rangeParam, startDateParam, endDateParam);

    // Check if user has any saved expenses across all time
    const totalAllTimeExpenses = await Expense.countDocuments({ userId });
    const hasAnyExpenses = totalAllTimeExpenses > 0;

    // Fetch expenses for current period and previous period
    const earliestDate = new Date(Math.min(boundaries.start.getTime(), boundaries.prevStart.getTime()));
    const latestDate = new Date(Math.max(boundaries.end.getTime(), boundaries.prevEnd.getTime()));

    const periodExpenses = await Expense.find({
      userId,
      date: { $gte: earliestDate, $lte: latestDate },
    }).sort({ date: -1, createdAt: -1 });

    // 1. Separate current vs previous period expenses
    const currentPeriodExpenses = periodExpenses.filter((e) => {
      const d = new Date(e.date).getTime();
      return d >= boundaries.start.getTime() && d <= boundaries.end.getTime();
    });

    const previousPeriodExpenses = periodExpenses.filter((e) => {
      const d = new Date(e.date).getTime();
      return d >= boundaries.prevStart.getTime() && d <= boundaries.prevEnd.getTime();
    });

    // 2. Personal Spending & Cash Paid for Current Period
    let totalPersonalSpendingInPaise = 0;
    let totalCashPaidInPaise = 0;
    let totalBillTurnoverInPaise = 0;
    const categoryTotalsInPaise: Record<string, { paise: number; count: number; expenseIds: string[] }> = {};
    const itemHabitsMap = new Map<string, {
      displayName: string;
      totalSpendPaise: number;
      totalEffectiveQuantity: number;
      unit: string | null;
      count: number;
    }>();

    for (const exp of currentPeriodExpenses) {
      totalBillTurnoverInPaise += exp.amountInPaise;

      // Personal allocated share
      const personalPaise =
        exp.isSplit && exp.splitDetails && typeof exp.splitDetails.personalExpenseInPaise === 'number'
          ? exp.splitDetails.personalExpenseInPaise
          : exp.amountInPaise;

      totalPersonalSpendingInPaise += personalPaise;

      // Cash actually paid at checkout by the authenticated user
      if (!exp.isSplit || (exp.splitDetails && exp.splitDetails.payerType === 'YOU')) {
        totalCashPaidInPaise += exp.amountInPaise;
      } else {
        // Someone else paid (user will settle via debt repayment)
        totalCashPaidInPaise += 0;
      }

      // Category breakdown
      const category = exp.category && EXPENSE_CATEGORIES.includes(exp.category as ExpenseCategory)
        ? exp.category
        : 'Other';

      if (!categoryTotalsInPaise[category]) {
        categoryTotalsInPaise[category] = { paise: 0, count: 0, expenseIds: [] };
      }
      categoryTotalsInPaise[category].paise += personalPaise;
      categoryTotalsInPaise[category].count += 1;
      categoryTotalsInPaise[category].expenseIds.push(String(exp._id));

      // Item & Quantity parsing (with discrete proration and split awareness)
      const rawItem = exp.item || exp.title;
      const parsed = parseItemDescription(rawItem);
      const participantCount = exp.isSplit && exp.splitDetails?.participants ? exp.splitDetails.participants.length : 1;
      const effectiveQty = calculateEffectiveItemQuantity(
        parsed,
        personalPaise,
        exp.amountInPaise,
        participantCount
      );

      if (!itemHabitsMap.has(parsed.normalizedName)) {
        itemHabitsMap.set(parsed.normalizedName, {
          displayName: formatItemDisplayName(parsed.normalizedName),
          totalSpendPaise: 0,
          totalEffectiveQuantity: 0,
          unit: parsed.unit,
          count: 0,
        });
      }
      const habitEntry = itemHabitsMap.get(parsed.normalizedName)!;
      habitEntry.totalSpendPaise += personalPaise;
      habitEntry.totalEffectiveQuantity += effectiveQty;
      habitEntry.count += 1;
      if (!habitEntry.unit && parsed.unit) {
        habitEntry.unit = parsed.unit;
      }
    }

    // 3. Item Habits List (sorted by highest personal spend)
    const topItemHabits: ItemConsumptionRecord[] = Array.from(itemHabitsMap.entries())
      .filter(([_, data]) => data.totalSpendPaise > 0)
      .map(([normName, data]) => {
        const discrete = isDiscreteItem(normName, data.unit);
        // Discrete goods are whole items (e.g. 1 cigarette, 3 burgers, not 2.7)
        const finalQty = discrete
          ? Math.max(1, Math.round(data.totalEffectiveQuantity))
          : Math.round(data.totalEffectiveQuantity * 10) / 10;
        const avgCost = finalQty > 0 ? (data.totalSpendPaise / 100) / finalQty : 0;
        const formattedQuantity = formatQuantityWithItem(finalQty, data.displayName, data.unit);

        return {
          normalizedName: normName,
          displayName: data.displayName,
          totalPersonalSpendInPaise: data.totalSpendPaise,
          totalPersonalSpendInRupees: data.totalSpendPaise / 100,
          totalEffectiveQuantity: finalQty,
          unit: data.unit,
          transactionCount: data.count,
          averageUnitCostInRupees: Math.round(avgCost * 100) / 100,
          isDiscrete: discrete,
          formattedQuantity,
        };
      })
      .sort((a, b) => b.totalPersonalSpendInPaise - a.totalPersonalSpendInPaise)
      .slice(0, 10);

    // 4. Personal Spending for Previous Period
    let prevPersonalSpendingInPaise = 0;
    for (const exp of previousPeriodExpenses) {
      const personalPaise =
        exp.isSplit && exp.splitDetails && typeof exp.splitDetails.personalExpenseInPaise === 'number'
          ? exp.splitDetails.personalExpenseInPaise
          : exp.amountInPaise;

      prevPersonalSpendingInPaise += personalPaise;
    }

    // 5. Comparison Calculations
    const diffInPaise = totalPersonalSpendingInPaise - prevPersonalSpendingInPaise;
    let comparisonDirection: 'increased' | 'decreased' | 'unchanged' = 'unchanged';
    if (diffInPaise > 0) comparisonDirection = 'increased';
    else if (diffInPaise < 0) comparisonDirection = 'decreased';

    let percentageChange: number | null = null;
    let comparisonStatusText = 'No spending in either period.';

    if (prevPersonalSpendingInPaise === 0) {
      if (totalPersonalSpendingInPaise > 0) {
        percentageChange = null;
        comparisonStatusText = 'No spending recorded in previous period for percentage calculation.';
      } else {
        percentageChange = 0;
        comparisonStatusText = 'No spending in either period.';
      }
    } else {
      percentageChange = Math.round(((totalPersonalSpendingInPaise - prevPersonalSpendingInPaise) / prevPersonalSpendingInPaise) * 1000) / 10;
      const formattedDiff = (Math.abs(diffInPaise) / 100).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

      if (diffInPaise > 0) {
        comparisonStatusText = `Spent ₹${formattedDiff} (${percentageChange}%) more than previous period`;
      } else if (diffInPaise < 0) {
        comparisonStatusText = `Spent ₹${formattedDiff} (${Math.abs(percentageChange)}%) less than previous period`;
      } else {
        comparisonStatusText = 'Identical spending to previous period';
      }
    }

    // 6. Average Daily and Monthly Spending Calculations
    const elapsedDays = boundaries.elapsedDays;
    const averageDailySpendingInRupees = elapsedDays > 0
      ? Math.round((totalPersonalSpendingInPaise / elapsedDays)) / 100
      : 0;

    const spanDays = Math.max(1, Math.round((boundaries.end.getTime() - boundaries.start.getTime()) / (1000 * 60 * 60 * 24)));
    let isAverageMonthlyAvailable = false;
    let averageMonthlySpendingInRupees = 0;

    if (rangeParam === 'this-month' || rangeParam === 'last-month') {
      isAverageMonthlyAvailable = true;
      averageMonthlySpendingInRupees = totalPersonalSpendingInPaise / 100;
    } else if (rangeParam === 'last-3-months' || rangeParam === '3-months') {
      isAverageMonthlyAvailable = true;
      averageMonthlySpendingInRupees = Math.round(totalPersonalSpendingInPaise / 3) / 100;
    } else if (rangeParam === 'last-6-months' || rangeParam === '6-months') {
      isAverageMonthlyAvailable = true;
      averageMonthlySpendingInRupees = Math.round(totalPersonalSpendingInPaise / 6) / 100;
    } else if (spanDays >= 28) {
      const monthCount = spanDays / 30.4375;
      isAverageMonthlyAvailable = true;
      averageMonthlySpendingInRupees = Math.round(totalPersonalSpendingInPaise / monthCount) / 100;
    }

    // 7. Category Breakdown List
    const categoryBreakdown = Object.entries(categoryTotalsInPaise)
      .filter(([_, data]) => data.paise > 0)
      .map(([cat, data]) => {
        const percentage =
          totalPersonalSpendingInPaise > 0
            ? Math.round((data.paise / totalPersonalSpendingInPaise) * 1000) / 10
            : 0;

        return {
          category: cat,
          amountInPaise: data.paise,
          amountInRupees: data.paise / 100,
          percentage,
          transactionCount: data.count,
          expenseIds: data.expenseIds,
          color: CATEGORY_COLORS[cat] || '#64748B',
        };
      })
      .sort((a, b) => b.amountInPaise - a.amountInPaise);

    const highestCategory =
      categoryBreakdown.length > 0
        ? {
            category: categoryBreakdown[0].category,
            amountInRupees: categoryBreakdown[0].amountInRupees,
            percentage: categoryBreakdown[0].percentage,
          }
        : null;

    // 8. User Budget Lookup
    const now = new Date();
    // A monthly limit is only comparable with one month of spending. Ranges longer than a month use the current month.
    const budgetMonthStart = new Date(now.getFullYear(), now.getMonth() - (rangeParam === 'last-month' ? 1 : 0), 1);
    const budgetMonthEnd = new Date(budgetMonthStart.getFullYear(), budgetMonthStart.getMonth() + 1, 0, 23, 59, 59, 999);
    const budgetMonthKey = `${budgetMonthStart.getFullYear()}-${String(budgetMonthStart.getMonth() + 1).padStart(2, '0')}`;
    const monthlyPlan = await Budget.findOne({ userId, monthKey: budgetMonthKey, category: null });
    const userBudget = monthlyPlan || (await Budget.findOne({ userId, monthKey: 'default', category: null }));

    let budgetData: {
      isConfigured: boolean;
      isMonthlyPlan?: boolean;
      periodLabel?: string;
      budgetLimitInRupees?: number;
      budgetLimitInPaise?: number;
      remainingInRupees?: number;
      remainingInPaise?: number;
      percentageConsumed?: number;
      status?: 'within' | 'warning' | 'exceeded';
    } = { isConfigured: false };

    if (userBudget) {
      const budgetMonthExpenses = await Expense.find({
        userId,
        date: { $gte: budgetMonthStart, $lte: budgetMonthEnd },
      });
      const budgetMonthSpentPaise = budgetMonthExpenses.reduce(
        (sum, e) =>
          sum +
          (e.isSplit && e.splitDetails && typeof e.splitDetails.personalExpenseInPaise === 'number'
            ? e.splitDetails.personalExpenseInPaise
            : e.amountInPaise),
        0
      );
      const budgetLimitPaise = userBudget.amountInPaise;
      const remainingPaise = budgetLimitPaise - budgetMonthSpentPaise;
      const consumedPct = Math.round((budgetMonthSpentPaise / budgetLimitPaise) * 1000) / 10;
      let status: 'within' | 'warning' | 'exceeded' = 'within';
      if (budgetMonthSpentPaise > budgetLimitPaise) {
        status = 'exceeded';
      } else if (consumedPct >= 80) {
        status = 'warning';
      }

      budgetData = {
        isConfigured: true,
        isMonthlyPlan: Boolean(monthlyPlan),
        periodLabel: budgetMonthStart.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        budgetLimitInPaise: budgetLimitPaise,
        budgetLimitInRupees: budgetLimitPaise / 100,
        remainingInPaise: remainingPaise,
        remainingInRupees: remainingPaise / 100,
        percentageConsumed: consumedPct,
        status,
      };
    }

    // 9. Monthly Trend (Past 6 Calendar Months)
    const trendMonths = [];
    const trendEarliest = new Date(now.getFullYear(), now.getMonth() - 5, 1, 0, 0, 0, 0);

    const trendExpenses = await Expense.find({
      userId,
      date: { $gte: trendEarliest, $lte: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999) },
    });

    let monthsWithExpensesCount = 0;
    for (let i = 5; i >= 0; i--) {
      const mDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mYear = mDate.getFullYear();
      const mMonth = mDate.getMonth();
      const isCurrentMonth = i === 0;

      const mExpenses = trendExpenses.filter((e) => {
        const ed = new Date(e.date);
        return ed.getFullYear() === mYear && ed.getMonth() === mMonth;
      });

      let mTotalPaise = 0;
      for (const e of mExpenses) {
        const pShare =
          e.isSplit && e.splitDetails && typeof e.splitDetails.personalExpenseInPaise === 'number'
            ? e.splitDetails.personalExpenseInPaise
            : e.amountInPaise;
        mTotalPaise += pShare;
      }

      if (mTotalPaise > 0) {
        monthsWithExpensesCount++;
      }

      trendMonths.push({
        month: mDate.toLocaleString('en-US', { month: 'short', year: 'numeric' }),
        monthKey: `${mYear}-${String(mMonth + 1).padStart(2, '0')}`,
        amountInPaise: mTotalPaise,
        amountInRupees: mTotalPaise / 100,
        transactionCount: mExpenses.length,
        isCurrentMonth,
      });
    }

    const insufficientHistory = monthsWithExpensesCount < 2;

    // 10. Recent Expenses in Selected Period
    const recentExpenses = currentPeriodExpenses.slice(0, 10).map((exp) => {
      const personalPaise =
        exp.isSplit && exp.splitDetails && typeof exp.splitDetails.personalExpenseInPaise === 'number'
          ? exp.splitDetails.personalExpenseInPaise
          : exp.amountInPaise;

      return {
        id: String(exp._id),
        merchant: exp.merchant || exp.title,
        item: exp.item || exp.notes || exp.title,
        title: exp.title,
        category: exp.category,
        date: exp.date.toISOString(),
        formattedDate: new Date(exp.date).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        personalAmountInRupees: personalPaise / 100,
        personalAmountInPaise: personalPaise,
        totalAmountInRupees: exp.amountInPaise / 100,
        totalAmountInPaise: exp.amountInPaise,
        isSplit: Boolean(exp.isSplit),
        payerType: exp.isSplit && exp.splitDetails ? exp.splitDetails.payerType : 'YOU',
      };
    });

    // 11. Generate Grounded AI Insights
    const factualSummary = {
      periodLabel: boundaries.periodLabel,
      totalPersonalSpendingInRupees: totalPersonalSpendingInPaise / 100,
      totalCashPaidInRupees: totalCashPaidInPaise / 100,
      averageDailySpendingInRupees,
      transactionCount: currentPeriodExpenses.length,
      comparison: {
        previousSpendingInRupees: prevPersonalSpendingInPaise / 100,
        differenceInRupees: Math.abs(diffInPaise) / 100,
        percentageChange,
        direction: comparisonDirection,
        statusText: comparisonStatusText,
      },
      budget: budgetData,
      topCategories: categoryBreakdown.slice(0, 3).map((c) => ({
        category: c.category,
        amountInRupees: c.amountInRupees,
        percentage: c.percentage,
      })),
      topItemHabits: topItemHabits.slice(0, 3).map((i) => ({
        displayName: i.displayName,
        totalPersonalSpendInRupees: i.totalPersonalSpendInRupees,
        totalEffectiveQuantity: i.totalEffectiveQuantity,
        transactionCount: i.transactionCount,
        averageUnitCostInRupees: i.averageUnitCostInRupees,
        formattedQuantity: i.formattedQuantity,
        isDiscrete: i.isDiscrete,
        unit: i.unit,
      })),
    };

    const aiResult = await generateAiInsights(userId, factualSummary);

    res.status(200).json({
      success: true,
      data: {
        range: rangeParam,
        period: {
          startDate: boundaries.start.toISOString(),
          endDate: boundaries.end.toISOString(),
          label: boundaries.periodLabel,
          isPartial: boundaries.isPartial,
          partialNotice: boundaries.partialNotice || null,
          elapsedDays,
        },
        previousPeriod: {
          startDate: boundaries.prevStart.toISOString(),
          endDate: boundaries.prevEnd.toISOString(),
          label: boundaries.prevPeriodLabel,
        },
        hasAnyExpenses,
        hasPeriodExpenses: currentPeriodExpenses.length > 0,
        summary: {
          totalPersonalSpendingInPaise,
          totalPersonalSpendingInRupees: totalPersonalSpendingInPaise / 100,
          totalCashPaidInPaise,
          totalCashPaidInRupees: totalCashPaidInPaise / 100,
          totalBillTurnoverInRupees: totalBillTurnoverInPaise / 100,
          transactionCount: currentPeriodExpenses.length,
          averageDailySpendingInRupees,
          averageMonthlySpendingInRupees,
          isAverageMonthlyAvailable,
          highestCategory,
          comparison: {
            currentSpendingInRupees: totalPersonalSpendingInPaise / 100,
            previousSpendingInRupees: prevPersonalSpendingInPaise / 100,
            differenceInRupees: Math.abs(diffInPaise) / 100,
            signedDifferenceInRupees: diffInPaise / 100,
            percentageChange,
            direction: comparisonDirection,
            statusText: comparisonStatusText,
            isPartialComparison: boundaries.isPartial,
          },
        },
        budget: budgetData,
        categoryBreakdown,
        itemHabits: topItemHabits,
        monthlyTrend: {
          insufficientHistory,
          notice: insufficientHistory
            ? 'At least 2 months of expense history are needed to display a comparative monthly trend.'
            : null,
          months: trendMonths,
        },
        recentExpenses,
        aiInsights: {
          source: aiResult.source,
          items: aiResult.insights,
          notice: aiResult.notice,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/insights/overview
 * Returns compact spending indicators and actionable insight cards for the Overview dashboard.
 */
export const getOverviewInsights = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required.', 401);
    }

    const userId = req.user.id;
    const boundaries = calculatePeriodBoundaries('this-month');

    const expenses = await Expense.find({
      userId,
      date: { $gte: boundaries.prevStart, $lte: boundaries.end },
    }).sort({ date: -1 });

    const currentExpenses = expenses.filter((e) => {
      const d = new Date(e.date).getTime();
      return d >= boundaries.start.getTime() && d <= boundaries.end.getTime();
    });

    const previousExpenses = expenses.filter((e) => {
      const d = new Date(e.date).getTime();
      return d >= boundaries.prevStart.getTime() && d <= boundaries.prevEnd.getTime();
    });

    let currentSpendingPaise = 0;
    let cashPaidPaise = 0;
    const categoryTotals: Record<string, number> = {};
    const itemHabitsMap = new Map<string, { displayName: string; totalSpendPaise: number; count: number; qty: number }>();

    for (const exp of currentExpenses) {
      const personalPaise =
        exp.isSplit && exp.splitDetails && typeof exp.splitDetails.personalExpenseInPaise === 'number'
          ? exp.splitDetails.personalExpenseInPaise
          : exp.amountInPaise;

      currentSpendingPaise += personalPaise;

      if (!exp.isSplit || (exp.splitDetails && exp.splitDetails.payerType === 'YOU')) {
        cashPaidPaise += exp.amountInPaise;
      }

      const cat = exp.category || 'Other';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + personalPaise;

      // Item & Quantity parsing
      const parsed = parseItemDescription(exp.item || exp.title);
      const participantCount = exp.isSplit && exp.splitDetails?.participants ? exp.splitDetails.participants.length : 1;
      const effQty = calculateEffectiveItemQuantity(parsed, personalPaise, exp.amountInPaise, participantCount);

      if (!itemHabitsMap.has(parsed.normalizedName)) {
        itemHabitsMap.set(parsed.normalizedName, {
          displayName: formatItemDisplayName(parsed.normalizedName),
          totalSpendPaise: 0,
          count: 0,
          qty: 0,
        });
      }
      const entry = itemHabitsMap.get(parsed.normalizedName)!;
      entry.totalSpendPaise += personalPaise;
      entry.count += 1;
      entry.qty += effQty;
    }

    let prevSpendingPaise = 0;
    for (const exp of previousExpenses) {
      const personalPaise =
        exp.isSplit && exp.splitDetails && typeof exp.splitDetails.personalExpenseInPaise === 'number'
          ? exp.splitDetails.personalExpenseInPaise
          : exp.amountInPaise;
      prevSpendingPaise += personalPaise;
    }

    const diffPaise = currentSpendingPaise - prevSpendingPaise;
    const percentageChange = prevSpendingPaise > 0
      ? Math.round(((currentSpendingPaise - prevSpendingPaise) / prevSpendingPaise) * 1000) / 10
      : null;

    // Top category
    const sortedCategories = Object.entries(categoryTotals)
      .map(([category, amountInPaise]) => ({
        category,
        amountInRupees: amountInPaise / 100,
        percentage: currentSpendingPaise > 0 ? Math.round((amountInPaise / currentSpendingPaise) * 100) : 0,
      }))
      .sort((a, b) => b.amountInRupees - a.amountInRupees);

    const topCategory = sortedCategories[0] || null;

    // Budget
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let userBudget = await Budget.findOne({ userId, monthKey: currentMonthKey, category: null });
    if (!userBudget) {
      userBudget = await Budget.findOne({ userId, monthKey: 'default', category: null });
    }

    let budgetSummary: {
      isConfigured: boolean;
      limitInRupees?: number;
      remainingInRupees?: number;
      percentageConsumed?: number;
      status?: 'within' | 'warning' | 'exceeded';
    } = { isConfigured: false };

    if (userBudget) {
      const limitPaise = userBudget.amountInPaise;
      const remainingPaise = limitPaise - currentSpendingPaise;
      const consumedPct = Math.round((currentSpendingPaise / limitPaise) * 100);
      budgetSummary = {
        isConfigured: true,
        limitInRupees: limitPaise / 100,
        remainingInRupees: remainingPaise / 100,
        percentageConsumed: consumedPct,
        status: currentSpendingPaise > limitPaise ? 'exceeded' : consumedPct >= 80 ? 'warning' : 'within',
      };
    }

    // Top item habit
    const topItem = Array.from(itemHabitsMap.values())
      .filter((i) => i.totalSpendPaise > 0)
      .sort((a, b) => b.totalSpendPaise - a.totalSpendPaise)[0] || null;

    // Build at most 2 high-value actionable insight cards
    const actionableInsights: Array<{
      id: string;
      title: string;
      text: string;
      type: 'comparison' | 'category' | 'budget' | 'item_habit';
      badgeText: string;
      linkTab?: string;
    }> = [];

    // Card 1: Comparison or Top Category
    if (percentageChange !== null && Math.abs(percentageChange) > 0) {
      const isUp = percentageChange > 0;
      actionableInsights.push({
        id: 'ov-comp',
        title: isUp ? 'Spending tracking higher than last month' : 'Spending tracking lower than last month',
        text: `Your personal spending is ${Math.abs(percentageChange)}% ${isUp ? 'higher' : 'lower'} compared with the equivalent period last month.`,
        type: 'comparison',
        badgeText: `${isUp ? '+' : ''}${percentageChange}% vs last month`,
        linkTab: 'insights',
      });
    } else if (topCategory && topCategory.percentage >= 25) {
      actionableInsights.push({
        id: 'ov-cat',
        title: `${topCategory.category} is your top expense`,
        text: `${topCategory.category} represents ${topCategory.percentage}% of your spending this month (₹${topCategory.amountInRupees.toLocaleString('en-IN')}).`,
        type: 'category',
        badgeText: `${topCategory.percentage}% of month`,
        linkTab: 'insights',
      });
    }

    // Card 2: Budget or Frequent Item
    if (budgetSummary.isConfigured && budgetSummary.limitInRupees) {
      const isExceeded = (budgetSummary.percentageConsumed || 0) > 100;
      actionableInsights.push({
        id: 'ov-budget',
        title: isExceeded ? 'Monthly budget limit reached' : `Budget is ${budgetSummary.percentageConsumed}% consumed`,
        text: isExceeded
          ? `You have exceeded your monthly budget ceiling by ₹${Math.abs(budgetSummary.remainingInRupees || 0).toLocaleString('en-IN')}.`
          : `₹${(budgetSummary.remainingInRupees || 0).toLocaleString('en-IN')} remaining of your ₹${budgetSummary.limitInRupees.toLocaleString('en-IN')} monthly target.`,
        type: 'budget',
        badgeText: `${budgetSummary.percentageConsumed}% used`,
        linkTab: 'insights',
      });
    } else if (topItem && topItem.count >= 2) {
      const discrete = isDiscreteItem(topItem.displayName.toLowerCase(), null);
      const finalQty = discrete ? Math.max(1, Math.round(topItem.qty)) : Math.round(topItem.qty * 10) / 10;
      const qtyLabel = formatQuantityWithItem(finalQty, topItem.displayName, null);
      actionableInsights.push({
        id: 'ov-item',
        title: `Frequent purchase: ${topItem.displayName}`,
        text: `Logged ${qtyLabel} across ${topItem.count} entries (₹${(topItem.totalSpendPaise / 100).toLocaleString('en-IN')} personal share).`,
        type: 'item_habit',
        badgeText: `${topItem.count} times this month`,
        linkTab: 'insights',
      });
    }

    res.status(200).json({
      success: true,
      data: {
        periodLabel: boundaries.periodLabel,
        hasExpenses: currentExpenses.length > 0,
        spendingThisMonthInRupees: currentSpendingPaise / 100,
        cashPaidThisMonthInRupees: cashPaidPaise / 100,
        transactionCount: currentExpenses.length,
        comparison: {
          previousSpendingInRupees: prevSpendingPaise / 100,
          differenceInRupees: Math.abs(diffPaise) / 100,
          signedDifferenceInRupees: diffPaise / 100,
          percentageChange,
          direction: diffPaise > 0 ? 'increased' : diffPaise < 0 ? 'decreased' : 'unchanged',
        },
        topCategory,
        budget: budgetSummary,
        actionableInsights: actionableInsights.slice(0, 2),
      },
    });
  } catch (error) {
    next(error);
  }
};

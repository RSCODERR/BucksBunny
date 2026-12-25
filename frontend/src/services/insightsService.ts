import { apiClient } from './apiClient';

export type InsightsDateRange = 'this-month' | 'last-month' | 'last-3-months' | 'last-6-months' | 'custom';

export interface InsightsPeriod {
  startDate: string;
  endDate: string;
  label: string;
  isPartial: boolean;
  partialNotice: string | null;
  elapsedDays: number;
}

export interface InsightsPreviousPeriod {
  startDate: string;
  endDate: string;
  label: string;
}

export interface PeriodComparison {
  currentSpendingInRupees: number;
  previousSpendingInRupees: number;
  differenceInRupees: number;
  signedDifferenceInRupees: number;
  percentageChange: number | null;
  direction: 'increased' | 'decreased' | 'unchanged';
  statusText: string;
  isPartialComparison: boolean;
}

export interface HighestCategoryItem {
  category: string;
  amountInRupees: number;
  percentage: number;
}

export interface InsightsSummary {
  totalPersonalSpendingInPaise: number;
  totalPersonalSpendingInRupees: number;
  totalCashPaidInPaise: number;
  totalCashPaidInRupees: number;
  totalBillTurnoverInRupees: number;
  transactionCount: number;
  averageDailySpendingInRupees: number;
  averageMonthlySpendingInRupees: number;
  isAverageMonthlyAvailable: boolean;
  highestCategory: HighestCategoryItem | null;
  comparison: PeriodComparison;
}

export interface CategoryBreakdownItem {
  category: string;
  amountInPaise: number;
  amountInRupees: number;
  percentage: number;
  transactionCount: number;
  expenseIds: string[];
  color: string;
}

export interface ItemHabitItem {
  normalizedName: string;
  displayName: string;
  totalPersonalSpendInPaise: number;
  totalPersonalSpendInRupees: number;
  totalEffectiveQuantity: number;
  unit: string | null;
  transactionCount: number;
  averageUnitCostInRupees: number;
  formattedQuantity?: string;
  isDiscrete?: boolean;
}

export interface BudgetPerformanceData {
  isConfigured: boolean;
  /** True when the month has its own plan, which is edited in Budgets. */
  isMonthlyPlan?: boolean;
  /** The month that the limit and percentage refer to. */
  periodLabel?: string;
  budgetLimitInPaise?: number;
  budgetLimitInRupees?: number;
  remainingInPaise?: number;
  remainingInRupees?: number;
  percentageConsumed?: number;
  status?: 'within' | 'warning' | 'exceeded';
}

export interface AiInsightItem {
  id: string;
  title: string;
  observation: string;
  whyItMatters: string;
  suggestion: string;
  period: string;
  type: 'spending' | 'category' | 'budget' | 'item_habit' | 'comparison';
  supportingMetricKeys: string[];
}

export interface AiInsightsPayload {
  source: 'ai' | 'deterministic';
  items: AiInsightItem[];
  /** Set when an AI limit or outage affected these notes. */
  notice: string | null;
}

export interface MonthlyTrendMonth {
  month: string;
  monthKey: string;
  amountInPaise: number;
  amountInRupees: number;
  transactionCount: number;
  isCurrentMonth: boolean;
}

export interface MonthlyTrendData {
  insufficientHistory: boolean;
  notice: string | null;
  months: MonthlyTrendMonth[];
}

export interface RecentSpendingItem {
  id: string;
  merchant: string;
  item: string;
  title: string;
  category: string;
  date: string;
  formattedDate: string;
  personalAmountInRupees: number;
  personalAmountInPaise: number;
  totalAmountInRupees: number;
  totalAmountInPaise: number;
  isSplit: boolean;
  payerType: 'YOU' | 'OTHER';
}

export interface InsightsData {
  range: InsightsDateRange;
  period: InsightsPeriod;
  previousPeriod: InsightsPreviousPeriod;
  hasAnyExpenses: boolean;
  hasPeriodExpenses: boolean;
  summary: InsightsSummary;
  budget: BudgetPerformanceData;
  categoryBreakdown: CategoryBreakdownItem[];
  itemHabits: ItemHabitItem[];
  monthlyTrend: MonthlyTrendData;
  recentExpenses: RecentSpendingItem[];
  aiInsights: AiInsightsPayload;
}

export interface InsightsApiResponse {
  success: boolean;
  data: InsightsData;
}

export interface ActionableInsightCard {
  id: string;
  title: string;
  text: string;
  type: 'comparison' | 'category' | 'budget' | 'item_habit';
  badgeText: string;
  linkTab?: string;
}

export interface OverviewInsightsData {
  periodLabel: string;
  hasExpenses: boolean;
  spendingThisMonthInRupees: number;
  cashPaidThisMonthInRupees: number;
  transactionCount: number;
  comparison: {
    previousSpendingInRupees: number;
    differenceInRupees: number;
    signedDifferenceInRupees: number;
    percentageChange: number | null;
    direction: 'increased' | 'decreased' | 'unchanged';
  };
  topCategory: {
    category: string;
    amountInRupees: number;
    percentage: number;
  } | null;
  budget: {
    isConfigured: boolean;
    limitInRupees?: number;
    remainingInRupees?: number;
    percentageConsumed?: number;
    status?: 'within' | 'warning' | 'exceeded';
  };
  actionableInsights: ActionableInsightCard[];
}

export interface OverviewInsightsApiResponse {
  success: boolean;
  data: OverviewInsightsData;
}

export const insightsService = {
  getInsights: async (
    range: InsightsDateRange = 'this-month',
    startDate?: string,
    endDate?: string
  ): Promise<InsightsApiResponse> => {
    const params = new URLSearchParams();
    params.set('range', range);
    if (range === 'custom') {
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
    }

    return apiClient<InsightsApiResponse>(`/insights?${params.toString()}`, {
      method: 'GET',
      timeoutMs: 14000, // The first view after a change can wait for the AI model
    });
  },

  getOverviewInsights: async (): Promise<OverviewInsightsApiResponse> => {
    return apiClient<OverviewInsightsApiResponse>('/insights/overview', {
      method: 'GET',
    });
  },
};

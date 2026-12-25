import { apiClient } from './apiClient';
import { ExpenseCategory } from './expenseService';

export type BudgetStatus = 'none' | 'within' | 'warning' | 'exceeded';
export type AllocationSource = 'ai' | 'manual' | 'starter';
export type BudgetAllocationMode = 'ai' | 'manual' | 'starter' | 'hybrid';

export interface FixedExpenseItem {
  id: string;
  label: string;
  amountInPaise?: number;
  amountInRupees: number;
  category: ExpenseCategory;
  isFromDetectedRecurring?: boolean;
}

export interface BudgetGoalInput {
  type?: string | null;
  targetSavingsInPaise?: number | null;
  targetSavingsInRupees?: number | null;
  notes?: string | null;
}

export interface CategoryAllocationView {
  category: ExpenseCategory;
  allocatedInPaise: number;
  allocatedInRupees: number;
  spentInPaise: number;
  spentInRupees: number;
  remainingInPaise: number;
  remainingInRupees: number;
  percentageConsumed: number;
  status: 'within' | 'warning' | 'exceeded';
  transactionCount: number;
  source: AllocationSource;
  rationale?: string | null;
  historicalAverageInRupees: number;
  lastMonthInRupees: number;
  trendDirection: 'up' | 'down' | 'stable';
  trendPercentage: number | null;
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

export interface PeriodTiming {
  isCurrentMonth: boolean;
  isPastMonth: boolean;
  isFutureMonth: boolean;
  daysElapsed: number;
  totalDaysInMonth: number;
  daysRemaining: number;
  todayIsoDate: string;
}

export interface BudgetPlanDetail {
  id: string;
  monthKey: string;
  month: number;
  year: number;
  overallLimitInPaise: number;
  overallLimitInRupees: number;
  hasCategoryAllocations: boolean;
  categoryBreakdown: CategoryAllocationView[];
  fixedExpenses: FixedExpenseItem[];
  goal: BudgetGoalInput | null;
  allocationMeta: {
    mode: BudgetAllocationMode;
    isAiRecommended: boolean;
    hasManualEdits: boolean;
    summary?: string | null;
    adviceNotes?: string[];
    promptVersion?: string | null;
    generatedAt?: string | null;
  } | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetData {
  isConfigured: boolean;
  id?: string;
  monthKey: string;
  budgetLimitInPaise: number;
  budgetLimitInRupees: number;
  spentInPaise: number;
  spentInRupees: number;
  remainingInPaise: number;
  remainingInRupees: number;
  percentageConsumed: number;
  status: BudgetStatus;
  period?: {
    monthKey: string;
    year: number;
    month: number;
    label: string;
  };
  periodTiming?: PeriodTiming;
  budget?: BudgetPlanDetail | null;
  actualSpending?: {
    monthKey: string;
    totalSpentInPaise: number;
    totalSpentInRupees: number;
    transactionCount: number;
    byCategory: Record<
      ExpenseCategory,
      {
        category: ExpenseCategory;
        spentInPaise: number;
        spentInRupees: number;
        transactionCount: number;
      }
    >;
  };
  historySummary?: {
    monthsAnalyzedCount: number;
    analyzedMonthKeys: string[];
    totalExpenseCount: number;
    averageMonthlyTotalInPaise: number;
    averageMonthlyTotalRupees: number;
    confidence: 'none' | 'low' | 'moderate' | 'high';
    hasSufficientHistory: boolean;
    categories: Array<{
      category: ExpenseCategory;
      averageMonthlyPaise: number;
      averageMonthlyRupees: number;
      lastMonthPaise: number;
      lastMonthRupees: number;
      trendDirection: 'up' | 'down' | 'stable';
      trendPercentage: number | null;
      transactionCount: number;
    }>;
  };
  detectedRecurring?: DetectedRecurringCandidate[];
}

export interface BudgetApiResponse {
  success: boolean;
  data: BudgetData;
}

export interface BudgetRecommendationItem {
  categoryId: ExpenseCategory;
  recommendedAmountInPaise: number;
  recommendedAmountInRupees: number;
  supportingHistoricalAverageInRupees: number;
  action: 'increase' | 'reduce' | 'maintain' | 'starter';
  explanation: string;
}

export interface BudgetRecommendationResponse {
  success: boolean;
  data: {
    monthKey: string;
    overallBudgetInPaise: number;
    overallBudgetInRupees: number;
    source: 'ai' | 'deterministic' | 'starter';
    isStarterSuggestion: boolean;
    monthsAnalyzedCount: number;
    confidence: string;
    overallExplanation: string;
    adviceNotes: string[];
    allocations: BudgetRecommendationItem[];
    promptVersion: string;
    generatedAt: string;
    isApproved: boolean;
    cached?: boolean;
    /** Set when an AI limit or outage affected this result. */
    notice?: string | null;
    detectedRecurring: DetectedRecurringCandidate[];
  };
}

export interface BudgetAdviceSection {
  id: string;
  title: string;
  detail: string;
  category?: ExpenseCategory | null;
  topic: 'largest' | 'trend' | 'savings' | 'realism' | 'fixed' | 'goal';
}

export interface BudgetAdviceResponse {
  success: boolean;
  data: {
    advice: {
      monthKey: string;
      source: 'ai' | 'deterministic';
      summary: string;
      sections: BudgetAdviceSection[];
      generatedAt: string;
      cached?: boolean;
      notice?: string | null;
    } | null;
  };
}

export interface BudgetHistoryItem {
  id: string;
  monthKey: string;
  label: string;
  budgetLimitInPaise: number;
  budgetLimitInRupees: number;
  spentInPaise: number;
  spentInRupees: number;
  remainingInPaise: number;
  remainingInRupees: number;
  percentageConsumed: number;
  status: 'within' | 'warning' | 'exceeded';
  exceededCategoriesCount: number;
  allocationMode: BudgetAllocationMode;
  categories: Array<{
    category: ExpenseCategory;
    allocatedInPaise: number;
    allocatedInRupees: number;
    spentInPaise: number;
    spentInRupees: number;
    remainingInPaise: number;
    remainingInRupees: number;
    percentageConsumed: number;
    status: 'within' | 'warning' | 'exceeded';
  }>;
  updatedAt: string;
}

export interface BudgetHistoryResponse {
  success: boolean;
  data: {
    history: BudgetHistoryItem[];
    mostExceededCategories: Array<{
      category: string;
      exceededCount: number;
      monthsTracked: number;
    }>;
  };
}

export interface SaveBudgetPlanPayload {
  monthKey: string;
  overallBudgetInPaise: number;
  allocations: Array<{
    category: ExpenseCategory;
    allocatedInPaise: number;
    source: AllocationSource;
    rationale?: string | null;
  }>;
  fixedExpenses?: Array<{
    id: string;
    label: string;
    amountInPaise: number;
    category: ExpenseCategory;
    isFromDetectedRecurring?: boolean;
  }>;
  goal?: {
    type?: string | null;
    targetSavingsInPaise?: number | null;
    notes?: string | null;
  } | null;
  allocationMeta?: {
    mode: BudgetAllocationMode;
    isAiRecommended: boolean;
    hasManualEdits: boolean;
    summary?: string | null;
    adviceNotes?: string[];
    promptVersion?: string | null;
    generatedAt?: string | null;
  };
}

export const budgetService = {
  getBudget: async (monthKey?: string): Promise<BudgetApiResponse> => {
    const params = new URLSearchParams();
    if (monthKey) params.set('monthKey', monthKey);
    const query = params.toString() ? `?${params.toString()}` : '';
    return apiClient<BudgetApiResponse>(`/budgets${query}`, {
      method: 'GET',
    });
  },

  upsertBudget: async (
    amountInRupees: number,
    monthKey: string = 'default'
  ): Promise<BudgetApiResponse> => {
    return apiClient<BudgetApiResponse>('/budgets', {
      method: 'POST',
      body: JSON.stringify({
        amountInRupees,
        monthKey,
      }),
    });
  },

  recommendAllocations: async (payload: {
    monthKey: string;
    overallBudgetInPaise: number;
    fixedExpenses?: Array<{
      id: string;
      label: string;
      amountInPaise: number;
      category: ExpenseCategory;
      isFromDetectedRecurring?: boolean;
    }>;
    goal?: {
      type?: string | null;
      targetSavingsInPaise?: number | null;
      notes?: string | null;
    } | null;
    forceRegenerate?: boolean;
  }): Promise<BudgetRecommendationResponse> => {
    return apiClient<BudgetRecommendationResponse>('/budgets/recommend', {
      method: 'POST',
      timeoutMs: 16000,
      body: JSON.stringify(payload),
    });
  },

  saveBudgetPlan: async (payload: SaveBudgetPlanPayload): Promise<BudgetApiResponse> => {
    return apiClient<BudgetApiResponse>('/budgets', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  getBudgetAdvice: async (monthKey: string): Promise<BudgetAdviceResponse> => {
    const params = new URLSearchParams({ monthKey });
    return apiClient<BudgetAdviceResponse>(`/budgets/advice?${params.toString()}`, {
      method: 'GET',
      timeoutMs: 14000,
    });
  },

  getBudgetHistory: async (): Promise<BudgetHistoryResponse> => {
    return apiClient<BudgetHistoryResponse>('/budgets/history', {
      method: 'GET',
    });
  },
};

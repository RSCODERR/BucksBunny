import { apiClient } from './apiClient';

export interface BudgetData {
  isConfigured: boolean;
  id?: string;
  monthKey?: string;
  budgetLimitInPaise: number;
  budgetLimitInRupees: number;
  spentInPaise: number;
  spentInRupees: number;
  remainingInPaise: number;
  remainingInRupees: number;
  percentageConsumed: number;
  status: 'none' | 'within' | 'warning' | 'exceeded';
}

export interface BudgetApiResponse {
  success: boolean;
  data: BudgetData;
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

  upsertBudget: async (amountInRupees: number, monthKey: string = 'default'): Promise<BudgetApiResponse> => {
    return apiClient<BudgetApiResponse>('/budgets', {
      method: 'POST',
      body: JSON.stringify({
        amountInRupees,
        monthKey,
      }),
    });
  },
};

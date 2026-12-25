import { toLocalTimeInput } from '../utils/dateTime';
import { apiClient } from './apiClient';
import { ApiResponse } from '../types/api';
import { ExpenseCategory, PaymentMethod } from './expenseService';

export interface QuickAddItem {
  id: string;
  label: string;
  amountInPaise: number;
  amountInRupees: number;
  category: ExpenseCategory;
  merchant: string;
  item: string;
  paymentMethod: PaymentMethod;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateQuickAddPayload {
  label: string;
  amount: number;
  category: ExpenseCategory;
  merchant?: string;
  item?: string;
  paymentMethod?: PaymentMethod;
}

export interface UpdateQuickAddPayload {
  label?: string;
  amount?: number;
  category?: ExpenseCategory;
  merchant?: string;
  item?: string;
  paymentMethod?: PaymentMethod;
}

export interface TriggerQuickAddResponse {
  message: string;
  expense: {
    id: string;
    title: string;
    amountInPaise: number;
    amountInRupees: number;
    category: string;
    date: string;
  };
  preset: QuickAddItem;
}

export const quickAddService = {
  getItems: async (): Promise<
    ApiResponse<{ items: QuickAddItem[]; maxItems: number }>
  > => {
    return apiClient<ApiResponse<{ items: QuickAddItem[]; maxItems: number }>>(
      '/quick-adds',
      { method: 'GET' }
    );
  },

  createItem: async (
    payload: CreateQuickAddPayload
  ): Promise<ApiResponse<{ item: QuickAddItem }>> => {
    return apiClient<ApiResponse<{ item: QuickAddItem }>>('/quick-adds', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateItem: async (
    id: string,
    payload: UpdateQuickAddPayload
  ): Promise<ApiResponse<{ item: QuickAddItem }>> => {
    return apiClient<ApiResponse<{ item: QuickAddItem }>>(
      `/quick-adds/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  deleteItem: async (
    id: string
  ): Promise<ApiResponse<{ id: string; message: string }>> => {
    return apiClient<ApiResponse<{ id: string; message: string }>>(
      `/quick-adds/${id}`,
      {
        method: 'DELETE',
      }
    );
  },

  triggerItem: async (
    id: string
  ): Promise<ApiResponse<TriggerQuickAddResponse>> => {
    return apiClient<ApiResponse<TriggerQuickAddResponse>>(
      `/quick-adds/${id}/trigger`,
      {
        method: 'POST',
        body: JSON.stringify({ time: toLocalTimeInput() }),
      }
    );
  },
};

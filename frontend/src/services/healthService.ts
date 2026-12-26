import { apiClient } from './apiClient';
import { HealthResponse } from '../types/api';

export const healthService = {
  checkHealth: async (): Promise<HealthResponse> => {
    return apiClient<HealthResponse>('/health');
  },

  /** Starts a sleeping server in the background. Failure is fine: real requests report their own. */
  wakeServer: (): void => {
    apiClient<HealthResponse>('/health', { quiet: true }).catch(() => undefined);
  },
};

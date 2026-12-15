import { env } from '../config/env';

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
}

export class ApiError extends Error {
  public statusCode: number;
  public details?: unknown;

  constructor(message: string, statusCode = 500, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { timeoutMs = 8000, headers, ...restOptions } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${env.apiBaseUrl}${cleanEndpoint}`;

  const token = typeof window !== 'undefined' ? localStorage.getItem('bucksbunny_token') : null;
  const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

  try {
    const response = await fetch(url, {
      ...restOptions,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...authHeaders,
        ...headers,
      },
      signal: controller.signal,
    });

    const isJson = response.headers.get('content-type')?.includes('application/json');
    const data = isJson ? await response.json() : null;

    if (!response.ok) {
      if (
        response.status === 401 &&
        token &&
        !cleanEndpoint.startsWith('/auth/signin') &&
        !cleanEndpoint.startsWith('/auth/signup')
      ) {
        try {
          localStorage.removeItem('bucksbunny_token');
          localStorage.removeItem('bucksbunny_user');
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('bucksbunny:unauthorized'));
          }
        } catch {
          // ignore storage errors
        }
      }

      const errorMessage = data?.error?.message || `HTTP ${response.status}: ${response.statusText}`;
      throw new ApiError(errorMessage, response.status, data?.error?.details);
    }

    return data as T;
  } catch (error: unknown) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(`Request timeout after ${timeoutMs}ms for ${cleanEndpoint}`, 408);
    }

    const message = error instanceof Error ? error.message : 'Unknown network failure';
    throw new ApiError(
      `Unable to reach backend API at ${url}. (${message})`,
      0
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

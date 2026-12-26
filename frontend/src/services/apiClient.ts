import { env } from '../config/env';
import { markServerAwake, mayBeAsleep, WAKE_TIMEOUT_MS, watchForWaking } from './serverWake';

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  /** Do not show the "Starting the server" notice for this request. */
  quiet?: boolean;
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
  const { timeoutMs = 8000, quiet = false, headers, ...restOptions } = options;

  const controller = new AbortController();
  // A sleeping server holds the request while it starts. Waiting longer is safer than sending
  // again, which could save the same expense twice.
  const asleep = mayBeAsleep();
  const timeoutId = setTimeout(
    () => controller.abort(),
    asleep ? Math.max(timeoutMs, WAKE_TIMEOUT_MS) : timeoutMs
  );
  const stopWatching = asleep && !quiet ? watchForWaking() : null;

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
    if (isJson) markServerAwake(); // The host's own error pages are not JSON

    if (!response.ok) {
      if (
        response.status === 401 &&
        token &&
        token === localStorage.getItem('bucksbunny_token') && // Not one that has since been replaced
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
      throw new ApiError('BucksBunny is taking too long to respond. Please try again.', 408);
    }

    throw new ApiError(
      'Could not reach BucksBunny. Check your internet connection and try again.',
      0
    );
  } finally {
    clearTimeout(timeoutId);
    stopWatching?.();
  }
}

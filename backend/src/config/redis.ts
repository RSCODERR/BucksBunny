import { createClient } from 'redis';
import { env } from './env';

/**
 * Optional shared Redis connection.
 *
 * Redis holds only disposable data: saved AI answers, usage counters and short locks.
 * Financial records always come from MongoDB. When REDIS_URL is missing or Redis is
 * unreachable, the shared store uses this server's memory instead, so limits still apply.
 */
function buildClient(url: string) {
  return createClient({
    url,
    RESP: 2,
    // Fail at once while disconnected, so requests use the memory fallback instead of queueing
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 5000,
      reconnectStrategy: (retries: number) => Math.min(500 * 2 ** retries, 30_000),
    },
  });
}

export type RedisConnection = ReturnType<typeof buildClient>;

let client: RedisConnection | null = null;
let outageLogged = false;

export function connectToRedis(): void {
  if (!env.REDIS_URL) {
    console.log('[Cache] REDIS_URL is not set. Using in-memory storage, which is cleared on restart.');
    return;
  }

  client = buildClient(env.REDIS_URL);
  client.on('ready', () => {
    outageLogged = false;
    console.log('[Cache] Redis connection established.');
  });
  client.on('error', (err: Error) => {
    // The client retries on its own, so report each outage once rather than on every attempt
    if (!outageLogged) {
      outageLogged = true;
      console.warn(`[Cache] Redis is unavailable, using memory until it returns: ${err.message || err.name}`);
    }
  });
  client.connect().catch(() => undefined); // Failures are reported by the error listener above
}

/** The client when it can serve commands right now, otherwise null. */
export function getRedis(): RedisConnection | null {
  return client?.isReady ? client : null;
}

export function getCacheStatus(): { store: 'redis' | 'memory'; redisConfigured: boolean } {
  return { store: getRedis() ? 'redis' : 'memory', redisConfigured: Boolean(env.REDIS_URL) };
}

/** Writes one short-lived value, so Redis sees real use and is not archived as inactive. */
export async function checkRedis(): Promise<'ok' | 'unavailable' | 'not configured'> {
  if (!env.REDIS_URL) return 'not configured';
  const redis = getRedis();
  if (!redis) return 'unavailable';
  try {
    await Promise.race([
      redis.set('bb:v1:last-check', new Date().toISOString(), { expiration: { type: 'EX', value: 7 * 86_400 } }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out')), 3000).unref()),
    ]);
    return 'ok';
  } catch {
    return 'unavailable';
  }
}

export function disconnectFromRedis(): void {
  client?.destroy();
  client = null;
}

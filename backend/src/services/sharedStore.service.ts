import { getRedis, RedisConnection } from '../config/redis';

/**
 * Small key-value store shared by the AI cache and the rate limiters.
 * Uses Redis when it is available and this process's memory when it is not.
 */

const COMMAND_TIMEOUT_MS = 1000;
const MAX_MEMORY_ENTRIES = 5000;
const PREFIX = 'bb:v1:';

export interface CounterState {
  count: number;
  resetInSeconds: number;
}

export interface CounterSpec {
  key: string;
  windowSeconds: number;
}

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const memory = new Map<string, MemoryEntry>();

function memoryGet(key: string): MemoryEntry | null {
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry;
}

function memorySet(key: string, value: string, ttlSeconds: number): void {
  if (!memory.has(key) && memory.size >= MAX_MEMORY_ENTRIES) {
    const now = Date.now();
    for (const [k, entry] of memory) {
      if (entry.expiresAt <= now) memory.delete(k);
    }
    // Still full: drop the oldest entries, which a Map keeps first
    for (const k of memory.keys()) {
      if (memory.size < MAX_MEMORY_ENTRIES) break;
      memory.delete(k);
    }
  }
  memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

/** Runs a Redis command with a deadline, or the memory version when Redis cannot answer. */
async function withRedis<T>(
  run: (redis: RedisConnection) => Promise<T>,
  fallback: () => T
): Promise<T> {
  const redis = getRedis();
  if (!redis) return fallback();

  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      run(redis),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Redis command timed out')), COMMAND_TIMEOUT_MS);
      }),
    ]);
  } catch (err) {
    console.warn(`[Cache] Redis command failed, using memory: ${(err as Error).message}`);
    return fallback();
  } finally {
    clearTimeout(timer);
  }
}

const userIndexKey = (userId: string) => `${PREFIX}user-keys:${userId}`;

export const sharedStore = {
  get(key: string): Promise<string | null> {
    const k = PREFIX + key;
    return withRedis(
      (redis) => redis.get(k),
      () => memoryGet(k)?.value ?? null
    );
  },

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    const k = PREFIX + key;
    await withRedis<unknown>(
      (redis) => redis.set(k, value, { expiration: { type: 'EX', value: ttlSeconds } }),
      () => memorySet(k, value, ttlSeconds)
    );
  },

  /** Saves a value that belongs to a user, so deleteUserData can find and remove it. */
  async setForUser(userId: string, key: string, value: string, ttlSeconds: number): Promise<void> {
    const k = PREFIX + key;
    const index = userIndexKey(userId);
    await withRedis<unknown>(
      (redis) =>
        redis
          .multi()
          .set(k, value, { expiration: { type: 'EX', value: ttlSeconds } })
          .sAdd(index, k)
          .expire(index, ttlSeconds)
          .exec(),
      () => memorySet(k, value, ttlSeconds)
    );
  },

  /** Removes everything saved with setForUser. Keys must contain the user id. */
  async deleteUserData(userId: string): Promise<void> {
    for (const k of memory.keys()) {
      if (k.includes(`:${userId}:`)) memory.delete(k);
    }
    const index = userIndexKey(userId);
    await withRedis<unknown>(
      async (redis) => redis.del([...(await redis.sMembers(index)), index]),
      () => undefined
    );
  },

  /** Takes a short lock. Returns false when someone else holds it. */
  acquire(key: string, ttlSeconds: number): Promise<boolean> {
    const k = PREFIX + key;
    return withRedis(
      async (redis) =>
        (await redis.set(k, '1', {
          condition: 'NX',
          expiration: { type: 'EX', value: ttlSeconds },
        })) === 'OK',
      () => {
        if (memoryGet(k)) return false;
        memorySet(k, '1', ttlSeconds);
        return true;
      }
    );
  },

  async delete(key: string): Promise<void> {
    const k = PREFIX + key;
    memory.delete(k);
    await withRedis<unknown>((redis) => redis.del(k), () => undefined);
  },

  /** Reads counters without changing them. */
  readCounters(specs: CounterSpec[]): Promise<CounterState[]> {
    return withRedis(
      async (redis) => {
        const multi = redis.multi();
        for (const s of specs) multi.get(PREFIX + s.key).ttl(PREFIX + s.key);
        const replies = (await multi.exec()) as unknown[];
        return specs.map((s, i) => toCounter(replies[i * 2], replies[i * 2 + 1], s));
      },
      () =>
        specs.map((s) => {
          const entry = memoryGet(PREFIX + s.key);
          return {
            count: entry ? Number(entry.value) : 0,
            resetInSeconds: entry ? secondsUntil(entry.expiresAt) : s.windowSeconds,
          };
        })
    );
  },

  /** Adds one to each counter. A counter's window starts at its first use and is never extended. */
  incrementCounters(specs: CounterSpec[]): Promise<CounterState[]> {
    return withRedis(
      async (redis) => {
        const multi = redis.multi();
        for (const s of specs) {
          const k = PREFIX + s.key;
          multi
            .set(k, '0', { condition: 'NX', expiration: { type: 'EX', value: s.windowSeconds } })
            .incr(k)
            .ttl(k);
        }
        const replies = (await multi.exec()) as unknown[];
        return specs.map((s, i) => toCounter(replies[i * 3 + 1], replies[i * 3 + 2], s));
      },
      () =>
        specs.map((s) => {
          const k = PREFIX + s.key;
          const entry = memoryGet(k);
          if (!entry) {
            memorySet(k, '1', s.windowSeconds);
            return { count: 1, resetInSeconds: s.windowSeconds };
          }
          entry.value = String(Number(entry.value) + 1);
          return { count: Number(entry.value), resetInSeconds: secondsUntil(entry.expiresAt) };
        })
    );
  },
};

function secondsUntil(timestamp: number): number {
  return Math.max(1, Math.ceil((timestamp - Date.now()) / 1000));
}

function toCounter(count: unknown, ttl: unknown, spec: CounterSpec): CounterState {
  const seconds = Number(ttl);
  return { count: Number(count) || 0, resetInSeconds: seconds > 0 ? seconds : spec.windowSeconds };
}

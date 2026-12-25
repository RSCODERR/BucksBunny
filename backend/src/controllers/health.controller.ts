import { Request, Response } from 'express';
import { checkDatabase, getDatabaseStatus } from '../config/database';
import { checkRedis, getCacheStatus } from '../config/redis';
import { env } from '../config/env';

export const getHealth = (_req: Request, res: Response): void => {
  const dbStatus = getDatabaseStatus();

  res.status(200).json({
    success: true,
    data: {
      name: 'BucksBunny API',
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      environment: env.NODE_ENV,
      database: dbStatus,
      cache: getCacheStatus(),
    },
  });
};

const READY_CACHE_MS = 10_000;
let readiness: { at: number; result: Promise<{ database: string; redis: string }> } | null = null;

/**
 * GET /api/v1/health/ready
 * Contacts MongoDB and Redis for real. Used by the scheduled script in /wake-up.
 * The route is public, so results are reused briefly to keep repeated calls cheap.
 */
export const getReadiness = async (_req: Request, res: Response): Promise<void> => {
  if (!readiness || Date.now() - readiness.at > READY_CACHE_MS) {
    readiness = {
      at: Date.now(),
      result: Promise.all([checkDatabase(), checkRedis()]).then(([database, redis]) => ({ database, redis })),
    };
  }
  const data = await readiness.result;
  const isReady = data.database === 'ok'; // The API works without Redis

  res.status(isReady ? 200 : 503).json({ success: isReady, data });
};

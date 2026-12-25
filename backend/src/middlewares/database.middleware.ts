import { NextFunction, Request, Response } from 'express';
import { getDatabaseStatus } from '../config/database';
import { AppError } from '../errors/AppError';

/** Answers at once while the database is unreachable, instead of leaving the request waiting. */
export const requireDatabase = (_req: Request, _res: Response, next: NextFunction): void => {
  if (getDatabaseStatus().isConnected) return next();
  next(new AppError('BucksBunny cannot reach its database right now. Please try again in a minute.', 503));
};

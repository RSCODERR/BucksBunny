import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import { sharedStore } from '../services/sharedStore.service';
import { formatWait } from '../utils/formatWait';

let proxyWarningLogged = false;

/**
 * The visitor's network address, or null when it cannot be known.
 * Behind an unconfigured proxy every visitor looks the same, and limiting that one
 * address would lock everybody out together.
 */
function getClientAddress(req: Request): string | null {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded && env.TRUST_PROXY_HOPS === 0) {
    if (!proxyWarningLogged) {
      proxyWarningLogged = true;
      const hops = String(forwarded).split(',').length;
      console.warn(
        `[RateLimit] This server is behind a proxy, but TRUST_PROXY_HOPS is not set, so limits per network address are off. ` +
          `This request passed through ${hops} (set TRUST_PROXY_HOPS=${hops} if it came from an ordinary browser).`
      );
    }
    return null;
  }

  const ip = (req.ip || '').replace(/^::ffff:/, '');
  if (!ip.includes(':')) return ip || null;

  // One IPv6 customer usually controls a whole /64 network, so count that as one visitor
  const [head, tail] = ip.split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const gap = tail === undefined ? [] : Array(Math.max(0, 8 - start.length - end.length)).fill('0');
  return [...start, ...gap, ...end].slice(0, 4).join(':');
}

/** Emails and addresses are stored only as keyed hashes. */
function hashIdentity(value: string): string {
  return crypto.createHmac('sha256', env.AUTH_SECRET).update(value).digest('hex').slice(0, 32);
}

interface RateLimitOptions {
  name: string;
  limit: number;
  windowSeconds: number;
  /** What is being limited, or null to skip this request. */
  identify: (req: Request) => string | null;
}

export function rateLimit({ name, limit, windowSeconds, identify }: RateLimitOptions) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const identity = identify(req);
      if (!identity) return next();

      const [state] = await sharedStore.incrementCounters([
        { key: `limit:${name}:${hashIdentity(identity)}`, windowSeconds },
      ]);
      if (state.count > limit) {
        res.setHeader('Retry-After', String(state.resetInSeconds));
        throw new AppError(
          `Too many attempts. Please try again in ${formatWait(state.resetInSeconds)}.`,
          429,
          { retryAfterSeconds: state.resetInSeconds }
        );
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

const readField = (req: Request, field: string): string | null => {
  const value: unknown = req.body?.[field];
  return typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : null;
};

export const byAddress = getClientAddress;

/** For routes that come after authenticateUser. */
export const byUser = (req: Request): string | null => req.user?.id ?? null;

export const byEmail = (req: Request): string | null => readField(req, 'email');

/** Includes the address, so a stranger cannot lock someone else out of their account. */
export const bySignInAccount = (req: Request): string | null => {
  const identifier = readField(req, 'identifier');
  return identifier && `${identifier}|${getClientAddress(req) ?? 'unknown'}`;
};

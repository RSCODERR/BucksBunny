import { Request, Response, NextFunction } from 'express';
import { AppError } from '../errors/AppError';
import { User } from '../models/User';
import { verifyAuthToken, AuthTokenPayload } from '../utils/auth.token';

export interface AuthenticatedUser {
  id: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export const authenticateUser = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required. Please sign in to continue.', 401);
    }

    const token = authHeader.split(' ')[1];
    const payload: AuthTokenPayload | null = verifyAuthToken(token);

    if (!payload) {
      throw new AppError('Session expired or invalid authentication token. Please sign in again.', 401);
    }

    // A signed token outlives a deleted account, so confirm the account still exists
    const user = await User.findById(payload.id, 'sessionVersion').lean();
    if (!user) {
      throw new AppError('This account no longer exists. Please sign in again.', 401);
    }

    // Resetting the password raises the account's version, which ends every earlier session
    if ((payload.sessionVersion ?? 0) !== (user.sessionVersion ?? 0)) {
      throw new AppError('Your password was changed. Please sign in again.', 401);
    }

    req.user = {
      id: payload.id,
      email: payload.email,
    };

    next();
  } catch (error) {
    next(error);
  }
};

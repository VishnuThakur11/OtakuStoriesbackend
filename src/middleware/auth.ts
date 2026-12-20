import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, type UserRole } from '../models/User.js';
import { AppError } from '../utils/asyncHandler.js';

export const AUTH_COOKIE_NAME = 'otaku_story_token';

export interface AuthUserPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
    }
  }
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
  if (cookieToken) return cookieToken;

  return null;
}

async function resolveVerifiedUser(token: string): Promise<AuthUserPayload | null> {
  const decoded = jwt.verify(token, env.JWT_SECRET) as AuthUserPayload;
  if (!decoded?.userId) return null;

  const user = await User.findById(decoded.userId)
    .select('name email role status')
    .lean();

  if (!user || user.status === 'suspended') {
    return null;
  }

  return {
    userId: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

/**
 * Populates req.user when a valid active JWT is present, without failing on anonymous requests.
 */
export async function attachUser(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    const verified = await resolveVerifiedUser(token);
    if (verified) {
      req.user = verified;
    }
  } catch {
    // Ignore invalid/expired token for optional auth routes
  }
  next();
}

/**
 * Requires a valid authenticated session backed by an active user record.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    next(new AppError(401, 'Authentication required'));
    return;
  }

  try {
    const verified = await resolveVerifiedUser(token);
    if (!verified) {
      next(new AppError(401, 'Account is suspended or no longer active'));
      return;
    }
    req.user = verified;
    next();
  } catch {
    next(new AppError(401, 'Invalid or expired session'));
  }
}

/**
 * Restricts route access to one of the specified user roles.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, 'You do not have permission to perform this action'));
      return;
    }
    next();
  };
}

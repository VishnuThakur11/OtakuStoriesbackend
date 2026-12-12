import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { UserRole } from '../models/User.js';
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

/**
 * Populates req.user when a valid JWT is present, without failing on anonymous requests.
 */
export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthUserPayload;
    req.user = decoded;
  } catch {
    // Ignore invalid/expired token for optional auth routes
  }
  next();
}

/**
 * Requires a valid authenticated session.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    next(new AppError(401, 'Authentication required'));
    return;
  }

  try {
    req.user = jwt.verify(token, env.JWT_SECRET) as AuthUserPayload;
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

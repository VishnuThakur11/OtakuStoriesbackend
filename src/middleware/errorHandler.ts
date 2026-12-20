import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../utils/asyncHandler.js';

/**
 * Formats application, validation, and upload errors into uniform JSON payloads.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.flatten().fieldErrors,
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the allowed size limit'
        : err.message;
    res.status(400).json({ error: message });
    return;
  }

  if (
    err &&
    typeof err === 'object' &&
    'name' in err &&
    (err as { name?: string }).name === 'CastError'
  ) {
    res.status(400).json({ error: 'Invalid resource identifier' });
    return;
  }

  if (
    err &&
    typeof err === 'object' &&
    'code' in err &&
    (err as { code?: number }).code === 11000
  ) {
    res.status(409).json({ error: 'A matching record already exists' });
    return;
  }

  console.error('Unhandled backend error:', err);
  res.status(500).json({ error: 'Internal server error' });
}

import type { NextFunction, Request, Response } from 'express';

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strips MongoDB query operators ($-prefixed keys), dotted paths, and
 * prototype-pollution keys from untrusted JSON objects in-place.
 */
function stripUnsafeKeys(value: unknown, depth = 0): void {
  if (!value || typeof value !== 'object' || depth > 12) return;

  if (Array.isArray(value)) {
    for (const item of value) {
      stripUnsafeKeys(item, depth + 1);
    }
    return;
  }

  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key.startsWith('$') || key.includes('.') || BLOCKED_KEYS.has(key)) {
      delete record[key];
    } else {
      stripUnsafeKeys(record[key], depth + 1);
    }
  }
}

/**
 * Express middleware defending against NoSQL operator injection and prototype pollution.
 */
export function sanitizeRequestInputs(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    stripUnsafeKeys(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    stripUnsafeKeys(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    stripUnsafeKeys(req.params);
  }
  next();
}

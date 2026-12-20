import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { login, logout, me, register } from '../controllers/auth.controller.js';
import { attachUser } from '../middleware/auth.js';

const router = Router();

const authAttemptLimiter =
  env.NODE_ENV === 'test'
    ? (_req: unknown, _res: unknown, next: () => void) => next()
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 25,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' },
      });

router.post('/register', authAttemptLimiter, register);
router.post('/login', authAttemptLimiter, login);
router.post('/logout', logout);
router.get('/me', attachUser, me);

export default router;

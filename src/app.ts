import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { sanitizeRequestInputs } from './middleware/security.js';
import authRoutes from './routes/auth.routes.js';
import mediaRoutes from './routes/media.routes.js';
import novelRoutes from './routes/novel.routes.js';
import progressRoutes from './routes/progress.routes.js';
import userRoutes from './routes/user.routes.js';
import videoRoutes from './routes/video.routes.js';
import { AppError } from './utils/asyncHandler.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  // Required behind Render/Railway/Vercel/Nginx reverse proxies for rate-limiting & secure cookies
  app.set('trust proxy', 1);

  app.use(
    helmet({
      // Allow separate frontend origin (:3000) to embed uploaded novel images
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, '');
        if (env.ALLOWED_ORIGINS.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, `Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  app.use(sanitizeRequestInputs);

  if (env.NODE_ENV !== 'test') {
    app.use(
      '/api',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 300,
        standardHeaders: true,
        legacyHeaders: false,
      })
    );
  }

  app.use(
    '/uploads',
    express.static(env.UPLOAD_PATH, {
      maxAge: '7d',
      etag: true,
      immutable: true,
    })
  );

  app.get('/', (_req, res) => {
    res.json({
      ok: true,
      service: 'otaku-story-backend',
      health: '/api/health',
    });
  });

  app.get('/api/health', async (_req, res) => {
    let dbConnected = mongoose.connection.readyState === 1;
    let dbError: string | undefined;

    if (!dbConnected) {
      try {
        await connectDatabase();
        dbConnected = mongoose.connection.readyState === 1;
      } catch (err) {
        dbError = err instanceof Error ? err.message : 'Database connection failed';
      }
    }

    res.status(dbConnected ? 200 : 503).json({
      ok: dbConnected,
      service: 'otaku-story-backend',
      dbConnected,
      ...(dbError ? { dbError } : {}),
      ...(env.ENV_WARNINGS.length > 0 ? { envWarnings: env.ENV_WARNINGS } : {}),
      storageProvider: env.IS_CLOUDINARY_CONFIGURED ? 'cloudinary' : 'local-fallback',
    });
  });

  // Lazily ensure MongoDB is connected in serverless environments (OPTIONS preflight & /api/health stay unblocked)
  app.use('/api', async (req, _res, next) => {
    if (req.method === 'OPTIONS' || mongoose.connection.readyState === 1) {
      next();
      return;
    }
    try {
      await connectDatabase();
      next();
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/novels', novelRoutes);
  app.use('/api/media', mediaRoutes);
  app.use('/api/progress', progressRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/videos', videoRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;

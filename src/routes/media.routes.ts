import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import {
  deleteMedia,
  listMediaAdmin,
  uploadImage,
  uploadVideo,
} from '../controllers/media.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { imageUploadMiddleware, videoUploadMiddleware } from '../middleware/upload.js';

const router = Router();

const uploadLimiter =
  env.NODE_ENV === 'test'
    ? (_req: unknown, _res: unknown, next: () => void) => next()
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 60,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Upload rate limit reached. Please wait a few minutes.' },
      });

router.get('/', requireAuth, requireRole('admin'), listMediaAdmin);
router.post(
  '/upload',
  requireAuth,
  requireRole('admin'),
  uploadLimiter,
  imageUploadMiddleware.single('image'),
  uploadImage
);
router.post(
  '/upload-video',
  requireAuth,
  requireRole('admin'),
  uploadLimiter,
  videoUploadMiddleware.single('video'),
  uploadVideo
);
router.delete('/:assetId', requireAuth, requireRole('admin'), deleteMedia);

export default router;

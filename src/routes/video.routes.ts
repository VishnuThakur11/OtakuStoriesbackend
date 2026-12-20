import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import {
  addVideoComment,
  createVideo,
  deleteVideo,
  deleteVideoComment,
  getVideoBySlug,
  listAllVideosAdmin,
  listPlaylists,
  listPublishedVideos,
  toggleVideoLike,
  updateVideo,
} from '../controllers/video.controller.js';
import { attachUser, requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

const interactionLimiter =
  env.NODE_ENV === 'test'
    ? (_req: unknown, _res: unknown, next: () => void) => next()
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 40,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Too many requests. Please slow down and try again shortly.' },
      });

router.get('/', listPublishedVideos);
router.get('/playlists', listPlaylists);
router.get('/admin/all', requireAuth, requireRole('admin'), listAllVideosAdmin);
router.get('/:slug', attachUser, getVideoBySlug);

router.post('/:slug/comments', requireAuth, interactionLimiter, addVideoComment);
router.delete('/:slug/comments/:commentId', requireAuth, deleteVideoComment);
router.post('/:slug/like', requireAuth, interactionLimiter, toggleVideoLike);

router.post('/', requireAuth, requireRole('admin'), createVideo);
router.patch('/:id', requireAuth, requireRole('admin'), updateVideo);
router.delete('/:id', requireAuth, requireRole('admin'), deleteVideo);

export default router;

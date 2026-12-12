import { Router } from 'express';
import {
  deleteMedia,
  listMediaAdmin,
  uploadImage,
  uploadVideo,
} from '../controllers/media.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { imageUploadMiddleware, videoUploadMiddleware } from '../middleware/upload.js';

const router = Router();

router.get('/', requireAuth, requireRole('admin'), listMediaAdmin);
router.post(
  '/upload',
  requireAuth,
  requireRole('admin'),
  imageUploadMiddleware.single('image'),
  uploadImage
);
router.post(
  '/upload-video',
  requireAuth,
  requireRole('admin'),
  videoUploadMiddleware.single('video'),
  uploadVideo
);
router.delete('/:assetId', requireAuth, requireRole('admin'), deleteMedia);

export default router;

import { Router } from 'express';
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

router.get('/', listPublishedVideos);
router.get('/playlists', listPlaylists);
router.get('/admin/all', requireAuth, requireRole('admin'), listAllVideosAdmin);
router.get('/:slug', attachUser, getVideoBySlug);

router.post('/:slug/comments', requireAuth, addVideoComment);
router.delete('/:slug/comments/:commentId', requireAuth, deleteVideoComment);
router.post('/:slug/like', requireAuth, toggleVideoLike);

router.post('/', requireAuth, requireRole('admin'), createVideo);
router.patch('/:id', requireAuth, requireRole('admin'), updateVideo);
router.delete('/:id', requireAuth, requireRole('admin'), deleteVideo);

export default router;

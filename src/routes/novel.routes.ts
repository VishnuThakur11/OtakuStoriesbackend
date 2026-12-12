import { Router } from 'express';
import {
  createNovel,
  deleteNovel,
  getNovelByIdAdmin,
  getNovelBySlug,
  listAllNovelsAdmin,
  listPublishedNovels,
  updateNovel,
} from '../controllers/novel.controller.js';
import { attachUser, requireAuth, requireRole } from '../middleware/auth.js';
import chapterRoutes from './chapter.routes.js';

const router = Router();

router.get('/', listPublishedNovels);
router.get('/admin/all', requireAuth, requireRole('admin'), listAllNovelsAdmin);
router.get('/admin/:id', requireAuth, requireRole('admin'), getNovelByIdAdmin);
router.get('/:slug', attachUser, getNovelBySlug);

router.post('/', requireAuth, requireRole('admin'), createNovel);
router.patch('/:id', requireAuth, requireRole('admin'), updateNovel);
router.delete('/:id', requireAuth, requireRole('admin'), deleteNovel);

router.use('/:novelId/chapters', chapterRoutes);

export default router;

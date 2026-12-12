import { Router } from 'express';
import {
  createChapter,
  deleteChapter,
  getChapterByNumber,
  reorderChapters,
  updateChapter,
} from '../controllers/chapter.controller.js';
import { attachUser, requireAuth, requireRole } from '../middleware/auth.js';

const router = Router({ mergeParams: true });

router.get('/:chapterNumber', attachUser, getChapterByNumber);
router.post('/', requireAuth, requireRole('admin'), createChapter);
router.put('/reorder', requireAuth, requireRole('admin'), reorderChapters);
router.patch('/:chapterId', requireAuth, requireRole('admin'), updateChapter);
router.delete('/:chapterId', requireAuth, requireRole('admin'), deleteChapter);

export default router;

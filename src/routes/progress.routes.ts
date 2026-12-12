import { Router } from 'express';
import {
  addBookmark,
  getProgressForNovel,
  listProgress,
  removeBookmark,
  upsertProgress,
} from '../controllers/progress.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/', listProgress);
router.get('/:novelId', getProgressForNovel);
router.put('/:novelId', upsertProgress);
router.post('/:novelId/bookmarks', addBookmark);
router.delete('/:novelId/bookmarks/:bookmarkId', removeBookmark);

export default router;

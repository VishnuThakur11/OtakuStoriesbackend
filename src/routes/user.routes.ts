import { Router } from 'express';
import {
  deleteUserAdmin,
  listUsersAdmin,
  updateUserAdmin,
} from '../controllers/user.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/', listUsersAdmin);
router.patch('/:id', updateUserAdmin);
router.delete('/:id', deleteUserAdmin);

export default router;

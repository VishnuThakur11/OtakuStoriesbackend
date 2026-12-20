import { Router } from 'express';
import {
  createUserAdmin,
  deleteUserAdmin,
  listUsersAdmin,
  updateUserAdmin,
} from '../controllers/user.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/', listUsersAdmin);
router.post('/', createUserAdmin);
router.patch('/:id', updateUserAdmin);
router.delete('/:id', deleteUserAdmin);

export default router;

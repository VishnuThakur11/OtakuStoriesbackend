import { Router } from 'express';
import { login, logout, me, register } from '../controllers/auth.controller.js';
import { attachUser } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/logout', logout);
router.get('/me', attachUser, me);

export default router;

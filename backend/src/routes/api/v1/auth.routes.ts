import { Router } from 'express';
import {
  signUp,
  signIn,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  updateUsername,
  deleteAccount,
} from '../../../controllers/auth.controller';
import { authenticateUser } from '../../../middlewares/auth.middleware';

const router = Router();

// POST /api/v1/auth/signup
router.post('/signup', signUp);

// POST /api/v1/auth/signin
router.post('/signin', signIn);

// POST /api/v1/auth/verify-email
router.post('/verify-email', verifyEmail);

// POST /api/v1/auth/resend-verification
router.post('/resend-verification', resendVerification);

// POST /api/v1/auth/forgot-password
router.post('/forgot-password', forgotPassword);

// POST /api/v1/auth/reset-password
router.post('/reset-password', resetPassword);

// PATCH /api/v1/auth/username
router.patch('/username', authenticateUser, updateUsername);

// DELETE /api/v1/auth/account
router.delete('/account', authenticateUser, deleteAccount);

export default router;

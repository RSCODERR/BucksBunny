import { Router } from 'express';
import {
  signUp,
  signIn,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  changePassword,
  updateName,
  updateUsername,
  deleteAccount,
  requestEmailChange,
  confirmEmailChange,
} from '../../../controllers/auth.controller';
import { authenticateUser } from '../../../middlewares/auth.middleware';
import {
  byAddress,
  byEmail,
  bySignInAccount,
  byUser,
  rateLimit,
} from '../../../middlewares/rateLimit.middleware';

const router = Router();

const MINUTES_15 = 15 * 60;
const HOUR = 60 * 60;

const signInLimits = [
  rateLimit({ name: 'signin-account', limit: 10, windowSeconds: MINUTES_15, identify: bySignInAccount }),
  rateLimit({ name: 'signin-address', limit: 60, windowSeconds: MINUTES_15, identify: byAddress }),
];
const signUpLimits = [
  rateLimit({ name: 'signup-email', limit: 10, windowSeconds: HOUR, identify: byEmail }),
  rateLimit({ name: 'signup-address', limit: 20, windowSeconds: HOUR, identify: byAddress }),
];
// Shared by every request that emails a code, so nobody's inbox can be flooded
const emailCodeLimits = [
  rateLimit({ name: 'email-code', limit: 5, windowSeconds: HOUR, identify: byEmail }),
  rateLimit({ name: 'email-code-address', limit: 30, windowSeconds: HOUR, identify: byAddress }),
];
// Also limits guesses at the current password from a session left open
const emailChangeLimits = [
  rateLimit({ name: 'email-change-user', limit: 6, windowSeconds: HOUR, identify: byUser }),
];
const passwordChangeLimits = [
  rateLimit({ name: 'password-change-user', limit: 6, windowSeconds: HOUR, identify: byUser }),
];
const enterCodeLimits = [
  rateLimit({ name: 'enter-code-address', limit: 60, windowSeconds: MINUTES_15, identify: byAddress }),
];

// POST /api/v1/auth/signup
router.post('/signup', signUpLimits, signUp);

// POST /api/v1/auth/signin
router.post('/signin', signInLimits, signIn);

// POST /api/v1/auth/verify-email
router.post('/verify-email', enterCodeLimits, verifyEmail);

// POST /api/v1/auth/resend-verification
router.post('/resend-verification', emailCodeLimits, resendVerification);

// POST /api/v1/auth/forgot-password
router.post('/forgot-password', emailCodeLimits, forgotPassword);

// POST /api/v1/auth/reset-password
router.post('/reset-password', enterCodeLimits, resetPassword);

// PATCH /api/v1/auth/password
router.patch('/password', authenticateUser, passwordChangeLimits, changePassword);

// PATCH /api/v1/auth/name
router.patch('/name', authenticateUser, updateName);

// PATCH /api/v1/auth/username
router.patch('/username', authenticateUser, updateUsername);

// POST /api/v1/auth/email-change
router.post('/email-change', authenticateUser, emailChangeLimits, emailCodeLimits, requestEmailChange);

// POST /api/v1/auth/email-change/confirm
router.post('/email-change/confirm', authenticateUser, enterCodeLimits, confirmEmailChange);

// DELETE /api/v1/auth/account
router.delete('/account', authenticateUser, deleteAccount);

export default router;

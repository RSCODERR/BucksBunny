import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { Expense } from '../models/Expense';
import { Debt } from '../models/Debt';
import { Repayment } from '../models/Repayment';
import { Budget } from '../models/Budget';
import { Notification } from '../models/Notification';
import { Person } from '../models/Person';
import { Friendship } from '../models/Friendship';
import { FriendRequest } from '../models/FriendRequest';
import { QuickAddItem } from '../models/QuickAddItem';
import { AppError } from '../errors/AppError';
import { hashPassword, verifyPassword } from '../utils/password';
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendEmailChangeCode,
  sendEmailChangedNotice,
} from '../services/email.service';
import { generateAuthToken } from '../utils/auth.token';
import { deleteUserAiAnswers } from '../services/aiGateway.service';
import { renameContactForLinkedUser, runLedgerChange } from '../services/ledger.service';

/** Wrong guesses allowed before an emailed 6-digit code stops working. */
const MAX_CODE_ATTEMPTS = 5;

const EMAIL_CHANGE_CODE_MS = 15 * 60 * 1000;

const NO_EMAIL_CHANGE = {
  pendingEmail: null,
  emailChangeCode: null,
  emailChangeAttempts: 0,
  emailChangeExpires: null,
};

const EMAIL_FAILED_MESSAGE = 'We could not send the email with your code. Please try again in a few minutes.';

export const signUp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name, username, email, password, agreedToTerms } = req.body;

    // Validate mandatory agreedToTerms checkbox
    if (agreedToTerms !== true) {
      throw new AppError('You must agree to the Terms and Conditions and Privacy Policy to proceed.', 400);
    }

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      throw new AppError('Full name is required and must be at least 2 characters.', 400);
    }

    if (name.trim().length > 100) {
      throw new AppError('Full name cannot exceed 100 characters.', 400);
    }

    if (!username || typeof username !== 'string' || !/^(?=.*\d)[a-zA-Z0-9_]{3,20}$/.test(username.trim())) {
      throw new AppError(
        'Username must be 3-20 characters long, contain at least one number, and only use letters, numbers, and underscores.',
        400
      );
    }

    const reservedUsernames = ['you', 'admin', 'bucksbunny', 'system', 'root', 'support'];
    if (reservedUsernames.includes(username.trim().toLowerCase())) {
      throw new AppError('This username is reserved. Please choose another.', 400);
    }

    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new AppError('A valid email address is required.', 400);
    }

    if (!password || typeof password !== 'string' || password.length < 8) {
      throw new AppError('Password is required and must be at least 8 characters.', 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim().toLowerCase();

    // Purge any lingering expired unverified users
    await purgeExpiredUnverifiedUsers();

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: normalizedUsername }],
    });

    if (existingUser) {
      // If the existing user never verified their email and the 20-minute window expired, delete it and allow registration
      if (
        !existingUser.isEmailVerified &&
        existingUser.emailVerificationExpires &&
        existingUser.emailVerificationExpires.getTime() < Date.now()
      ) {
        await User.deleteOne({ _id: existingUser._id });
      } else {
        if (existingUser.email === normalizedEmail) {
          throw new AppError('An account with this email address already exists.', 409);
        }
        throw new AppError('This username is already taken. Please choose another.', 409);
      }
    }

    // Generate 6-digit verification code and expiration (20 minutes)
    const verificationCode = crypto.randomInt(100000, 1000000).toString();
    const verificationExpires = new Date(Date.now() + 20 * 60 * 1000);

    // Hash password and store user record with verification details
    const hashedPassword = hashPassword(password);
    const newUser = await User.create({
      name: name.trim(),
      username: normalizedUsername,
      email: normalizedEmail,
      password: hashedPassword,
      agreedToTerms: true,
      agreedToTermsAt: new Date(),
      isEmailVerified: false,
      emailVerificationCode: verificationCode,
      emailVerificationExpires: verificationExpires,
    });

    // Send transactional verification email via Brevo HTTPS API
    const emailSent = await sendVerificationEmail({
      toEmail: normalizedEmail,
      username: normalizedUsername,
      name: newUser.name,
      code: verificationCode,
    });

    if (!emailSent) {
      // Without a code the account cannot be used, and keeping it would block another attempt
      await User.deleteOne({ _id: newUser._id, isEmailVerified: false });
      throw new AppError(`${EMAIL_FAILED_MESSAGE} Your account was not created.`, 503);
    }

    res.status(201).json({
      success: true,
      data: {
        message: 'Account created. We sent a 6-digit verification code to your email.',
        email: newUser.email,
        isEmailVerified: false,
        user: {
          id: newUser._id,
          name: newUser.name,
          username: newUser.username,
          email: newUser.email,
          agreedToTerms: newUser.agreedToTerms,
          isEmailVerified: newUser.isEmailVerified,
          createdAt: newUser.createdAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const verifyEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, code } = req.body;

    if (!email || typeof email !== 'string') {
      throw new AppError('Email address is required.', 400);
    }

    if (!code || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
      throw new AppError('Please provide a valid 6-digit verification code.', 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      throw new AppError('No account found with this email address.', 404);
    }

    if (user.isEmailVerified) {
      res.status(200).json({
        success: true,
        data: {
          message: 'Your email address is already verified. You can sign in.',
          isEmailVerified: true,
        },
      });
      return;
    }

    if (!user.emailVerificationExpires || user.emailVerificationExpires.getTime() < Date.now()) {
      await User.deleteOne({ _id: user._id });
      throw new AppError(
        'This verification code has expired after 20 minutes. The unverified registration was removed. Please sign up again.',
        400
      );
    }

    if (!user.emailVerificationCode) {
      throw new AppError('Too many incorrect attempts. Please request a new verification code.', 400);
    }

    if (user.emailVerificationCode !== code.trim()) {
      await recordFailedCode(user._id, 'emailVerification');
      throw new AppError('Invalid verification code. Please check your inbox and try again.', 400);
    }

    // Mark as verified and clear temporary code
    user.isEmailVerified = true;
    user.emailVerificationCode = null;
    user.emailVerificationAttempts = 0;
    user.emailVerificationExpires = null;
    await user.save();

    res.status(200).json({
      success: true,
      data: {
        message: 'Email address verified successfully. You can now sign in.',
        isEmailVerified: true,
        user: {
          id: user._id,
          name: user.name || user.username,
          username: user.username,
          email: user.email,
          isEmailVerified: true,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const resendVerification = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email } = req.body;

    if (!email || typeof email !== 'string') {
      throw new AppError('Email address is required.', 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      throw new AppError('No account found with this email address.', 404);
    }

    if (user.isEmailVerified) {
      res.status(200).json({
        success: true,
        data: {
          message: 'Your email address is already verified.',
          isEmailVerified: true,
        },
      });
      return;
    }

    if (!user.emailVerificationExpires || user.emailVerificationExpires.getTime() < Date.now()) {
      await User.deleteOne({ _id: user._id });
      throw new AppError(
        'The 20-minute verification window has expired. The unverified account was removed. Please sign up again.',
        400
      );
    }

    // Generate a fresh 6-digit code. It replaces the old one only once it has been sent.
    const newCode = crypto.randomInt(100000, 1000000).toString();
    const emailSent = await sendVerificationEmail({
      toEmail: user.email,
      username: user.username,
      code: newCode,
    });
    if (!emailSent) {
      throw new AppError(EMAIL_FAILED_MESSAGE, 503);
    }

    user.emailVerificationCode = newCode;
    user.emailVerificationAttempts = 0;
    user.emailVerificationExpires = new Date(Date.now() + 20 * 60 * 1000);
    await user.save();

    res.status(200).json({
      success: true,
      data: {
        message: 'A fresh verification code has been sent to your email address.',
        email: user.email,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const signIn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { identifier, password } = req.body;

    if (!identifier || typeof identifier !== 'string' || !identifier.trim()) {
      throw new AppError('Email or username is required.', 400);
    }

    if (!password || typeof password !== 'string') {
      throw new AppError('Password is required.', 400);
    }

    const normalizedIdentifier = identifier.trim().toLowerCase();

    const user = await User.findOne({
      $or: [{ email: normalizedIdentifier }, { username: normalizedIdentifier }],
    });

    if (!user || !verifyPassword(password, user.password)) {
      throw new AppError('That email or username and password do not match an account. Please check both and try again.', 401);
    }

    // Check email verification status
    if (!user.isEmailVerified) {
      if (user.emailVerificationExpires && user.emailVerificationExpires.getTime() < Date.now()) {
        await User.deleteOne({ _id: user._id });
        throw new AppError(
          'Your verification code expired after 20 minutes. The unverified account was removed. Please sign up again.',
          400
        );
      }

      res.status(403).json({
        success: false,
        error: {
          message: 'Please verify your email address before signing in.',
          statusCode: 403,
          requiresVerification: true,
          email: user.email,
        },
      });
      return;
    }

    const token = generateAuthToken({
      id: user._id.toString(),
      email: user.email,
      sessionVersion: user.sessionVersion ?? 0,
    });

    res.status(200).json({
      success: true,
      data: {
        message: 'Signed in successfully.',
        token,
        user: {
          id: user._id,
          name: user.name || user.username,
          username: user.username,
          email: user.email,
          agreedToTerms: user.agreedToTerms,
          isEmailVerified: user.isEmailVerified,
          createdAt: user.createdAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/** Counts a wrong guess and disables the code once the limit is reached. */
async function recordFailedCode(
  userId: mongoose.Types.ObjectId,
  kind: 'emailVerification' | 'resetPassword'
): Promise<void> {
  const updated = await User.findByIdAndUpdate(
    userId,
    { $inc: { [`${kind}Attempts`]: 1 } },
    { new: true }
  );
  if (updated && (updated.get(`${kind}Attempts`) as number) >= MAX_CODE_ATTEMPTS) {
    await User.updateOne({ _id: userId }, { $set: { [`${kind}Code`]: null } });
  }
}

// Purge any expired password reset and email change codes from MongoDB
export const purgeExpiredResetCodes = async (): Promise<void> => {
  try {
    await User.updateMany(
      {
        resetPasswordExpires: { $ne: null, $lt: new Date() },
      },
      {
        $set: { resetPasswordCode: null, resetPasswordExpires: null },
      }
    );
    await User.updateMany({ emailChangeExpires: { $ne: null, $lt: new Date() } }, { $set: NO_EMAIL_CHANGE });
  } catch (err) {
    console.error('[Auth] Error purging expired codes:', err);
  }
};

// Purge any unverified users whose 20-minute OTP window has expired from MongoDB
export const purgeExpiredUnverifiedUsers = async (): Promise<void> => {
  try {
    const result = await User.deleteMany({
      isEmailVerified: false,
      emailVerificationExpires: { $ne: null, $lt: new Date() },
    });
    if (result.deletedCount && result.deletedCount > 0) {
      console.log(`[Auth Cleanup] Purged ${result.deletedCount} unverified account(s) with expired OTP (> 20 minutes).`);
    }
  } catch (err) {
    console.error('[Auth] Error purging expired unverified accounts:', err);
  }
};

export const forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email } = req.body;

    if (!email || typeof email !== 'string' || !email.trim()) {
      throw new AppError('Email address is required.', 400);
    }

    // Clean up any previously expired codes
    await purgeExpiredResetCodes();

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (user) {
      const resetCode = crypto.randomInt(100000, 1000000).toString();
      const emailSent = await sendPasswordResetEmail({
        toEmail: user.email,
        username: user.username,
        code: resetCode,
      });

      // An earlier code keeps working if this one could not be sent. Expired codes are purged every minute.
      if (emailSent) {
        user.resetPasswordCode = resetCode;
        user.resetPasswordAttempts = 0;
        user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
        await user.save();
      }
    }

    // The same reply in every case, so this cannot be used to find accounts. It must also be true if sending failed.
    res.status(200).json({
      success: true,
      data: {
        message:
          'If an account exists with this email address, a 6-digit reset code should arrive shortly. If it does not, check your spam folder or try again in a few minutes.',
        email: normalizedEmail,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, code, newPassword } = req.body;

    if (!email || typeof email !== 'string' || !email.trim()) {
      throw new AppError('Email address is required.', 400);
    }

    if (!code || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
      throw new AppError('Please enter a valid 6-digit password reset code.', 400);
    }

    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      throw new AppError('New password is required and must be at least 8 characters.', 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    // Same message for unknown emails and dead codes, so this cannot be used to find accounts
    if (
      !user ||
      !user.resetPasswordCode ||
      !user.resetPasswordExpires ||
      user.resetPasswordExpires.getTime() < Date.now()
    ) {
      throw new AppError('This password reset code is invalid or has expired. Please request a new one.', 400);
    }

    if (user.resetPasswordCode !== code.trim()) {
      await recordFailedCode(user._id, 'resetPassword');
      throw new AppError('This password reset code is invalid or has expired. Please request a new one.', 400);
    }

    // Checked only after the code, so this cannot be used to guess passwords. The code stays valid.
    if (verifyPassword(newPassword, user.password)) {
      throw new AppError('This is already your password. Sign in with it, or choose a different one.', 400);
    }

    // Hash and store new password, clear reset code, mark email as verified
    user.password = hashPassword(newPassword);
    user.resetPasswordCode = null;
    user.resetPasswordExpires = null;
    user.isEmailVerified = true;
    user.set(NO_EMAIL_CHANGE); // Someone else may have started it
    user.sessionVersion = (user.sessionVersion ?? 0) + 1; // Ends every existing session
    await user.save();

    res.status(200).json({
      success: true,
      data: {
        message: 'Password reset. All devices have been signed out, so sign in with your new password.',
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/v1/auth/password
 * Changes the password of a signed-in user. Other devices are signed out, this one gets a new token.
 */
export const changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to change your password.', 401);
    }

    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || typeof currentPassword !== 'string') {
      throw new AppError('Your current password is required.', 400);
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      throw new AppError('New password is required and must be at least 8 characters.', 400);
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      throw new AppError('User account not found.', 404);
    }
    // 403, because the app treats 401 as an ended session
    if (!verifyPassword(currentPassword, user.password)) {
      throw new AppError('Incorrect current password. Your password was not changed.', 403);
    }
    if (newPassword === currentPassword) {
      throw new AppError('This is already your password. Please choose a different one.', 400);
    }

    // Only if the password is still the one checked above, so two changes at once cannot both win
    const updated = await User.findOneAndUpdate(
      { _id: user._id, password: user.password },
      {
        $set: {
          ...NO_EMAIL_CHANGE, // Someone else may have started it
          password: hashPassword(newPassword),
          resetPasswordCode: null,
          resetPasswordExpires: null,
        },
        $inc: { sessionVersion: 1 },
      },
      { new: true }
    );
    if (!updated) {
      throw new AppError('Your password was changed. Please sign in again.', 401);
    }

    res.status(200).json({
      success: true,
      data: {
        message: 'Password changed. Other devices have been signed out.',
        token: generateAuthToken({
          id: updated._id.toString(),
          email: updated.email,
          sessionVersion: updated.sessionVersion ?? 0,
        }),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/v1/auth/name
 * Changes the display name. Balances are tied to the username, so nothing else needs updating.
 */
export const updateName = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to change your name.', 401);
    }

    const { name } = req.body;
    // Control characters and repeated spaces have no place in a name
    const cleaned = typeof name === 'string' ? name.replace(/[\s\p{Cc}]+/gu, ' ').trim() : '';
    if (cleaned.length < 2) {
      throw new AppError('Full name is required and must be at least 2 characters.', 400);
    }
    if (cleaned.length > 100) {
      throw new AppError('Full name cannot exceed 100 characters.', 400);
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { name: cleaned } },
      { new: true, runValidators: true }
    );
    if (!user) {
      throw new AppError('User account not found.', 404);
    }

    res.status(200).json({
      success: true,
      data: {
        message: 'Name updated.',
        user: {
          id: user._id.toString(),
          name: user.name,
          username: user.username,
          email: user.email,
          agreedToTerms: user.agreedToTerms,
          agreedToTermsAt: user.agreedToTermsAt?.toISOString(),
          isEmailVerified: user.isEmailVerified,
          createdAt: user.createdAt.toISOString(),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/v1/auth/username
 * Update username for authenticated user
 */
export const updateUsername = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to change username.', 401);
    }

    const { username } = req.body;
    if (!username || typeof username !== 'string') {
      throw new AppError('A valid username is required.', 400);
    }

    const trimmed = username.trim().toLowerCase();

    if (trimmed.length < 3 || trimmed.length > 20) {
      throw new AppError('Username must be between 3 and 20 characters.', 400);
    }

    if (!/^(?=.*\d)[a-z0-9_]+$/.test(trimmed)) {
      throw new AppError(
        'Username must contain at least one number and only use letters, numbers, and underscores.',
        400
      );
    }

    const reservedUsernames = ['you', 'admin', 'bucksbunny', 'system', 'root', 'support'];
    if (reservedUsernames.includes(trimmed)) {
      throw new AppError('This username is reserved. Please choose another.', 400);
    }

    const currentUserId = req.user.id;
    // The new name and every friend's records that use it are saved together, or not at all
    const user = await runLedgerChange(currentUserId, async () => {
      const user = await User.findById(currentUserId);
      if (!user) {
        throw new AppError('User account not found.', 404);
      }

      if (user.username.toLowerCase() === trimmed) {
        throw new AppError('New username must be different from your current username.', 400);
      }

      // Check if new username is already taken by another user
      const existing = await User.findOne({
        username: trimmed,
        _id: { $ne: user._id },
      });
      if (existing) {
        throw new AppError('This username is already taken. Please choose another.', 409);
      }

      const oldUsername = user.username;
      user.username = trimmed;
      // Keep user.name synchronized if it was matching the previous username or was empty
      if (!user.name || user.name.toLowerCase() === oldUsername.toLowerCase()) {
        user.name = trimmed;
      }
      await user.save();

      // Keep friends' contacts, balances and history attached to the renamed account
      await renameContactForLinkedUser(user._id, oldUsername, trimmed);

      return user;
    });

    res.status(200).json({
      success: true,
      data: {
        message: 'Username updated successfully.',
        user: {
          id: user._id.toString(),
          name: user.name || user.username,
          username: user.username,
          email: user.email,
          agreedToTerms: user.agreedToTerms,
          agreedToTermsAt: user.agreedToTermsAt?.toISOString(),
          isEmailVerified: user.isEmailVerified,
          createdAt: user.createdAt.toISOString(),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/auth/email-change
 * Sends a code to the new address. The current email keeps working until that code is entered.
 */
export const requestEmailChange = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to change your email.', 401);
    }

    const { email, password } = req.body;
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new AppError('Please enter a valid email address.', 400);
    }
    if (!password || typeof password !== 'string') {
      throw new AppError('Your current password is required to change your email.', 400);
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      throw new AppError('User account not found.', 404);
    }
    // 403, because the app treats 401 as an ended session
    if (!verifyPassword(password, user.password)) {
      throw new AppError('Incorrect password. Your email was not changed.', 403);
    }

    const newEmail = email.trim().toLowerCase();
    if (newEmail === user.email) {
      throw new AppError('This is already your email address.', 400);
    }

    await purgeExpiredUnverifiedUsers();
    if (await User.exists({ email: newEmail })) {
      throw new AppError('An account with this email address already exists.', 409);
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const emailSent = await sendEmailChangeCode({ toEmail: newEmail, username: user.username, code });
    if (!emailSent) {
      throw new AppError(EMAIL_FAILED_MESSAGE, 503);
    }

    // Only if the session is still valid, so a password reset during sending cancels this too
    const saved = await User.updateOne(
      { _id: user._id, password: user.password },
      {
        $set: {
          pendingEmail: newEmail,
          emailChangeCode: code,
          emailChangeAttempts: 0,
          emailChangeExpires: new Date(Date.now() + EMAIL_CHANGE_CODE_MS),
        },
      }
    );
    if (saved.matchedCount === 0) {
      throw new AppError('Your password was changed. Please sign in again.', 401);
    }

    res.status(200).json({
      success: true,
      data: {
        message: `We sent a 6-digit code to ${newEmail}.`,
        email: newEmail,
        expiresInSeconds: EMAIL_CHANGE_CODE_MS / 1000,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/auth/email-change/confirm
 * Switches to the new address, signs out other devices and tells the old address.
 */
export const confirmEmailChange = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to change your email.', 401);
    }

    const { code } = req.body;
    if (!code || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
      throw new AppError('Please enter the 6-digit code from the email.', 400);
    }

    // Counting the attempt first means parallel guesses cannot get past the limit
    const user = await User.findOneAndUpdate(
      {
        _id: req.user.id,
        emailChangeCode: { $ne: null },
        emailChangeExpires: { $gt: new Date() },
        emailChangeAttempts: { $lt: MAX_CODE_ATTEMPTS },
      },
      { $inc: { emailChangeAttempts: 1 } },
      { new: true }
    );
    if (!user || !user.pendingEmail) {
      throw new AppError('This code has expired or was entered incorrectly too many times. Please request a new one.', 400);
    }
    if (user.emailChangeCode !== code.trim()) {
      throw new AppError('Incorrect code. Please check the email and try again.', 400);
    }

    const oldEmail = user.email;
    let updated;
    try {
      updated = await User.findOneAndUpdate(
        { _id: user._id, emailChangeCode: code.trim(), pendingEmail: user.pendingEmail },
        {
          $set: {
            ...NO_EMAIL_CHANGE,
            email: user.pendingEmail,
            // A reset code sent to the old address must not open the account any more
            resetPasswordCode: null,
            resetPasswordExpires: null,
          },
          $inc: { sessionVersion: 1 },
        },
        { new: true }
      );
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      await User.updateOne({ _id: user._id }, { $set: NO_EMAIL_CHANGE });
      throw new AppError('Another account started using this email address. Please choose a different one.', 409);
    }
    if (!updated) {
      throw new AppError('This code has already been used. Please request a new one.', 400);
    }

    // The change is already saved, so the reply does not wait for this. Failures are logged.
    void sendEmailChangedNotice({ toEmail: oldEmail, username: updated.username });

    res.status(200).json({
      success: true,
      data: {
        message: `Your email is now ${updated.email}. Other devices have been signed out.`,
        token: generateAuthToken({
          id: updated._id.toString(),
          email: updated.email,
          sessionVersion: updated.sessionVersion ?? 0,
        }),
        user: {
          id: updated._id.toString(),
          name: updated.name || updated.username,
          username: updated.username,
          email: updated.email,
          agreedToTerms: updated.agreedToTerms,
          agreedToTermsAt: updated.agreedToTermsAt?.toISOString(),
          isEmailVerified: updated.isEmailVerified,
          createdAt: updated.createdAt.toISOString(),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/v1/auth/account
 * Permanently delete authenticated user's account and all associated data
 */
export const deleteAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user || !req.user.id) {
      throw new AppError('Authentication required to delete account.', 401);
    }

    const currentUserId = req.user.id;
    const currentObjId = new mongoose.Types.ObjectId(currentUserId);

    const user = await User.findById(currentObjId);
    if (!user) {
      throw new AppError('User account not found.', 404);
    }

    const { password } = req.body;
    if (!password || typeof password !== 'string') {
      throw new AppError('Your password is required to permanently delete your account.', 400);
    }

    if (!verifyPassword(password, user.password)) {
      throw new AppError('Incorrect password. Account deletion was cancelled.', 403);
    }

    // 1. Delete all Expenses created by this user
    await Expense.deleteMany({ userId: currentObjId });

    // 2. Delete all Debts owned by this user
    await Debt.deleteMany({ userId: currentObjId });

    // 3. Delete all Repayments recorded by this user
    await Repayment.deleteMany({ userId: currentObjId });

    // 4. Delete all Budgets created by this user
    await Budget.deleteMany({ userId: currentObjId });

    // 5. Delete all Notifications for this user
    await Notification.deleteMany({ userId: currentObjId });

    // 6. Delete all Person records created by this user
    await Person.deleteMany({ userId: currentObjId });

    // 7. Unlink any Person records owned by other users that were linked to this user
    await Person.updateMany(
      { linkedUserId: currentObjId },
      {
        $set: {
          linkedUserId: null,
          linkedAt: null,
          origin: 'manual',
        },
      }
    );

    // 8. Delete Friendships involving this user
    await Friendship.deleteMany({
      $or: [{ userA: currentObjId }, { userB: currentObjId }],
    });

    // 9. Delete FriendRequests involving this user
    await FriendRequest.deleteMany({
      $or: [{ senderId: currentObjId }, { recipientId: currentObjId }],
    });

    // 10. Delete Quick Add presets owned by this user
    await QuickAddItem.deleteMany({ userId: currentObjId });

    // 11. Clear cached AI insights and budget recommendations
    await deleteUserAiAnswers(currentUserId);

    // 12. Delete the User record itself
    await User.deleteOne({ _id: currentObjId });

    res.status(200).json({
      success: true,
      data: {
        message: 'Your account and all associated financial records have been permanently deleted.',
      },
    });
  } catch (error) {
    next(error);
  }
};



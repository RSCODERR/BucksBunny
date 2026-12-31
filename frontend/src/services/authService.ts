import { apiClient } from './apiClient';
import { ApiResponse } from '../types/api';

export interface AuthUserData {
  id: string;
  name?: string;
  username: string;
  email: string;
  agreedToTerms: boolean;
  agreedToTermsAt?: string;
  isEmailVerified?: boolean;
  createdAt: string;
}

export interface AuthResponseData {
  message: string;
  email?: string;
  isEmailVerified?: boolean;
  user?: AuthUserData;
  token?: string;
}

export interface SignUpPayload {
  name: string;
  username: string;
  email: string;
  password: string;
  agreedToTerms: boolean;
}

export interface SignInPayload {
  identifier: string;
  password: string;
}

export interface VerifyEmailPayload {
  email: string;
  code: string;
}

export interface ResendVerificationPayload {
  email: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  email: string;
  code: string;
  newPassword: string;
}

/** These wait for the email provider, which can take up to 10 seconds. */
const EMAIL_REQUEST_TIMEOUT_MS = 15000;

export const authService = {
  signUp: async (payload: SignUpPayload): Promise<ApiResponse<AuthResponseData>> => {
    return apiClient<ApiResponse<AuthResponseData>>('/auth/signup', {
      method: 'POST',
      timeoutMs: EMAIL_REQUEST_TIMEOUT_MS,
      body: JSON.stringify(payload),
    });
  },

  signIn: async (payload: SignInPayload): Promise<ApiResponse<AuthResponseData>> => {
    return apiClient<ApiResponse<AuthResponseData>>('/auth/signin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyEmail: async (payload: VerifyEmailPayload): Promise<ApiResponse<AuthResponseData>> => {
    return apiClient<ApiResponse<AuthResponseData>>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resendVerification: async (payload: ResendVerificationPayload): Promise<ApiResponse<{ message: string; email: string }>> => {
    return apiClient<ApiResponse<{ message: string; email: string }>>('/auth/resend-verification', {
      method: 'POST',
      timeoutMs: EMAIL_REQUEST_TIMEOUT_MS,
      body: JSON.stringify(payload),
    });
  },

  forgotPassword: async (payload: ForgotPasswordPayload): Promise<ApiResponse<{ message: string; email: string }>> => {
    return apiClient<ApiResponse<{ message: string; email: string }>>('/auth/forgot-password', {
      method: 'POST',
      timeoutMs: EMAIL_REQUEST_TIMEOUT_MS,
      body: JSON.stringify(payload),
    });
  },

  resetPassword: async (payload: ResetPasswordPayload): Promise<ApiResponse<{ message: string }>> => {
    return apiClient<ApiResponse<{ message: string }>>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  changePassword: async (
    currentPassword: string,
    newPassword: string
  ): Promise<ApiResponse<{ message: string; token: string }>> => {
    return apiClient<ApiResponse<{ message: string; token: string }>>('/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  updateName: async (name: string): Promise<ApiResponse<{ message: string; user: AuthUserData }>> => {
    return apiClient<ApiResponse<{ message: string; user: AuthUserData }>>('/auth/name', {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  },

  updateUsername: async (username: string): Promise<ApiResponse<{ message: string; user: AuthUserData }>> => {
    return apiClient<ApiResponse<{ message: string; user: AuthUserData }>>('/auth/username', {
      method: 'PATCH',
      body: JSON.stringify({ username }),
    });
  },

  requestEmailChange: async (
    email: string,
    password: string
  ): Promise<ApiResponse<{ message: string; email: string; expiresInSeconds: number }>> => {
    return apiClient<ApiResponse<{ message: string; email: string; expiresInSeconds: number }>>('/auth/email-change', {
      method: 'POST',
      timeoutMs: EMAIL_REQUEST_TIMEOUT_MS,
      body: JSON.stringify({ email, password }),
    });
  },

  confirmEmailChange: async (
    code: string
  ): Promise<ApiResponse<{ message: string; token: string; user: AuthUserData }>> => {
    return apiClient<ApiResponse<{ message: string; token: string; user: AuthUserData }>>('/auth/email-change/confirm', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  deleteAccount: async (password: string): Promise<ApiResponse<{ message: string }>> => {
    return apiClient<ApiResponse<{ message: string }>>('/auth/account', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    });
  },
};


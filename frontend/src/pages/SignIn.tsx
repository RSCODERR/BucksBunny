import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { authService, AuthUserData } from '../services/authService';

interface SignInProps {
  onNavigateToSignUp?: () => void;
  onNavigateToForgotPassword?: () => void;
  onNavigateToVerifyEmail?: (email?: string) => void;
  onSuccess?: (user?: AuthUserData) => void;
}

export const SignIn: React.FC<SignInProps> = ({
  onNavigateToSignUp,
  onNavigateToForgotPassword,
  onNavigateToVerifyEmail,
  onSuccess,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Interaction states
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const [touched, setTouched] = useState<{ identifier?: boolean; password?: boolean }>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const validate = (): boolean => {
    const newErrors: { identifier?: string; password?: string } = {};

    if (!identifier.trim()) {
      newErrors.identifier = 'Email or username is required.';
    }

    if (!password) {
      newErrors.password = 'Password is required.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleBlur = (field: 'identifier' | 'password') => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    if (field === 'identifier' && !identifier.trim()) {
      setErrors((prev) => ({ ...prev, identifier: 'Email or username is required.' }));
    } else if (field === 'identifier') {
      setErrors((prev) => ({ ...prev, identifier: undefined }));
    }

    if (field === 'password' && !password) {
      setErrors((prev) => ({ ...prev, password: 'Password is required.' }));
    } else if (field === 'password') {
      setErrors((prev) => ({ ...prev, password: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ identifier: true, password: true });
    setAuthError(null);

    if (!validate()) {
      return;
    }

    setIsLoading(true);

    try {
      const response = await authService.signIn({ identifier, password });
      if (response.data?.token) {
        localStorage.setItem('bucksbunny_token', response.data.token);
      }
      if (response.data?.user) {
        localStorage.setItem('bucksbunny_user', JSON.stringify(response.data.user));
      }
      setIsSuccess(true);
      if (onSuccess) {
        setTimeout(() => onSuccess(response.data?.user), 800);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid credentials. Please try again.';
      setAuthError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-72px)] w-full flex items-center justify-center py-12 px-4 sm:px-6 bg-[#F6F8F7]">
      <div className="w-full max-w-[440px] bg-white border border-[#E2E8E4] rounded-2xl shadow-xs p-7 sm:p-9 space-y-6 text-[#141C17]">
        {/* Top Header and Logo */}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="BucksBunny"
              className="h-9 w-9 object-contain"
            />
            <span className="font-bold text-xl text-[#141C17] tracking-tight">
              BucksBunny
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#141C17] tracking-tight">
              Welcome back.
            </h1>
            <p className="text-sm text-[#556159]">
              Sign in to manage your spending and split balances.
            </p>
          </div>
        </div>

        {/* Authentication Error Feedback */}
        {authError && (
          <div
            role="alert"
            className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#C24141] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4.5 h-4.5 text-[#C24141] shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-[#A63523]">Could not sign you in</p>
              <p className="mt-0.5 text-[#556159]">{authError}</p>
              {authError.toLowerCase().includes('verify your email') && onNavigateToVerifyEmail && (
                <button
                  type="button"
                  onClick={() => onNavigateToVerifyEmail(identifier.includes('@') ? identifier.trim() : '')}
                  className="tap-target mt-2 text-xs font-semibold text-[#1B6E4A] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  Verify your email now &rarr;
                </button>
              )}
            </div>
          </div>
        )}

        {/* Success Feedback State */}
        {isSuccess && (
          <div
            role="status"
            className="p-3.5 bg-[#EAF7EE] border border-[#CDEED6] rounded-xl text-sm text-[#1B6E4A] flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4.5 h-4.5 text-[#1B6E4A] shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">Signed in successfully.</p>
              <p className="mt-0.5 text-[#556159]">Redirecting to your account...</p>
            </div>
          </div>
        )}

        {/* Sign In Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Field: Email or Username */}
          <div className="space-y-1.5">
            <label
              htmlFor="identifier"
              className="block text-xs font-semibold uppercase tracking-wider text-[#141C17]"
            >
              Email or username
            </label>
            <input
              id="identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              disabled={isLoading || isSuccess}
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (touched.identifier) {
                  setErrors((prev) => ({ ...prev, identifier: undefined }));
                }
              }}
              onBlur={() => handleBlur('identifier')}
              placeholder="name@example.com or username"
              aria-invalid={touched.identifier && !!errors.identifier}
              aria-describedby={errors.identifier ? 'identifier-error' : undefined}
              className={`w-full h-11 px-3.5 text-sm bg-white border rounded-xl text-[#141C17] placeholder:text-[#8A958E] shadow-2xs transition-colors focus:outline-none disabled:bg-[#EFF3F1] disabled:cursor-not-allowed ${
                touched.identifier && errors.identifier
                  ? 'border-[#C24141] focus:border-[#C24141] focus:ring-2 focus:ring-[#C24141]/15'
                  : 'border-[#D5DDD8] focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15'
              }`}
            />
            {touched.identifier && errors.identifier && (
              <p id="identifier-error" className="text-xs text-[#C24141]">
                {errors.identifier}
              </p>
            )}
          </div>

          {/* Field: Password */}
          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block text-xs font-semibold uppercase tracking-wider text-[#141C17]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                disabled={isLoading || isSuccess}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (touched.password) {
                    setErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                onBlur={() => handleBlur('password')}
                placeholder="Enter your password"
                aria-invalid={touched.password && !!errors.password}
                aria-describedby={errors.password ? 'password-error' : undefined}
                className={`w-full h-11 pl-3.5 pr-11 text-sm bg-white border rounded-xl text-[#141C17] placeholder:text-[#8A958E] shadow-2xs transition-colors focus:outline-none disabled:bg-[#EFF3F1] disabled:cursor-not-allowed ${
                  touched.password && errors.password
                    ? 'border-[#C24141] focus:border-[#C24141] focus:ring-2 focus:ring-[#C24141]/15'
                    : 'border-[#D5DDD8] focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                disabled={isLoading || isSuccess}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="tap-target absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8A958E] hover:text-[#141C17] focus:outline-none transition-colors disabled:opacity-50 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {touched.password && errors.password && (
              <p id="password-error" className="text-xs text-[#C24141]">
                {errors.password}
              </p>
            )}
          </div>

          {/* Compact Row: Remember Me & Forgot Password */}
          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                disabled={isLoading || isSuccess}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-[#E2E8E4] text-[#1B6E4A] focus:ring-[#1B6E4A] accent-[#1B6E4A] cursor-pointer"
              />
              <span className="text-xs text-[#556159]">Remember me</span>
            </label>

            <button
              type="button"
              onClick={onNavigateToForgotPassword}
              className="tap-target text-xs font-medium text-[#1B6E4A] hover:text-[#145639] hover:underline transition-colors focus:outline-none cursor-pointer"
            >
              Forgot password?
            </button>
          </div>

          {/* Primary Action Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading || isSuccess}
              className="w-full h-11 px-4 bg-[#1B6E4A] hover:bg-[#145639] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-xs cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign in</span>
              )}
            </button>
          </div>
        </form>

        {/* Footer Navigation Link */}
        <div className="pt-3 border-t border-[#E2E8E4] text-center">
          <p className="text-xs text-[#556159]">
            New to BucksBunny?{' '}
            <button
              type="button"
              onClick={onNavigateToSignUp}
              className="tap-target font-semibold text-[#1B6E4A] hover:text-[#145639] hover:underline transition-colors focus:outline-none cursor-pointer"
            >
              Create an account
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

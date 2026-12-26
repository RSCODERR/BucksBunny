import React, { useState } from 'react';
import { Loader2, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import { authService } from '../services/authService';

interface ForgotPasswordProps {
  onCodeSent?: (email: string) => void;
  onNavigateToSignIn?: () => void;
}

export const ForgotPassword: React.FC<ForgotPasswordProps> = ({
  onCodeSent,
  onNavigateToSignIn,
}) => {
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const validate = (): boolean => {
    if (!email.trim()) {
      setError('Email address is required.');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return false;
    }
    setError(null);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setServerError(null);

    if (!validate()) {
      return;
    }

    setIsLoading(true);

    try {
      const response = await authService.forgotPassword({ email: email.trim() });
      setSuccessMessage(
        response.data?.message || 'If an account exists with this email, a 6-digit code should arrive shortly.'
      );

      setTimeout(() => {
        if (onCodeSent) {
          onCodeSent(email.trim());
        }
      }, 1000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not process request. Please try again.';
      setServerError(msg);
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
              Forgot password?
            </h1>
            <p className="text-sm text-[#556159]">
              Enter the email address registered with your account. We will send you a 6-digit code to reset your password.
            </p>
          </div>
        </div>

        {/* Server Error Alert */}
        {serverError && (
          <div
            role="alert"
            className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#C24141] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4.5 h-4.5 text-[#C24141] shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-[#A63523]">Request failed</p>
              <p className="mt-0.5 text-[#556159]">{serverError}</p>
            </div>
          </div>
        )}

        {/* Success Alert */}
        {successMessage && (
          <div
            role="status"
            className="p-3.5 bg-[#EAF7EE] border border-[#CDEED6] rounded-xl text-sm text-[#1B6E4A] flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4.5 h-4.5 text-[#1B6E4A] shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">Check your email</p>
              <p className="mt-0.5 text-[#556159]">{successMessage}</p>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="reset-email" className="block text-xs font-semibold uppercase tracking-wider text-[#141C17]">
              Email address
            </label>
            <div className="relative">
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                disabled={isLoading || !!successMessage}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (touched) setError(null);
                }}
                onBlur={() => {
                  setTouched(true);
                  validate();
                }}
                placeholder="name@example.com"
                aria-invalid={touched && !!error}
                aria-describedby={error ? 'email-error' : undefined}
                className={`w-full h-11 px-3.5 text-sm bg-white border rounded-xl text-[#141C17] placeholder:text-[#8A958E] shadow-2xs transition-colors focus:outline-none disabled:bg-[#EFF3F1] disabled:cursor-not-allowed ${
                  touched && error
                    ? 'border-[#C24141] focus:border-[#C24141] focus:ring-2 focus:ring-[#C24141]/15'
                    : 'border-[#D5DDD8] focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15'
                }`}
              />
            </div>
            {touched && error && (
              <p id="email-error" className="text-xs text-[#C24141]">
                {error}
              </p>
            )}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading || !!successMessage}
              className="w-full h-11 px-4 bg-[#1B6E4A] hover:bg-[#145639] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4.5 h-4.5 animate-spin" />
                  <span>Sending code...</span>
                </>
              ) : (
                <span>Send Reset Code</span>
              )}
            </button>
          </div>
        </form>

        {/* Footer Navigation */}
        <div className="pt-2 border-t border-[#E2E8E4] text-center">
          {onNavigateToSignIn && (
            <button
              type="button"
              onClick={onNavigateToSignIn}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#141C17] hover:text-[#1B6E4A] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

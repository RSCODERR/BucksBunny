import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { authService, AuthUserData } from '../../services/authService';

interface ChangeEmailSectionProps {
  currentUser: AuthUserData;
  onUpdateUser: (updatedUser: AuthUserData) => void;
}

interface PendingChange {
  userId: string;
  email: string;
  expiresAt: number;
}

/** Remembered for this browser tab, because reading the email on a phone can reload the page. */
const PENDING_KEY = 'bucksbunny_pending_email';

function readPending(userId: string): PendingChange | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PENDING_KEY) || 'null') as PendingChange | null;
    return saved && saved.userId === userId && saved.expiresAt > Date.now() ? saved : null;
  } catch {
    return null;
  }
}

function savePending(change: PendingChange | null): void {
  try {
    if (change) sessionStorage.setItem(PENDING_KEY, JSON.stringify(change));
    else sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Storage can be blocked. The form still works until the page reloads.
  }
}

const inputClass =
  'w-full px-3.5 py-2.5 text-sm text-[#141C17] placeholder-[#8A958E] bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15 font-medium';
const primaryClass =
  'inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer shadow-xs';

export const ChangeEmailSection: React.FC<ChangeEmailSectionProps> = ({ currentUser, onUpdateUser }) => {
  const [pending, setPending] = useState<PendingChange | null>(() => readPending(currentUser.id));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => savePending(pending), [pending]);

  const startOver = () => {
    setPending(null);
    setCode('');
    setError(null);
    setSuccess(null);
  };

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    setSuccess(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (trimmed === currentUser.email.toLowerCase()) {
      setError('This is already your email address.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const { data } = await authService.requestEmailChange(trimmed, password);
      if (!data) throw new Error('Could not send the code. Please try again.');
      setPending({
        userId: currentUser.id,
        email: data.email,
        expiresAt: Date.now() + data.expiresInSeconds * 1000,
      });
      setPassword('');
      setCode('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not send the code. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      const { data } = await authService.confirmEmailChange(code);
      if (!data) throw new Error('Could not change your email. Please try again.');
      // The change ended every earlier session, so this device continues with a new one
      localStorage.setItem('bucksbunny_token', data.token);
      onUpdateUser(data.user);
      setPending(null);
      setEmail('');
      setCode('');
      setSuccess(data.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not change your email. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E2E8E4] bg-[#F8FAFC]">
        <h3 className="text-sm font-bold text-[#141C17]">Change Email</h3>
        <p className="text-xs text-[#556159]">
          We send a code to the new address first. Your current email keeps working until you enter it.
        </p>
      </div>

      <form onSubmit={pending ? handleConfirm : handleRequest} className="p-6 space-y-4">
        {success && (
          <div
            role="status"
            className="p-3.5 bg-[#EAF7EE] border border-[#CDEED6] rounded-xl text-xs text-[#1B6E4A] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="min-w-0 break-words">{success}</span>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#C24141] flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="min-w-0 break-words">{error}</span>
          </div>
        )}

        {pending ? (
          <>
            <div className="max-w-md space-y-1.5">
              <label htmlFor="settings-email-code" className="block text-xs font-semibold text-[#141C17]">
                6-digit code
              </label>
              <input
                id="settings-email-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ''));
                  setError(null);
                }}
                className={`${inputClass} tracking-[0.3em]`}
              />
              <p className="text-xs text-[#556159] break-words">
                Sent to <span className="font-semibold text-[#141C17]">{pending.email}</span>. It expires after 15
                minutes. Check your spam folder if you cannot find it.
              </p>
            </div>
            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              <button type="submit" disabled={isSubmitting || code.length !== 6} className={primaryClass}>
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSubmitting ? 'Checking...' : 'Confirm New Email'}</span>
              </button>
              <button
                type="button"
                onClick={startOver}
                disabled={isSubmitting}
                className="px-4 py-2.5 text-xs font-semibold text-[#556159] hover:text-[#141C17] bg-white border border-[#E2E8E4] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Start Over
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="max-w-md space-y-1.5">
              <label htmlFor="settings-new-email" className="block text-xs font-semibold text-[#141C17]">
                New Email Address
              </label>
              <input
                id="settings-new-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                  setSuccess(null);
                }}
                className={inputClass}
              />
            </div>
            <div className="max-w-md space-y-1.5">
              <label htmlFor="settings-email-password" className="block text-xs font-semibold text-[#141C17]">
                Current Password
              </label>
              <input
                id="settings-email-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                className={inputClass}
              />
            </div>
            <div className="pt-2">
              <button type="submit" disabled={isSubmitting || !email.trim() || !password} className={primaryClass}>
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSubmitting ? 'Sending Code...' : 'Send Code'}</span>
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
};

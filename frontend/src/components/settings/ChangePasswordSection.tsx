import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { authService } from '../../services/authService';

const EMPTY = { current: '', next: '', confirm: '' };

const FIELDS: Array<{ key: keyof typeof EMPTY; label: string; autoComplete: string; hint?: string }> = [
  { key: 'current', label: 'Current Password', autoComplete: 'current-password' },
  { key: 'next', label: 'New Password', autoComplete: 'new-password', hint: 'At least 8 characters.' },
  { key: 'confirm', label: 'Confirm New Password', autoComplete: 'new-password' },
];

export const ChangePasswordSection: React.FC = () => {
  const [passwords, setPasswords] = useState(EMPTY);
  const [isVisible, setIsVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccess(null);
    if (passwords.next.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (passwords.next !== passwords.confirm) {
      setError('The new passwords do not match.');
      return;
    }
    if (passwords.next === passwords.current) {
      setError('This is already your password. Please choose a different one.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const { data } = await authService.changePassword(passwords.current, passwords.next);
      if (!data) throw new Error('Could not change your password. Please try again.');
      // The change ended every earlier session, so this device continues with a new one
      localStorage.setItem('bucksbunny_token', data.token);
      setPasswords(EMPTY);
      setIsVisible(false);
      setSuccess(data.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not change your password. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E2E8E4] bg-[#F8FAFC]">
        <h3 className="text-sm font-bold text-[#141C17]">Change Password</h3>
        <p className="text-xs text-[#556159]">
          Your other devices will be signed out. This one stays signed in.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        {success && (
          <div
            role="status"
            className="p-3.5 bg-[#EAF7EE] border border-[#CDEED6] rounded-xl text-xs text-[#1B6E4A] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#C24141] flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {FIELDS.map(({ key, label, autoComplete, hint }) => (
          <div key={key} className="max-w-md space-y-1.5">
            <label htmlFor={`settings-password-${key}`} className="block text-xs font-semibold text-[#141C17]">
              {label}
            </label>
            <input
              id={`settings-password-${key}`}
              type={isVisible ? 'text' : 'password'}
              autoComplete={autoComplete}
              aria-describedby={hint ? `settings-password-${key}-hint` : undefined}
              value={passwords[key]}
              onChange={(e) => {
                const { value } = e.target;
                setPasswords((prev) => ({ ...prev, [key]: value }));
                setError(null);
                setSuccess(null);
              }}
              className="w-full px-3.5 py-2.5 text-sm text-[#141C17] placeholder-[#8A958E] bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15 font-medium"
            />
            {hint && (
              <p id={`settings-password-${key}-hint`} className="text-xs text-[#556159]">
                {hint}
              </p>
            )}
          </div>
        ))}

        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isVisible}
            onChange={(e) => setIsVisible(e.target.checked)}
            className="h-4 w-4 accent-[#1B6E4A] cursor-pointer"
          />
          <span className="text-xs text-[#556159]">Show passwords</span>
        </label>

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting || !passwords.current || !passwords.next || !passwords.confirm}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
          >
            {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isSubmitting ? 'Changing Password...' : 'Change Password'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

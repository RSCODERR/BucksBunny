import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { authService, AuthUserData } from '../../services/authService';

interface ChangeNameSectionProps {
  currentUser: AuthUserData;
  onUpdateUser: (updatedUser: AuthUserData) => void;
}

export const ChangeNameSection: React.FC<ChangeNameSectionProps> = ({ currentUser, onUpdateUser }) => {
  const [name, setName] = useState(currentUser.name || '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const trimmed = name.trim();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccess(null);
    if (trimmed.length < 2) {
      setError('Please enter a name with at least 2 characters.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const { data } = await authService.updateName(trimmed);
      if (!data) throw new Error('Could not update your name. Please try again.');
      onUpdateUser(data.user);
      setName(data.user.name || '');
      setSuccess(data.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update your name. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E2E8E4] bg-[#F8FAFC]">
        <h3 className="text-sm font-bold text-[#141C17]">Change Name</h3>
        <p className="text-xs text-[#556159]">
          Used in your greeting. Other users see it when they find your username or share an expense with you.
        </p>
      </div>

      <form onSubmit={handleSave} className="p-6 space-y-4">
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

        <div className="max-w-md space-y-1.5">
          <label htmlFor="settings-name-input" className="block text-xs font-semibold text-[#141C17]">
            Full Name
          </label>
          <input
            id="settings-name-input"
            type="text"
            autoComplete="name"
            maxLength={100}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
              setSuccess(null);
            }}
            className="w-full px-3.5 py-2.5 text-sm text-[#141C17] placeholder-[#8A958E] bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15 font-medium"
          />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSaving || !trimmed || trimmed === currentUser.name}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isSaving ? 'Saving...' : 'Save Name'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

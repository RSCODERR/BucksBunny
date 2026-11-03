import React, { useState } from 'react';
import {
  User as UserIcon,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Shield,
  FileText,
  Lock,
  X,
  AlertTriangle,
} from 'lucide-react';
import { authService, AuthUserData } from '../services/authService';

interface SettingsProps {
  currentUser: AuthUserData | null;
  onUpdateUser: (updatedUser: AuthUserData) => void;
  onSignOut: () => void;
  onNavigateToPrivacy?: () => void;
  onNavigateToTerms?: () => void;
}

export const Settings: React.FC<SettingsProps> = ({
  currentUser,
  onUpdateUser,
  onSignOut,
  onNavigateToPrivacy,
  onNavigateToTerms,
}) => {
  // Username state
  const [newUsername, setNewUsername] = useState(currentUser?.username || '');
  const [isUpdatingUsername, setIsUpdatingUsername] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSuccess, setUsernameSuccess] = useState<string | null>(null);

  // Delete account modal state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleUsernameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewUsername(e.target.value);
    setUsernameError(null);
    setUsernameSuccess(null);
  };

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newUsername.trim().toLowerCase();

    if (!trimmed) {
      setUsernameError('Please enter a username.');
      return;
    }

    if (trimmed === currentUser?.username?.toLowerCase()) {
      setUsernameError('New username is the same as your current username.');
      return;
    }

    if (trimmed.length < 3 || trimmed.length > 20) {
      setUsernameError('Username must be between 3 and 20 characters.');
      return;
    }

    if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
      setUsernameError('Username can only contain letters, numbers, and underscores.');
      return;
    }

    try {
      setIsUpdatingUsername(true);
      setUsernameError(null);
      setUsernameSuccess(null);

      const res = await authService.updateUsername(trimmed);
      if (res.data?.user) {
        onUpdateUser(res.data.user);
        setUsernameSuccess(`Username updated successfully to @${res.data.user.username}.`);
      } else {
        setUsernameSuccess(`Username updated successfully to @${trimmed}.`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update username. Please try again.';
      setUsernameError(msg);
    } finally {
      setIsUpdatingUsername(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletePassword) {
      setDeleteError('Please enter your password to confirm.');
      return;
    }

    try {
      setIsDeletingAccount(true);
      setDeleteError(null);

      await authService.deleteAccount(deletePassword);
      setIsDeleteModalOpen(false);
      onSignOut();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete account. Please verify your password.';
      setDeleteError(msg);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const formattedJoinDate = currentUser?.createdAt
    ? new Date(currentUser.createdAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Recently';

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      {/* Page Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#111827] tracking-tight">
          Account Settings
        </h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Manage your BucksBunny account credentials, username, and privacy preferences
        </p>
      </div>

      {/* Section 1: Account Profile Overview */}
      <div className="bg-white border border-[#CBD5E1] rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAF9] flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#E8F3EE] flex items-center justify-center text-[#064E3B]">
            <UserIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#111827]">Account Overview</h3>
            <p className="text-[11px] text-[#6B7280]">Your registration and verification status</p>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3 bg-[#F8FAF9] rounded-lg border border-[#E2E8F0]">
            <span className="text-[11px] font-semibold text-[#6B7280] block">Email Address</span>
            <span className="font-bold text-[#111827] text-sm break-all mt-0.5 block">
              {currentUser?.email || 'N/A'}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] text-[#059669] font-medium mt-1">
              <CheckCircle2 className="w-3 h-3 text-[#059669]" />
              Verified Account
            </span>
          </div>

          <div className="p-3 bg-[#F8FAF9] rounded-lg border border-[#E2E8F0]">
            <span className="text-[11px] font-semibold text-[#6B7280] block">Current Username</span>
            <span className="font-bold text-[#111827] text-sm mt-0.5 block">
              @{currentUser?.username || 'user'}
            </span>
            <span className="text-[10px] text-[#6B7280] mt-1 block">
              Visible to friends on BucksBunny
            </span>
          </div>

          <div className="p-3 bg-[#F8FAF9] rounded-lg border border-[#E2E8F0]">
            <span className="text-[11px] font-semibold text-[#6B7280] block">Member Since</span>
            <span className="font-bold text-[#111827] text-sm mt-0.5 block">
              {formattedJoinDate}
            </span>
            <span className="text-[10px] text-[#6B7280] mt-1 block">
              Personal ledger active
            </span>
          </div>
        </div>
      </div>

      {/* Section 2: Change Username */}
      <div className="bg-white border border-[#CBD5E1] rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAF9]">
          <h3 className="text-sm font-bold text-[#111827]">Change Username</h3>
          <p className="text-[11px] text-[#6B7280]">
            Update your handle. Friends use your username to search for you and connect for expense splits.
          </p>
        </div>

        <form onSubmit={handleSaveUsername} className="p-5 space-y-4">
          {usernameSuccess && (
            <div className="p-3 bg-[#E8F5EC] border border-[#A7D7B9] rounded-lg text-xs text-[#064E3B] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#059669]" />
              <span>{usernameSuccess}</span>
            </div>
          )}

          {usernameError && (
            <div className="p-3 bg-[#FDF2F2] border border-[#F3B7B7] rounded-lg text-xs text-[#C24141] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#C24141]" />
              <span>{usernameError}</span>
            </div>
          )}

          <div className="max-w-md space-y-1.5">
            <label htmlFor="settings-username-input" className="block text-xs font-semibold text-[#374151]">
              New Username
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#6B7280]">
                @
              </span>
              <input
                id="settings-username-input"
                type="text"
                value={newUsername}
                onChange={handleUsernameChange}
                maxLength={20}
                placeholder="e.g. rahul_k, priya9"
                className="w-full pl-8 pr-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#064E3B] font-medium"
              />
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Must be 3 to 20 characters long. Can contain letters, numbers, and underscores.
            </p>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={
                isUpdatingUsername ||
                !newUsername.trim() ||
                newUsername.trim().toLowerCase() === currentUser?.username?.toLowerCase()
              }
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#064E3B] hover:bg-[#04392B] text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {isUpdatingUsername ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Section 3: Legal and Privacy */}
      <div className="bg-white border border-[#CBD5E1] rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAF9] flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#E8F3EE] flex items-center justify-center text-[#064E3B]">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#111827]">Privacy and Terms</h3>
            <p className="text-[11px] text-[#6B7280]">Review product policies and terms of service</p>
          </div>
        </div>

        <div className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <p className="font-semibold text-[#111827]">Legal Policies</p>
            <p className="text-[#6B7280]">
              BucksBunny keeps your financial records private and strictly separated between users.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onNavigateToPrivacy && (
              <button
                type="button"
                onClick={onNavigateToPrivacy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#374151] hover:text-[#111827] bg-[#F8FAF9] border border-[#CBD5E1] rounded-lg transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Privacy Policy</span>
              </button>
            )}
            {onNavigateToTerms && (
              <button
                type="button"
                onClick={onNavigateToTerms}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#374151] hover:text-[#111827] bg-[#F8FAF9] border border-[#CBD5E1] rounded-lg transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Terms of Service</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Section 4: Danger Zone - Delete Account */}
      <div className="bg-white border border-[#FECACA] rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#FEE2E2] bg-[#FEF2F2] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FEE2E2] flex items-center justify-center text-[#DC2626]">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#991B1B]">Danger Zone</h3>
              <p className="text-[11px] text-[#B91C1C]">Irreversible account and financial data removal</p>
            </div>
          </div>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-[#111827]">Delete Account</h4>
            <p className="text-xs text-[#6B7280] max-w-xl">
              Permanently delete your user account along with all expenses, settlement records, friends connections, and active budgets. This action cannot be reversed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeletePassword('');
              setDeleteError(null);
              setIsDeleteModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shadow-xs shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Account</span>
          </button>
        </div>
      </div>

      {/* Confirmation Modal for Delete Account */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#CBD5E1] overflow-hidden flex flex-col"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-[#FEE2E2] flex items-center justify-between bg-[#FEF2F2]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#FEE2E2] flex items-center justify-center text-[#DC2626]">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="delete-modal-title" className="text-sm font-bold text-[#991B1B]">
                    Permanently Delete Account
                  </h3>
                  <p className="text-[11px] text-[#B91C1C]">
                    This action is permanent and irreversible
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="p-1 text-[#9CA3AF] hover:text-[#111827] rounded-md transition-colors cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleDeleteAccount} className="p-5 space-y-4">
              <p className="text-xs text-[#374151] leading-relaxed">
                You are about to delete your account (@{currentUser?.username}). The following data will be permanently purged:
              </p>

              <ul className="text-xs text-[#4B5563] space-y-1.5 pl-4 list-disc">
                <li>All logged transactions and expense split history</li>
                <li>All outstanding settlement records and repayment logs</li>
                <li>All active budgets and AI insights data</li>
                <li>All friend requests and connections</li>
              </ul>

              {deleteError && (
                <div className="p-3 bg-[#FDF2F2] border border-[#F3B7B7] rounded-lg text-xs text-[#C24141] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#C24141]" />
                  <span>{deleteError}</span>
                </div>
              )}

              <div className="space-y-1.5 pt-2">
                <label htmlFor="confirm-delete-password" className="block text-xs font-semibold text-[#374151]">
                  Enter your password to confirm
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="confirm-delete-password"
                    type="password"
                    autoFocus
                    value={deletePassword}
                    onChange={(e) => {
                      setDeletePassword(e.target.value);
                      setDeleteError(null);
                    }}
                    placeholder="Account password"
                    className="w-full pl-9 pr-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#DC2626] font-medium"
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={isDeletingAccount}
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#4B5563] hover:text-[#111827] bg-white border border-[#CBD5E1] rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isDeletingAccount || !deletePassword}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {isDeletingAccount ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting Account...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Permanently Delete</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

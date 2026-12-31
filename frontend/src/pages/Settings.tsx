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
  Sun,
  Moon,
} from 'lucide-react';
import { authService, AuthUserData } from '../services/authService';
import { useEscapeKey } from '../utils/useEscapeKey';
import { useTheme } from '../utils/theme';
import { ChangeNameSection } from '../components/settings/ChangeNameSection';
import { ChangeEmailSection } from '../components/settings/ChangeEmailSection';
import { ChangePasswordSection } from '../components/settings/ChangePasswordSection';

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
  const { isDark, toggleTheme } = useTheme();

  // Username state
  const [newUsername, setNewUsername] = useState(currentUser?.username || '');
  const [isUpdatingUsername, setIsUpdatingUsername] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSuccess, setUsernameSuccess] = useState<string | null>(null);

  // Delete account modal state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  useEscapeKey(isDeleteModalOpen, () => setIsDeleteModalOpen(false));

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

    if (!/^(?=.*\d)[a-z0-9_]+$/.test(trimmed)) {
      setUsernameError('Username must contain at least one number and only use letters, numbers, and underscores.');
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

  const userInitials = (currentUser?.username || 'BB')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      {/* Page Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#141C17] tracking-tight">
          Account Settings
        </h2>
        <p className="text-xs text-[#556159] mt-0.5">
          Manage your name, username, email and appearance
        </p>
      </div>

      {/* Section 1: Account Profile Overview */}
      <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8E4] bg-[#F8FAFC] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EAF7EE] flex items-center justify-center text-[#1B6E4A]">
              <UserIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#141C17]">Account Overview</h3>
              <p className="text-xs text-[#556159]">Your registration and verification status</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-[#EAF7EE] text-[#1B6E4A] border border-[#CDEED6]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6E4A]" />
            Verified
          </span>
        </div>

        <div className="p-6">
          <div className="flex items-center gap-4 pb-5 border-b border-[#EFF3F1]">
            <div className="w-14 h-14 rounded-2xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center text-lg font-bold text-[#1B6E4A] shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0">
              <p className="text-base font-bold text-[#141C17] break-words">
                {currentUser?.name || currentUser?.username}
              </p>
              <p className="text-xs text-[#556159]">@{currentUser?.username}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 text-xs">
            <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8E4]">
              <span className="text-xs font-semibold text-[#556159] block">Email Address</span>
              <span className="font-bold text-[#141C17] text-sm break-all mt-0.5 block">
                {currentUser?.email || 'N/A'}
              </span>
              <span className="text-xs text-[#556159] mt-1 block">
                Primary login credential
              </span>
            </div>

            <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8E4]">
              <span className="text-xs font-semibold text-[#556159] block">Current Handle</span>
              <span className="font-bold text-[#141C17] text-sm mt-0.5 block">
                @{currentUser?.username || 'user'}
              </span>
              <span className="text-xs text-[#556159] mt-1 block">
                Visible to friends on BucksBunny
              </span>
            </div>

            <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8E4]">
              <span className="text-xs font-semibold text-[#556159] block">Member Since</span>
              <span className="font-bold text-[#141C17] text-sm mt-0.5 block">
                {formattedJoinDate}
              </span>
              <span className="text-xs text-[#556159] mt-1 block">
                Personal ledger active
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Appearance / Theme Switch */}
      <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8E4] bg-[#F8FAFC] flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#EAF7EE] flex items-center justify-center text-[#1B6E4A]">
            {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#141C17]">Appearance</h3>
            <p className="text-xs text-[#556159]">Switch between Light and Dark theme for BucksBunny</p>
          </div>
        </div>

        <div className="p-6 flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-sm font-bold text-[#141C17]">Dark Theme</p>
            <p className="text-xs text-[#556159]">
              {isDark
                ? 'Dark forest surfaces are active across your ledger and charts.'
                : 'Warm off-white surfaces are active. Turn on for low-light comfort.'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-semibold text-[#556159] hidden sm:inline">
              {isDark ? 'Dark' : 'Light'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isDark}
              aria-label="Toggle dark theme"
              onClick={toggleTheme}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6E4A] ${
                isDark
                  ? 'bg-[#1B6E4A] border-[#1B6E4A]'
                  : 'bg-[#EFF3F1] border-[#D5DDD8]'
              }`}
            >
              <span
                className={`inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white dark:bg-[#FFFFFF] shadow-xs transition-transform duration-200 ${
                  isDark ? 'translate-x-6 text-[#1B6E4A] dark:text-[#1B6E4A]' : 'translate-x-1 text-[#556159] dark:text-[#556159]'
                }`}
              >
                {isDark ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Section 3: Change Name and Username */}
      {currentUser && <ChangeNameSection currentUser={currentUser} onUpdateUser={onUpdateUser} />}

      <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8E4] bg-[#F8FAFC]">
          <h3 className="text-sm font-bold text-[#141C17]">Change Username</h3>
          <p className="text-xs text-[#556159]">
            Update your handle. Friends use your username to search for you and connect for expense splits.
          </p>
        </div>

        <form onSubmit={handleSaveUsername} className="p-6 space-y-4">
          {usernameSuccess && (
            <div className="p-3.5 bg-[#EAF7EE] border border-[#CDEED6] rounded-xl text-xs text-[#1B6E4A] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#1B6E4A]" />
              <span>{usernameSuccess}</span>
            </div>
          )}

          {usernameError && (
            <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#C24141] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#C24141]" />
              <span>{usernameError}</span>
            </div>
          )}

          <div className="max-w-md space-y-1.5">
            <label htmlFor="settings-username-input" className="block text-xs font-semibold text-[#141C17]">
              New Username
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#8A958E]">
                @
              </span>
              <input
                id="settings-username-input"
                type="text"
                value={newUsername}
                onChange={handleUsernameChange}
                maxLength={20}
                placeholder="e.g. rahul_k, priya9"
                className="w-full pl-9 pr-3.5 py-2.5 text-sm text-[#141C17] placeholder-[#8A958E] bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15 font-medium"
              />
            </div>
            <p className="text-xs text-[#556159]">
              Must be 3 to 20 characters long. Use letters, numbers, and underscores, with at least one number.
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
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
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

      {/* Section 4: Change Email */}
      {currentUser && <ChangeEmailSection currentUser={currentUser} onUpdateUser={onUpdateUser} />}

      {/* Section 5: Change Password */}
      {currentUser && <ChangePasswordSection />}

      {/* Section 6: Legal and Privacy */}
      <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8E4] bg-[#F8FAFC] flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#EAF7EE] flex items-center justify-center text-[#1B6E4A]">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#141C17]">Privacy and Terms</h3>
            <p className="text-xs text-[#556159]">Review product policies and terms of service</p>
          </div>
        </div>

        <div className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <p className="font-semibold text-[#141C17]">Legal Policies</p>
            <p className="text-[#556159]">
              BucksBunny keeps your financial records private and strictly separated between users.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {onNavigateToPrivacy && (
              <button
                type="button"
                onClick={onNavigateToPrivacy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#141C17] hover:bg-[#F8FAFC] bg-white border border-[#E2E8E4] rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                <FileText className="w-3.5 h-3.5 text-[#556159]" />
                <span>Privacy Policy</span>
              </button>
            )}
            {onNavigateToTerms && (
              <button
                type="button"
                onClick={onNavigateToTerms}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#141C17] hover:bg-[#F8FAFC] bg-white border border-[#E2E8E4] rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                <FileText className="w-3.5 h-3.5 text-[#556159]" />
                <span>Terms of Service</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Section 7: Danger Zone - Delete Account */}
      <div className="bg-white border border-[#FECACA] rounded-2xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-[#FECACA] bg-[#FEF2F2] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FECACA]/50 flex items-center justify-center text-[#C24141]">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#C24141]">Danger Zone</h3>
              <p className="text-xs text-[#A63523]">Irreversible account and financial data removal</p>
            </div>
          </div>
        </div>

        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-[#141C17]">Delete Account</h4>
            <p className="text-xs text-[#556159] max-w-xl">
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
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#C24141] hover:bg-[#A33030] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs shrink-0"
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
            className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#E2E8E4] overflow-hidden flex flex-col"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#FECACA] flex items-center justify-between bg-[#FEF2F2]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#FECACA]/60 flex items-center justify-center text-[#C24141]">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="delete-modal-title" className="text-sm font-bold text-[#C24141]">
                    Permanently Delete Account
                  </h3>
                  <p className="text-xs text-[#A63523]">
                    This action is permanent and irreversible
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="p-1 text-[#8A958E] hover:text-[#141C17] rounded-lg transition-colors cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleDeleteAccount} className="p-6 space-y-4">
              <p className="text-xs text-[#141C17] leading-relaxed">
                You are about to delete your account (@{currentUser?.username}). The following data will be permanently purged:
              </p>

              <ul className="text-xs text-[#556159] space-y-1.5 pl-4 list-disc">
                <li>All logged transactions and expense split history</li>
                <li>All outstanding settlement records and repayment logs</li>
                <li>All active budgets and AI insights data</li>
                <li>All friend requests and connections</li>
              </ul>

              {deleteError && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#C24141] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#C24141]" />
                  <span>{deleteError}</span>
                </div>
              )}

              <div className="space-y-1.5 pt-2">
                <label htmlFor="confirm-delete-password" className="block text-xs font-semibold text-[#141C17]">
                  Enter your password to confirm
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8A958E] absolute left-3.5 top-1/2 -translate-y-1/2" />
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
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm text-[#141C17] placeholder-[#8A958E] bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#C24141] focus:ring-2 focus:ring-[#C24141]/15 font-medium"
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E2E8E4]">
                <button
                  type="button"
                  disabled={isDeletingAccount}
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#556159] hover:text-[#141C17] bg-white border border-[#E2E8E4] rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isDeletingAccount || !deletePassword}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#C24141] hover:bg-[#A33030] text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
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

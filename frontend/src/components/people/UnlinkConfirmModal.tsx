import React, { useState } from 'react';
import { X, Link2Off, Loader2, AlertCircle, ShieldAlert } from 'lucide-react';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { peopleService, PersonItem } from '../../services/peopleService';

interface UnlinkConfirmModalProps {
  isOpen: boolean;
  person: PersonItem | null;
  onClose: () => void;
  onUnlinkedSuccess: (message: string, updatedPerson: PersonItem) => void;
}

export const UnlinkConfirmModal: React.FC<UnlinkConfirmModalProps> = ({
  isOpen,
  person,
  onClose,
  onUnlinkedSuccess,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEscapeKey(isOpen, onClose);

  if (!isOpen || !person) return null;

  const handleConfirmUnlink = async () => {
    try {
      setIsSubmitting(true);
      setError(null);
      const res = await peopleService.unlinkPersonAccount(person.id);
      const msg = res.data?.message || `Successfully unlinked account from "${person.name}".`;
      if (res.data?.person) {
        onUnlinkedSuccess(msg, res.data.person);
      } else {
        onUnlinkedSuccess(msg, {
          ...person,
          isLinked: false,
          linkedUser: null,
          isUnlinkable: false,
        });
      }
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not unlink account.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const username = person.linkedUser?.username ? `@${person.linkedUser.username}` : 'the registered account';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#E2E8E4] overflow-hidden flex flex-col text-[#141C17]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="unlink-modal-title"
      >
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-[#FECACA] flex items-center justify-between bg-[#FEF2F2]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FECACA]/60 flex items-center justify-center text-[#C24141]">
              <Link2Off className="w-4 h-4" />
            </div>
            <div>
              <h3 id="unlink-modal-title" className="text-sm font-bold text-[#C24141]">
                Unlink Registered Account
              </h3>
              <p className="text-xs text-[#A63523]">
                Confirm account detachment
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8A958E] hover:text-[#141C17] rounded-xl hover:bg-[#FECACA]/40 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <p className="text-xs text-[#141C17] leading-relaxed">
            Are you sure you want to unlink <span className="font-semibold text-[#141C17]">{username}</span> from contact <span className="font-semibold text-[#141C17]">{person.name}</span>?
          </p>

          <div className="p-4 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex items-start gap-3 text-xs text-[#556159]">
            <ShieldAlert className="w-4 h-4 text-[#1B6E4A] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-[#141C17]">Financial history is preserved</p>
              <p className="text-xs text-[#556159]">
                All historical expenses, split amounts, debts, and settlement records for <strong className="font-semibold text-[#141C17]">{person.name}</strong> will remain intact. This person will revert to a manual contact and can be relinked later if needed.
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#C24141] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#C24141]" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Actions Footer */}
        <div className="px-6 py-3.5 border-t border-[#E2E8E4] bg-[#F8FAFC] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-semibold text-[#556159] hover:text-[#141C17] bg-white border border-[#E2E8E4] rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleConfirmUnlink}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#C24141] hover:bg-[#A33030] text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Unlinking...</span>
              </>
            ) : (
              <>
                <Link2Off className="w-3.5 h-3.5" />
                <span>Unlink Account</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

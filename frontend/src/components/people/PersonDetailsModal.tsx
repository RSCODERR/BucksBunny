import React, { useState, useEffect } from 'react';
import { formatRupees } from '../../utils/money';
import { useEscapeKey } from '../../utils/useEscapeKey';
import {
  X,
  UserCheck,
  Link2,
  Link2Off,
  Receipt,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Calendar,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  peopleService,
  PersonDetailsData,
  PersonItem,
} from '../../services/peopleService';

interface PersonDetailsModalProps {
  isOpen: boolean;
  personId: string | null;
  onClose: () => void;
  onOpenRepayment: (
    debtId: string,
    balanceInPaise: number,
    balanceInRupees: number,
    isReceivable: boolean,
    personName: string
  ) => void;
  onRequestLink: (person: PersonItem) => void;
  onRequestUnlink: (person: PersonItem) => void;
  onRequestDelete?: (person: PersonItem) => void;
}

export const PersonDetailsModal: React.FC<PersonDetailsModalProps> = ({
  isOpen,
  personId,
  onClose,
  onOpenRepayment,
  onRequestLink,
  onRequestUnlink,
  onRequestDelete,
}) => {
  const [details, setDetails] = useState<PersonDetailsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && personId) {
      loadDetails(personId);
    } else {
      setDetails(null);
      setError(null);
    }
  }, [isOpen, personId]);

  const loadDetails = async (id: string) => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await peopleService.getPersonDetails(id);
      if (res.data) {
        setDetails(res.data);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load contact details.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const person = details?.person;
  const balance = details?.balance;
  const sharedExpenses = details?.sharedExpenses || [];

  const asPersonItem = (): PersonItem | null => {
    if (!person || !balance) return null;
    return {
      id: person.id,
      name: person.name,
      origin: person.origin,
      isLinked: person.isLinked,
      linkedUser: person.linkedUser,
      isUnlinkable: person.isUnlinkable,
      hasActiveDebt: balance.hasActiveDebt,
      debtId: balance.debtId,
      balanceInPaise: balance.balanceInPaise,
      balanceInRupees: balance.balanceInRupees,
      isReceivable: balance.isReceivable,
    };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div
        className="w-full max-w-xl bg-white rounded-2xl shadow-xl border border-[#E2E8E4] overflow-hidden flex flex-col max-h-[90vh] text-[#141C17]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="person-details-title"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E2E8E4] flex items-center justify-between bg-[#F8FAFC]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center text-sm font-bold text-[#1B6E4A] shrink-0">
              {person ? getInitials(person.name) : '...'}
            </div>
            <div>
              <h3 id="person-details-title" className="text-base font-bold text-[#141C17]">
                {person ? person.name : 'Loading Contact Details...'}
              </h3>
              {person && (
                <div className="flex items-center gap-2 mt-0.5">
                  {person.origin === 'friend' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#EAF7EE] text-[#1B6E4A] text-xs font-semibold rounded-lg border border-[#CDEED6]">
                      <UserCheck className="w-3 h-3 text-[#1B6E4A]" />
                      <span>Registered Friend {person.linkedUser ? `(@${person.linkedUser.username})` : ''}</span>
                    </span>
                  ) : person.isLinked ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#EAF4FB] text-[#2563EB] text-xs font-semibold rounded-lg border border-[#BEDCF5]">
                      <Link2 className="w-3 h-3 text-[#2563EB]" />
                      <span>Linked: {person.linkedUser?.name ? `${person.linkedUser.name} ` : ''}(@{person.linkedUser?.username})</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#EFF3F1] text-[#556159] text-xs font-semibold rounded-lg border border-[#E2E8E4]">
                      <span>Manual Contact</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8A958E] hover:text-[#141C17] hover:bg-[#EFF3F1] rounded-xl transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 flex-1 overflow-y-auto space-y-5">
          {isLoading ? (
            <div className="py-12 text-center flex flex-col items-center justify-center space-y-2 text-[#556159]">
              <Loader2 className="w-6 h-6 animate-spin text-[#1B6E4A]" />
              <p className="text-xs">Loading contact information and shared history...</p>
            </div>
          ) : error ? (
            <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#C24141] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#C24141]" />
              <span>{error}</span>
            </div>
          ) : details && person && balance ? (
            <>
              {/* Outstanding Settlement Balance Card */}
              <div className="p-5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#556159]">
                    Settlement Balance
                  </span>
                  {balance.hasActiveDebt && balance.isReceivable !== null && (
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-lg ${
                        balance.isReceivable
                          ? 'bg-[#EAF7EE] text-[#1B6E4A] border border-[#CDEED6]'
                          : 'bg-[#FEF2F2] text-[#C24141] border border-[#FECACA]'
                      }`}
                    >
                      {balance.isReceivable ? 'You are owed' : 'You owe'}
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  {balance.hasActiveDebt && balance.balanceInRupees > 0 ? (
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className={`text-2xl font-extrabold font-mono flex items-center gap-1 ${
                          balance.isReceivable ? 'text-[#1B6E4A]' : 'text-[#C24141]'
                        }`}
                      >
                        {balance.isReceivable ? (
                          <ArrowDownLeft className="w-5 h-5" />
                        ) : (
                          <ArrowUpRight className="w-5 h-5" />
                        )}
                        {formatRupees(balance.balanceInRupees)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs font-bold text-[#1B6E4A]">
                      <CheckCircle2 className="w-4 h-4 text-[#1B6E4A]" />
                      <span>All settled up (₹0.00 outstanding)</span>
                    </div>
                  )}

                  {balance.hasActiveDebt && balance.debtId && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRepayment(
                          balance.debtId!,
                          balance.balanceInPaise,
                          balance.balanceInRupees,
                          Boolean(balance.isReceivable),
                          person.name
                        );
                      }}
                      className="w-full sm:w-auto px-4 py-2 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs text-center"
                    >
                      Record Repayment
                    </button>
                  )}
                </div>
              </div>

              {/* Account Association & Linking Section */}
              <div className="p-5 bg-white border border-[#E2E8E4] rounded-2xl space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-[#556159]">
                  Account Association
                </span>

                {person.origin === 'friend' ? (
                  <div className="flex items-start justify-between gap-3 text-xs text-[#141C17]">
                    <div className="space-y-1">
                      <p className="font-semibold text-[#141C17]">
                        Connected Registered Friend
                      </p>
                      <p className="text-xs text-[#556159] leading-relaxed">
                        This person is a confirmed BucksBunny friend linked to their registered account (@{person.linkedUser?.username}). Friendships are permanent connections and cannot be unlinked through manual contact settings.
                      </p>
                    </div>
                  </div>
                ) : person.isLinked && person.linkedUser ? (
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-semibold text-[#141C17]">
                          Linked Registered Account
                        </div>
                        <div className="text-xs text-[#556159]">
                          Associated with <strong className="text-[#141C17]">@{person.linkedUser.username}</strong>
                        </div>
                      </div>
                      {person.isUnlinkable && (
                        <button
                          type="button"
                          onClick={() => {
                            const pItem = asPersonItem();
                            if (pItem) onRequestUnlink(pItem);
                          }}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#FEF2F2] hover:bg-[#FECACA] text-[#C24141] border border-[#FECACA] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                        >
                          <Link2Off className="w-3.5 h-3.5" />
                          <span>Unlink Account</span>
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#556159] leading-relaxed">
                      This contact was manually created and subsequently linked to @{person.linkedUser.username}. Unlinking will return the contact to manual status while leaving all existing expenses and debt records intact.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-semibold text-[#141C17]">
                          Manual Contact (Not Linked)
                        </div>
                        <div className="text-xs text-[#556159]">
                          Available for local expense splits and debt tracking
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const pItem = asPersonItem();
                          if (pItem) onRequestLink(pItem);
                        }}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#F8FAFC] text-[#1B6E4A] border border-[#E2E8E4] text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Link Account</span>
                      </button>
                    </div>
                    <p className="text-xs text-[#556159] leading-relaxed">
                      If this person creates or already has a registered BucksBunny account, you can link them here to sync future expenses.
                    </p>
                  </div>
                )}
              </div>

              {/* Shared Expenses History */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#556159]">
                    Shared Expense History
                  </h4>
                  <span className="text-xs text-[#556159]">
                    {sharedExpenses.length} recent record{sharedExpenses.length === 1 ? '' : 's'}
                  </span>
                </div>

                {sharedExpenses.length === 0 ? (
                  <div className="p-6 bg-[#F8FAFC] border border-[#E2E8E4] rounded-2xl text-center space-y-1.5">
                    <Receipt className="w-5 h-5 mx-auto text-[#8A958E]" />
                    <p className="text-xs font-semibold text-[#141C17]">No shared expenses yet</p>
                    <p className="text-xs text-[#556159]">
                      Expenses split with {person.name} will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {sharedExpenses.map((exp) => (
                      <div
                        key={exp.id}
                        className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-[#141C17]">{exp.title}</p>
                          <div className="flex items-center gap-2 text-xs text-[#556159]">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-[#8A958E]" />
                              <span>{exp.formattedDate}</span>
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Tag className="w-3 h-3 text-[#8A958E]" />
                              <span>{exp.category}</span>
                            </span>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-xs font-bold font-mono text-[#141C17]">
                            {formatRupees(exp.theirShareInRupees)}
                          </div>
                          <div className="text-xs text-[#556159]">
                            of {formatRupees(exp.totalAmountInRupees)} total
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#E2E8E4] bg-[#F8FAFC] flex items-center justify-between gap-2">
          {onRequestDelete && person && (!balance?.hasActiveDebt || balance.balanceInRupees === 0) ? (
            <button
              type="button"
              onClick={() => {
                const pItem = asPersonItem();
                if (pItem) {
                  onClose();
                  onRequestDelete(pItem);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#C24141] hover:bg-[#FEF2F2] rounded-xl border border-[#FECACA] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{person.origin === 'friend' ? 'Remove Friend' : 'Remove Contact'}</span>
            </button>
          ) : (
            <span className="text-xs text-[#8A958E]">
              {balance?.hasActiveDebt && balance.balanceInRupees > 0
                ? 'Settle active balance to remove contact'
                : ''}
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-[#556159] hover:text-[#141C17] bg-white border border-[#E2E8E4] rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

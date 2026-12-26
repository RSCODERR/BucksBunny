import React, { useState, useEffect, useMemo } from 'react';
import { formatRupees } from '../../utils/money';
import { useEscapeKey } from '../../utils/useEscapeKey';
import {
  X,
  Store,
  Calendar,
  Utensils,
  CreditCard,
  Check,
  Loader2,
  AlertCircle,
  CheckCircle2,
  UserPlus,
  Trash2,
  ShoppingBag,
  ShieldCheck,
} from 'lucide-react';
import {
  expenseService,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  ExpenseCategory,
  PaymentMethod,
  calculateEqualSplitInPaise,
  ExpenseData,
} from '../../services/expenseService';
import { peopleService, PersonItem } from '../../services/peopleService';
import { storedDateToInput, toLocalDateInput, toLocalTimeInput } from '../../utils/dateTime';

export interface ParticipantItem {
  id: string;
  name: string;
  isCurrentUser: boolean;
  selected: boolean;
  customRupees: string;
  percentage: string;
}

interface AddNewExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExpenseSaved?: (expense: ExpenseData) => void;
  currentUser?: { username?: string; email?: string } | null;
  expenseToEdit?: any | null;
}

export const AddNewExpenseModal: React.FC<AddNewExpenseModalProps> = ({
  isOpen,
  onClose,
  onExpenseSaved,
  currentUser,
  expenseToEdit,
}) => {
  const currentUserName = currentUser?.username || currentUser?.email?.split('@')[0] || 'You';

  // Base Transaction Fields
  const [amount, setAmount] = useState<string>('');
  const [merchant, setMerchant] = useState<string>('');
  const [item, setItem] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [date, setDate] = useState<string>(() => toLocalDateInput());
  const [time, setTime] = useState<string>(() => toLocalTimeInput());
  const [category, setCategory] = useState<ExpenseCategory>('Food & Dining');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');

  // Split Expense Section
  const [isSplit, setIsSplit] = useState<boolean>(false);
  const [payerType, setPayerType] = useState<'YOU' | 'OTHER'>('YOU');
  const [otherPayerId, setOtherPayerId] = useState<string>('');
  const [allocationRule, setAllocationRule] = useState<'EQUAL' | 'CUSTOM' | 'PERCENTAGE'>('EQUAL');

  // Default participants list contains ONLY the current user (no hardcoded names)
  const [participants, setParticipants] = useState<ParticipantItem[]>([
    {
      id: 'current_user',
      name: `You (${currentUserName})`,
      isCurrentUser: true,
      selected: true,
      customRupees: '',
      percentage: '100',
    },
  ]);

  const [newPersonName, setNewPersonName] = useState<string>('');
  const [isAddingPerson, setIsAddingPerson] = useState<boolean>(false);
  const [savedPeople, setSavedPeople] = useState<PersonItem[]>([]);

  // Interaction & Validation States
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Sync current user name if updated
  useEffect(() => {
    setParticipants((prev) =>
      prev.map((p) =>
        p.isCurrentUser ? { ...p, name: `You (${currentUserName})` } : p
      )
    );
  }, [currentUserName]);

  // Track if user made edits
  const markDirty = () => {
    if (!isDirty) setIsDirty(true);
  };

  // Selected participants
  const selectedParticipants = useMemo(
    () => participants.filter((p) => p.selected),
    [participants]
  );

  // Amount in integer paise
  const totalPaise = useMemo(() => {
    const num = parseFloat(amount);
    if (isNaN(num) || num <= 0) return 0;
    return Math.round(num * 100);
  }, [amount]);

  // Equal split calculations
  const equalSharesInPaise = useMemo(() => {
    if (totalPaise <= 0 || selectedParticipants.length === 0) return [];
    return calculateEqualSplitInPaise(totalPaise, selectedParticipants.length);
  }, [totalPaise, selectedParticipants]);

  // Calculate participant allocations
  const calculatedShares = useMemo(() => {
    const shares = selectedParticipants.map((p, idx) => {
      let sharePaise = 0;
      if (allocationRule === 'EQUAL') {
        sharePaise = equalSharesInPaise[idx] || 0;
      } else if (allocationRule === 'CUSTOM') {
        const customNum = parseFloat(p.customRupees);
        sharePaise = !isNaN(customNum) && customNum > 0 ? Math.round(customNum * 100) : 0;
      } else if (allocationRule === 'PERCENTAGE') {
        const pct = parseFloat(p.percentage);
        if (!isNaN(pct) && pct > 0 && totalPaise > 0) {
          sharePaise = Math.round((totalPaise * pct) / 100);
        }
      }
      return {
        ...p,
        sharePaise,
        shareRupees: sharePaise / 100,
      };
    });

    // Percentages rarely divide into whole paise, so the largest share absorbs the rounding
    if (allocationRule === 'PERCENTAGE' && shares.length > 0) {
      const percentTotal = selectedParticipants.reduce((sum, p) => sum + (parseFloat(p.percentage) || 0), 0);
      const remainder = totalPaise - shares.reduce((sum, s) => sum + s.sharePaise, 0);
      if (Math.abs(percentTotal - 100) <= 0.01 && remainder !== 0) {
        const largest = shares.reduce((a, b) => (b.sharePaise > a.sharePaise ? b : a));
        largest.sharePaise += remainder;
        largest.shareRupees = largest.sharePaise / 100;
      }
    }
    return shares;
  }, [selectedParticipants, allocationRule, equalSharesInPaise, totalPaise]);

  const allocatedTotalPaise = useMemo(() => {
    return calculatedShares.reduce((sum, item) => sum + item.sharePaise, 0);
  }, [calculatedShares]);

  const totalPercentage = useMemo(() => {
    return selectedParticipants.reduce((sum, item) => {
      const val = parseFloat(item.percentage);
      return sum + (isNaN(val) ? 0 : val);
    }, 0);
  }, [selectedParticipants]);

  const allocationDifferencePaise = totalPaise - allocatedTotalPaise;

  // Live projected Final Form standing for all counterparty participants
  const participantFinalForms = useMemo(() => {
    const currentUserShare = calculatedShares.find((p) => p.isCurrentUser);
    const personalExpenseInRupees = currentUserShare ? currentUserShare.shareRupees : 0;

    return participants
      .filter((p) => !p.isCurrentUser)
      .map((p) => {
        const shareObj = calculatedShares.find((cs) => cs.id === p.id);
        const shareRupees = p.selected && shareObj ? shareObj.shareRupees : 0;

        const savedPerson = savedPeople.find(
          (sp) => sp.name.toLowerCase().trim() === p.name.toLowerCase().trim()
        );

        const hasPreviousDebt = Boolean(savedPerson && savedPerson.hasActiveDebt);
        const previousNet = hasPreviousDebt
          ? (savedPerson!.isReceivable ? savedPerson!.balanceInRupees : -savedPerson!.balanceInRupees)
          : 0;

        let impact = 0;
        if (payerType === 'YOU') {
          // You paid total; participant owes you their individual share
          impact = shareRupees;
        } else if (payerType === 'OTHER') {
          if (p.id === otherPayerId) {
            // This participant paid total; you owe them your personal share
            impact = -personalExpenseInRupees;
          } else {
            // Another party paid; no direct new debt between you and this participant
            impact = 0;
          }
        }

        const projectedNet = previousNet + impact;
        return {
          id: p.id,
          name: p.name,
          hasPreviousDebt,
          previousNet,
          impact,
          projectedNet,
          isSettled: Math.abs(projectedNet) < 0.005,
        };
      });
  }, [participants, calculatedShares, savedPeople, payerType, otherPayerId]);

  // Participant actions
  const handleToggleParticipant = (id: string) => {
    setParticipants((prev) => {
      const countSelected = prev.filter((p) => p.selected).length;
      return prev.map((p) => {
        if (p.id === id) {
          // Prevent unchecking if it is the only selected participant
          if (p.selected && countSelected <= 1) return p;
          return { ...p, selected: !p.selected };
        }
        return p;
      });
    });
    markDirty();
  };

  const handleCustomRupeesChange = (id: string, val: string) => {
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? { ...p, customRupees: val } : p))
    );
    markDirty();
  };

  const handlePercentageChange = (id: string, val: string) => {
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? { ...p, percentage: val } : p))
    );
    markDirty();
  };

  // Reset form completely so no stale values linger
  const resetForm = () => {
    setAmount('');
    setMerchant('');
    setItem('');
    setTitle('');
    setDate(toLocalDateInput());
    setTime(toLocalTimeInput());
    setCategory('Food & Dining');
    setPaymentMethod('UPI');
    setIsSplit(false);
    setPayerType('YOU');
    setOtherPayerId('');
    setAllocationRule('EQUAL');
    setParticipants([
      {
        id: 'current_user',
        name: `You (${currentUserName})`,
        isCurrentUser: true,
        selected: true,
        customRupees: '',
        percentage: '100',
      },
    ]);
    setNewPersonName('');
    setIsAddingPerson(false);
    setErrors({});
    setServerError(null);
    setSuccessBanner(null);
    setIsDirty(false);
    setShowDiscardConfirm(false);
  };

  // Whenever modal opens, guarantee it is 100% fresh or prefilled from expenseToEdit
  useEffect(() => {
    if (isOpen) {
      if (expenseToEdit) {
        // Prefill values from existing expense
        const exp = expenseToEdit.rawExpense || expenseToEdit;
        const amt = exp.amountInRupees !== undefined
          ? String(exp.amountInRupees)
          : (exp.totalAmountInRupees !== undefined
              ? String(exp.totalAmountInRupees)
              : (exp.amountInPaise ? (exp.amountInPaise / 100).toFixed(2) : ''));
        setAmount(amt);
        setMerchant(exp.merchant || '');
        setItem(exp.item || '');
        setTitle(exp.notes || '');
        if (exp.date) {
          setDate(storedDateToInput(exp.date));
        }
        setTime(exp.time || '');
        if (exp.category) {
          setCategory(exp.category as ExpenseCategory);
        }
        if (exp.paymentMethod) {
          setPaymentMethod(exp.paymentMethod as PaymentMethod);
        }

        const isExpSplit = Boolean(exp.isSplit);
        setIsSplit(isExpSplit);

        if (isExpSplit && exp.splitDetails) {
          const sd = exp.splitDetails;
          setPayerType(sd.payerType === 'YOU' ? 'YOU' : 'OTHER');
          setAllocationRule(sd.allocationRule === 'EXACT' ? 'CUSTOM' : (sd.allocationRule || 'EQUAL'));

          if (Array.isArray(sd.participants) && sd.participants.length > 0) {
            const parts: ParticipantItem[] = sd.participants.map((p: any, idx: number) => {
              const isMe = Boolean(p.isCurrentUser);
              const shareRupees = p.shareInPaise ? (p.shareInPaise / 100).toFixed(2) : (p.shareInRupees ? String(p.shareInRupees) : '');
              return {
                id: isMe ? 'current_user' : `participant_${idx}_${p.name}`,
                name: isMe ? `You (${currentUserName})` : p.name,
                isCurrentUser: isMe,
                selected: true,
                customRupees: shareRupees,
                percentage: p.percentage ? String(p.percentage) : '',
              };
            });
            setParticipants(parts);

            if (sd.payerType !== 'YOU') {
              const matchPayer = parts.find((p) => p.name.toLowerCase() === (sd.payerName || '').toLowerCase());
              if (matchPayer) {
                setOtherPayerId(matchPayer.id);
              }
            }
          }
        }
        setErrors({});
        setServerError(null);
        setSuccessBanner(null);
        setIsDirty(false);
      } else {
        resetForm();
      }

      peopleService
        .getPeople()
        .then((res) => {
          if (res.data?.people) {
            setSavedPeople(res.data.people);
          }
        })
        .catch(() => {
          // ignore error
        });
    }
  }, [isOpen, expenseToEdit, currentUserName]);

  const handleAddPerson = (nameOverride?: string) => {
    const raw = typeof nameOverride === 'string' ? nameOverride : newPersonName;
    const name = raw.trim();
    if (!name) return;

    // Check if participant is already added
    const alreadyAdded = participants.some(
      (p) => p.name.toLowerCase().trim() === name.toLowerCase().trim()
    );
    if (alreadyAdded) {
      setNewPersonName('');
      setIsAddingPerson(false);
      return;
    }

    const newId = `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    setParticipants((prev) => {
      const updated = [
        ...prev,
        {
          id: newId,
          name,
          isCurrentUser: false,
          selected: true,
          customRupees: '',
          percentage: '0',
        },
      ];
      // Automatically set as other payer if none selected yet
      if (!otherPayerId) {
        setOtherPayerId(newId);
      }
      return updated;
    });
    setNewPersonName('');
    setIsAddingPerson(false);
    markDirty();
  };

  const handleRemovePerson = (id: string) => {
    setParticipants((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      if (otherPayerId === id) {
        const nextOther = remaining.find((p) => !p.isCurrentUser);
        setOtherPayerId(nextOther ? nextOther.id : '');
      }
      return remaining;
    });
    markDirty();
  };

  // Validation
  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!amount.trim()) {
      newErrors.amount = 'Amount is required.';
    } else {
      const num = parseFloat(amount);
      if (isNaN(num) || num <= 0) {
        newErrors.amount = 'Enter a valid amount greater than zero.';
      }
    }

    if (!merchant.trim()) {
      newErrors.merchant = 'Merchant or payee name is required.';
    }

    if (!item.trim()) {
      newErrors.item = 'Item spent on is required.';
    }

    if (isSplit) {
      if (selectedParticipants.length < 2) {
        newErrors.split = 'A split expense requires at least 2 participants. Please add people below.';
      }

      if (totalPaise <= 0) {
        newErrors.amount = 'Enter an amount before configuring the split.';
      } else if (allocationRule === 'CUSTOM') {
        if (allocationDifferencePaise !== 0) {
          const diffStr = (Math.abs(allocationDifferencePaise) / 100).toFixed(2);
          if (allocationDifferencePaise > 0) {
            newErrors.split = `Shares are underallocated by ₹${diffStr}. Exact match required.`;
          } else {
            newErrors.split = `Shares exceed total expense by ₹${diffStr}. Exact match required.`;
          }
        }
      } else if (allocationRule === 'PERCENTAGE') {
        if (Math.abs(totalPercentage - 100) > 0.01) {
          newErrors.split = `Percentages must sum to exactly 100%. Current total: ${totalPercentage.toFixed(1)}%.`;
        }
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Submit Handler
  const handleSubmit = async (shouldAddAnother: boolean = false) => {
    setServerError(null);
    setSuccessBanner(null);

    if (!validateForm()) {
      return;
    }

    setIsLoading(true);

    try {
      const expenseTitle = item.trim() || merchant.trim() || title.trim() || 'Expense';

      let splitPayload = undefined;
      if (isSplit) {
        const resolvedPayerName =
          payerType === 'YOU'
            ? `You (${currentUserName})`
            : participants.find((p) => p.id === otherPayerId)?.name || 'Someone else';

        splitPayload = {
          payerType,
          payerName: resolvedPayerName,
          allocationRule,
          participants: calculatedShares.map((p) => ({
            name: p.name,
            isCurrentUser: p.isCurrentUser,
            shareInPaise: p.sharePaise,
            percentage: allocationRule === 'PERCENTAGE' ? parseFloat(p.percentage) : undefined,
          })),
        };
      }

      let response;
      const existingId = expenseToEdit?.rawId || expenseToEdit?.id;
      if (existingId) {
        response = await expenseService.updateExpense(existingId, {
          amount: parseFloat(amount),
          title: expenseTitle,
          category,
          date,
          time,
          paymentMethod,
          merchant: merchant.trim(),
          item: item.trim(),
          notes: title.trim(),
          isSplit,
          splitDetails: splitPayload,
        });
      } else {
        response = await expenseService.createExpense({
          amount: parseFloat(amount),
          title: expenseTitle,
          category,
          date,
          time,
          paymentMethod,
          merchant: merchant.trim(),
          item: item.trim(),
          notes: title.trim() ? title.trim() : undefined,
          isSplit,
          splitDetails: splitPayload,
        });
      }

      const saved = response.data?.expense;
      if (saved) {
        if (onExpenseSaved) {
          onExpenseSaved(saved);
        }

        if (shouldAddAnother) {
          resetForm();
          setSuccessBanner(`Saved ${formatRupees(saved.amountInRupees)} for "${saved.title}". Ready for next entry.`);
          setTimeout(() => setSuccessBanner(null), 4000);
        } else {
          onClose();
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save expense. Please try again.';
      setServerError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // Safe Close with dirty check
  const handleAttemptClose = () => {
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  };

  const handleConfirmDiscard = () => {
    setShowDiscardConfirm(false);
    resetForm();
    onClose();
  };

  useEscapeKey(isOpen, handleAttemptClose);
  useEscapeKey(isOpen && showDiscardConfirm, () => setShowDiscardConfirm(false));

  if (!isOpen) return null;

  // Helper for Initials
  const getInitials = (name: string) => {
    const parts = name.replace(/^You \((.*)\)$/, '$1').trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return (name[0] || 'U').toUpperCase();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs transition-opacity"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleAttemptClose();
      }}
    >
      {/* Modal Dialog Card with UXpilot Warm Styling */}
      <div className="w-full max-w-[640px] max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-[#E2E8E4] overflow-hidden text-[#141C17]">
        {/* Header */}
        <div className="p-4 sm:px-6 sm:py-4 border-b border-[#E2E8E4] flex items-center justify-between shrink-0 bg-[#F8FAFC]">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 pr-2">
            <h2 id="modal-title" className="text-xl sm:text-2xl font-bold tracking-tight text-[#141C17]">
              {expenseToEdit ? 'Edit Expense' : 'Add New Expense'}
            </h2>
            <span className="text-xs sm:text-xs font-bold tracking-wider text-[#1B6E4A] bg-[#EAF7EE] border border-[#CDEED6] px-2.5 py-0.5 rounded-lg uppercase select-none">
              {expenseToEdit ? 'EDIT RECORD' : 'NEW EXPENSE'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleAttemptClose}
            aria-label="Close modal"
            className="p-1.5 text-[#8A958E] hover:text-[#141C17] hover:bg-[#EFF3F1] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Server Error Alert */}
          {serverError && (
            <div
              role="alert"
              className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#C24141] flex items-start gap-2.5 font-medium"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#C24141]" />
              <div className="flex-1">
                <p className="font-bold text-[#A63523]">Unable to save expense</p>
                <p className="mt-0.5 text-[#556159]">{serverError}</p>
              </div>
            </div>
          )}

          {/* Success Banner */}
          {successBanner && (
            <div
              role="status"
              className="p-3.5 bg-[#EAF7EE] border border-[#CDEED6] rounded-xl text-sm text-[#1B6E4A] flex items-center gap-2.5 font-semibold"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#1B6E4A]" />
              <p>{successBanner}</p>
            </div>
          )}

          {/* Row 1: Amount & Merchant */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Amount Box */}
            <div className="space-y-1.5">
              <label
                htmlFor="expense-amount-input"
                className="block text-xs font-bold text-[#141C17] tracking-wider uppercase"
              >
                TOTAL AMOUNT (INR) <span className="text-[#C24141]">*</span>
              </label>
              <div
                className={`flex items-baseline px-3.5 py-2.5 bg-white border rounded-xl shadow-2xs transition-all focus-within:ring-2 ${
                  errors.amount
                    ? 'border-[#C24141] focus-within:border-[#C24141] focus-within:ring-[#C24141]/15'
                    : 'border-[#D5DDD8] focus-within:border-[#1B6E4A] focus-within:ring-[#1B6E4A]/15'
                }`}
              >
                <span className="text-2xl sm:text-3xl font-extrabold text-[#141C17] mr-2 select-none font-mono">
                  ₹
                </span>
                <input
                  id="expense-amount-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  disabled={isLoading}
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    markDirty();
                    if (errors.amount) {
                      setErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.amount;
                        return copy;
                      });
                    }
                  }}
                  placeholder="2,400.00"
                  className="w-full text-2xl sm:text-3xl font-extrabold font-mono text-[#141C17] placeholder:text-neutral-400 focus:outline-none bg-transparent"
                />
              </div>
              <p className="text-xs font-medium text-[#556159]">
                {isSplit ? 'Shared ledger split allocation' : 'Single ledger charge'}
              </p>
              {errors.amount && (
                <p className="text-xs text-[#C24141] font-bold">{errors.amount}</p>
              )}
            </div>

            {/* Merchant / Payee Box */}
            <div className="space-y-1.5">
              <label
                htmlFor="expense-merchant-input"
                className="block text-xs font-bold text-[#141C17] tracking-wider uppercase"
              >
                MERCHANT OR PAYEE <span className="text-[#C24141]">*</span>
              </label>
              <div
                className={`flex items-center gap-2.5 px-3.5 py-3 bg-white border shadow-2xs ${
                  errors.merchant ? 'border-[#C24141]' : 'border-[#D5DDD8]'
                } rounded-xl focus-within:border-[#1B6E4A] focus-within:ring-2 focus-within:ring-[#1B6E4A]/15 transition-all`}
              >
                <Store className={`w-5 h-5 ${errors.merchant ? 'text-[#C24141]' : 'text-[#8A958E]'} shrink-0`} />
                <input
                  id="expense-merchant-input"
                  type="text"
                  maxLength={100}
                  disabled={isLoading}
                  value={merchant}
                  onChange={(e) => {
                    setMerchant(e.target.value);
                    markDirty();
                    if (errors.merchant) {
                      setErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.merchant;
                        return copy;
                      });
                    }
                  }}
                  placeholder="e.g. The Fatty Bao, Grocery Mart"
                  className="w-full text-sm sm:text-base font-semibold text-[#141C17] placeholder:text-neutral-400 focus:outline-none bg-transparent"
                />
              </div>
              <p className="text-xs font-medium text-[#556159]">Payee name or transaction party</p>
              {errors.merchant && (
                <p className="text-xs text-[#C24141] font-bold">{errors.merchant}</p>
              )}
            </div>
          </div>

          {/* Row 2: Timestamp, Category Classification, Source Account */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {/* Timestamp */}
            <div className="space-y-1.5">
              <label
                htmlFor="expense-date-input"
                className="block text-xs font-bold text-[#141C17] tracking-wider uppercase"
              >
                TRANSACTION DATE
              </label>
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus-within:border-[#1B6E4A] focus-within:ring-2 focus-within:ring-[#1B6E4A]/15">
                <Calendar className="w-4 h-4 text-[#8A958E] shrink-0" />
                <input
                  id="expense-date-input"
                  type="date"
                  disabled={isLoading}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    markDirty();
                  }}
                  className="w-full text-sm font-semibold text-[#141C17] bg-transparent focus:outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <label
                htmlFor="expense-category-select"
                className="block text-xs font-bold text-[#141C17] tracking-wider uppercase"
              >
                CATEGORY
              </label>
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus-within:border-[#1B6E4A] focus-within:ring-2 focus-within:ring-[#1B6E4A]/15">
                <Utensils className="w-4 h-4 text-[#8A958E] shrink-0" />
                <select
                  id="expense-category-select"
                  disabled={isLoading}
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value as ExpenseCategory);
                    markDirty();
                  }}
                  className="w-full text-sm font-semibold text-[#141C17] bg-transparent focus:outline-none cursor-pointer"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Payment Method / Source Account */}
            <div className="space-y-1.5">
              <label
                htmlFor="expense-source-select"
                className="block text-xs font-bold text-[#141C17] tracking-wider uppercase"
              >
                PAYMENT METHOD
              </label>
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus-within:border-[#1B6E4A] focus-within:ring-2 focus-within:ring-[#1B6E4A]/15">
                <CreditCard className="w-4 h-4 text-[#8A958E] shrink-0" />
                <select
                  id="expense-source-select"
                  disabled={isLoading}
                  value={paymentMethod}
                  onChange={(e) => {
                    setPaymentMethod(e.target.value as PaymentMethod);
                    markDirty();
                  }}
                  className="w-full text-sm font-semibold text-[#141C17] bg-transparent focus:outline-none cursor-pointer"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Row 3: Item Spent On & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Specific Item Spent On */}
            <div className="space-y-1.5">
              <label
                htmlFor="expense-item-input"
                className="block text-xs font-bold text-[#141C17] tracking-wider uppercase"
              >
                ITEM OR PRODUCT SPENT ON <span className="text-[#C24141]">*</span>
              </label>
              <div
                className={`flex items-center gap-2.5 px-3.5 py-2.5 bg-white border shadow-2xs ${
                  errors.item ? 'border-[#C24141]' : 'border-[#D5DDD8]'
                } rounded-xl focus-within:border-[#1B6E4A] focus-within:ring-2 focus-within:ring-[#1B6E4A]/15 transition-all`}
              >
                <ShoppingBag className={`w-4.5 h-4.5 ${errors.item ? 'text-[#C24141]' : 'text-[#8A958E]'} shrink-0`} />
                <input
                  id="expense-item-input"
                  type="text"
                  maxLength={100}
                  disabled={isLoading}
                  value={item}
                  onChange={(e) => {
                    setItem(e.target.value);
                    markDirty();
                    if (errors.item) {
                      setErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.item;
                        return copy;
                      });
                    }
                  }}
                  placeholder="e.g. Burger, Chips, Coffee, Groceries"
                  className="w-full text-sm font-semibold text-[#141C17] placeholder:text-neutral-400 focus:outline-none bg-transparent"
                />
              </div>
              <p className="text-xs font-medium text-[#556159]">
                Specific item purchased (used for spending analysis and suggestions)
              </p>
              {errors.item && (
                <p className="text-xs text-[#C24141] font-bold">{errors.item}</p>
              )}
            </div>

            {/* Description & Notes */}
            <div className="space-y-1.5">
              <label
                htmlFor="expense-description-input"
                className="block text-xs font-bold text-[#141C17] tracking-wider uppercase"
              >
                DESCRIPTION OR NOTES
              </label>
              <input
                id="expense-description-input"
                type="text"
                maxLength={100}
                disabled={isLoading}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  markDirty();
                  if (errors.title) {
                    setErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.title;
                      return copy;
                    });
                  }
                }}
                placeholder="e.g. Dinner with college friends"
                className="w-full h-11 px-3.5 text-sm font-semibold text-[#141C17] placeholder:text-neutral-400 bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15"
              />
              <p className="text-xs font-medium text-[#556159]">
                General notes or context about this expense
              </p>
              {errors.title && (
                <p className="text-xs text-[#C24141] font-bold">{errors.title}</p>
              )}
            </div>
          </div>

          {/* Split Section with UXpilot Card Styling */}
          <div className="bg-[#F8FAFC] border border-[#E2E8E4] rounded-2xl p-4 sm:p-5 space-y-4">
            {/* Split Toggle Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-label="Split this expense"
                  aria-checked={isSplit}
                  onClick={() => {
                    setIsSplit(!isSplit);
                    markDirty();
                  }}
                  className={`w-11 h-6 rounded-full relative transition-colors focus:outline-none cursor-pointer ${
                    isSplit ? 'bg-[#1B6E4A]' : 'bg-[#CBD5E1] dark:bg-[#32453B]'
                  }`}
                >
                  <span
                    className={`block w-4.5 h-4.5 bg-white dark:bg-[#FFFFFF] rounded-full shadow-sm transform transition-transform absolute top-0.75 ${
                      isSplit ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </button>
                <div>
                  <p className="font-bold text-sm text-[#141C17]">
                    Split this expense with others
                  </p>
                  <p className="text-xs font-medium text-[#556159]">
                    Divide balance and allocate ledger debt receivables automatically
                  </p>
                </div>
              </div>

              {isSplit && (
                <span className="hidden sm:inline-block text-xs font-bold text-[#1B6E4A] bg-[#EAF7EE] border border-[#CDEED6] px-3 py-1 rounded-lg uppercase tracking-wide">
                  Shared Ledger Active
                </span>
              )}
            </div>

            {/* Split Details Body */}
            {isSplit && (
              <div className="space-y-4 pt-3 border-t border-[#E2E8E4]">
                {/* Payer Selection */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-bold text-[#141C17] uppercase tracking-wider">
                    Who paid up front?
                  </span>
                  <div className="grid grid-cols-2 p-1 bg-[#EFF3F1] border border-[#E2E8E4] rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setPayerType('YOU');
                        markDirty();
                      }}
                      className={`py-2 px-2 text-xs font-bold rounded-lg transition-colors cursor-pointer text-center truncate ${
                        payerType === 'YOU'
                          ? 'bg-[#18231E] text-white shadow-xs'
                          : 'text-[#556159] hover:text-[#141C17]'
                      }`}
                    >
                      You paid full amount
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPayerType('OTHER');
                        markDirty();
                      }}
                      className={`py-2 px-2 text-xs font-bold rounded-lg transition-colors cursor-pointer text-center truncate ${
                        payerType === 'OTHER'
                          ? 'bg-[#18231E] text-white shadow-xs'
                          : 'text-[#556159] hover:text-[#141C17]'
                      }`}
                    >
                      Someone else paid
                    </button>
                  </div>

                  {payerType === 'OTHER' && (
                    <div className="flex items-center gap-2.5 p-3 bg-white border border-[#E2E8E4] rounded-xl text-sm mt-2">
                      <span className="font-bold text-[#141C17]">Select Payer:</span>
                      {participants.filter((p) => !p.isCurrentUser).length > 0 ? (
                        <select
                          value={otherPayerId}
                          onChange={(e) => {
                            setOtherPayerId(e.target.value);
                            markDirty();
                          }}
                          className="flex-1 p-1.5 font-bold text-[#141C17] bg-white border border-[#D5DDD8] rounded-lg focus:outline-none cursor-pointer"
                        >
                          {participants
                            .filter((p) => !p.isCurrentUser)
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-[#C24141]">
                          Add at least one person below to select them as payer.
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Allocation Rule Selection */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#141C17] tracking-wider uppercase">
                    ALLOCATION RULE
                  </label>
                  <div className="grid grid-cols-3 p-1 bg-[#EFF3F1] border border-[#E2E8E4] rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setAllocationRule('EQUAL');
                        markDirty();
                      }}
                      className={`py-2 px-1 text-xs font-bold rounded-lg transition-colors cursor-pointer text-center truncate ${
                        allocationRule === 'EQUAL'
                          ? 'bg-[#18231E] text-white shadow-xs'
                          : 'text-[#556159] hover:text-[#141C17]'
                      }`}
                    >
                      Equal Split
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAllocationRule('CUSTOM');
                        markDirty();
                      }}
                      className={`py-2 px-1 text-xs font-bold rounded-lg transition-colors cursor-pointer text-center truncate ${
                        allocationRule === 'CUSTOM'
                          ? 'bg-[#18231E] text-white shadow-xs'
                          : 'text-[#556159] hover:text-[#141C17]'
                      }`}
                    >
                      Custom Split
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAllocationRule('PERCENTAGE');
                        markDirty();
                      }}
                      className={`py-2 px-1 text-xs font-bold rounded-lg transition-colors cursor-pointer text-center truncate ${
                        allocationRule === 'PERCENTAGE'
                          ? 'bg-[#18231E] text-white shadow-xs'
                          : 'text-[#556159] hover:text-[#141C17]'
                      }`}
                    >
                      Percentages
                    </button>
                  </div>
                </div>

                {/* Participant Table */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between py-1 border-b border-[#E2E8E4] text-xs font-bold text-[#141C17] tracking-wider uppercase">
                    <span>PARTICIPANTS</span>
                    <span>INDIVIDUAL SHARE</span>
                  </div>

                  <div className="space-y-2">
                    {participants.map((p) => {
                      const shareObj = calculatedShares.find((cs) => cs.id === p.id);
                      const shareRupees = shareObj ? shareObj.shareRupees : 0;

                      return (
                        <div
                          key={p.id}
                          className={`flex items-center justify-between p-3 rounded-xl border transition-colors gap-2.5 ${
                            p.selected
                              ? 'bg-white border-[#E2E8E4] shadow-xs'
                              : 'bg-white/40 border-[#E2E8E4]/60 opacity-60'
                          }`}
                        >
                          {/* Left: Checkbox + Avatar + Name */}
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <input
                              type="checkbox"
                              aria-label={`Include ${p.name} in this split`}
                              checked={p.selected}
                              onChange={() => handleToggleParticipant(p.id)}
                              className="w-4 h-4 text-[#1B6E4A] accent-[#1B6E4A] rounded cursor-pointer shrink-0"
                            />
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                                p.isCurrentUser
                                  ? 'bg-[#1B6E4A] text-white'
                                  : 'bg-[#556159] text-white'
                              }`}
                            >
                              {getInitials(p.name)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs sm:text-sm font-bold text-[#141C17] truncate">
                                {p.name}
                              </p>
                              <p className="text-xs font-medium text-[#556159] truncate">
                                {p.isCurrentUser
                                  ? 'Settles from primary account'
                                  : payerType === 'YOU'
                                  ? 'Owed to you'
                                  : p.id === otherPayerId
                                  ? 'Paid upfront'
                                  : 'Shared participant'}
                              </p>
                              {!p.isCurrentUser && (() => {
                                const finalInfo = participantFinalForms.find((f) => f.id === p.id);
                                if (!finalInfo || !finalInfo.hasPreviousDebt) return null;
                                return (
                                  <p className="text-xs text-[#556159] truncate">
                                    Current:{' '}
                                    {finalInfo.previousNet > 0
                                      ? `owes ${formatRupees(finalInfo.previousNet)}`
                                      : `you owe ${formatRupees(Math.abs(finalInfo.previousNet))}`}
                                  </p>
                                );
                              })()}
                            </div>
                          </div>

                          {/* Right: Share Controls */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {allocationRule === 'EQUAL' && (
                              <div className="text-right">
                                <span className="text-sm font-extrabold font-mono text-[#141C17]">
                                  {formatRupees(p.selected ? shareRupees : 0)}
                                </span>
                              </div>
                            )}

                            {allocationRule === 'CUSTOM' && (
                              <div className="flex items-center gap-1">
                                <span className="text-xs font-mono font-bold text-[#8A958E]">₹</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  disabled={!p.selected}
                                  value={p.customRupees}
                                  onChange={(e) => handleCustomRupeesChange(p.id, e.target.value)}
                                  placeholder={p.selected ? '0.00' : '-'}
                                  className="w-20 sm:w-24 px-2 py-1 text-xs sm:text-sm font-mono font-bold text-right text-[#141C17] bg-white border border-[#D5DDD8] rounded-lg focus:outline-none focus:border-[#1B6E4A]"
                                />
                              </div>
                            )}

                            {allocationRule === 'PERCENTAGE' && (
                              <div className="flex items-center gap-1.5">
                                <div className="flex items-center gap-0.5">
                                  <input
                                    type="number"
                                    step="0.1"
                                    disabled={!p.selected}
                                    value={p.percentage}
                                    onChange={(e) => handlePercentageChange(p.id, e.target.value)}
                                    placeholder="0"
                                    className="w-14 px-1.5 py-1 text-xs font-mono font-bold text-right text-[#141C17] bg-white border border-[#D5DDD8] rounded-lg focus:outline-none focus:border-[#1B6E4A]"
                                  />
                                  <span className="text-xs text-[#556159] font-bold">%</span>
                                </div>
                                <span className="text-xs sm:text-sm font-mono font-bold text-[#141C17] min-w-[55px] text-right">
                                  {formatRupees(shareRupees)}
                                </span>
                              </div>
                            )}

                            {/* Remove participant button for added persons */}
                            {!p.isCurrentUser && (
                              <button
                                type="button"
                                onClick={() => handleRemovePerson(p.id)}
                                className="text-neutral-400 hover:text-[#C24141] p-1 rounded-lg transition-colors cursor-pointer"
                                title="Remove participant"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add Person Inline Control */}
                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    {isAddingPerson ? (
                      <div className="space-y-2.5 w-full p-3 bg-white border border-[#E2E8E4] rounded-xl shadow-xs">
                        {/* Saved people from Peoples section show up ONLY after clicking + Add Person */}
                        {savedPeople.filter(
                          (sp) =>
                            !participants.some(
                              (p) => p.name.toLowerCase().trim() === sp.name.toLowerCase().trim()
                            )
                        ).length > 0 && (
                          <div className="space-y-1.5 pb-2 border-b border-[#EFF3F1]">
                            <p className="text-xs font-bold uppercase tracking-wider text-[#556159]">
                              Saved People (click to add):
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {savedPeople
                                .filter(
                                  (sp) =>
                                    !participants.some(
                                      (p) => p.name.toLowerCase().trim() === sp.name.toLowerCase().trim()
                                    )
                                )
                                .map((person) => (
                                  <button
                                    key={person.id}
                                    type="button"
                                    onClick={() => handleAddPerson(person.name)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-[#EAF7EE] hover:bg-[#D5EADB] text-[#1B6E4A] border border-[#CDEED6] transition-colors cursor-pointer"
                                  >
                                    <UserPlus className="w-3.5 h-3.5" />
                                    <span>{person.name}</span>
                                  </button>
                                ))}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full">
                          <input
                            type="text"
                            autoFocus
                            maxLength={50}
                            value={newPersonName}
                            onChange={(e) => setNewPersonName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddPerson();
                              } else if (e.key === 'Escape') {
                                e.stopPropagation();
                                setIsAddingPerson(false);
                                setNewPersonName('');
                              }
                            }}
                            placeholder="Or enter a new person name..."
                            className="flex-1 px-3 py-2 text-sm font-semibold text-[#141C17] border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] bg-white"
                          />
                          <div className="flex items-center gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => handleAddPerson()}
                              className="px-4 py-2 text-xs font-bold text-white bg-[#1B6E4A] rounded-xl hover:bg-[#145639] cursor-pointer"
                            >
                              Add
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsAddingPerson(false);
                                setNewPersonName('');
                              }}
                              className="px-3 py-2 text-xs font-semibold text-[#556159] hover:text-[#141C17] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsAddingPerson(true)}
                        className="tap-target inline-flex items-center gap-1.5 text-xs font-bold text-[#1B6E4A] hover:underline cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>+ Add Person to Split</span>
                      </button>
                    )}

                    {/* Balance Indicator for Custom / Percentage */}
                    {allocationRule === 'CUSTOM' && totalPaise > 0 && (
                      <span
                        className={`text-xs font-mono font-bold ${
                          allocationDifferencePaise === 0
                            ? 'text-[#1B6E4A]'
                            : 'text-[#C24141]'
                        }`}
                      >
                        {allocationDifferencePaise === 0
                          ? 'Total matches exact amount'
                          : allocationDifferencePaise > 0
                          ? `Remaining: ${formatRupees(allocationDifferencePaise / 100)}`
                          : `Excess: ${formatRupees(Math.abs(allocationDifferencePaise) / 100)}`}
                      </span>
                    )}

                    {allocationRule === 'PERCENTAGE' && (
                      <span
                        className={`text-xs font-mono font-bold ${
                          Math.abs(totalPercentage - 100) < 0.01
                            ? 'text-[#1B6E4A]'
                            : 'text-[#C24141]'
                        }`}
                      >
                        Total: {totalPercentage.toFixed(1)}% / 100%
                      </span>
                    )}
                  </div>

                  {/* Live Final Ledger Standing Preview for all participants */}
                  {participantFinalForms.length > 0 && totalPaise > 0 && (
                    <div className="p-3.5 bg-white border border-[#E2E8E4] rounded-xl space-y-2 shadow-xs">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#141C17]">
                        <ShieldCheck className="w-4 h-4 text-[#1B6E4A]" />
                        <span>Final Ledger Standing Preview</span>
                      </div>
                      <div className="space-y-1.5 pt-1 border-t border-[#EFF3F1]">
                        {participantFinalForms.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between text-xs py-1 border-b border-[#EFF3F1] last:border-0 gap-1"
                          >
                            <span className="font-semibold text-[#141C17]">{item.name}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-[#556159] font-mono text-xs">
                                {item.hasPreviousDebt
                                  ? item.previousNet > 0
                                  : 'Previous: ₹0.00'}
                              </span>
                              <span className="text-[#8A958E]">→</span>
                              <span
                                className={`font-mono font-bold text-xs ${
                                  item.isSettled
                                    ? 'text-[#1B6E4A]'
                                    : item.projectedNet > 0
                                    ? 'text-[#1B6E4A]'
                                    : 'text-[#C24141]'
                                }`}
                              >
                                {item.isSettled
                                  ? 'All settled up (₹0.00)'
                                  : item.projectedNet > 0
                                  ? `Owes you ${formatRupees(item.projectedNet)}`
                                  : `You owe ${formatRupees(Math.abs(item.projectedNet))}`}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {errors.split && (
                    <p className="text-xs text-[#C24141] font-bold pt-1">
                      {errors.split}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-3 sm:px-6 sm:py-3.5 bg-[#F8FAFC] border-t border-[#E2E8E4] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAttemptClose}
            disabled={isLoading}
            className="text-xs sm:text-sm font-bold text-[#556159] hover:text-[#141C17] px-3 py-2 rounded-xl hover:bg-[#EFF3F1] transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            {!expenseToEdit && (
              <button
                type="button"
                onClick={() => handleSubmit(true)}
                disabled={isLoading}
                className="px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-bold text-[#141C17] bg-white border border-[#E2E8E4] hover:bg-[#F8FAFC] rounded-xl transition-colors cursor-pointer disabled:opacity-50 text-center shadow-xs"
              >
                <span className="sm:hidden">Save & New</span>
                <span className="hidden sm:inline">Save and Add Another</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={isLoading}
              className="px-4 sm:px-6 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#1B6E4A] hover:bg-[#145639] rounded-xl transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 text-center"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>{expenseToEdit ? 'Save Changes' : 'Save Expense'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Discard Confirmation Dialog */}
      {showDiscardConfirm && (
        <div
          role="alertdialog"
          aria-labelledby="discard-title"
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs"
        >
          <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-2xl p-6 max-w-sm w-full space-y-4">
            <h3 id="discard-title" className="text-lg font-bold text-[#141C17]">
              Discard unsaved changes?
            </h3>
            <p className="text-sm font-medium text-[#556159]">
              You have unsaved changes in this expense form. Discarding will lose these changes.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className="px-3.5 py-2 text-xs font-bold text-[#556159] hover:text-[#141C17] hover:bg-[#EFF3F1] rounded-xl transition-colors cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={handleConfirmDiscard}
                className="px-4 py-2 text-xs font-bold text-white bg-[#C24141] hover:bg-[#A33030] rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                Discard Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

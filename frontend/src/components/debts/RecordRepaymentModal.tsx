import React, { useState, useEffect, useMemo } from 'react';
import { formatRupees } from '../../utils/money';
import { useEscapeKey } from '../../utils/useEscapeKey';
import {
  X,
  Check,
  AlertCircle,
  Loader2,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';
import { expenseService, DebtItem } from '../../services/expenseService';
import { toLocalDateInput } from '../../utils/dateTime';

export interface RecordRepaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  debt: DebtItem | null;
  onRepaymentSuccess: (message: string) => void;
}

export const RecordRepaymentModal: React.FC<RecordRepaymentModalProps> = ({
  isOpen,
  onClose,
  debt,
  onRepaymentSuccess,
}) => {
  const [settlementType, setSettlementType] = useState<'FULL' | 'CUSTOM'>('FULL');
  const [repayAmount, setRepayAmount] = useState<string>('');
  const [paymentChannel, setPaymentChannel] = useState<string>('UPI Transfer');
  const [repayMemo, setRepayMemo] = useState<string>('');
  const [repayDate, setRepayDate] = useState<string>(() => toLocalDateInput());
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize form whenever modal opens with a debt
  useEffect(() => {
    if (isOpen && debt) {
      setSettlementType('FULL');
      setRepayAmount(debt.amountInRupees.toFixed(2));
      setPaymentChannel('UPI Transfer');
      const counterparty = debt.isReceivable ? debt.debtorName : debt.creditorName;
      setRepayMemo(
        debt.isReceivable
          ? `Settled full payment from ${counterparty}`
          : `Settled full payment to ${counterparty}`
      );
      setRepayDate(toLocalDateInput());
      setError(null);
      setIsSubmitting(false);
    }
  }, [isOpen, debt]);

  // Compute live final form
  const calculation = useMemo(() => {
    if (!debt) return null;

    const previousBalance = debt.amountInRupees;
    const amountVal =
      settlementType === 'FULL'
        ? previousBalance
        : parseFloat(repayAmount);

    const validAmount = isNaN(amountVal) || amountVal < 0 ? 0 : amountVal;
    const counterparty = debt.isReceivable ? debt.debtorName : debt.creditorName;

    const currentNet = debt.isReceivable ? previousBalance : -previousBalance;
    const finalNet = debt.isReceivable
      ? currentNet - validAmount
      : currentNet + validAmount;

    let finalStatus: 'SETTLED' | 'OWED_TO_USER' | 'USER_OWES' = 'SETTLED';
    let finalTitle = '';
    let finalDescription = '';

    if (Math.abs(finalNet) < 0.005) {
      finalStatus = 'SETTLED';
      finalTitle = 'All Settled Up (₹0.00)';
      finalDescription = 'Neither party owes anything. Account is completely clear.';
    } else if (finalNet > 0) {
      finalStatus = 'OWED_TO_USER';
      finalTitle = `${counterparty} will owe you ${formatRupees(finalNet)}`;
      finalDescription =
        debt.isReceivable && validAmount < previousBalance
          ? `Partial payment recorded. ${formatRupees(finalNet)} remains due.`
          : `Overpayment recorded. Direction reverses to receivable.`;
    } else {
      finalStatus = 'USER_OWES';
      const absNet = Math.abs(finalNet);
      finalTitle = `You will owe ${counterparty} ${formatRupees(absNet)}`;
      finalDescription =
        !debt.isReceivable && validAmount < previousBalance
          ? `Partial payment recorded. ${formatRupees(absNet)} remaining liability.`
          : `Overpayment recorded. Direction reverses to payable liability.`;
    }

    return {
      previousBalance,
      validAmount,
      finalNet,
      finalStatus,
      finalTitle,
      finalDescription,
      counterparty,
    };
  }, [debt, settlementType, repayAmount]);

  useEscapeKey(isOpen, onClose);

  if (!isOpen || !debt || !calculation) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const amountToRepay =
      settlementType === 'FULL'
        ? debt.amountInRupees
        : parseFloat(repayAmount);

    if (isNaN(amountToRepay) || amountToRepay <= 0) {
      setError('Please enter a valid payment amount greater than zero.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await expenseService.repayDebt(debt.id, {
        amount: amountToRepay,
        channel: paymentChannel,
        memo: repayMemo.trim() || undefined,
        date: repayDate,
      });

      if (res.data) {
        onRepaymentSuccess(res.data.message);
        onClose();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not record repayment.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-lg bg-white border border-[#E2E8E4] rounded-2xl shadow-xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150 text-[#141C17]">
        {/* Header */}
        <div className="p-4 sm:px-5 sm:py-4 border-b border-[#EDF1EF] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <h3 className="text-base sm:text-lg font-bold text-[#141C17]">
              {debt.isReceivable ? 'Record Received Payment' : 'Record Outgoing Settlement'}
            </h3>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-lg uppercase tracking-wider ${
                debt.isReceivable
                  ? 'bg-[#EAF7EE] text-[#1B6E4A] border border-[#CDEED6]'
                  : 'bg-[#FEF2F2] text-[#C24141] border border-[#FECACA]'
              }`}
            >
              {debt.isReceivable ? 'Receivable' : 'Payable'}
            </span>
          </div>
          <button aria-label="Close"
            type="button"
            onClick={onClose}
            className="p-1 text-[#7A867E] hover:text-[#141C17] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
          {error && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#C24141] flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Current Ledger Balance Card */}
          <div className="p-4 bg-[#F8FAFC] border border-[#E2E8E4] rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                  debt.isReceivable
                    ? 'bg-[#EAF7EE] text-[#1B6E4A] border-[#CDEED6]'
                    : 'bg-[#FEF2F2] text-[#C24141] border-[#FECACA]'
                }`}
              >
                {debt.isReceivable ? (
                  <ArrowDownLeft className="w-5 h-5" />
                ) : (
                  <ArrowUpRight className="w-5 h-5" />
                )}
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#7A867E] block">
                  Counterparty
                </span>
                <p className="text-sm font-bold text-[#141C17]">{calculation.counterparty}</p>
                <p className="text-xs text-[#556159]">
                  {debt.isReceivable ? 'Owes you money' : 'You owe this person'}
                </p>
              </div>
            </div>

            <div className="text-right">
              <span className="text-xs font-bold uppercase tracking-wider text-[#7A867E] block">
                Current Due
              </span>
              <p
                className={`text-lg font-mono font-extrabold ${
                  debt.isReceivable ? 'text-[#1B6E4A]' : 'text-[#C24141]'
                }`}
              >
                {formatRupees(calculation.previousBalance)}
              </p>
            </div>
          </div>

          {/* Settlement Method Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#7A867E]">
              Settlement Method
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2 p-1 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setSettlementType('FULL');
                  setRepayAmount(debt.amountInRupees.toFixed(2));
                  setRepayMemo(
                    debt.isReceivable
                      ? `Settled full payment from ${calculation.counterparty}`
                      : `Settled full payment to ${calculation.counterparty}`
                  );
                }}
                className={`py-2 px-2 text-xs font-bold rounded-lg transition-colors cursor-pointer text-center ${
                  settlementType === 'FULL'
                    ? 'bg-[#18231E] text-white shadow-xs'
                    : 'text-[#7A867E] hover:text-[#141C17]'
                }`}
              >
                Full Settlement ({formatRupees(debt.amountInRupees)})
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettlementType('CUSTOM');
                  setRepayAmount('');
                  setRepayMemo(`Partial settlement with ${calculation.counterparty}`);
                }}
                className={`py-2 px-2 text-xs font-bold rounded-lg transition-colors cursor-pointer text-center ${
                  settlementType === 'CUSTOM'
                    ? 'bg-[#18231E] text-white shadow-xs'
                    : 'text-[#7A867E] hover:text-[#141C17]'
                }`}
              >
                Partial / Custom Amount
              </button>
            </div>
          </div>

          {/* Custom Amount Input */}
          {settlementType === 'CUSTOM' && (
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#141C17]">
                Payment Amount (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={repayAmount}
                onChange={(e) => setRepayAmount(e.target.value)}
                placeholder="Enter partial repayment amount..."
                className="w-full px-3.5 py-2 text-sm font-semibold bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15"
              />
            </div>
          )}

          {/* Payment Instrument / Channel & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#141C17]">
                Payment Channel
              </label>
              <select
                value={paymentChannel}
                onChange={(e) => setPaymentChannel(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] cursor-pointer"
              >
                <option value="UPI Transfer">UPI Transfer (GPay / PhonePe / Paytm)</option>
                <option value="Bank IMPS/NEFT">Bank IMPS / NEFT Transfer</option>
                <option value="Cash">Cash in Hand</option>
                <option value="Other">Other Adjustment</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#141C17]">
                Settlement Date
              </label>
              <input
                type="date"
                value={repayDate}
                onChange={(e) => setRepayDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A]"
              />
            </div>
          </div>

          {/* Note / Memo */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-[#141C17]">
              Ledger Memo / Note
            </label>
            <input
              type="text"
              value={repayMemo}
              onChange={(e) => setRepayMemo(e.target.value)}
              placeholder="e.g. Cleared restaurant bill share"
              className="w-full px-3 py-2 text-xs font-semibold bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15"
            />
          </div>

          {/* Live Outcome Forecast */}
          <div
            className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
              calculation.finalStatus === 'SETTLED'
                ? 'bg-[#EAF7EE] border-[#CDEED6] text-[#1B6E4A]'
                : calculation.finalStatus === 'OWED_TO_USER'
                ? 'bg-[#EAF7EE] border-[#CDEED6] text-[#1B6E4A]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#C24141]'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Projected Balance After Settlement:</span>
            </div>
            <p className="font-semibold text-[13px]">{calculation.finalTitle}</p>
            <p className="text-xs opacity-90">{calculation.finalDescription}</p>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#556159] hover:text-[#141C17] hover:bg-[#F8FAFC] rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-xs font-bold text-white bg-[#1B6E4A] hover:bg-[#145639] rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Recording...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Confirm Settlement</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

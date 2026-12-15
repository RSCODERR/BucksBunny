import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Filter,
  Loader2,
  AlertCircle,
  Plus,
  Smartphone,
  CreditCard,
  History,
  Building2,
  Banknote,
  Download,
  Trash2,
} from 'lucide-react';
import {
  expenseService,
  DebtItem,
  RepaymentItem,
} from '../services/expenseService';
import { RecordRepaymentModal } from '../components/debts/RecordRepaymentModal';

interface DebtsAndDuesProps {
  onOpenAddExpense: () => void;
  refreshTrigger?: number;
}

export const DebtsAndDues: React.FC<DebtsAndDuesProps> = ({
  onOpenAddExpense,
  refreshTrigger,
}) => {
  const [debts, setDebts] = useState<DebtItem[]>([]);
  const [repayments, setRepayments] = useState<RepaymentItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Selected debt for repayment modal
  const [activeModalDebt, setActiveModalDebt] = useState<DebtItem | null>(null);

  // Filter & Notification states
  const [filterQuery, setFilterQuery] = useState<string>('');
  const [showFilterBar, setShowFilterBar] = useState<boolean>(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Fetch data
  const fetchData = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [overviewRes, repaymentsRes] = await Promise.all([
        expenseService.getOverview(),
        expenseService.getRepayments(),
      ]);

      if (overviewRes.data?.debts) {
        setDebts(overviewRes.data.debts);
      }
      if (repaymentsRes.data?.repayments) {
        setRepayments(repaymentsRes.data.repayments);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not load debts & dues ledger.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [refreshTrigger]);

  // Open modal
  const handleOpenRepaymentModal = (debt: DebtItem) => {
    setActiveModalDebt(debt);
  };

  // Close modal
  const handleCloseModal = () => {
    setActiveModalDebt(null);
  };

  const [deletingRepaymentId, setDeletingRepaymentId] = useState<string | null>(null);

  const handleDeleteRepayment = async (repaymentId: string, counterpartyName: string) => {
    if (!window.confirm(`Delete this repayment record for ${counterpartyName}?`)) {
      return;
    }

    try {
      setDeletingRepaymentId(repaymentId);
      await expenseService.deleteRepayment(repaymentId);
      setRepayments((prev) => prev.filter((r) => r.id !== repaymentId));
      setSuccessToast(`Deleted repayment record for ${counterpartyName}.`);
      setTimeout(() => setSuccessToast(null), 4000);
      fetchData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete repayment record.';
      setError(msg);
    } finally {
      setDeletingRepaymentId(null);
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    if (repayments.length === 0) return;
    const headers = ['Date', 'Counterparty', 'Direction', 'Channel', 'Amount (INR)', 'Previous Balance (INR)', 'New Balance (INR)', 'Memo'];
    const rows = repayments.map((r) => [
      r.date.split('T')[0],
      `"${r.counterpartyName}"`,
      r.isReceivable ? 'Received by You' : 'Paid by You',
      `"${r.channel}"`,
      r.amountInRupees.toFixed(2),
      r.previousBalanceInRupees.toFixed(2),
      r.newBalanceInRupees.toFixed(2),
      `"${r.memo.replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `BucksBunny_Repayment_Audit_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Grouped debts
  const owedToMe = useMemo(() => debts.filter((d) => d.isReceivable), [debts]);
  const iOwe = useMemo(() => debts.filter((d) => !d.isReceivable), [debts]);

  const totalOwedToMe = useMemo(
    () => owedToMe.reduce((sum, d) => sum + d.amountInRupees, 0),
    [owedToMe]
  );
  const totalIOwe = useMemo(
    () => iOwe.reduce((sum, d) => sum + d.amountInRupees, 0),
    [iOwe]
  );

  // Filtered repayments
  const filteredRepayments = useMemo(() => {
    if (!filterQuery.trim()) return repayments;
    const q = filterQuery.toLowerCase().trim();
    return repayments.filter(
      (r) =>
        r.counterpartyName.toLowerCase().includes(q) ||
        r.channel.toLowerCase().includes(q) ||
        r.memo.toLowerCase().includes(q)
    );
  }, [repayments, filterQuery]);

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const getChannelIcon = (channel: string) => {
    const lower = channel.toLowerCase();
    if (lower.includes('upi') || lower.includes('google') || lower.includes('phonepe') || lower.includes('paytm')) {
      return <Smartphone className="w-3.5 h-3.5 text-[#1B6E4A]" />;
    }
    if (lower.includes('bank') || lower.includes('transfer')) {
      return <Building2 className="w-3.5 h-3.5 text-[#1E6EA7]" />;
    }
    if (lower.includes('cash')) {
      return <Banknote className="w-3.5 h-3.5 text-[#B87A00]" />;
    }
    return <CreditCard className="w-3.5 h-3.5 text-[#556159]" />;
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6 text-[#141C17]">
      {/* Page Title & Add Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E2E8E4]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141C17] tracking-tight">
            Debts & Dues
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[#7A867E] mt-0.5">
            Settlement ledgers, repayments, and mutual balance tracking.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddExpense}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer shadow-xs self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Add expense</span>
        </button>
      </div>

      {/* Toast Notification */}
      {successToast && (
        <div className="p-3.5 bg-[#EAF7EE] border border-[#CDEED6] rounded-xl text-xs font-semibold text-[#1B6E4A] flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-[#1B6E4A] shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#C24141] flex items-center gap-2 shadow-2xs">
          <AlertCircle className="w-4 h-4 text-[#C24141] shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Top Summary Cards (UXpilot aesthetic) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card 1: Owed to Me */}
        <div className="p-5 bg-white border border-[#E2E8E4] rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[#CBD5D0] transition-colors">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center text-[#1B6E4A] shrink-0 shadow-2xs">
              <ArrowDownLeft className="w-5 h-5 rotate-180" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#141C17]">Owed to You</h3>
              <p className="text-xs text-[#7A867E] mt-0.5 leading-relaxed">
                Outstanding money friends need to return
              </p>
            </div>
          </div>
          <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center pt-2 sm:pt-0 border-t sm:border-t-0 border-[#EDF1EF] shrink-0">
            <span className="text-2xl sm:text-[28px] font-mono font-extrabold text-[#1B6E4A]">
              +₹{totalOwedToMe.toFixed(2)}
            </span>
            <div className="sm:mt-1">
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-[#F8FAFC] text-[#556159] border border-[#E2E8E4] px-2.5 py-0.5 rounded-lg whitespace-nowrap">
                {owedToMe.length} {owedToMe.length === 1 ? 'BALANCE' : 'BALANCES'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: I Owe */}
        <div className="p-5 bg-white border border-[#E2E8E4] rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[#CBD5D0] transition-colors">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center text-[#C24141] shrink-0 shadow-2xs">
              <ArrowUpRight className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#141C17]">You Owe</h3>
              <p className="text-xs text-[#7A867E] mt-0.5 leading-relaxed">
                Pending liabilities you need to settle
              </p>
            </div>
          </div>
          <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center pt-2 sm:pt-0 border-t sm:border-t-0 border-[#EDF1EF] shrink-0">
            <span className="text-2xl sm:text-[28px] font-mono font-extrabold text-[#C24141]">
              -₹{totalIOwe.toFixed(2)}
            </span>
            <div className="sm:mt-1">
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-[#F8FAFC] text-[#556159] border border-[#E2E8E4] px-2.5 py-0.5 rounded-lg whitespace-nowrap">
                {iOwe.length} {iOwe.length === 1 ? 'BALANCE' : 'BALANCES'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (7 cols): Owed to Me */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between px-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#7A867E]">
              RECEIVABLES (OWED TO ME)
            </h4>
            <span className="text-xs font-medium text-[#7A867E]">
              {owedToMe.length} active ledger items
            </span>
          </div>

          {isLoading ? (
            <div className="p-8 text-center flex flex-col items-center justify-center space-y-2 bg-white border border-[#E2E8E4] rounded-2xl">
              <Loader2 className="w-5 h-5 animate-spin text-[#1B6E4A]" />
              <p className="text-xs text-[#7A867E]">Loading ledger balances...</p>
            </div>
          ) : owedToMe.length === 0 ? (
            <div className="p-8 bg-white border border-[#E2E8E4] rounded-2xl text-center space-y-2 shadow-xs">
              <CheckCircle2 className="w-8 h-8 text-[#1B6E4A] mx-auto" />
              <h5 className="text-sm font-bold text-[#141C17]">No one owes you money</h5>
              <p className="text-xs text-[#7A867E]">
                All friend shares and split expenses are settled up.
              </p>
            </div>
          ) : (
            owedToMe.map((debt, idx) => {
              const initialAmt = debt.initialAmountInRupees || debt.amountInRupees;
              const paidAmt = debt.totalPaidInRupees || 0;
              const isPartiallyRepaid = paidAmt > 0;
              const percentageRepaid =
                initialAmt > 0 ? Math.min(100, Math.round((paidAmt / initialAmt) * 100)) : 0;

              const pastelAvatars = [
                'bg-[#EBF5FB] text-[#1E6EA7]',
                'bg-[#EAF7EE] text-[#1B6E4A]',
                'bg-[#FFFBEB] text-[#B87A00]',
                'bg-[#F1F5F9] text-[#334155]',
              ];
              const avatarClass = pastelAvatars[idx % pastelAvatars.length];

              return (
                <div
                  key={debt.id}
                  className="p-5 bg-white border border-[#E2E8E4] rounded-2xl shadow-xs space-y-3.5 hover:border-[#CBD5D0] transition-colors"
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-full ${avatarClass} flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs`}>
                        {getInitials(debt.debtorName)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-[#141C17] truncate">
                            {debt.debtorName}
                          </h4>
                          {isPartiallyRepaid ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#EAF7EE] text-[#1B6E4A] border border-[#CDEED6]">
                              Partially Repaid
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#FFFBEB] text-[#B87A00] border border-[#FCE6BE]">
                              Unsettled
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#7A867E] mt-0.5 truncate">
                          Origin: {debt.notes || 'Shared split expense'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#7A867E] block whitespace-nowrap">
                        REMAINING DUE
                      </span>
                      <span className="text-base sm:text-lg font-mono font-extrabold text-[#1B6E4A] whitespace-nowrap">
                        +₹{debt.amountInRupees.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Summary context */}
                  <p className="text-xs text-[#556159]">
                    {isPartiallyRepaid
                      ? `Original total ₹${initialAmt.toFixed(2)}. Received ₹${paidAmt.toFixed(2)} in partial settlements.`
                      : `Awaiting full settlement of ₹${debt.amountInRupees.toFixed(2)}.`}
                  </p>

                  {/* Progress Bar for Partial Repayment */}
                  {isPartiallyRepaid && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#7A867E]">
                        <span>Repaid: ₹{paidAmt.toFixed(2)} ({percentageRepaid}%)</span>
                        <span>Total Split: ₹{initialAmt.toFixed(2)}</span>
                      </div>
                      <div className="w-full h-2 bg-[#EFF3F1] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1B6E4A] rounded-full transition-all duration-300"
                          style={{ width: `${percentageRepaid}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Footer actions */}
                  <div className="pt-2 border-t border-[#EDF1EF] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1 text-[#7A867E]">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {debt.dueDate
                          ? `Due date was ${new Date(debt.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                          : debt.createdAt
                          ? `Logged ${new Date(debt.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                          : 'Active standing ledger'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFilterQuery(debt.debtorName)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#556159] bg-white border border-[#E2E8E4] hover:bg-[#F8FAFC] rounded-xl transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <History className="w-3 h-3 text-[#7A867E]" />
                        <span>History</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenRepaymentModal(debt)}
                        className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#18231E] hover:bg-[#283730] rounded-xl transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Record Repayment</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Column (5 cols): I Owe & Payables */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between px-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#7A867E]">
              PAYABLES (I OWE)
            </h4>
            <span className="text-xs font-medium text-[#7A867E]">
              {iOwe.length} liabilities
            </span>
          </div>

          {isLoading ? (
            <div className="p-8 text-center flex flex-col items-center justify-center space-y-2 bg-white border border-[#E2E8E4] rounded-2xl">
              <Loader2 className="w-5 h-5 animate-spin text-[#1B6E4A]" />
              <p className="text-xs text-[#7A867E]">Loading pending payables...</p>
            </div>
          ) : iOwe.length === 0 ? (
            <div className="p-8 bg-white border border-[#E2E8E4] rounded-2xl text-center space-y-2 shadow-xs">
              <CheckCircle2 className="w-8 h-8 text-[#1B6E4A] mx-auto" />
              <h5 className="text-sm font-bold text-[#141C17]">You owe nothing</h5>
              <p className="text-xs text-[#7A867E]">
                All shared bills you were liable for are settled.
              </p>
            </div>
          ) : (
            iOwe.map((debt, idx) => {
              const pastelAvatars = [
                'bg-[#FEF2F2] text-[#C24141]',
                'bg-[#F1F5F9] text-[#334155]',
                'bg-[#FFFBEB] text-[#B87A00]',
              ];
              const avatarClass = pastelAvatars[idx % pastelAvatars.length];

              return (
                <div
                  key={debt.id}
                  className="p-5 bg-white border border-[#E2E8E4] rounded-2xl shadow-xs space-y-3.5 hover:border-[#CBD5D0] transition-colors"
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-full ${avatarClass} flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs`}>
                        {getInitials(debt.creditorName)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-[#141C17] truncate">
                            {debt.creditorName}
                          </h4>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#FEF2F2] text-[#C24141] border border-[#FECACA]">
                            Unsettled
                          </span>
                        </div>
                        <p className="text-xs text-[#7A867E] mt-0.5 truncate">
                          Origin: {debt.notes || 'Shared invoice split'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#7A867E] block whitespace-nowrap">
                        YOU PAY
                      </span>
                      <span className="text-base sm:text-lg font-mono font-extrabold text-[#C24141] whitespace-nowrap">
                        -₹{debt.amountInRupees.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-2 border-t border-[#EDF1EF] flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setFilterQuery(debt.creditorName)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#556159] bg-white border border-[#E2E8E4] hover:bg-[#F8FAFC] rounded-xl transition-colors cursor-pointer"
                    >
                      History
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenRepaymentModal(debt)}
                      className="px-4 py-1.5 text-xs font-bold text-white bg-[#18231E] hover:bg-[#283730] rounded-xl transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Settle Up</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Repayment Audit Log Section */}
      <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-xs overflow-hidden space-y-0 hover:border-[#CBD5D0] transition-colors">
        {/* Audit Log Header */}
        <div className="p-4 sm:p-5 border-b border-[#EDF1EF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#141C17]">
              Repayment Audit Log
            </h3>
            <p className="text-xs text-[#7A867E] mt-0.5">
              Chronological ledger verification of adjustments and settlements
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilterBar(!showFilterBar)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer flex items-center gap-1.5 ${
                showFilterBar || filterQuery
                  ? 'bg-[#18231E] text-white border-[#18231E]'
                  : 'bg-[#F8FAFC] text-[#556159] border-[#E2E8E4] hover:bg-[#EFF3F1]'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter</span>
            </button>
            <button
              type="button"
              disabled={repayments.length === 0}
              onClick={handleExportCSV}
              className="px-3 py-1.5 text-xs font-semibold text-[#556159] bg-white border border-[#E2E8E4] hover:bg-[#F8FAFC] rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#7A867E]" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Filter bar */}
        {(showFilterBar || filterQuery) && (
          <div className="p-3 bg-[#F8FAFC] border-b border-[#EDF1EF] flex items-center justify-between gap-3">
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter audit log by person name, channel, or memo..."
              className="flex-1 max-w-md px-3 py-1.5 text-xs font-semibold text-[#141C17] bg-white border border-[#E2E8E4] rounded-xl focus:outline-none focus:border-[#1B6E4A]"
            />
            {filterQuery && (
              <button
                type="button"
                onClick={() => setFilterQuery('')}
                className="text-xs text-[#7A867E] hover:text-[#141C17] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Audit Log Table */}
        {filteredRepayments.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#7A867E] space-y-1">
            <p className="font-semibold text-[#141C17]">No repayment records found</p>
            <p>
              {filterQuery
                ? 'No log entries match your filter.'
                : 'Whenever you record a partial or full repayment, chronological audit verification will be recorded here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8E4] bg-[#F8FAFC] text-[11px] font-bold text-[#7A867E] uppercase tracking-wider">
                  <th className="py-3 px-4 whitespace-nowrap">Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Counterparty</th>
                  <th className="py-3 px-4 whitespace-nowrap">Channel</th>
                  <th className="py-3 px-4 whitespace-nowrap">Audit Impact</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                  <th className="py-3 px-4 whitespace-nowrap">Ledger Memo</th>
                  <th className="py-3 px-4 text-center whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1EF] text-xs font-medium">
                {filteredRepayments.map((r) => {
                  const dateStr = new Date(r.date).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });

                  return (
                    <tr key={r.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap text-[#7A867E] font-mono">
                        {dateStr}
                      </td>
                      <td className="py-3 px-4 font-bold text-[#141C17] whitespace-nowrap">
                        {r.counterpartyName}
                        {!r.isReceivable && (
                          <span className="text-[10px] text-[#7A867E] font-normal ml-1">
                            (Paid by You)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-[#F8FAFC] text-[#556159] border border-[#E2E8E4]">
                          {getChannelIcon(r.channel)}
                          <span>{r.channel}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-[#556159]">
                        Balance: ₹{r.previousBalanceInRupees.toFixed(2)} →{' '}
                        {r.newBalanceInRupees === 0 ? (
                          <span className="text-[#1B6E4A] font-bold">₹0.00 (Settled)</span>
                        ) : (
                          <span className="font-bold text-[#141C17]">
                            ₹{r.newBalanceInRupees.toFixed(2)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold whitespace-nowrap">
                        <span className={r.isReceivable ? 'text-[#1B6E4A]' : 'text-[#C24141]'}>
                          {r.isReceivable ? '+' : '-'} ₹{r.amountInRupees.toFixed(2)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#556159] max-w-xs truncate">
                        {r.memo || 'Settlement'}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          disabled={deletingRepaymentId === r.id}
                          onClick={() => handleDeleteRepayment(r.id, r.counterpartyName)}
                          title="Delete repayment entry"
                          className="p-1.5 text-[#8C9890] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {deletingRepaymentId === r.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#DC2626]" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Audit Guarantee Note */}
        <div className="p-3.5 border-t border-[#EDF1EF] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#7A867E]">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-[#1B6E4A]">ⓘ</span>
            <span>Recording a repayment updates ledger journals and dues balances without transmitting physical currency.</span>
          </div>
        </div>
      </div>

      {/* Final Form Record Repayment Modal */}
      <RecordRepaymentModal
        isOpen={Boolean(activeModalDebt)}
        debt={activeModalDebt}
        onClose={handleCloseModal}
        onRepaymentSuccess={(msg) => {
          setSuccessToast(msg);
          setTimeout(() => setSuccessToast(null), 5000);
          fetchData();
        }}
      />
    </div>
  );
};

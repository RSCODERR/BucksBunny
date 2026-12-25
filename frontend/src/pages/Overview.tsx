import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  RefreshCw,
  AlertCircle,
  ChevronRight,
  Search,
  Trash2,
  Coffee,
  ShoppingCart,
  Car,
  Wifi,
  Utensils,
  Receipt,
  ShoppingBag,
  Zap,
  ArrowLeftRight,
  Check,
  PieChart,
} from 'lucide-react';
import {
  expenseService,
  ExpenseOverviewData,
} from '../services/expenseService';
import { budgetService, BudgetData } from '../services/budgetService';
import { NeedsAttentionSection } from '../components/overview/NeedsAttentionSection';
import { SpendingInsightsSection } from '../components/overview/SpendingInsightsSection';
import { QuickAddSection } from '../components/overview/QuickAddSection';
import { useTheme, resolveChartColor } from '../utils/theme';

interface OverviewProps {
  onOpenAddExpense: () => void;
  onNavigateToTab?: (tab: 'overview' | 'transactions' | 'debts' | 'people' | 'budgets' | 'insights' | 'settings') => void;
  refreshTrigger?: number;
}

const emptyOverviewData: ExpenseOverviewData = {
  isSampleData: false,
  totalSpendingInPaise: 0,
  totalSpendingInRupees: 0,
  transactionCount: 0,
  personalShareInPaise: 0,
  personalShareInRupees: 0,
  moneyOwedToUserInPaise: 0,
  moneyOwedToUserInRupees: 0,
  peopleOwedToUserCount: 0,
  moneyUserOwesInPaise: 0,
  moneyUserOwesInRupees: 0,
  peopleUserOwesCount: 0,
  categoryBreakdown: [],
  debts: [],
  monthlyTrend: [],
  monthlyTable: [],
  recentTransactions: [],
};

export const Overview: React.FC<OverviewProps> = ({
  onOpenAddExpense,
  onNavigateToTab,
  refreshTrigger = 0,
}) => {
  const { isDark } = useTheme();
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [overviewData, setOverviewData] = useState<ExpenseOverviewData | null>(null);
  const [budgetSummary, setBudgetSummary] = useState<BudgetData | null>(null);
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [transactionFilter, setTransactionFilter] = useState<'all' | 'personal' | 'shared'>('all');
  const [localRefreshTrigger, setLocalRefreshTrigger] = useState<number>(0);

  const fetchOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const now = new Date();
      const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const [res, budgetRes] = await Promise.all([
        expenseService.getOverview(),
        budgetService.getBudget(currentMonthKey).catch(() => null),
      ]);
      if (res.data) {
        setOverviewData(res.data);
      }
      if (budgetRes?.data) {
        setBudgetSummary(budgetRes.data);
      } else {
        setBudgetSummary(null);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to load overview data.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview, refreshTrigger]);

  const handleDeleteExpense = async (txId: string, title: string) => {
    if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) {
      return;
    }

    try {
      setDeletingTxId(txId);
      setActionSuccessMsg(null);
      await expenseService.deleteExpense(txId);

      // Re-fetch overview to guarantee exact database recalculation
      await fetchOverview();

      setActionSuccessMsg(`Deleted "${title}".`);
      setTimeout(() => {
        setActionSuccessMsg(null);
      }, 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete transaction.';
      alert(msg);
    } finally {
      setDeletingTxId(null);
    }
  };

  const handleQuickExpenseTriggered = async (message: string) => {
    await fetchOverview();
    setLocalRefreshTrigger((prev) => prev + 1);
    setActionSuccessMsg(message);
    setTimeout(() => {
      setActionSuccessMsg((prev) => (prev === message ? null : prev));
    }, 4000);
  };

  const formatRupees = (amountInRupees: number) => {
    return '₹' + amountInRupees.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const getTransactionVisual = (category: string, title: string) => {
    const lowTitle = (title || '').toLowerCase();
    const lowCat = (category || '').toLowerCase();

    if (lowTitle.includes('coffee') || lowTitle.includes('tea') || lowTitle.includes('cafe')) {
      return { Icon: Coffee, bg: 'bg-[#FFFBEB]', text: 'text-[#C26700]', border: 'border-[#FCE6CE]' };
    }
    if (lowTitle.includes('instamart') || lowTitle.includes('grocery') || lowTitle.includes('blinkit') || lowCat.includes('groceries')) {
      return { Icon: ShoppingCart, bg: 'bg-[#EAF7EE]', text: 'text-[#1B6E4A]', border: 'border-[#CDEED6]' };
    }
    if (lowTitle.includes('uber') || lowTitle.includes('ola') || lowTitle.includes('fuel') || lowCat.includes('transport')) {
      return { Icon: Car, bg: 'bg-[#EAF4FB]', text: 'text-[#1E6EA7]', border: 'border-[#CFE6F7]' };
    }
    if (lowTitle.includes('wifi') || lowTitle.includes('broadband') || lowTitle.includes('airtel') || lowCat.includes('bills')) {
      return { Icon: Wifi, bg: 'bg-[#F1F5F9]', text: 'text-[#475569]', border: 'border-[#E2E8F0]' };
    }
    if (lowCat.includes('food') || lowTitle.includes('dinner') || lowTitle.includes('lunch') || lowTitle.includes('restaurant')) {
      return { Icon: Utensils, bg: 'bg-[#FFFBEB]', text: 'text-[#C26700]', border: 'border-[#FCE6CE]' };
    }
    if (lowCat.includes('shopping')) {
      return { Icon: ShoppingBag, bg: 'bg-[#FDF2F4]', text: 'text-[#C0392B]', border: 'border-[#F8D7DA]' };
    }
    if (lowCat.includes('utilities')) {
      return { Icon: Zap, bg: 'bg-[#F1F5F9]', text: 'text-[#475569]', border: 'border-[#E2E8F0]' };
    }
    return { Icon: Receipt, bg: 'bg-[#F8FAFC]', text: 'text-[#556159]', border: 'border-[#E2E8E4]' };
  };

  const data: ExpenseOverviewData = overviewData || emptyOverviewData;
  const hasExpensesOrDebts = data.transactionCount > 0 || data.debts.length > 0;

  const maxTrendAmount = Math.max(
    ...data.monthlyTrend.map((m) => m.amountInPaise),
    1
  );

  const filteredTransactions = useMemo(() => {
    let list = data.recentTransactions;
    if (transactionFilter === 'personal') {
      list = list.filter((tx) => tx.splitStatus.toLowerCase().includes('personal') || !tx.splitStatus.toLowerCase().includes('split'));
    } else if (transactionFilter === 'shared') {
      list = list.filter((tx) => tx.splitStatus.toLowerCase().includes('split') || tx.splitStatus.toLowerCase().includes('owe'));
    }

    if (!searchQuery.trim()) return list;
    const query = searchQuery.toLowerCase().trim();
    return list.filter(
      (tx) =>
        tx.title.toLowerCase().includes(query) ||
        (tx.merchant && tx.merchant.toLowerCase().includes(query)) ||
        tx.category.toLowerCase().includes(query) ||
        tx.splitStatus.toLowerCase().includes(query)
    );
  }, [data.recentTransactions, searchQuery, transactionFilter]);

  if (loading && !overviewData) {
    return (
      <div className="p-8 sm:p-12 flex flex-col items-center justify-center min-h-[400px] text-center">
        <RefreshCw className="w-8 h-8 text-[#1B6E4A] animate-spin mb-3" />
        <p className="text-sm font-semibold text-[#141C17]">Loading financial ledger...</p>
        <p className="text-xs text-[#7A867E] mt-1">Retrieving spending summaries and settlement balances.</p>
      </div>
    );
  }

  if (error && !overviewData) {
    return (
      <div className="p-8 sm:p-12 max-w-lg mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-[#FEF2F2] text-[#C24141] flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-[#141C17]">Could not load overview</h3>
        <p className="text-sm text-[#556159]">{error}</p>
        <button
          type="button"
          onClick={fetchOverview}
          className="px-4 py-2 bg-[#1B6E4A] text-white text-xs font-semibold rounded-xl hover:bg-[#145639] transition-colors cursor-pointer"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Action Success Notification Banner */}
      {actionSuccessMsg && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-[#EAF7EE] border border-[#CDEED6] rounded-xl text-xs font-semibold text-[#1B6E4A] animate-fade-in shadow-2xs">
          <Check className="w-4 h-4 text-[#1B6E4A] shrink-0" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}

      {/* Needs Your Attention Section (only visible when actionable items exist) */}
      <NeedsAttentionSection
        onNavigateToTab={onNavigateToTab}
        refreshTrigger={refreshTrigger + localRefreshTrigger}
      />

      {/* Quick Add Frequent Items (Dashboard-only, max 5 saved presets) */}
      <QuickAddSection
        refreshTrigger={refreshTrigger}
        onExpenseTriggered={handleQuickExpenseTriggered}
      />

      {!hasExpensesOrDebts ? (
        /* Empty State when no expense exists */
        <div className="bg-white border border-[#E2E8E4] rounded-2xl p-8 sm:p-16 text-center max-w-xl mx-auto shadow-xs space-y-4 my-8">
          <div className="w-16 h-16 rounded-2xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center text-[#1B6E4A] mx-auto shadow-2xs">
            <Plus className="w-8 h-8 stroke-[2.5]" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-xl font-bold text-[#141C17]">
              No expenses recorded yet
            </h3>
            <p className="text-sm text-[#556159] max-w-sm mx-auto">
              Your personal ledger is empty. Add your first expense or split costs with friends to see your overview.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#1B6E4A] hover:bg-[#145639] text-white text-sm font-semibold rounded-xl transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Expense</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 4 Metric Cards Grid (Matches UXpilot screenshot top row) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Metric 1: Featured Dark Card (Total Spending / Net Volume) */}
            <div className="bg-[#15241C] text-white border border-[#23352A] rounded-2xl p-5 shadow-xs relative overflow-hidden @container flex flex-col justify-between min-h-[135px]">
              {/* Subtle top right decorative arc */}
              <div className="w-24 h-24 rounded-full bg-[#1F3D2E] opacity-50 absolute -top-6 -right-6 pointer-events-none" />

              <div className="relative z-10">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#8B9D93]">
                  Total Spending
                </span>
                <div className="my-1.5">
                  <span className="stat-amount font-extrabold text-white font-mono tracking-tight">
                    {formatRupees(data.totalSpendingInRupees)}
                  </span>
                </div>
              </div>

              <div className="relative z-10 text-xs text-[#8B9D93] flex flex-wrap items-center gap-x-2">
                <span>{formatRupees(data.personalShareInRupees)} personal</span>
                <span>•</span>
                <span>{data.transactionCount} entries</span>
              </div>
            </div>

            {/* Metric 2: Your Personal Share */}
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs @container flex flex-col justify-between hover:border-[#CBD5D0] transition-colors min-h-[135px]">
              <div className="flex items-center justify-between text-[#7A867E]">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Personal Share
                </span>
                <div className="w-7 h-7 rounded-full bg-[#FEF2F2] text-[#C24141] flex items-center justify-center">
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="my-1.5">
                <span className="stat-amount font-extrabold text-[#141C17] font-mono tracking-tight">
                  {formatRupees(data.personalShareInRupees)}
                </span>
              </div>
              <div className="text-xs font-medium text-[#7A867E]">
                Excludes friends shares
              </div>
            </div>

            {/* Metric 3: Money Owed to You */}
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs @container flex flex-col justify-between hover:border-[#CBD5D0] transition-colors min-h-[135px]">
              <div className="flex items-center justify-between text-[#7A867E]">
                <span className="text-xs font-bold uppercase tracking-wider">
                  You're Owed
                </span>
                <div className="w-7 h-7 rounded-full bg-[#EAF7EE] text-[#1B6E4A] flex items-center justify-center">
                  <ArrowDownLeft className="w-3.5 h-3.5 rotate-180" />
                </div>
              </div>
              <div className="my-1.5">
                <span className="stat-amount font-extrabold text-[#1B6E4A] font-mono tracking-tight">
                  +{formatRupees(data.moneyOwedToUserInRupees)}
                </span>
              </div>
              <div className="text-xs font-medium text-[#7A867E]">
                from {data.peopleOwedToUserCount}{' '}
                {data.peopleOwedToUserCount === 1 ? 'person' : 'people'}
              </div>
            </div>

            {/* Metric 4: Money You Owe */}
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs @container flex flex-col justify-between hover:border-[#CBD5D0] transition-colors min-h-[135px]">
              <div className="flex items-center justify-between text-[#7A867E]">
                <span className="text-xs font-bold uppercase tracking-wider">
                  You Owe
                </span>
                <div className="w-7 h-7 rounded-full bg-[#FEF2F2] text-[#C24141] flex items-center justify-center">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="my-1.5">
                <span className="stat-amount font-extrabold text-[#C24141] font-mono tracking-tight">
                  -{formatRupees(data.moneyUserOwesInRupees)}
                </span>
              </div>
              <div className="text-xs font-medium text-[#7A867E]">
                to {data.peopleUserOwesCount}{' '}
                {data.peopleUserOwesCount === 1 ? 'friend' : 'friends'} • settle anytime
              </div>
            </div>
          </div>

          {/* Spending Insights Section (Quick Indicators + Bunny's Take) */}
          <SpendingInsightsSection
            onNavigateToTab={onNavigateToTab}
            onOpenAddExpense={onOpenAddExpense}
            refreshTrigger={refreshTrigger + localRefreshTrigger}
          />

          {/* Middle Grid: Left ~60% (7 cols), Right ~40% (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Spending Breakdown & Monthly Trend */}
            <div className="lg:col-span-7 space-y-6">
              {/* Card: Spending Breakdown */}
              <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4 hover:border-[#CBD5D0] transition-colors">
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#141C17]">
                      Spending Breakdown
                    </h3>
                    <p className="text-xs text-[#7A867E] mt-0.5">
                      All recorded expenses, by category
                    </p>
                  </div>
                  <span className="text-sm sm:text-base font-extrabold text-[#141C17] font-mono">
                    {formatRupees(data.totalSpendingInRupees)}
                  </span>
                </div>

                {/* Horizontal Segmented Progress Bar */}
                <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#EFF3F1]">
                  {data.categoryBreakdown.length > 0 ? (
                    data.categoryBreakdown.map((cat, idx) => (
                      <div
                        key={idx}
                        title={`${cat.category}: ${formatRupees(cat.totalInRupees)} (${cat.percentage}%)`}
                        style={{
                          width: `${cat.percentage}%`,
                          backgroundColor: resolveChartColor(cat.color, isDark),
                        }}
                        className="h-full transition-all duration-300"
                      />
                    ))
                  ) : (
                    <div className="w-full h-full bg-[#EFF3F1]" />
                  )}
                </div>

                {/* Category Legend Grid (2 columns) */}
                {data.categoryBreakdown.length > 0 ? (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-6 gap-y-2.5 pt-1">
                    {data.categoryBreakdown.map((cat, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-xs py-1"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: resolveChartColor(cat.color, isDark) }}
                          />
                          <span className="font-semibold text-[#141C17] truncate">
                            {cat.category}
                          </span>
                        </div>
                        <span className="font-mono font-medium text-[#556159] shrink-0 ml-2">
                          {formatRupees(cat.totalInRupees)} ({cat.percentage === 0 && cat.totalInRupees > 0 ? '<1' : cat.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#7A867E] text-center py-2">
                    No categorized spending recorded yet.
                  </p>
                )}
              </div>

              {/* Card: Monthly Trend Comparison */}
              <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4 hover:border-[#CBD5D0] transition-colors">
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#141C17]">
                      Monthly Trajectory
                    </h3>
                    <p className="text-xs text-[#7A867E] mt-0.5">
                      Recent expenditure trend across ledger
                    </p>
                  </div>
                  <span className="text-xs bg-[#F8FAFC] text-[#556159] px-2.5 py-0.5 rounded-lg border border-[#E2E8E4] font-semibold">
                    Past Cycles
                  </span>
                </div>

                {/* Trend Trajectory Visual */}
                <div className="pt-3 pb-1">
                  <div className="grid grid-cols-3 gap-4 items-end h-28 border-b border-[#EDF1EF] pb-3">
                    {data.monthlyTrend.map((m, idx) => {
                      const isCurrent = idx === data.monthlyTrend.length - 1;
                      const heightPercent = Math.max(
                        20,
                        Math.round((m.amountInPaise / maxTrendAmount) * 100)
                      );
                      return (
                        <div key={idx} className="flex flex-col items-center h-full justify-end group">
                          <span className="text-xs font-bold font-mono text-[#141C17] mb-2">
                            ₹{m.label}
                          </span>
                          <div className="w-full max-w-[64px] bg-[#F8FAFC] rounded-t-xl h-16 flex items-end overflow-hidden p-0.5">
                            <div
                              style={{ height: `${heightPercent}%` }}
                              className={`w-full rounded-t-lg transition-all duration-300 ${
                                isCurrent
                                  ? 'bg-[#1B6E4A]'
                                  : 'bg-[#B4BEB7] group-hover:bg-[#8C9890]'
                              }`}
                            />
                          </div>
                          <span className="text-xs font-semibold text-[#556159] mt-2">
                            {m.month}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Monthly Breakdown Table */}
                  <div className="overflow-x-auto pt-3">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-[#7A867E] border-b border-[#EDF1EF]">
                          <th className="text-left py-2 font-semibold">Period</th>
                          <th className="text-center py-2 font-semibold">Spending</th>
                          <th className="text-right py-2 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F8FAFC]">
                        {data.monthlyTable.map((row, idx) => (
                          <tr key={idx} className="hover:bg-[#F8FAFC] transition-colors">
                            <td className="py-2.5 font-medium text-[#141C17]">
                              {row.period}
                            </td>
                            <td className="py-2.5 text-center font-mono font-bold text-[#141C17]">
                              {formatRupees(row.spending)}
                            </td>
                            <td className="py-2.5 text-right">
                              <span
                                className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-lg border ${
                                  row.status === 'Active'
                                    ? 'bg-[#EAF7EE] text-[#1B6E4A] border-[#CDEED6]'
                                    : 'bg-[#F8FAFC] text-[#7A867E] border-[#E2E8E4]'
                                }`}
                              >
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: "Debts & Dues" + Compact Budget Summary */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:border-[#CBD5D0] transition-colors space-y-4">
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#141C17]">
                      Debts & Dues
                    </h3>
                    <p className="text-xs text-[#7A867E] mt-0.5">
                      Settlement balances with friends
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateToTab?.('debts')}
                    className="tap-target text-xs font-semibold text-[#1B6E4A] hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>View all</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Net pill strip (Matches UXpilot screenshot Net +$194.50 | Owed ... | Owe ...) */}
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 p-2.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl text-xs font-medium">
                  <div>
                    <span className="text-[#7A867E] mr-1">Net</span>
                    <span className={`font-bold font-mono ${
                      data.moneyOwedToUserInRupees >= data.moneyUserOwesInRupees
                        ? 'text-[#1B6E4A]'
                        : 'text-[#C24141]'
                    }`}>
                      {data.moneyOwedToUserInRupees >= data.moneyUserOwesInRupees ? '+' : '-'}
                      {formatRupees(Math.abs(data.moneyOwedToUserInRupees - data.moneyUserOwesInRupees))}
                    </span>
                  </div>
                  <div className="text-[#7A867E]">•</div>
                  <div>
                    <span className="text-[#7A867E] mr-1">Owed</span>
                    <span className="font-semibold text-[#1B6E4A] font-mono">
                      {formatRupees(data.moneyOwedToUserInRupees)}
                    </span>
                  </div>
                  <div className="text-[#7A867E]">•</div>
                  <div>
                    <span className="text-[#7A867E] mr-1">Owe</span>
                    <span className="font-semibold text-[#C24141] font-mono">
                      {formatRupees(data.moneyUserOwesInRupees)}
                    </span>
                  </div>
                </div>

                {/* List of settlement debts with colored avatars */}
                <div className="divide-y divide-[#EDF1EF]">
                  {data.debts.length > 0 ? (
                    data.debts.slice(0, 5).map((debt, idx) => {
                      const personDisplayName = debt.isReceivable
                        ? debt.debtorName
                        : debt.creditorName;

                      // Rotate soft pastel backgrounds for initials avatar
                      const avatarColors = [
                        'bg-[#EBF5FB] text-[#1E6EA7]',
                        'bg-[#EAF7EE] text-[#1B6E4A]',
                        'bg-[#FFFBEB] text-[#B87A00]',
                        'bg-[#F1F5F9] text-[#334155]',
                        'bg-[#F0F9FF] text-[#0369A1]',
                      ];
                      const avatarStyle = avatarColors[idx % avatarColors.length];

                      return (
                        <div
                          key={debt.id}
                          className="py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] px-1 rounded-xl transition-colors"
                        >
                          {/* Left: Avatar + Names */}
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-9 h-9 rounded-full ${avatarStyle} flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs`}>
                              {personDisplayName.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-xs sm:text-sm text-[#141C17] truncate block">
                                {personDisplayName}
                              </span>
                              {debt.notes ? (
                                <p className="text-xs text-[#7A867E] truncate">
                                  {debt.notes}
                                </p>
                              ) : (
                                <p className="text-xs text-[#7A867E]">
                                  {debt.isReceivable ? 'Pending settlement' : 'To be settled'}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Right: Amount & Badge */}
                          <div className="text-right shrink-0">
                            <span
                              className={`font-mono font-bold text-xs sm:text-sm block ${
                                debt.isReceivable
                                  ? 'text-[#1B6E4A]'
                                  : 'text-[#C24141]'
                              }`}
                            >
                              {debt.isReceivable ? '+' : '-'}{formatRupees(debt.amountInRupees)}
                            </span>
                            <span className="text-xs text-[#7A867E]">
                              {debt.isReceivable ? 'owes you' : 'you owe'}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-8 text-center text-xs text-[#7A867E] space-y-1">
                      <p className="font-semibold text-[#141C17]">All settled up</p>
                      <p>No active balances or pending debts for this cycle.</p>
                    </div>
                  )}
                </div>

                {/* Dark Action Button (Matches UXpilot screenshot Record a Repayment) */}
                <button
                  type="button"
                  onClick={() => onNavigateToTab?.('debts')}
                  className="w-full bg-[#18231E] hover:bg-[#283730] text-white rounded-xl py-2.5 px-4 font-semibold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Record a repayment</span>
                </button>
              </div>

              {/* Compact Monthly Budget Summary Card */}
              <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4 hover:border-[#CBD5D0] transition-colors">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#141C17]">
                      Monthly Budget
                    </h3>
                    <p className="text-xs text-[#7A867E] mt-0.5">
                      {budgetSummary?.period?.label || 'Current month spending cap'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateToTab?.('budgets')}
                    className="tap-target text-xs font-semibold text-[#1B6E4A] hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>{budgetSummary?.isConfigured ? 'Manage' : 'Set up'}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {budgetSummary?.isConfigured ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-xs text-[#7A867E] block">Budget</span>
                        <span className="font-mono font-bold text-[#141C17]">
                          {formatRupees(budgetSummary.budgetLimitInRupees)}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-[#7A867E] block">Spent</span>
                        <span className="font-mono font-bold text-[#141C17]">
                          {formatRupees(budgetSummary.spentInRupees)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-[#7A867E] block">
                          {budgetSummary.remainingInPaise < 0 ? 'Over by' : 'Remaining'}
                        </span>
                        <span
                          className={`font-mono font-bold ${
                            budgetSummary.remainingInPaise < 0
                              ? 'text-[#C24141]'
                              : budgetSummary.status === 'warning'
                              ? 'text-[#C26118]'
                              : 'text-[#1B6E4A]'
                          }`}
                        >
                          {formatRupees(Math.abs(budgetSummary.remainingInRupees))}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="w-full h-2.5 bg-[#EFF3F1] rounded-full overflow-hidden">
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(0, budgetSummary.percentageConsumed))}%`,
                          }}
                          className={`h-full rounded-full transition-all duration-300 ${
                            budgetSummary.status === 'exceeded'
                              ? 'bg-[#C24141]'
                              : budgetSummary.status === 'warning'
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#1B6E4A]'
                          }`}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#556159]">
                        <span>{budgetSummary.percentageConsumed}% consumed</span>
                        {budgetSummary.periodTiming && (
                          <span>{budgetSummary.periodTiming.daysRemaining}d left</span>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#EAF7EE] text-[#1B6E4A] flex items-center justify-center shrink-0">
                        <PieChart className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#141C17]">No monthly budget yet</p>
                        <p className="text-xs text-[#556159] truncate">
                          Set one limit and let Bunny suggest category caps.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateToTab?.('budgets')}
                      className="px-3 py-1.5 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl shrink-0 cursor-pointer"
                    >
                      Plan
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Section: Recent Transactions Card (Matches UXpilot Recent Transactions) */}
          <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 hover:border-[#CBD5D0] transition-colors">
            {/* Header, Filters & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-[#EDF1EF]">
              <div>
                <h3 className="text-base font-bold text-[#141C17]">
                  Recent transactions
                </h3>
                <p className="text-xs text-[#7A867E] mt-0.5">
                  Personal and shared, clearly separated
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto">
                {/* Segmented Filter Pills (All / Personal / Shared) */}
                <div className="p-1 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex items-center gap-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setTransactionFilter('all')}
                    className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                      transactionFilter === 'all'
                        ? 'bg-white text-[#141C17] shadow-2xs'
                        : 'text-[#7A867E] hover:text-[#141C17]'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setTransactionFilter('personal')}
                    className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                      transactionFilter === 'personal'
                        ? 'bg-white text-[#141C17] shadow-2xs'
                        : 'text-[#7A867E] hover:text-[#141C17]'
                    }`}
                  >
                    Personal
                  </button>
                  <button
                    type="button"
                    onClick={() => setTransactionFilter('shared')}
                    className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                      transactionFilter === 'shared'
                        ? 'bg-white text-[#141C17] shadow-2xs'
                        : 'text-[#7A867E] hover:text-[#141C17]'
                    }`}
                  >
                    Shared
                  </button>
                </div>

                {/* Search Pill */}
                <div className="relative flex-1 sm:flex-initial min-w-[140px]">
                  <Search className="w-3.5 h-3.5 text-[#8C9890] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search..."
                    className="bg-white border border-[#D5DDD8] rounded-xl shadow-2xs pl-8 pr-3 py-1.5 text-xs text-[#141C17] placeholder-[#8C9890] focus:outline-none focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15 w-full sm:w-44 transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* Mobile / Tablet Card List View (< lg) */}
            <div className="lg:hidden divide-y divide-[#EDF1EF]">
              {filteredTransactions.length > 0 ? (
                filteredTransactions.map((tx) => {
                  const { Icon, bg, text, border } = getTransactionVisual(tx.category, tx.title);
                  const isDeleting = deletingTxId === tx.id;
                  const isOwed = tx.splitStatus.toLowerCase().includes('you owe');
                  const isSplit = tx.splitStatus.toLowerCase().includes('split') || tx.splitStatus.toLowerCase().includes('owe');

                  return (
                    <div key={tx.id} className="py-3.5 px-2 flex items-start gap-3 hover:bg-[#F8FAFC] rounded-xl transition-colors">
                      <div className={`w-9 h-9 rounded-xl ${bg} ${text} border ${border} flex items-center justify-center shrink-0 shadow-2xs`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-bold text-sm text-[#141C17] truncate min-w-0">
                            {tx.merchant || tx.title}
                          </span>
                          <span className="font-mono font-bold text-sm text-[#141C17] shrink-0">
                            -{formatRupees(tx.amountInRupees)}
                          </span>
                        </div>
                        <div className="flex items-end justify-between gap-3">
                          <div className="min-w-0 text-xs">
                            <p className="text-[#7A867E] mt-0.5">
                              <span className="font-medium">{tx.category}</span> • {tx.date}
                            </p>
                            <p
                              className={`mt-0.5 break-words ${
                                isOwed
                                  ? 'text-[#C24141] font-semibold'
                                  : isSplit
                                  ? 'text-[#1B6E4A] font-semibold'
                                  : 'text-[#7A867E]'
                              }`}
                            >
                              {isOwed || isSplit ? tx.splitStatus : 'Personal'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDeleteExpense(tx.id, tx.title)}
                            aria-label={`Delete ${tx.merchant || tx.title}`}
                            className="p-2.5 -mr-2 -mb-2 shrink-0 text-[#8C9890] hover:text-[#DC2626] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {isDeleting ? (
                              <RefreshCw className="w-4 h-4 animate-spin text-[#DC2626]" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-8 text-center text-xs text-[#7A867E]">
                  {searchQuery ? 'No transactions matching your search.' : 'No transactions recorded yet.'}
                </div>
              )}
            </div>

            {/* Desktop Transactions Table (>= lg) */}
            <div className="hidden lg:block overflow-x-auto no-scrollbar">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8E4] text-[#7A867E]">
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">Transaction</th>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">Category</th>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">Date</th>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">Classification</th>
                    <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Amount</th>
                    <th className="py-3 px-4 font-semibold text-center whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EF]">
                  {filteredTransactions.length > 0 ? (
                    filteredTransactions.map((tx) => {
                      const { Icon, bg, text, border } = getTransactionVisual(tx.category, tx.title);
                      const isDeleting = deletingTxId === tx.id;
                      const isOwed = tx.splitStatus.toLowerCase().includes('you owe');
                      const isSplit = tx.splitStatus.toLowerCase().includes('split') || tx.splitStatus.toLowerCase().includes('owe');

                      return (
                        <tr
                          key={tx.id}
                          className="hover:bg-[#F8FAFC] transition-colors group"
                        >
                          {/* Transaction (Icon + Title) */}
                          <td className="py-3.5 px-4 font-medium text-[#141C17]">
                            <div className="flex items-center gap-3">
                              <div className={`w-8 h-8 rounded-xl ${bg} ${text} border ${border} flex items-center justify-center shrink-0 shadow-2xs`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <span className="font-bold text-xs sm:text-sm text-[#141C17]">
                                {tx.merchant || tx.title}
                              </span>
                            </div>
                          </td>

                          {/* Category */}
                          <td className="py-3.5 px-4">
                            <span className="bg-[#F8FAFC] text-[#556159] border border-[#E2E8E4] text-xs font-semibold px-2.5 py-1 rounded-lg whitespace-nowrap">
                              {tx.category}
                            </span>
                          </td>

                          {/* Date */}
                          <td className="py-3.5 px-4 text-[#7A867E] whitespace-nowrap font-medium">
                            {tx.date}
                          </td>

                          {/* Classification */}
                          <td className="py-3.5 px-4 text-xs">
                            <span
                              className={`font-semibold ${
                                isOwed
                                  ? 'text-[#C24141]'
                                  : isSplit
                                  ? 'text-[#1B6E4A]'
                                  : 'text-[#7A867E]'
                              }`}
                            >
                              {tx.splitStatus}
                            </span>
                          </td>

                          {/* Amount */}
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-sm text-[#141C17] whitespace-nowrap">
                            -{formatRupees(tx.amountInRupees)}
                          </td>

                          {/* Action: Delete */}
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteExpense(tx.id, tx.title)}
                              title="Delete transaction from database"
                              className="p-1.5 text-[#8C9890] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {isDeleting ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#DC2626]" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-[#7A867E]">
                        {searchQuery ? 'No transactions matching your search.' : 'No transactions recorded yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Table Footer: "Open full ledger →" (Matches UXpilot screenshot) */}
            <div className="flex items-center justify-between text-xs text-[#7A867E] pt-2 border-t border-[#EDF1EF]">
              <span>
                Showing {filteredTransactions.length} of {data.transactionCount} transactions
              </span>
              <button
                type="button"
                onClick={() => onNavigateToTab?.('transactions')}
                className="font-bold text-[#1B6E4A] hover:text-[#145639] flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Open full ledger</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

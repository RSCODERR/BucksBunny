import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Calendar,
  AlertCircle,
  RefreshCw,
  Plus,
  ArrowRight,
  Receipt,
  Store,
  ShoppingBag,
  Tag,
  Info,
  Wallet,
  CalendarDays,
  PieChart,
  Sparkles,
  Layers,
  X,
  Check,
  ChevronDown,
} from 'lucide-react';
import {
  insightsService,
  InsightsData,
  InsightsDateRange,
  RecentSpendingItem,
} from '../services/insightsService';
import { budgetService } from '../services/budgetService';
import { useEscapeKey } from '../utils/useEscapeKey';
import { useTheme, resolveChartColor } from '../utils/theme';
import { toLocalDateInput } from '../utils/dateTime';

interface InsightsProps {
  onOpenAddExpense: () => void;
  onNavigateToTab?: (tab: 'overview' | 'transactions' | 'debts' | 'people' | 'budgets' | 'insights' | 'settings') => void;
  refreshTrigger?: number;
}

export const Insights: React.FC<InsightsProps> = ({
  onOpenAddExpense,
  onNavigateToTab,
  refreshTrigger = 0,
}) => {
  const { isDark } = useTheme();
  const [selectedRange, setSelectedRange] = useState<InsightsDateRange>('this-month');
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(1);
    return toLocalDateInput(d);
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => {
    return toLocalDateInput();
  });
  const [isCustomExpanded, setIsCustomExpanded] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [insightsData, setInsightsData] = useState<InsightsData | null>(null);

  // Category drill-down filter state
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string | null>(null);

  // Budget setup / edit modal state
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState<boolean>(false);
  useEscapeKey(isBudgetModalOpen, () => setIsBudgetModalOpen(false));

  const [budgetInputRupees, setBudgetInputRupees] = useState<string>('');
  const [budgetSaving, setBudgetSaving] = useState<boolean>(false);
  const [budgetSuccessMsg, setBudgetSuccessMsg] = useState<string | null>(null);

  // Stale request protection
  const latestRequestId = useRef<number>(0);

  const fetchInsights = useCallback(
    async (range: InsightsDateRange, start?: string, end?: string) => {
      const requestId = ++latestRequestId.current;
      setLoading(true);
      setError(null);

      try {
        const response = await insightsService.getInsights(range, start, end);
        if (requestId === latestRequestId.current && response.data) {
          setInsightsData(response.data);
          if (response.data.budget?.budgetLimitInRupees) {
            setBudgetInputRupees(String(response.data.budget.budgetLimitInRupees));
          }
        }
      } catch (err: unknown) {
        if (requestId === latestRequestId.current) {
          const msg = err instanceof Error ? err.message : 'Unable to load spending insights.';
          setError(msg);
        }
      } finally {
        if (requestId === latestRequestId.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (selectedRange === 'custom') {
      fetchInsights('custom', customStartDate, customEndDate);
    } else {
      fetchInsights(selectedRange);
    }
  }, [fetchInsights, selectedRange, refreshTrigger]);

  const handleRangeChange = (range: InsightsDateRange) => {
    setSelectedRange(range);
    setSelectedCategoryFilter(null);
    if (range === 'custom') {
      setIsCustomExpanded(true);
      fetchInsights('custom', customStartDate, customEndDate);
    } else {
      setIsCustomExpanded(false);
      fetchInsights(range);
    }
  };

  const handleApplyCustomDates = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customStartDate || !customEndDate) {
      setError('Both start date and end date are required.');
      return;
    }
    if (new Date(customStartDate) > new Date(customEndDate)) {
      setError('Start date cannot be after end date.');
      return;
    }
    setError(null);
    setSelectedRange('custom');
    fetchInsights('custom', customStartDate, customEndDate);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(budgetInputRupees);
    if (isNaN(parsed) || parsed < 1) {
      alert('Please enter a valid monthly budget limit (minimum ₹1).');
      return;
    }

    try {
      setBudgetSaving(true);
      await budgetService.upsertBudget(parsed);
      setBudgetSuccessMsg(`Monthly budget set to ₹${parsed.toLocaleString('en-IN')}.`);
      setIsBudgetModalOpen(false);
      setTimeout(() => setBudgetSuccessMsg(null), 4000);
      // Refresh insights to recalculate budget progress
      fetchInsights(selectedRange, customStartDate, customEndDate);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save budget.';
      alert(msg);
    } finally {
      setBudgetSaving(false);
    }
  };

  const formatRupees = (rupees: number) => {
    return (
      '₹' +
      rupees.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  };

  const formatShortRupees = (rupees: number) => {
    return '₹' + rupees.toLocaleString('en-IN');
  };

  // Find max monthly trend amount to compute proportional bar heights safely
  const maxTrendAmount = insightsData?.monthlyTrend?.months
    ? Math.max(...insightsData.monthlyTrend.months.map((m) => m.amountInRupees), 1)
    : 1;

  // Filtered transactions for drill-down
  const drillDownExpenses: RecentSpendingItem[] = useMemo(() => {
    if (!insightsData?.recentExpenses) return [];
    if (!selectedCategoryFilter) return insightsData.recentExpenses;
    return insightsData.recentExpenses.filter((e) => e.category === selectedCategoryFilter);
  }, [insightsData?.recentExpenses, selectedCategoryFilter]);

  // SVG Donut chart calculation
  const donutRadius = 40;
  const donutCircumference = 2 * Math.PI * donutRadius; // ~251.327

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Budget Save Success Notification */}
      {budgetSuccessMsg && (
        <div className="flex items-center gap-2 px-4 py-3 bg-[#EAF7EE] border border-[#CDEED6] rounded-xl text-xs font-semibold text-[#1B6E4A] shadow-xs">
          <Check className="w-4 h-4 text-[#1B6E4A] shrink-0" />
          <span>{budgetSuccessMsg}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-2 border-b border-[#E2E8E4]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141C17] tracking-tight">
            Insights & Analytics
          </h1>
          <p className="text-sm font-medium text-[#556159] mt-1">
            Understand your spending patterns, track your budget, and review grounded observations.
          </p>
        </div>

        {/* Date Range Selector */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {/* Mobile Compact Dropdown + Refresh */}
          <div className="relative flex-1 sm:hidden">
            <Calendar className="w-4 h-4 text-[#1B6E4A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Select insights timeframe"
              value={selectedRange}
              onChange={(e) => handleRangeChange(e.target.value as InsightsDateRange)}
              className="w-full appearance-none pl-9 pr-8 py-2.5 text-sm font-semibold text-[#141C17] bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] cursor-pointer"
            >
              <option value="this-month">This month</option>
              <option value="last-month">Last month</option>
              <option value="last-3-months">Last 3 months</option>
              <option value="last-6-months">Last 6 months</option>
              <option value="custom">Custom range</option>
            </select>
            <ChevronDown className="w-4 h-4 text-[#556159] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Desktop / Tablet Segmented Control */}
          <div className="hidden sm:inline-flex items-center p-1 bg-[#EFF3F1] border border-[#E2E8E4] rounded-xl shadow-xs">
            <button
              type="button"
              onClick={() => handleRangeChange('this-month')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                selectedRange === 'this-month'
                  ? 'bg-[#18231E] text-white shadow-xs'
                  : 'text-[#556159] hover:text-[#18231E] hover:bg-white/60'
              }`}
            >
              This month
            </button>
            <button
              type="button"
              onClick={() => handleRangeChange('last-month')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                selectedRange === 'last-month'
                  ? 'bg-[#18231E] text-white shadow-xs'
                  : 'text-[#556159] hover:text-[#18231E] hover:bg-white/60'
              }`}
            >
              Last month
            </button>
            <button
              type="button"
              onClick={() => handleRangeChange('last-3-months')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                selectedRange === 'last-3-months'
                  ? 'bg-[#18231E] text-white shadow-xs'
                  : 'text-[#556159] hover:text-[#18231E] hover:bg-white/60'
              }`}
            >
              Last 3 months
            </button>
            <button
              type="button"
              onClick={() => handleRangeChange('last-6-months')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                selectedRange === 'last-6-months'
                  ? 'bg-[#18231E] text-white shadow-xs'
                  : 'text-[#556159] hover:text-[#18231E] hover:bg-white/60'
              }`}
            >
              Last 6 months
            </button>
            <button
              type="button"
              onClick={() => handleRangeChange('custom')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                selectedRange === 'custom'
                  ? 'bg-[#18231E] text-white shadow-xs'
                  : 'text-[#556159] hover:text-[#18231E] hover:bg-white/60'
              }`}
            >
              Custom
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (selectedRange === 'custom') {
                fetchInsights('custom', customStartDate, customEndDate);
              } else {
                fetchInsights(selectedRange);
              }
            }}
            disabled={loading}
            title="Refresh insights"
            aria-label="Refresh insights"
            className="p-2.5 sm:p-2 text-[#556159] hover:text-[#141C17] bg-white border border-[#D5DDD8] rounded-xl shadow-2xs hover:bg-[#F8FAFC] transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Custom Range Drawer */}
      {isCustomExpanded && (
        <form
          onSubmit={handleApplyCustomDates}
          className="bg-white border border-[#E2E8E4] rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4"
        >
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#1B6E4A]" />
            <span className="text-xs font-bold text-[#141C17] uppercase tracking-wider">
              Select Custom Dates
            </span>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
              <label htmlFor="custom-start-date" className="text-xs font-medium text-[#556159]">
                From
              </label>
              <input
                id="custom-start-date"
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="w-full sm:w-auto text-sm font-semibold text-[#141C17] bg-white border border-[#D5DDD8] rounded-xl px-3 py-2 focus:outline-none focus:border-[#1B6E4A]"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
              <label htmlFor="custom-end-date" className="text-xs font-medium text-[#556159]">
                To
              </label>
              <input
                id="custom-end-date"
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="w-full sm:w-auto text-sm font-semibold text-[#141C17] bg-white border border-[#D5DDD8] rounded-xl px-3 py-2 focus:outline-none focus:border-[#1B6E4A]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2 bg-[#1B6E4A] hover:bg-[#145639] text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            Apply Range
          </button>
        </form>
      )}

      {/* Error State Banner */}
      {error && (
        <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-2xl flex items-start justify-between gap-3 text-[#C24141]">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 text-[#C24141]" />
            <p className="text-sm font-medium">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (selectedRange === 'custom') {
                fetchInsights('custom', customStartDate, customEndDate);
              } else {
                fetchInsights(selectedRange);
              }
            }}
            className="px-3 py-1 bg-white border border-[#FECACA] text-xs font-semibold text-[#C24141] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !insightsData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 bg-white border border-[#E2E8E4] rounded-2xl p-5 animate-pulse flex flex-col justify-between"
              >
                <div className="w-24 h-3 bg-[#E2E8E4] rounded" />
                <div className="w-36 h-6 bg-[#E2E8E4] rounded" />
                <div className="w-28 h-3 bg-[#E2E8E4] rounded" />
              </div>
            ))}
          </div>
          <div className="h-44 bg-white border border-[#E2E8E4] rounded-2xl p-6 animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-64 bg-white border border-[#E2E8E4] rounded-2xl p-6 animate-pulse" />
            <div className="h-64 bg-white border border-[#E2E8E4] rounded-2xl p-6 animate-pulse" />
          </div>
        </div>
      )}

      {/* Content View */}
      {insightsData && (
        <>
          {/* Active Period Header Indicator */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-[#141C17] uppercase tracking-wider whitespace-nowrap">
                Viewing Period:
              </span>
              <span className="text-xs sm:text-sm font-semibold text-[#1B6E4A] bg-[#EAF7EE] px-2.5 py-1 rounded-lg border border-[#CDEED6] whitespace-nowrap">
                {insightsData.period.label}
              </span>
              {insightsData.period.isPartial && insightsData.period.partialNotice && (
                <span className="text-sm text-[#556159]">
                  • {insightsData.period.partialNotice}
                </span>
              )}
            </div>
            <span className="text-sm text-[#556159] whitespace-nowrap">
              {insightsData.summary.transactionCount} transaction
              {insightsData.summary.transactionCount === 1 ? '' : 's'} recorded in this period
            </span>
          </div>

          {/* Empty State: If user has no expenses at all across all time */}
          {!insightsData.hasAnyExpenses && (
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-8 sm:p-12 text-center space-y-4 shadow-xs">
              <div className="w-12 h-12 bg-[#EAF7EE] border border-[#CDEED6] rounded-2xl flex items-center justify-center mx-auto text-[#1B6E4A]">
                <Receipt className="w-6 h-6" />
              </div>
              <div className="max-w-md mx-auto space-y-1">
                <h3 className="text-lg font-bold text-[#141C17]">
                  No expenses recorded yet
                </h3>
                <p className="text-xs sm:text-sm text-[#556159]">
                  Add your first expense to begin tracking personal spending, item consumption habits, and category trends.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Expense</span>
              </button>
            </div>
          )}

          {/* Empty Period State: User has records overall, but none in this period */}
          {insightsData.hasAnyExpenses && !insightsData.hasPeriodExpenses && (
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-8 text-center space-y-4 shadow-xs">
              <div className="w-10 h-10 bg-[#EFF3F1] border border-[#E2E8E4] rounded-xl flex items-center justify-center mx-auto text-[#556159]">
                <Calendar className="w-5 h-5" />
              </div>
              <div className="max-w-md mx-auto space-y-1">
                <h3 className="text-base font-bold text-[#141C17]">
                  No spending recorded for this period
                </h3>
                <p className="text-xs text-[#556159]">
                  No expenses were recorded between {new Date(insightsData.period.startDate).toLocaleDateString()} and {new Date(insightsData.period.endDate).toLocaleDateString()}.
                </p>
              </div>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleRangeChange('this-month')}
                  className="px-3.5 py-1.5 bg-[#F8FAFC] hover:bg-[#EFF3F1] text-[#141C17] text-xs font-semibold rounded-xl border border-[#E2E8E4] transition-colors cursor-pointer"
                >
                  View Current Month
                </button>
                <button
                  type="button"
                  onClick={onOpenAddExpense}
                  className="px-3.5 py-1.5 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Add Expense
                </button>
              </div>
            </div>
          )}

          {/* 1. Summary Metrics Grid (4 Key Measures) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Metric 1: Personal Spending Share (Featured Dark Card) */}
            <div className="bg-[#15241C] text-white rounded-2xl p-5 shadow-xs @container flex flex-col justify-between relative overflow-hidden">
              <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-[#1B6E4A]/30 rounded-full blur-xl pointer-events-none" />
              <div className="relative z-10 space-y-1">
                <span className="block text-xs font-bold text-[#8FA496] tracking-wider uppercase">
                  Personal Spending Share
                </span>
                <p className="stat-amount font-extrabold text-white font-mono tracking-tight">
                  {formatRupees(insightsData.summary.totalPersonalSpendingInRupees)}
                </p>
              </div>
              <div className="relative z-10 mt-3 pt-2.5 border-t border-[#2A3F33] text-xs text-[#8FA496] flex flex-wrap items-center justify-between gap-x-2">
                <span>{insightsData.period.label}</span>
                {insightsData.summary.totalBillTurnoverInRupees > insightsData.summary.totalPersonalSpendingInRupees && (
                  <span className="text-xs text-[#CDEED6] font-medium" title="Gross turnover before splitting with counterparties">
                    Gross: {formatShortRupees(insightsData.summary.totalBillTurnoverInRupees)}
                  </span>
                )}
              </div>
            </div>

            {/* Metric 2: Cash Paid (Out-of-Pocket Volume) */}
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs @container flex flex-col justify-between hover:border-[#CBD5D0] transition-colors">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[#556159]">
                  <span className="text-xs font-bold tracking-wider uppercase">
                    Cash Paid
                  </span>
                  <div className="w-7 h-7 rounded-lg bg-[#F8FAFC] border border-[#E2E8E4] flex items-center justify-center">
                    <Wallet className="w-3.5 h-3.5 text-[#556159]" />
                  </div>
                </div>
                <p className="stat-amount font-extrabold text-[#141C17] font-mono tracking-tight">
                  {formatRupees(insightsData.summary.totalCashPaidInRupees)}
                </p>
              </div>
              <div className="mt-3 pt-2.5 border-t border-[#EFF3F1] text-xs text-[#556159]">
                <span>Paid at checkout by you</span>
              </div>
            </div>

            {/* Metric 3: Average Daily Spending */}
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs @container flex flex-col justify-between hover:border-[#CBD5D0] transition-colors">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[#556159]">
                  <span className="text-xs font-bold tracking-wider uppercase">
                    Average Daily Spend
                  </span>
                  <div className="w-7 h-7 rounded-lg bg-[#F8FAFC] border border-[#E2E8E4] flex items-center justify-center">
                    <CalendarDays className="w-3.5 h-3.5 text-[#556159]" />
                  </div>
                </div>
                <p className="stat-amount font-extrabold text-[#141C17] font-mono tracking-tight">
                  {formatRupees(insightsData.summary.averageDailySpendingInRupees)}
                </p>
              </div>
              <div className="mt-3 pt-2.5 border-t border-[#EFF3F1] text-xs text-[#556159]">
                <span>Over {insightsData.period.elapsedDays} calendar day{insightsData.period.elapsedDays === 1 ? '' : 's'}</span>
              </div>
            </div>

            {/* Metric 4: Budget Performance */}
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs @container flex flex-col justify-between hover:border-[#CBD5D0] transition-colors">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[#556159]">
                  <span className="text-xs font-bold tracking-wider uppercase">
                    Budget Consumed
                  </span>
                  <div className="w-7 h-7 rounded-lg bg-[#F8FAFC] border border-[#E2E8E4] flex items-center justify-center">
                    <PieChart className="w-3.5 h-3.5 text-[#556159]" />
                  </div>
                </div>
                {insightsData.budget?.isConfigured && insightsData.budget.budgetLimitInRupees ? (
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span
                      className={`text-2xl font-extrabold font-mono tracking-tight ${
                        insightsData.budget.status === 'exceeded'
                          ? 'text-[#C24141]'
                          : insightsData.budget.status === 'warning'
                          ? 'text-[#B45309]'
                          : 'text-[#1B6E4A]'
                      }`}
                    >
                      {insightsData.budget.percentageConsumed}%
                    </span>
                    <span className="text-xs text-[#556159]">
                      of {formatShortRupees(insightsData.budget.budgetLimitInRupees)}, {insightsData.budget.periodLabel}
                    </span>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-[#556159] py-1 italic">
                    No budget target set
                  </p>
                )}
              </div>
              <div className="mt-3 pt-2.5 border-t border-[#EFF3F1] text-xs text-[#556159] flex items-center justify-between">
                {insightsData.budget?.isConfigured && insightsData.budget.budgetLimitInRupees ? (
                  <>
                    <span className="truncate">
                      {insightsData.budget.status === 'exceeded'
                        ? `Over by ${formatShortRupees(Math.abs(insightsData.budget.remainingInRupees || 0))}`
                        : `${formatShortRupees(insightsData.budget.remainingInRupees || 0)} left`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        insightsData.budget?.isMonthlyPlan && onNavigateToTab
                          ? onNavigateToTab('budgets')
                          : setIsBudgetModalOpen(true)
                      }
                      className="tap-target text-xs font-bold text-[#1B6E4A] hover:underline cursor-pointer ml-1 shrink-0"
                    >
                      Edit
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsBudgetModalOpen(true)}
                    className="tap-target text-xs font-bold text-[#1B6E4A] hover:underline cursor-pointer"
                  >
                    Set monthly budget →
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 2. AI-Powered Grounded Financial Insights & Recommendations (Bunny's Take Style) */}
          {insightsData.aiInsights?.items && insightsData.aiInsights.items.length > 0 && (
            <div className="bg-[#15241C] text-white border border-[#2A3F33] rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#2A3F33]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 shrink-0 rounded-xl bg-[#1B6E4A] text-white flex items-center justify-center shadow-xs">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">
                      Bunny's Grounded Insights & Recommendations
                    </h3>
                    <p className="text-xs text-[#8FA496]">
                      Data-grounded analysis explaining your spending patterns and budget trajectory
                    </p>
                  </div>
                </div>

                <span className="text-xs font-semibold text-[#CDEED6] bg-[#182B21] px-3 py-1 rounded-lg border border-[#2A3F33]">
                  {insightsData.aiInsights.source === 'ai' ? 'AI Grounded Analysis' : 'Verified Calculations'}
                </span>
              </div>

              {insightsData.aiInsights.notice && (
                <p className="text-xs text-[#FCD34D]">
                  {insightsData.aiInsights.notice}
                  {insightsData.aiInsights.source !== 'ai' && ' These notes are calculated from your entries.'}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {insightsData.aiInsights.items.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 bg-[#1B2C23] border border-[#2A3F33] rounded-xl space-y-2.5 hover:border-[#3E5C4A] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-white">
                        {item.title}
                      </h4>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#CDEED6] bg-[#15241C] px-2 py-0.5 rounded border border-[#2A3F33] shrink-0">
                        {item.type.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="text-sm text-[#D1DCD5] leading-relaxed">
                      {item.observation}
                    </p>

                    {item.whyItMatters && (
                      <p className="text-xs sm:text-sm text-[#9FB2A6] italic">
                        <span className="font-semibold text-[#D1DCD5] not-italic">Context: </span>
                        {item.whyItMatters}
                      </p>
                    )}

                    {item.suggestion && (
                      <div className="pt-2 border-t border-[#2A3F33] flex items-start gap-1.5 text-sm text-[#CDEED6] font-medium">
                        <ArrowRight className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{item.suggestion}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. Item Consumption & Frequent Habits Breakdown */}
          {insightsData.itemHabits && insightsData.itemHabits.length > 0 && (
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4 hover:border-[#CBD5D0] transition-colors">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-[#1B6E4A]" />
                    <h3 className="text-base font-bold text-[#141C17]">
                      Frequent Item & Habit Breakdown
                    </h3>
                  </div>
                  <p className="text-xs text-[#556159] mt-0.5">
                    Extracted from your logged items (quantities and costs prorated by your personal split share)
                  </p>
                </div>

                <span className="text-xs bg-[#F8FAFC] text-[#556159] px-2.5 py-0.5 rounded-lg border border-[#E2E8E4] font-semibold">
                  {insightsData.itemHabits.length} item{insightsData.itemHabits.length === 1 ? '' : 's'} tracked
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                {insightsData.itemHabits.map((item) => (
                  <div
                    key={item.normalizedName}
                    className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl space-y-2 hover:border-[#CBD5D0] transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#141C17] truncate">
                        {item.displayName}
                      </span>
                      <span className="text-xs font-mono font-bold text-[#1B6E4A]">
                        {formatRupees(item.totalPersonalSpendInRupees)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#556159]">
                      <span>
                        <span className="font-semibold text-[#141C17]">
                          {item.formattedQuantity ||
                            (item.totalEffectiveQuantity === 1
                              ? `1 ${item.displayName.toLowerCase()}`
                              : `${item.totalEffectiveQuantity} ${item.unit || item.displayName.toLowerCase() + 's'}`)}
                        </span>{' '}
                        consumed
                      </span>
                      <span className="text-xs text-[#556159]">
                        Across {item.transactionCount} txn{item.transactionCount === 1 ? '' : 's'}
                      </span>
                    </div>

                    {item.averageUnitCostInRupees > 0 && item.totalEffectiveQuantity > 1 && (
                      <div className="pt-1.5 border-t border-[#E2E8E4] text-xs text-[#556159] flex justify-between">
                        <span>Avg cost per unit:</span>
                        <span className="font-mono font-medium text-[#141C17]">
                          {formatRupees(item.averageUnitCostInRupees)}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <p className="text-xs text-[#556159] pt-1">
                Note: When you split an expense, your consumed quantity and personal cost reflect your exact allocated portion, even when a friend paid upfront.
              </p>
            </div>
          )}

          {/* 4. Period Comparison Overview */}
          <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-[#1B6E4A] shrink-0" />
                <h3 className="text-sm font-bold text-[#141C17] uppercase tracking-wider">
                  Period Comparison Overview
                </h3>
              </div>
              {insightsData.summary.comparison.isPartialComparison && (
                <span className="text-xs bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] px-2.5 py-0.5 rounded-lg font-medium">
                  Current period in progress
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2">
              <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl space-y-1">
                <span className="text-xs text-[#556159] font-medium block">
                  Current Period ({insightsData.period.label})
                </span>
                <p className="text-lg font-bold text-[#141C17] font-mono">
                  {formatRupees(insightsData.summary.comparison.currentSpendingInRupees)}
                </p>
              </div>

              <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl space-y-1">
                <span className="text-xs text-[#556159] font-medium block">
                  Previous Period ({insightsData.previousPeriod.label})
                </span>
                <p className="text-lg font-bold text-[#141C17] font-mono">
                  {formatRupees(insightsData.summary.comparison.previousSpendingInRupees)}
                </p>
              </div>

              <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl space-y-1">
                <span className="text-xs text-[#556159] font-medium block">
                  Difference
                </span>
                <div className="flex items-center gap-1.5">
                  {insightsData.summary.comparison.direction === 'increased' ? (
                    <TrendingUp className="w-4 h-4 text-[#C24141] shrink-0" />
                  ) : insightsData.summary.comparison.direction === 'decreased' ? (
                    <TrendingDown className="w-4 h-4 text-[#1B6E4A] shrink-0" />
                  ) : (
                    <Minus className="w-4 h-4 text-[#556159] shrink-0" />
                  )}
                  <p
                    className={`text-lg font-bold font-mono ${
                      insightsData.summary.comparison.direction === 'increased'
                        ? 'text-[#C24141]'
                        : insightsData.summary.comparison.direction === 'decreased'
                        ? 'text-[#1B6E4A]'
                        : 'text-[#141C17]'
                    }`}
                  >
                    {insightsData.summary.comparison.direction === 'increased' ? '+' : insightsData.summary.comparison.direction === 'decreased' ? '-' : ''}
                    {formatRupees(insightsData.summary.comparison.differenceInRupees)}
                  </p>
                </div>
              </div>
            </div>

            <p className="text-xs text-[#556159] pt-1">
              <span className="font-semibold text-[#141C17]">Context:</span> {insightsData.summary.comparison.statusText}
            </p>
          </div>

          {/* 5. Charts & Analytics Grid (Category Breakdown / Where It Went & Monthly Trend) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Where It Went / Category Breakdown Card with SVG Donut */}
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-6 shadow-xs space-y-5 hover:border-[#CBD5D0] transition-colors">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#141C17]">
                    Where it went
                  </h3>
                  <p className="text-xs text-[#556159] mt-0.5">
                    Click any slice or category to filter transactions below
                  </p>
                </div>
                <span className="text-xs bg-[#F8FAFC] text-[#556159] px-2.5 py-1 rounded-lg border border-[#E2E8E4] font-semibold">
                  {insightsData.period.label}
                </span>
              </div>

              {/* SVG Donut Chart + Center Label */}
              {insightsData.categoryBreakdown.length > 0 ? (
                <div className="flex flex-col sm:flex-row items-center justify-around gap-6 py-2">
                  <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90 transform" viewBox="0 0 100 100">
                      {/* Background track */}
                      <circle
                        cx="50"
                        cy="50"
                        r={donutRadius}
                        fill="transparent"
                        stroke={isDark ? '#23322A' : '#EFF3F1'}
                        strokeWidth="12"
                      />
                      {/* Category Slices */}
                      {(() => {
                        let accumulatedOffset = 0;
                        return insightsData.categoryBreakdown.map((cat, idx) => {
                          const strokeLength = (cat.percentage / 100) * donutCircumference;
                          const currentOffset = accumulatedOffset;
                          accumulatedOffset += strokeLength;
                          const isSelected = selectedCategoryFilter === cat.category;

                          return (
                            <circle
                              key={idx}
                              cx="50"
                              cy="50"
                              r={donutRadius}
                              fill="transparent"
                              stroke={resolveChartColor(cat.color, isDark)}
                              strokeWidth={isSelected ? '15' : '12'}
                              strokeDasharray={`${strokeLength} ${donutCircumference}`}
                              strokeDashoffset={-currentOffset}
                              onClick={() =>
                                setSelectedCategoryFilter((prev) => (prev === cat.category ? null : cat.category))
                              }
                              className="transition-all duration-300 cursor-pointer hover:opacity-85"
                            />
                          );
                        });
                      })()}
                    </svg>

                    {/* Donut Center Display */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none p-2">
                      <span className="text-xs font-bold text-[#556159] uppercase tracking-wider">
                        Total spent
                      </span>
                      <span className="text-base font-extrabold text-[#141C17] font-mono tracking-tight leading-tight">
                        {formatShortRupees(insightsData.summary.totalPersonalSpendingInRupees)}
                      </span>
                    </div>
                  </div>

                  {/* Category Legend with percentage pills */}
                  <div className="flex-1 w-full space-y-1.5">
                    {insightsData.categoryBreakdown.map((cat, idx) => {
                      const isSelected = selectedCategoryFilter === cat.category;
                      return (
                        <div
                          key={idx}
                          onClick={() =>
                            setSelectedCategoryFilter((prev) => (prev === cat.category ? null : cat.category))
                          }
                          className={`flex items-center justify-between text-xs py-1.5 px-2.5 rounded-xl cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#EAF7EE] border border-[#CDEED6]'
                              : 'hover:bg-[#F8FAFC] border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                              style={{ backgroundColor: resolveChartColor(cat.color, isDark) }}
                            />
                            <span className="font-semibold text-[#141C17] truncate">
                              {cat.category}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 ml-2">
                            <span className="font-mono font-bold text-[#141C17]">
                              {formatRupees(cat.amountInRupees)}
                            </span>
                            <span className="font-mono text-[#556159] w-10 text-right text-xs">
                              {cat.percentage}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#556159] text-center py-8">
                  No categorized spending recorded for this period.
                </p>
              )}
            </div>

            {/* Monthly Spending Trend Card */}
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-6 shadow-xs space-y-4 hover:border-[#CBD5D0] transition-colors flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#141C17]">
                      Monthly Spending Trend
                    </h3>
                    <p className="text-xs text-[#556159] mt-0.5">
                      Personal expenditure trajectory across past 6 months
                    </p>
                  </div>
                  <span className="text-xs bg-[#F8FAFC] text-[#556159] px-2.5 py-1 rounded-lg border border-[#E2E8E4] font-semibold">
                    6 Months
                  </span>
                </div>

                {/* Trajectory Bar Chart */}
                <div className="pt-6 pb-2">
                  <div className="grid grid-cols-6 gap-1.5 sm:gap-3 items-end h-36 border-b border-[#E2E8E4] pb-2">
                    {insightsData.monthlyTrend.months.map((m, idx) => {
                      const heightPercent =
                        m.amountInRupees > 0
                          ? Math.max(15, Math.round((m.amountInRupees / maxTrendAmount) * 100))
                          : 4;

                      return (
                        <div
                          key={idx}
                          className="flex flex-col items-center h-full justify-end group"
                        >
                          <span className="text-xs font-bold font-mono text-[#141C17] mb-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            {m.amountInRupees > 0 ? formatShortRupees(m.amountInRupees) : '₹0'}
                          </span>
                          <div className="w-full max-w-[48px] bg-[#EFF3F1] rounded-t-xl h-24 flex items-end overflow-hidden p-0.5">
                            <div
                              style={{ height: `${heightPercent}%` }}
                              className={`w-full rounded-t-lg transition-all duration-300 ${
                                m.isCurrentMonth
                                  ? 'bg-[#18231E]'
                                  : m.amountInRupees > 0
                                  ? 'bg-[#1B6E4A] group-hover:bg-[#145639]'
                                  : 'bg-[#CBD5E1]'
                              }`}
                            />
                          </div>
                          <span className="text-xs font-medium text-[#556159] mt-2 truncate w-full text-center">
                            {m.month.split(' ')[0]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Insufficient History Notice */}
                {insightsData.monthlyTrend.insufficientHistory && insightsData.monthlyTrend.notice && (
                  <div className="mt-3 p-3 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex items-center gap-2 text-xs text-[#556159]">
                    <Info className="w-4 h-4 text-[#1B6E4A] shrink-0" />
                    <span>{insightsData.monthlyTrend.notice}</span>
                  </div>
                )}
              </div>

              <div className="text-xs text-[#556159] pt-2 border-t border-[#EFF3F1] flex items-center justify-between">
                <span>Dark card bar indicates current month</span>
                <span>Values based on recorded personal shares</span>
              </div>
            </div>
          </div>

          {/* 6. Recent Spending Summary Table with Drill-down Support */}
          <div className="bg-white border border-[#E2E8E4] rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#141C17]">
                    Recent Spending Summary
                  </h3>
                  {selectedCategoryFilter && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B6E4A] bg-[#EAF7EE] px-2.5 py-0.5 rounded-lg border border-[#CDEED6]">
                      <Layers className="w-3 h-3" />
                      Filter: {selectedCategoryFilter}
                      <button
                        type="button"
                        onClick={() => setSelectedCategoryFilter(null)}
                        className="ml-1 hover:text-[#C24141] cursor-pointer"
                        title="Clear filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#556159] mt-0.5">
                  Latest recorded expense entries in {insightsData.period.label}
                </p>
              </div>

              {onNavigateToTab && (
                <button
                  type="button"
                  onClick={() => onNavigateToTab('transactions')}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1B6E4A] hover:text-[#145639] transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <span>View All in Transactions</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {drillDownExpenses.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8E4] text-xs font-bold text-[#556159] uppercase tracking-wider bg-[#F8FAFC]">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Merchant / Payee</th>
                      <th className="py-2.5 px-3">Item / Description</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-right">Personal Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF3F1] text-sm">
                    {drillDownExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3 px-3 text-[#556159] font-medium whitespace-nowrap">
                          {exp.formattedDate}
                        </td>
                        <td className="py-3 px-3 font-semibold text-[#141C17] whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Store className="w-3.5 h-3.5 text-[#8A958E] shrink-0" />
                            <span>{exp.merchant}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#141C17] whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <ShoppingBag className="w-3.5 h-3.5 text-[#8A958E] shrink-0" />
                            <span>{exp.item}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-medium bg-[#EFF3F1] text-[#141C17]">
                            <Tag className="w-3 h-3 text-[#556159]" />
                            {exp.category}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-[#141C17] whitespace-nowrap">
                          {formatRupees(exp.personalAmountInRupees)}
                          {exp.isSplit && (
                            <span
                              className="ml-2 text-xs text-[#1B6E4A] font-sans font-medium"
                              title={`Total bill: ${formatRupees(exp.totalAmountInRupees)}${
                                exp.payerType === 'OTHER' ? ' (Paid by friend, added to your dues)' : ''
                              }`}
                            >
                              (Split{exp.payerType === 'OTHER' ? ' • Friend Paid' : ''})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-[#556159] text-center py-6">
                No expenses matching the selected category filter.
              </p>
            )}
          </div>
        </>
      )}

      {/* Budget Setup / Edit Modal */}
      {isBudgetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white border border-[#E2E8E4] rounded-2xl p-6 max-w-md w-full shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E2E8E4]">
              <div className="flex items-center gap-2">
                <PieChart className="w-5 h-5 text-[#1B6E4A]" />
                <h3 className="text-base font-bold text-[#141C17]">
                  Configure Monthly Budget Target
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsBudgetModalOpen(false)}
                aria-label="Close"
                className="tap-target text-[#8A958E] hover:text-[#141C17] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#556159] leading-relaxed">
              Set a monthly limit for your personal share. It applies to every month that does not have its own plan in Budgets.
            </p>

            <form onSubmit={handleSaveBudget} className="space-y-4 pt-1">
              <div>
                <label htmlFor="budget-amount" className="block text-xs font-bold text-[#141C17] uppercase tracking-wider mb-1">
                  Monthly Budget Limit (in ₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#8A958E]">
                    ₹
                  </span>
                  <input
                    id="budget-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder="e.g. 25000"
                    value={budgetInputRupees}
                    onChange={(e) => setBudgetInputRupees(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 text-base font-bold font-mono text-[#141C17] bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsBudgetModalOpen(false)}
                  disabled={budgetSaving}
                  className="px-4 py-2 text-xs font-semibold text-[#556159] hover:text-[#141C17] hover:bg-[#EFF3F1] rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={budgetSaving}
                  className="px-5 py-2.5 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {budgetSaving ? 'Saving...' : 'Save Budget Target'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

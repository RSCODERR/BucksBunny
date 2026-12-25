import React, { useState, useEffect, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Edit3,
  PieChart,
  Sparkles,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Calendar,
  TrendingUp,
  TrendingDown,
  Utensils,
  Car,
  ShoppingBag,
  Zap,
  Film,
  HeartPulse,
  BookOpen,
  Receipt,
  ChevronDown,
  ChevronUp,
  Info,
  Clock,
} from 'lucide-react';
import {
  budgetService,
  BudgetData,
  BudgetAdviceResponse,
  BudgetHistoryItem,
  BudgetHistoryResponse,
} from '../services/budgetService';
import { ExpenseCategory } from '../services/expenseService';
import { BudgetPlannerModal } from '../components/budgets/BudgetPlannerModal';

interface BudgetsProps {
  onOpenAddExpense: () => void;
  refreshTrigger: number;
}

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1, 1);
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

function formatRupees(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

function getCategoryVisual(category: ExpenseCategory) {
  switch (category) {
    case 'Food & Dining':
      return { Icon: Utensils, bg: 'bg-[#FFFBEB]', text: 'text-[#B87A00]', border: 'border-[#FDE68A]' };
    case 'Transport':
      return { Icon: Car, bg: 'bg-[#EBF5FB]', text: 'text-[#1E6EA7]', border: 'border-[#CFE4F5]' };
    case 'Shopping':
      return { Icon: ShoppingBag, bg: 'bg-[#FDF2F4]', text: 'text-[#C0392B]', border: 'border-[#F8D7DA]' };
    case 'Bills & Utilities':
      return { Icon: Zap, bg: 'bg-[#EAF7EE]', text: 'text-[#1B6E4A]', border: 'border-[#CDEED6]' };
    case 'Entertainment':
      return { Icon: Film, bg: 'bg-[#EDF1EF]', text: 'text-[#475569]', border: 'border-[#E2E8E4]' };
    case 'Health':
      return { Icon: HeartPulse, bg: 'bg-[#FEF2F2]', text: 'text-[#C24141]', border: 'border-[#FECACA]' };
    case 'Education':
      return { Icon: BookOpen, bg: 'bg-[#EBF5FB]', text: 'text-[#1E6EA7]', border: 'border-[#CFE4F5]' };
    default:
      return { Icon: Receipt, bg: 'bg-[#F8FAFC]', text: 'text-[#556159]', border: 'border-[#E2E8E4]' };
  }
}

export const Budgets: React.FC<BudgetsProps> = ({ onOpenAddExpense, refreshTrigger }) => {
  const currentMonthKey = getCurrentMonthKey();
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(currentMonthKey);

  const [workspace, setWorkspace] = useState<BudgetData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [advice, setAdvice] = useState<BudgetAdviceResponse['data']['advice']>(null);
  const [adviceLoading, setAdviceLoading] = useState<boolean>(false);

  const [historyData, setHistoryData] = useState<BudgetHistoryResponse['data'] | null>(null);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const [isPlannerOpen, setIsPlannerOpen] = useState<boolean>(false);
  const [plannerInitialStep, setPlannerInitialStep] = useState<1 | 2>(1);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const fetchBudgetWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await budgetService.getBudget(selectedMonthKey);
      setWorkspace(res.data);

      if (res.data.isConfigured && res.data.budget?.hasCategoryAllocations) {
        setAdviceLoading(true);
        budgetService
          .getBudgetAdvice(selectedMonthKey)
          .then((advRes) => setAdvice(advRes.data.advice))
          .catch(() => setAdvice(null))
          .finally(() => setAdviceLoading(false));
      } else {
        setAdvice(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load budget data.');
    } finally {
      setLoading(false);
    }
  }, [selectedMonthKey]);

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await budgetService.getBudgetHistory();
      setHistoryData(res.data);
    } catch {
      setHistoryData(null);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBudgetWorkspace();
  }, [fetchBudgetWorkspace, refreshTrigger]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory, refreshTrigger]);

  const handleOpenPlanner = (step: 1 | 2 = 1) => {
    setPlannerInitialStep(step);
    setIsPlannerOpen(true);
  };

  const handleBudgetSaved = (updated: BudgetData) => {
    setWorkspace(updated);
    setSuccessBanner(`Budget saved for ${updated.period?.label || formatMonthLabel(selectedMonthKey)}.`);
    fetchHistory();
    if (updated.budget?.hasCategoryAllocations) {
      setAdviceLoading(true);
      budgetService
        .getBudgetAdvice(selectedMonthKey)
        .then((advRes) => setAdvice(advRes.data.advice))
        .catch(() => setAdvice(null))
        .finally(() => setAdviceLoading(false));
    }
    setTimeout(() => setSuccessBanner(null), 5000);
  };

  const periodLabel = workspace?.period?.label || formatMonthLabel(selectedMonthKey);
  const isCurrentPeriod = selectedMonthKey === currentMonthKey;

  const renderStatusBadge = (status: 'within' | 'warning' | 'exceeded') => {
    if (status === 'exceeded') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-[#FDF2F2] text-[#C24141] border border-[#F9D2D2]">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span>Exceeded</span>
        </span>
      );
    }
    if (status === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-[#FEF6EE] text-[#C26118] border border-[#FDE68A]">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>Approaching</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-[#EAF7EE] text-[#1B6E4A] border border-[#CDEED6]">
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>On track</span>
      </span>
    );
  };

  const renderDaysRemainingText = () => {
    const timing = workspace?.periodTiming;
    if (!timing) return null;
    if (timing.isCurrentMonth) {
      return `${timing.daysRemaining} ${timing.daysRemaining === 1 ? 'day' : 'days'} remaining`;
    }
    if (timing.isPastMonth) {
      return 'Period completed';
    }
    return `${timing.totalDaysInMonth} days in upcoming month`;
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* A. Budget Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#141C17] tracking-tight">
            Budgets
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[#556159] mt-0.5">
            Plan your monthly spending and stay in control of where your money goes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Month / Year Period Switcher */}
          <div className="inline-flex items-center bg-white border border-[#E2E8E4] rounded-xl p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setSelectedMonthKey(shiftMonthKey(selectedMonthKey, -1))}
              className="p-1.5 text-[#556159] hover:text-[#141C17] hover:bg-[#F8FAFC] rounded-lg transition-colors cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-2 sm:px-3 py-1 flex items-center gap-1.5 text-xs font-bold text-[#141C17] min-w-[110px] sm:min-w-[130px] justify-center">
              <Calendar className="w-3.5 h-3.5 text-[#1B6E4A]" />
              <span>{periodLabel}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMonthKey(shiftMonthKey(selectedMonthKey, 1))}
              className="p-1.5 text-[#556159] hover:text-[#141C17] hover:bg-[#F8FAFC] rounded-lg transition-colors cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {!isCurrentPeriod && (
            <button
              type="button"
              onClick={() => setSelectedMonthKey(currentMonthKey)}
              className="px-3 py-2 bg-white hover:bg-[#F8FAFC] text-[#141C17] border border-[#E2E8E4] rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Current Month
            </button>
          )}

          <button
            type="button"
            onClick={() => handleOpenPlanner(workspace?.isConfigured ? 2 : 1)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            {workspace?.isConfigured ? (
              <>
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Budget</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>Create Budget</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Success Toast */}
      {successBanner && (
        <div className="p-3.5 bg-[#EAF7EE] border border-[#CDEED6] rounded-xl text-xs font-semibold text-[#1B6E4A] flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      {/* Loading State */}
      {loading && !workspace ? (
        <div className="p-12 flex flex-col items-center justify-center min-h-[340px] text-center bg-white border border-[#E2E8E4] rounded-2xl shadow-xs">
          <RefreshCw className="w-7 h-7 text-[#1B6E4A] animate-spin mb-3" />
          <p className="text-sm font-bold text-[#141C17]">Loading budget workspace...</p>
          <p className="text-xs text-[#556159] mt-1">
            Calculating spending shares and historical category averages.
          </p>
        </div>
      ) : error ? (
        <div className="p-8 bg-white border border-[#E2E8E4] rounded-2xl text-center space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-[#FDF2F2] text-[#C24141] flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-[#141C17]">Could not load Budgets</h3>
          <p className="text-xs text-[#556159] max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={fetchBudgetWorkspace}
            className="px-4 py-2 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            Try Again
          </button>
        </div>
      ) : !workspace?.isConfigured ? (
        /* Unconfigured Month Onboarding State */
        <div className="bg-white border border-[#E2E8E4] rounded-2xl p-6 sm:p-10 shadow-xs space-y-6">
          <div className="max-w-xl mx-auto text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center text-[#1B6E4A]">
              <PieChart className="w-6 h-6" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#141C17]">
              No budget set for {periodLabel}
            </h2>
            <p className="text-xs sm:text-sm text-[#556159] leading-relaxed">
              Enter a single monthly limit and BucksBunny will analyze your actual spending shares and category history to suggest a tailored distribution you can customize before saving.
            </p>

            {workspace && workspace.spentInPaise > 0 && (
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl text-xs text-[#141C17] inline-flex items-center gap-2">
                <Info className="w-4 h-4 text-[#1B6E4A] shrink-0" />
                <span>
                  You have already recorded{' '}
                  <strong className="font-mono">{formatRupees(workspace.spentInRupees)}</strong> in personal spending across{' '}
                  {workspace.actualSpending?.transactionCount || 0} transaction(s) in {periodLabel}.
                </span>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => handleOpenPlanner(1)}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Create {periodLabel} Budget</span>
              </button>
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#F8FAFC] hover:bg-[#EFF3F1] text-[#141C17] border border-[#E2E8E4] text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Record Expense</span>
              </button>
            </div>
          </div>

          {workspace?.historySummary && workspace.historySummary.hasSufficientHistory && (
            <div className="max-w-2xl mx-auto p-4 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="text-[#556159]">
                Historical baseline ready: <strong className="text-[#141C17]">{workspace.historySummary.monthsAnalyzedCount} month(s)</strong> analyzed ({workspace.historySummary.totalExpenseCount} records).
              </span>
              <span className="font-mono font-bold text-[#1B6E4A]">
                Avg: {formatRupees(workspace.historySummary.averageMonthlyTotalRupees)}/mo
              </span>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* B. Monthly Budget Overview */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Featured Dark Summary Card */}
            <div className="xl:col-span-5 bg-[#15241C] text-white border border-[#23352A] rounded-2xl p-6 shadow-xs flex flex-col justify-between space-y-5 relative overflow-hidden">
              <div className="w-28 h-28 rounded-full bg-[#1F3D2E] opacity-40 absolute -top-8 -right-8 pointer-events-none" />

              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#8B9D93]">
                    Monthly Budget ({periodLabel})
                  </span>
                  <div className="text-3xl font-extrabold font-mono text-white mt-1">
                    {formatRupees(workspace.budgetLimitInRupees)}
                  </div>
                </div>
                {workspace.budget?.allocationMeta?.mode && (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#1F3D2E] text-[#CDEED6] capitalize shrink-0">
                    {workspace.budget.allocationMeta.mode === 'ai'
                      ? 'AI Plan'
                      : workspace.budget.allocationMeta.mode === 'hybrid'
                      ? 'AI + Custom'
                      : workspace.budget.allocationMeta.mode === 'starter'
                      ? 'Starter Plan'
                      : 'Custom Plan'}
                  </span>
                )}
              </div>

              {/* Overall Consumption Progress Bar */}
              <div className="relative z-10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#C8D5CE]">Budget consumed</span>
                  <span className="font-mono font-bold text-white">
                    {workspace.percentageConsumed}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-[#23352A] rounded-full overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, Math.max(0, workspace.percentageConsumed))}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${
                      workspace.status === 'exceeded'
                        ? 'bg-[#C24141]'
                        : workspace.status === 'warning'
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#34D399]'
                    }`}
                  />
                </div>
              </div>

              <div className="relative z-10 pt-2 border-t border-[#23352A] flex items-center justify-between text-xs text-[#A9B9B0]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#34D399]" />
                  <span>{renderDaysRemainingText()}</span>
                </span>
                <span>Personal shares only</span>
              </div>
            </div>

            {/* Right 3 Metric Cards */}
            <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Spent */}
              <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs @container flex flex-col justify-between space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#7A867E]">
                    Spent
                  </span>
                  <span className="text-xs font-medium text-[#556159]">
                    {workspace.actualSpending?.transactionCount || 0} entries
                  </span>
                </div>
                <div className="stat-amount font-extrabold font-mono text-[#141C17]">
                  {formatRupees(workspace.spentInRupees)}
                </div>
                <p className="text-xs text-[#7A867E]">
                  Excludes friend split shares & repayments
                </p>
              </div>

              {/* Remaining or Exceeded */}
              <div
                className={`bg-white border rounded-2xl p-5 shadow-xs @container flex flex-col justify-between space-y-3 ${
                  workspace.status === 'exceeded' ? 'border-[#F9D2D2]' : 'border-[#E2E8E4]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#7A867E]">
                    {workspace.remainingInPaise < 0 ? 'Exceeded By' : 'Remaining'}
                  </span>
                  {workspace.status !== 'none' && renderStatusBadge(workspace.status)}
                </div>
                <div
                  className={`stat-amount font-extrabold font-mono ${
                    workspace.remainingInPaise < 0
                      ? 'text-[#C24141]'
                      : workspace.status === 'warning'
                      ? 'text-[#C26118]'
                      : 'text-[#1B6E4A]'
                  }`}
                >
                  {formatRupees(Math.abs(workspace.remainingInRupees))}
                </div>
                <p className="text-xs text-[#7A867E]">
                  {workspace.remainingInPaise < 0
                    ? 'Spending exceeded monthly limit'
                    : 'Available for rest of period'}
                </p>
              </div>

              {/* Fixed & Goal Snapshot */}
              <div className="sm:col-span-2 lg:col-span-1 bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#7A867E]">
                    Plan Details
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenPlanner(1)}
                    className="tap-target text-xs font-semibold text-[#1B6E4A] hover:underline cursor-pointer"
                  >
                    Update
                  </button>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#556159]">Fixed costs:</span>
                    <span className="font-mono font-bold text-[#141C17]">
                      {workspace.budget?.fixedExpenses?.length
                        ? formatRupees(
                            workspace.budget.fixedExpenses.reduce((s, f) => s + f.amountInRupees, 0)
                          )
                        : 'None entered'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#556159]">Goal:</span>
                    <span className="font-semibold text-[#141C17] truncate max-w-[130px]">
                      {workspace.budget?.goal?.targetSavingsInRupees
                        ? `Save ${formatRupees(workspace.budget.goal.targetSavingsInRupees)}`
                        : workspace.budget?.goal?.type || 'Not set'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#7A867E]">
                  Version {workspace.budget?.version || 1}
                </p>
              </div>
            </div>
          </div>

          {/* Prompt if legacy scalar budget has no category breakdown yet */}
          {workspace.budget && !workspace.budget.hasCategoryAllocations && (
            <div className="p-4 bg-[#FEF6EE] border border-[#FDE68A] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[#141C17]">
                <AlertCircle className="w-4 h-4 text-[#C26118] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Category allocations are not configured yet</p>
                  <p className="text-[#556159] mt-0.5">
                    Distribute your {formatRupees(workspace.budgetLimitInRupees)} limit across spending categories to unlock category progress bars and tailored advice.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleOpenPlanner(1)}
                className="px-4 py-2 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl shrink-0 cursor-pointer"
              >
                Allocate Categories
              </button>
            </div>
          )}

          {/* C. Category Allocations Grid */}
          {workspace.budget?.hasCategoryAllocations && (
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#EFF3F1]">
                <div>
                  <h2 className="text-base font-bold text-[#141C17]">Category Allocations</h2>
                  <p className="text-xs text-[#556159] mt-0.5">
                    All {workspace.budget.categoryBreakdown.length} categories reconcile to{' '}
                    <span className="font-mono font-semibold text-[#141C17]">
                      {formatRupees(workspace.budgetLimitInRupees)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenPlanner(2)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#F8FAFC] hover:bg-[#EFF3F1] text-[#141C17] border border-[#E2E8E4] rounded-xl text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#1B6E4A]" />
                  <span>Edit Allocations</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {workspace.budget.categoryBreakdown.map((cat) => {
                  const { Icon, bg, text, border } = getCategoryVisual(cat.category);
                  const barWidth = Math.min(100, Math.max(0, cat.percentageConsumed));

                  return (
                    <div
                      key={cat.category}
                      className={`p-4 rounded-2xl border transition-colors space-y-3 ${
                        cat.status === 'exceeded'
                          ? 'bg-[#FDF2F2]/40 border-[#F9D2D2]'
                          : 'bg-[#F8FAFC]/60 border-[#E2E8E4] hover:border-[#CBD5D0]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl ${bg} ${text} border ${border} flex items-center justify-center shrink-0`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-[#141C17] truncate">
                              {cat.category}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-3 text-xs text-[#556159]">
                              <span className="whitespace-nowrap">
                                {cat.transactionCount} {cat.transactionCount === 1 ? 'entry' : 'entries'}
                              </span>
                              {cat.historicalAverageInRupees > 0 && (
                                <span className="whitespace-nowrap">
                                  Avg {formatRupees(cat.historicalAverageInRupees)}/mo
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0">{renderStatusBadge(cat.status)}</div>
                      </div>

                      {/* Numbers Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-2.5 text-xs">
                        <div className="flex items-center justify-between sm:block">
                          <span className="text-xs text-[#7A867E] block">Allocated</span>
                          <span className="font-mono font-bold text-[#141C17]">
                            {formatRupees(cat.allocatedInRupees)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between sm:block">
                          <span className="text-xs text-[#7A867E] block">Spent</span>
                          <span className="font-mono font-bold text-[#141C17]">
                            {formatRupees(cat.spentInRupees)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between sm:block sm:text-right">
                          <span className="text-xs text-[#7A867E] block">
                            {cat.remainingInPaise < 0 ? 'Over by' : 'Remaining'}
                          </span>
                          <span
                            className={`font-mono font-bold ${
                              cat.remainingInPaise < 0
                                ? 'text-[#C24141]'
                                : cat.status === 'warning'
                                ? 'text-[#C26118]'
                                : 'text-[#1B6E4A]'
                            }`}
                          >
                            {formatRupees(Math.abs(cat.remainingInRupees))}
                          </span>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="space-y-1">
                        <div className="w-full h-2 bg-[#E2E8E4] rounded-full overflow-hidden">
                          <div
                            style={{ width: `${barWidth}%` }}
                            className={`h-full rounded-full transition-all duration-300 ${
                              cat.status === 'exceeded'
                                ? 'bg-[#C24141]'
                                : cat.status === 'warning'
                                ? 'bg-[#C26118]'
                                : 'bg-[#1B6E4A]'
                            }`}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs text-[#556159]">
                          <span>{cat.percentageConsumed}% consumed</span>
                          {cat.trendDirection !== 'stable' && cat.trendPercentage !== null && (
                            <span className="inline-flex items-center gap-0.5 font-medium">
                              {cat.trendDirection === 'up' ? (
                                <TrendingUp className="w-3 h-3 text-[#C26118]" />
                              ) : (
                                <TrendingDown className="w-3 h-3 text-[#1B6E4A]" />
                              )}
                              <span>
                                {cat.trendPercentage > 0 ? `+${cat.trendPercentage}%` : `${cat.trendPercentage}%`} vs prior mo
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* D. Bunny's Budget Advice */}
          {workspace.budget?.hasCategoryAllocations && (
            <div className="bg-[#15241C] text-white border border-[#23352A] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#23352A]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 shrink-0 rounded-xl bg-[#1F3D2E] flex items-center justify-center text-[#34D399]">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white">Bunny's Budget Advice</h2>
                    <p className="text-xs text-[#A9B9B0]">
                      Grounded analysis of your allocations, spending pace, and history
                    </p>
                  </div>
                </div>

                {advice && (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#1F3D2E] text-[#CDEED6] self-start sm:self-auto">
                    {advice.source === 'ai' ? 'AI Advisor' : 'Calculated from your entries'}
                  </span>
                )}
              </div>

              {adviceLoading ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#A9B9B0]">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#34D399]" />
                  <span>Reviewing allocations and historical trends...</span>
                </div>
              ) : advice ? (
                <div className="space-y-4">
                  {advice.notice && (
                    <p className="text-xs text-[#FCD34D]">
                      {advice.notice}
                      {advice.source !== 'ai' && ' This advice is calculated from your entries.'}
                    </p>
                  )}
                  <p className="text-sm text-[#E5EDE8] leading-relaxed">
                    {advice.summary}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {advice.sections.map((sec) => (
                      <div
                        key={sec.id}
                        className="p-4 rounded-xl bg-[#1C2F25] border border-[#2A4235] space-y-1.5"
                      >
                        <h3 className="text-sm font-bold text-[#CDEED6]">{sec.title}</h3>
                        <p className="text-sm text-[#C8D5CE] leading-relaxed">{sec.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#A9B9B0]">
                  Budget advice could not be loaded right now. Your spending metrics above remain up to date.
                </p>
              )}
            </div>
          )}
        </>
      )}

      {/* E. Budget History */}
      <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#EFF3F1]">
          <div>
            <h2 className="text-base font-bold text-[#141C17]">Budget History</h2>
            <p className="text-xs text-[#556159] mt-0.5">
              Compare past monthly budgets against actual personal spending. Records are retained across months.
            </p>
          </div>
          {historyData?.mostExceededCategories && historyData.mostExceededCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[#556159] font-medium">Repeat over-limit:</span>
              {historyData.mostExceededCategories.slice(0, 2).map((item) => (
                <span
                  key={item.category}
                  className="px-2 py-0.5 rounded-lg bg-[#FDF2F2] text-[#C24141] border border-[#F9D2D2] font-semibold"
                >
                  {item.category} ({item.exceededCount}/{item.monthsTracked}m)
                </span>
              ))}
            </div>
          )}
        </div>

        {historyLoading && !historyData ? (
          <div className="py-6 text-center text-xs text-[#556159]">Loading history...</div>
        ) : !historyData || historyData.history.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#556159]">
            No saved monthly budgets in history yet. Saved monthly plans stay here for future comparison.
          </div>
        ) : (
          <div className="divide-y divide-[#EFF3F1]">
            {historyData.history.map((item: BudgetHistoryItem) => {
              const isExpanded = expandedHistoryId === item.id;
              return (
                <div key={item.id} className="py-3 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedMonthKey(item.monthKey)}
                        className="text-sm font-bold text-[#141C17] hover:text-[#1B6E4A] transition-colors cursor-pointer"
                      >
                        {item.label}
                      </button>
                      {renderStatusBadge(item.status)}
                      {item.exceededCategoriesCount > 0 && (
                        <span className="text-xs text-[#C24141] font-medium">
                          {item.exceededCategoriesCount} category limit(s) exceeded
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 text-xs">
                      <div>
                        <span className="text-[#7A867E]">Spent </span>
                        <span className="font-mono font-bold text-[#141C17]">
                          {formatRupees(item.spentInRupees)}
                        </span>
                        <span className="text-[#7A867E]"> / {formatRupees(item.budgetLimitInRupees)}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(isExpanded ? null : item.id)}
                        className="tap-target inline-flex items-center gap-1 text-xs font-semibold text-[#1B6E4A] hover:underline cursor-pointer"
                      >
                        <span>{isExpanded ? 'Hide' : 'Breakdown'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
                      {item.categories.map((cat) => (
                        <div
                          key={cat.category}
                          className="p-3 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#141C17] truncate">{cat.category}</span>
                            <span
                              className={`text-xs font-bold ${
                                cat.status === 'exceeded'
                                  ? 'text-[#C24141]'
                                  : cat.status === 'warning'
                                  ? 'text-[#C26118]'
                                  : 'text-[#1B6E4A]'
                              }`}
                            >
                              {cat.percentageConsumed}%
                            </span>
                          </div>
                          <div className="font-mono text-xs text-[#556159]">
                            {formatRupees(cat.spentInRupees)} / {formatRupees(cat.allocatedInRupees)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Budget Planner & Category Editor Modal */}
      <BudgetPlannerModal
        isOpen={isPlannerOpen}
        onClose={() => setIsPlannerOpen(false)}
        monthKey={selectedMonthKey}
        periodLabel={periodLabel}
        existingWorkspace={workspace}
        initialFocusStep={plannerInitialStep}
        onSaved={handleBudgetSaved}
      />
    </div>
  );
};

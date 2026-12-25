import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Minus,
  PieChart,
  Wallet,
  Sparkles,
  Tag,
} from 'lucide-react';
import { insightsService, OverviewInsightsData } from '../../services/insightsService';

interface SpendingInsightsSectionProps {
  onNavigateToTab?: (tab: 'overview' | 'transactions' | 'debts' | 'people' | 'budgets' | 'insights' | 'settings') => void;
  onOpenAddExpense?: () => void;
  refreshTrigger?: number;
}

/** Red for overspending, green for good news, amber for everything else. */
const badgeTone = (type: string, badgeText = ''): string => {
  const value = parseFloat(badgeText);
  const isBad = (type === 'comparison' && value > 0) || (type === 'budget' && value > 100);
  const isGood = (type === 'comparison' && value < 0) || (type === 'budget' && value < 80);
  if (isBad) return 'bg-[#FEF2F2] text-[#C24141]';
  if (isGood) return 'bg-[#EAF7EE] text-[#1B6E4A]';
  return 'bg-[#FFFBEB] text-[#B87A00]';
};

export const SpendingInsightsSection: React.FC<SpendingInsightsSectionProps> = ({
  onNavigateToTab,
  refreshTrigger = 0,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<OverviewInsightsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchOverviewInsights = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await insightsService.getOverviewInsights();
      if (res.data) {
        setData(res.data);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to load spending insights.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverviewInsights();
  }, [fetchOverviewInsights, refreshTrigger]);

  const formatRupees = (amountInRupees: number) => {
    return (
      '₹' +
      amountInRupees.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  };

  const formatShortRupees = (amountInRupees: number) => {
    return '₹' + amountInRupees.toLocaleString('en-IN');
  };

  if (loading && !data) {
    return (
      <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-4 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="w-36 h-4 bg-[#EFF3F1] rounded" />
          <div className="w-24 h-4 bg-[#EFF3F1] rounded" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-[#F8FAFC] rounded-xl border border-[#E2E8E4]" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return null; // Fail quietly in overview so main financial cards are undisturbed
  }

  if (!data || !data.hasExpenses) {
    return null; // Overview already has an empty state when 0 transactions exist
  }

  return (
    <div className="space-y-4">
      {/* 2-Column Row: Left Indicators Card + Right Bunny's Take Featured Card (Matches UXpilot screenshot) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Quick Financial Indicators Card (7 cols) */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:border-[#CBD5D0] transition-colors">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#1B6E4A]" />
                <h3 className="text-sm font-bold text-[#141C17] uppercase tracking-wider">
                  Spending Indicators
                </h3>
                <span className="text-xs font-semibold text-[#1B6E4A] bg-[#EAF7EE] px-2 py-0.5 rounded-lg border border-[#CDEED6]">
                  {data.periodLabel}
                </span>
              </div>

              {onNavigateToTab && (
                <button
                  type="button"
                  onClick={() => onNavigateToTab('insights')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B6E4A] hover:text-[#145639] transition-colors cursor-pointer group"
                >
                  <span>Full insights</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </button>
              )}
            </div>

            {/* 4 Quick Indicators */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Indicator 1: Spending This Month */}
              <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex flex-col justify-between">
                <span className="text-xs font-bold text-[#7A867E] uppercase tracking-wider">
                  Spending This Cycle
                </span>
                <div className="my-1.5">
                  <span className="text-lg font-bold font-mono text-[#141C17]">
                    {formatRupees(data.spendingThisMonthInRupees)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  {data.comparison.percentageChange !== null ? (
                    <span
                      className={`inline-flex items-center gap-0.5 font-bold ${
                        data.comparison.direction === 'increased'
                          ? 'text-[#DC2626]'
                          : data.comparison.direction === 'decreased'
                          ? 'text-[#1B6E4A]'
                          : 'text-[#7A867E]'
                      }`}
                    >
                      {data.comparison.direction === 'increased' ? (
                        <TrendingUp className="w-3 h-3" />
                      ) : data.comparison.direction === 'decreased' ? (
                        <TrendingDown className="w-3 h-3" />
                      ) : (
                        <Minus className="w-3 h-3" />
                      )}
                      {data.comparison.percentageChange > 0 ? '+' : ''}
                      {data.comparison.percentageChange}%
                    </span>
                  ) : (
                    <span className="text-[#7A867E] italic">First cycle</span>
                  )}
                  <span className="text-[#7A867E]">vs last cycle</span>
                </div>
              </div>

              {/* Indicator 2: Cash Paid at Checkout */}
              <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex flex-col justify-between">
                <div className="flex items-center justify-between text-[#7A867E]">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Out-Of-Pocket Paid
                  </span>
                  <Wallet className="w-3.5 h-3.5 text-[#8C9890]" />
                </div>
                <div className="my-1.5">
                  <span className="text-lg font-bold font-mono text-[#141C17]">
                    {formatRupees(data.cashPaidThisMonthInRupees)}
                  </span>
                </div>
                <span className="text-xs text-[#7A867E]">
                  Upfront cash paid by you
                </span>
              </div>

              {/* Indicator 3: Top Spending Category */}
              <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex flex-col justify-between">
                <div className="flex items-center justify-between text-[#7A867E]">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Top Category
                  </span>
                  <Tag className="w-3.5 h-3.5 text-[#8C9890]" />
                </div>
                <div className="my-1.5">
                  <span className="text-sm font-bold text-[#141C17] truncate block">
                    {data.topCategory ? data.topCategory.category : 'None'}
                  </span>
                </div>
                <div className="text-xs text-[#7A867E] flex items-center justify-between">
                  {data.topCategory ? (
                    <>
                      <span className="font-mono text-[#141C17] font-semibold">
                        {formatShortRupees(data.topCategory.amountInRupees)}
                      </span>
                      <span className="font-bold text-[#1B6E4A]">
                        {data.topCategory.percentage}% of total
                      </span>
                    </>
                  ) : (
                    <span>No categories logged</span>
                  )}
                </div>
              </div>

              {/* Indicator 4: Budget Status */}
              <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex flex-col justify-between">
                <div className="flex items-center justify-between text-[#7A867E]">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Budget Target
                  </span>
                  <PieChart className="w-3.5 h-3.5 text-[#8C9890]" />
                </div>
                {data.budget && data.budget.isConfigured && data.budget.limitInRupees ? (
                  <>
                    <div className="my-1.5">
                      <span
                        className={`text-lg font-bold font-mono ${
                          data.budget.status === 'exceeded'
                            ? 'text-[#DC2626]'
                            : data.budget.status === 'warning'
                            ? 'text-[#D97706]'
                            : 'text-[#1B6E4A]'
                        }`}
                      >
                        {data.budget.percentageConsumed}%
                      </span>
                      <span className="text-xs text-[#7A867E] ml-1">consumed</span>
                    </div>
                    <span className="text-xs text-[#556159] truncate">
                      {data.budget.status === 'exceeded'
                        ? `Exceeded by ${formatShortRupees(Math.abs(data.budget.remainingInRupees || 0))}`
                        : `${formatShortRupees(data.budget.remainingInRupees || 0)} remaining`}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="my-1.5">
                      <span className="text-xs text-[#7A867E] italic">
                        Not configured
                      </span>
                    </div>
                    {onNavigateToTab ? (
                      <button
                        type="button"
                        onClick={() => onNavigateToTab('insights')}
                        className="tap-target text-xs font-semibold text-[#1B6E4A] hover:underline text-left cursor-pointer"
                      >
                        Set monthly limit →
                      </button>
                    ) : (
                      <span className="text-xs text-[#8C9890]">Optional target</span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: "Bunny's Take" Dark Card (5 cols, matches UXpilot reference) */}
        <div className="lg:col-span-5 bg-[#15241C] text-white rounded-2xl p-5 shadow-xs flex flex-col justify-between border border-[#23352A] relative overflow-hidden">
          {/* Subtle background glow */}
          <div className="w-36 h-36 rounded-full bg-[#1F3D2E] opacity-50 absolute -top-10 -right-10 pointer-events-none" />

          <div className="relative z-10 space-y-3.5">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#1B6E4A] text-white flex items-center justify-center shadow-xs">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-white tracking-tight">
                    Bunny's Take on {data.periodLabel}
                  </h3>
                  <p className="text-xs text-[#8B9D93]">Calculated from your verified ledger</p>
                </div>
              </div>
            </div>

            {/* Insight Bullet Blocks (from real backend actionable insights) */}
            <div className="space-y-2.5">
              {data.actionableInsights.length > 0 ? (
                data.actionableInsights.slice(0, 3).map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="p-3 rounded-xl bg-[#1D2E24] border border-[#2B4234] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-lg ${
                          badgeTone(item.type, item.badgeText)
                        }`}
                      >
                        {item.badgeText || (idx === 0 ? 'HEADS UP' : idx === 1 ? 'NICE WORK' : 'NOTE')}
                      </span>
                      <span className="text-xs font-bold text-white truncate">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-sm text-[#C8D5CE] leading-relaxed line-clamp-2">
                      {item.text}
                    </p>
                  </div>
                ))
              ) : (
                <div className="p-3.5 rounded-xl bg-[#1D2E24] border border-[#2B4234] text-xs text-[#8B9D93]">
                  Keep recording expenses to generate tailored spending trends and budget observations.
                </div>
              )}
            </div>
          </div>

          {/* Footer action */}
          {onNavigateToTab && (
            <div className="pt-3 border-t border-[#23352A] mt-3 relative z-10 flex items-center justify-between text-xs">
              <span className="text-xs text-[#8B9D93]">
                {data.actionableInsights.length} actionable {data.actionableInsights.length === 1 ? 'observation' : 'observations'}
              </span>
              <button
                type="button"
                onClick={() => onNavigateToTab('insights')}
                className="font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
              >
                <span>Full analysis</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

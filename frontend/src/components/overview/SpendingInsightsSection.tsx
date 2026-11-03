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
      <div className="bg-white border border-[#CBD5E1] rounded-xl p-5 shadow-xs space-y-4 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="w-36 h-4 bg-[#E2E8F0] rounded" />
          <div className="w-24 h-4 bg-[#E2E8F0] rounded" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-[#F8FAF9] rounded-lg border border-[#E2E8F0]" />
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
    <div className="bg-white border border-[#CBD5E1] rounded-xl p-5 shadow-xs space-y-4 hover:border-[#94A3B8] transition-colors">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#064E3B]" />
          <h3 className="text-sm font-bold text-[#111827] uppercase tracking-wider">
            Spending Insights
          </h3>
          <span className="text-[11px] font-semibold text-[#064E3B] bg-[#ECFDF5] px-2 py-0.5 rounded border border-[#A7F3D0]">
            {data.periodLabel}
          </span>
        </div>

        {onNavigateToTab && (
          <button
            type="button"
            onClick={() => onNavigateToTab('insights')}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#064E3B] hover:text-[#04392B] transition-colors cursor-pointer group"
          >
            <span>View all insights</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>
        )}
      </div>

      {/* A. Quick Financial Indicators Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Indicator 1: Spending This Month */}
        <div className="p-3 bg-[#F8FAF9] border border-[#E2E8F0] rounded-lg flex flex-col justify-between">
          <span className="text-[11px] font-bold text-[#4B5563] uppercase tracking-wider">
            Spending This Month
          </span>
          <div className="my-1">
            <span className="text-lg font-bold font-mono text-[#111827]">
              {formatRupees(data.spendingThisMonthInRupees)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px]">
            {data.comparison.percentageChange !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 font-bold ${
                  data.comparison.direction === 'increased'
                    ? 'text-[#DC2626]'
                    : data.comparison.direction === 'decreased'
                    ? 'text-[#059669]'
                    : 'text-[#6B7280]'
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
              <span className="text-[#6B7280] italic">First cycle</span>
            )}
            <span className="text-[#6B7280]">vs last month</span>
          </div>
        </div>

        {/* Indicator 2: Cash Paid at Checkout */}
        <div className="p-3 bg-[#F8FAF9] border border-[#E2E8F0] rounded-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#4B5563]">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Cash Paid
            </span>
            <Wallet className="w-3.5 h-3.5 text-[#9CA3AF]" />
          </div>
          <div className="my-1">
            <span className="text-lg font-bold font-mono text-[#111827]">
              {formatRupees(data.cashPaidThisMonthInRupees)}
            </span>
          </div>
          <span className="text-[11px] text-[#6B7280]">
            Out-of-pocket volume
          </span>
        </div>

        {/* Indicator 3: Top Spending Category */}
        <div className="p-3 bg-[#F8FAF9] border border-[#E2E8F0] rounded-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#4B5563]">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Top Category
            </span>
            <Tag className="w-3.5 h-3.5 text-[#9CA3AF]" />
          </div>
          <div className="my-1">
            <span className="text-sm font-bold text-[#111827] truncate block">
              {data.topCategory ? data.topCategory.category : 'None'}
            </span>
          </div>
          <div className="text-[11px] text-[#6B7280] flex items-center justify-between">
            {data.topCategory ? (
              <>
                <span className="font-mono text-[#111827] font-semibold">
                  {formatShortRupees(data.topCategory.amountInRupees)}
                </span>
                <span className="font-bold text-[#059669]">
                  {data.topCategory.percentage}% of total
                </span>
              </>
            ) : (
              <span>No categories logged</span>
            )}
          </div>
        </div>

        {/* Indicator 4: Budget Status */}
        <div className="p-3 bg-[#F8FAF9] border border-[#E2E8F0] rounded-lg flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#4B5563]">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Budget Target
            </span>
            <PieChart className="w-3.5 h-3.5 text-[#9CA3AF]" />
          </div>
          {data.budget && data.budget.isConfigured && data.budget.limitInRupees ? (
            <>
              <div className="my-1">
                <span
                  className={`text-lg font-bold font-mono ${
                    data.budget.status === 'exceeded'
                      ? 'text-[#DC2626]'
                      : data.budget.status === 'warning'
                      ? 'text-[#D97706]'
                      : 'text-[#059669]'
                  }`}
                >
                  {data.budget.percentageConsumed}%
                </span>
                <span className="text-xs text-[#6B7280] ml-1">consumed</span>
              </div>
              <span className="text-[11px] text-[#4B5563] truncate">
                {data.budget.status === 'exceeded'
                  ? `Exceeded by ${formatShortRupees(Math.abs(data.budget.remainingInRupees || 0))}`
                  : `${formatShortRupees(data.budget.remainingInRupees || 0)} remaining`}
              </span>
            </>
          ) : (
            <>
              <div className="my-1">
                <span className="text-xs text-[#6B7280] italic">
                  Not configured
                </span>
              </div>
              {onNavigateToTab ? (
                <button
                  type="button"
                  onClick={() => onNavigateToTab('insights')}
                  className="text-[11px] font-semibold text-[#064E3B] hover:underline text-left cursor-pointer"
                >
                  Configure monthly limit →
                </button>
              ) : (
                <span className="text-[11px] text-[#9CA3AF]">Optional target</span>
              )}
            </>
          )}
        </div>
      </div>

      {/* B. Actionable Insight Cards (at most 2) */}
      {data.actionableInsights.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#F1F5F9]">
          {data.actionableInsights.map((card) => (
            <div
              key={card.id}
              onClick={() => onNavigateToTab && onNavigateToTab('insights')}
              className="p-3 rounded-lg border border-[#E2E8F0] bg-[#FAFDFB] hover:border-[#A7F3D0] hover:bg-[#F0FDF4] transition-all cursor-pointer flex items-start gap-3 group"
            >
              <div className="w-7 h-7 rounded-md bg-[#E8F5ED] text-[#064E3B] flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-3.5 h-3.5 text-[#064E3B]" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#111827] truncate group-hover:text-[#064E3B] transition-colors">
                    {card.title}
                  </h4>
                  <span className="text-[10px] font-semibold text-[#064E3B] bg-[#ECFDF5] px-1.5 py-0.5 rounded border border-[#A7F3D0] shrink-0">
                    {card.badgeText}
                  </span>
                </div>
                <p className="text-[11px] text-[#4B5563] leading-relaxed line-clamp-2">
                  {card.text}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

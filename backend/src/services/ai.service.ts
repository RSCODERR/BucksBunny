/**
 * Isolated AI Financial Insights Service for BucksBunny.
 * 
 * Rules:
 * 1. AI explains and interprets verified backend numbers; it does not calculate authoritative totals.
 * 2. Only aggregated, anonymized financial metrics are passed to the model.
 * 3. Never send passwords, emails, raw IDs, friend names, or full transaction listings.
 * 4. The AI gateway reuses saved answers and limits usage, so a refresh does not call the model.
 * 5. Robust fallbacks guarantee the page remains fully functional if the AI provider is unavailable.
 */

import { generateWithCache } from './aiGateway.service';

export interface AiInsightItem {
  id: string;
  title: string;
  observation: string;
  whyItMatters: string;
  suggestion: string;
  period: string;
  type: 'spending' | 'category' | 'budget' | 'item_habit' | 'comparison';
  supportingMetricKeys: string[];
}

export interface AiInsightsSummaryInput {
  periodLabel: string;
  totalPersonalSpendingInRupees: number;
  totalCashPaidInRupees: number;
  averageDailySpendingInRupees: number;
  transactionCount: number;
  comparison: {
    previousSpendingInRupees: number;
    differenceInRupees: number;
    percentageChange: number | null;
    direction: 'increased' | 'decreased' | 'unchanged';
    statusText: string;
  };
  budget: {
    isConfigured: boolean;
    budgetLimitInRupees?: number;
    remainingInRupees?: number;
    percentageConsumed?: number;
    status?: 'within' | 'warning' | 'exceeded';
  } | null;
  topCategories: Array<{
    category: string;
    amountInRupees: number;
    percentage: number;
  }>;
  topItemHabits: Array<{
    displayName: string;
    totalPersonalSpendInRupees: number;
    totalEffectiveQuantity: number;
    transactionCount: number;
    averageUnitCostInRupees: number;
    formattedQuantity?: string;
    isDiscrete?: boolean;
    unit?: string | null;
  }>;
}

/**
 * Deterministic fallback generator when AI provider is unavailable, rate-limited, or disabled.
 */
export function generateDeterministicInsights(input: AiInsightsSummaryInput): AiInsightItem[] {
  const insights: AiInsightItem[] = [];

  // 1. Period Comparison Insight
  if (input.comparison.percentageChange !== null && Math.abs(input.comparison.percentageChange) > 0) {
    const isHigher = input.comparison.direction === 'increased';
    insights.push({
      id: 'dt-comp-1',
      title: isHigher ? 'Spending is tracking higher' : 'Spending is lower than last period',
      observation: `Your personal spending is ${Math.abs(input.comparison.percentageChange)}% (${isHigher ? 'up' : 'down'} by ₹${input.comparison.differenceInRupees.toLocaleString('en-IN')}) compared with ${input.comparison.statusText.includes('previous') ? 'the previous period' : 'last period'}.`,
      whyItMatters: isHigher
        ? 'Early awareness allows you to calibrate non-essential spending before the cycle ends.'
        : 'Maintaining this pace creates surplus room in your monthly cash flow.',
      suggestion: isHigher
        ? 'Review recent category expenses to identify which areas drove the increase.'
        : 'Continue prioritizing planned expenses to protect your current spending buffer.',
      period: input.periodLabel,
      type: 'comparison',
      supportingMetricKeys: ['totalPersonalSpendingInRupees', 'percentageChange'],
    });
  }

  // 2. Top Category Insight
  if (input.topCategories.length > 0) {
    const top = input.topCategories[0];
    if (top.percentage >= 25) {
      insights.push({
        id: 'dt-cat-1',
        title: `${top.category} is your primary expense driver`,
        observation: `${top.category} accounts for ₹${top.amountInRupees.toLocaleString('en-IN')} (${top.percentage}% of your total spending share) this period.`,
        whyItMatters: 'Concentrated spending in a single category heavily influences overall budget outcomes.',
        suggestion: `Check if recurring transactions in ${top.category} align with your primary needs for this period.`,
        period: input.periodLabel,
        type: 'category',
        supportingMetricKeys: ['topCategory', 'categoryPercentage'],
      });
    }
  }

  // 3. Item & Habit Insight (e.g. Burgers, Cigarettes, Coffee)
  if (input.topItemHabits.length > 0) {
    const topItem = input.topItemHabits[0];
    const qtyText = topItem.formattedQuantity ||
      (topItem.totalEffectiveQuantity === 1
        ? `1 ${topItem.displayName.toLowerCase()}`
        : `${topItem.totalEffectiveQuantity} ${topItem.displayName.toLowerCase()}s`);

    insights.push({
      id: 'dt-item-1',
      title: `Frequent purchase: ${topItem.displayName}`,
      observation: `You logged ${qtyText} across ${topItem.transactionCount} ${topItem.transactionCount === 1 ? 'entry' : 'entries'}, accounting for ₹${topItem.totalPersonalSpendInRupees.toLocaleString('en-IN')} of personal spending.`,
      whyItMatters: 'Small, repeated everyday purchases often add up quietly over the course of a month.',
      suggestion: `Tracking frequent items like ${topItem.displayName} helps you decide if minor adjustments can free up budget.`,
      period: input.periodLabel,
      type: 'item_habit',
      supportingMetricKeys: ['topItemHabit', 'effectiveQuantity'],
    });
  }

  // 4. Budget Status Insight
  if (input.budget && input.budget.isConfigured && input.budget.budgetLimitInRupees) {
    const consumed = input.budget.percentageConsumed || 0;
    const remaining = input.budget.remainingInRupees || 0;
    const isExceeded = consumed > 100;

    insights.push({
      id: 'dt-bud-1',
      title: isExceeded ? 'Monthly budget limit exceeded' : `Budget is ${consumed}% consumed`,
      observation: isExceeded
        ? `You have exceeded your configured monthly budget by ₹${Math.abs(remaining).toLocaleString('en-IN')}.`
        : `You have consumed ₹${(input.budget.budgetLimitInRupees - remaining).toLocaleString('en-IN')} of your ₹${input.budget.budgetLimitInRupees.toLocaleString('en-IN')} limit, leaving ₹${remaining.toLocaleString('en-IN')} available.`,
      whyItMatters: isExceeded
        ? 'Exceeding your spending ceiling impacts your end-of-month cash reserves.'
        : 'Pacing your remaining allowance evenly across the month avoids last-week stress.',
      suggestion: isExceeded
        ? 'Focus on essential expenses for the remainder of this cycle to stabilize balances.'
        : `Aim to keep remaining daily spending within your available balance of ₹${remaining.toLocaleString('en-IN')}.`,
      period: input.periodLabel,
      type: 'budget',
      supportingMetricKeys: ['budgetLimit', 'percentageConsumed'],
    });
  } else if (!input.budget || !input.budget.isConfigured) {
    insights.push({
      id: 'dt-bud-invite',
      title: 'Set a monthly spending budget',
      observation: 'You do not have an active monthly budget configured for this period.',
      whyItMatters: 'Having a clear spending target enables automated tracking and early warnings before costs accumulate.',
      suggestion: 'Configure a target monthly budget in BucksBunny to track real-time consumption and remaining limits.',
      period: input.periodLabel,
      type: 'budget',
      supportingMetricKeys: [],
    });
  }

  return insights.slice(0, 4);
}

/**
 * Returns grounded explanations from the AI gateway.
 * Uses calculated insights when no AI answer is available.
 */
export async function generateAiInsights(
  userId: string,
  input: AiInsightsSummaryInput
): Promise<{ insights: AiInsightItem[]; source: 'ai' | 'deterministic'; notice: string | null }> {
  // If user has no transactions in this period, return empty list cleanly
  if (input.transactionCount === 0) {
    return { insights: [], source: 'deterministic', notice: null };
  }

  // Construct grounded system prompt with strict schema instructions
  const prompt = `You are the financial insights engine for BucksBunny, a calm, trustworthy personal finance application.
Explain the following verified, backend-calculated financial metrics for the user.

CRITICAL INSTRUCTIONS:
1. ONLY refer to numbers provided below. NEVER invent or assume income, salary, investments, or unrecorded expenses.
2. Do NOT use em dashes. Use commas, periods, or parentheses.
3. Be respectful, concise, and actionable. Do not scold or judge.
4. Output MUST be valid JSON only, matching the exact format specified.
5. Discrete items (like cigarettes, burgers, coffees, beers) must ALWAYS be phrased naturally as whole numbers using their formattedQuantity (e.g., "1 cigarette", "3 cigarettes", "2 burgers"). NEVER refer to them as decimals or generic "units" (e.g. never say "2.7 unit").

VERIFIED FACTUAL METRICS:
- Period: ${input.periodLabel}
- Total Personal Spending Share: ₹${input.totalPersonalSpendingInRupees.toFixed(2)}
- Cash Paid at checkout: ₹${input.totalCashPaidInRupees.toFixed(2)}
- Average Daily Spending: ₹${input.averageDailySpendingInRupees.toFixed(2)}
- Recorded Transactions: ${input.transactionCount}
- Comparison: Direction ${input.comparison.direction}, difference ₹${input.comparison.differenceInRupees.toFixed(2)}, percentage change ${input.comparison.percentageChange !== null ? input.comparison.percentageChange + '%' : 'N/A'}. Details: ${input.comparison.statusText}
- Budget: ${input.budget?.isConfigured ? `Limit ₹${input.budget.budgetLimitInRupees}, consumed ${input.budget.percentageConsumed}%, remaining ₹${input.budget.remainingInRupees}` : 'No budget configured yet'}
- Top Categories: ${JSON.stringify(input.topCategories)}
- Top Item Habits: ${JSON.stringify(input.topItemHabits)}

JSON OUTPUT FORMAT:
[
  {
    "id": "ai-1",
    "title": "Short title (under 50 chars)",
    "observation": "Factual 1-2 sentence observation grounded in the verified metrics.",
    "whyItMatters": "1 concise sentence explaining the financial context.",
    "suggestion": "1 constructive, non-prescriptive recommendation.",
    "period": "${input.periodLabel}",
    "type": "spending" | "category" | "budget" | "item_habit" | "comparison",
    "supportingMetricKeys": ["key1", "key2"]
  }
]

Return between 2 and 4 insights in the array. Output pure JSON only.`;

  const outcome = await generateWithCache<AiInsightItem[]>({
    userId,
    feature: 'insights',
    prompt,
    produce: async (callModel) => {
      const parsed = await callModel(prompt, { maxTokens: 800, timeoutMs: 6000 });
      if (!Array.isArray(parsed)) return null;

      // Validate structured output fields and sanitize against em dashes
      const clean = (value: unknown, maxLength: number) =>
        typeof value === 'string' ? value.replace(/—/g, ', ').slice(0, maxLength) : '';
      const validated: AiInsightItem[] = [];
      parsed.slice(0, 4).forEach((item, i) => {
        if (item && typeof item.title === 'string' && typeof item.observation === 'string') {
          validated.push({
            id: `ai-${Date.now()}-${i}`,
            title: clean(item.title, 80),
            observation: clean(item.observation, 300),
            whyItMatters: clean(item.whyItMatters, 200),
            suggestion: clean(item.suggestion, 250),
            period: input.periodLabel,
            type: ['spending', 'category', 'budget', 'item_habit', 'comparison'].includes(item.type)
              ? item.type
              : 'spending',
            supportingMetricKeys: Array.isArray(item.supportingMetricKeys) ? item.supportingMetricKeys : [],
          });
        }
      });
      return validated.length > 0 ? validated : null;
    },
  });

  return outcome.status === 'unavailable'
    ? { insights: generateDeterministicInsights(input), source: 'deterministic', notice: outcome.notice }
    : { insights: outcome.value, source: 'ai', notice: outcome.notice };
}

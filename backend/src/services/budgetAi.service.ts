import { EXPENSE_CATEGORIES, ExpenseCategory } from '../models/Expense';
import {
  IBudgetGoal,
  IFixedExpenseItem,
  ICategoryAllocation,
} from '../models/Budget';
import {
  SpendingHistoryAnalysis,
  MonthlyActualSpending,
  computeDeterministicAllocation,
  normalizeExpenseCategory,
} from './budget.service';

const BUDGET_PROMPT_VERSION = 'v1';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REQUESTS_PER_WINDOW = 10;

export interface BudgetRecommendationItem {
  categoryId: ExpenseCategory;
  recommendedAmountInPaise: number;
  recommendedAmountInRupees: number;
  supportingHistoricalAverageInRupees: number;
  action: 'increase' | 'reduce' | 'maintain' | 'starter';
  explanation: string;
}

export interface BudgetRecommendationResult {
  monthKey: string;
  overallBudgetInPaise: number;
  overallBudgetInRupees: number;
  source: 'ai' | 'deterministic' | 'starter';
  isStarterSuggestion: boolean;
  monthsAnalyzedCount: number;
  confidence: string;
  overallExplanation: string;
  adviceNotes: string[];
  allocations: BudgetRecommendationItem[];
  promptVersion: string;
  generatedAt: string;
  cached?: boolean;
  rateLimited?: boolean;
}

export interface BudgetAdviceSection {
  id: string;
  title: string;
  detail: string;
  category?: ExpenseCategory | null;
  topic: 'largest' | 'trend' | 'savings' | 'realism' | 'fixed' | 'goal';
}

export interface BudgetAdviceResult {
  monthKey: string;
  source: 'ai' | 'deterministic';
  summary: string;
  sections: BudgetAdviceSection[];
  generatedAt: string;
  cached?: boolean;
}

interface CacheEntry<T> {
  value: T;
  timestamp: number;
}

const recommendationCache = new Map<string, CacheEntry<BudgetRecommendationResult>>();
const adviceCache = new Map<string, CacheEntry<BudgetAdviceResult>>();
const userRateLog = new Map<string, number[]>();

/**
 * Invalidates all cached AI budget recommendations and advice for a user.
 */
export function invalidateUserBudgetCache(userId: string): void {
  const prefix = `${userId}:`;
  for (const key of recommendationCache.keys()) {
    if (key.startsWith(prefix)) {
      recommendationCache.delete(key);
    }
  }
  for (const key of adviceCache.keys()) {
    if (key.startsWith(prefix)) {
      adviceCache.delete(key);
    }
  }
}

function checkAndRecordUserRateLimit(userId: string): boolean {
  const now = Date.now();
  const recent = (userRateLog.get(userId) || []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    userRateLog.set(userId, recent);
    return false;
  }
  recent.push(now);
  userRateLog.set(userId, recent);
  return true;
}

function sanitizeText(text: string, maxLen: number): string {
  return text.replace(/—/g, ', ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function buildRecommendationCacheKey(
  userId: string,
  monthKey: string,
  overallBudgetInPaise: number,
  history: SpendingHistoryAnalysis,
  fixedExpenses: IFixedExpenseItem[],
  goal?: IBudgetGoal | null
): string {
  const histHash = EXPENSE_CATEGORIES.map(
    (cat) => `${cat}:${history.categories[cat].averageMonthlyPaise}:${history.categories[cat].lastMonthPaise}`
  ).join(',');
  const fixedHash = fixedExpenses
    .map((fx) => `${normalizeExpenseCategory(fx.category)}:${fx.amountInPaise}`)
    .sort()
    .join(',');
  const goalHash = goal
    ? `${goal.type || ''}:${goal.targetSavingsInPaise || 0}:${(goal.notes || '').trim()}`
    : 'none';

  return `${userId}:${monthKey}:${overallBudgetInPaise}:${history.monthsAnalyzedCount}:${histHash}:${fixedHash}:${goalHash}:${BUDGET_PROMPT_VERSION}`;
}

function buildAdviceCacheKey(
  userId: string,
  monthKey: string,
  overallBudgetInPaise: number,
  allocations: ICategoryAllocation[],
  actual: MonthlyActualSpending,
  fixedExpenses: IFixedExpenseItem[],
  goal?: IBudgetGoal | null
): string {
  const allocHash = allocations.map((a) => `${a.category}:${a.allocatedInPaise}`).join(',');
  const spendHash = EXPENSE_CATEGORIES.map(
    (cat) => `${cat}:${actual.byCategory[cat].spentInPaise}`
  ).join(',');
  const fixedHash = fixedExpenses
    .map((fx) => `${normalizeExpenseCategory(fx.category)}:${fx.amountInPaise}`)
    .sort()
    .join(',');
  const goalHash = goal
    ? `${goal.type || ''}:${goal.targetSavingsInPaise || 0}:${(goal.notes || '').trim()}`
    : 'none';

  return `${userId}:${monthKey}:${overallBudgetInPaise}:${allocHash}:${spendHash}:${fixedHash}:${goalHash}:${BUDGET_PROMPT_VERSION}`;
}

/**
 * Validates structured AI recommendation JSON strictly against backend metrics and overall budget sum.
 */
export function validateAiRecommendationPayload(
  rawJson: unknown,
  overallBudgetInPaise: number,
  history: SpendingHistoryAnalysis
): { valid: true; overallExplanation: string; adviceNotes: string[]; allocations: BudgetRecommendationItem[] } | { valid: false; reason: string } {
  if (!rawJson || typeof rawJson !== 'object') {
    return { valid: false, reason: 'Output must be a JSON object.' };
  }

  const obj = rawJson as Record<string, unknown>;
  if (typeof obj.overallExplanation !== 'string' || !obj.overallExplanation.trim()) {
    return { valid: false, reason: 'Missing overallExplanation string.' };
  }

  if (!Array.isArray(obj.allocations) || obj.allocations.length !== EXPENSE_CATEGORIES.length) {
    return {
      valid: false,
      reason: `Expected allocations for all ${EXPENSE_CATEGORIES.length} categories.`,
    };
  }

  const seen = new Set<ExpenseCategory>();
  const parsedItems: BudgetRecommendationItem[] = [];
  let sumPaise = 0;

  for (const rawItem of obj.allocations) {
    if (!rawItem || typeof rawItem !== 'object') {
      return { valid: false, reason: 'Invalid allocation entry.' };
    }
    const item = rawItem as Record<string, unknown>;

    const catStr = typeof item.categoryId === 'string' ? item.categoryId.trim() : '';
    if (!(EXPENSE_CATEGORIES as readonly string[]).includes(catStr)) {
      return { valid: false, reason: `Unknown categoryId "${catStr}".` };
    }
    const cat = catStr as ExpenseCategory;
    if (seen.has(cat)) {
      return { valid: false, reason: `Duplicate categoryId "${cat}".` };
    }
    seen.add(cat);

    const amtRupees = item.recommendedAmountInRupees;
    if (typeof amtRupees !== 'number' || !Number.isFinite(amtRupees) || amtRupees < 0) {
      return { valid: false, reason: `Invalid negative or non-numeric amount for "${cat}".` };
    }
    const amtPaise = Math.round(amtRupees * 100);
    if (amtPaise > overallBudgetInPaise) {
      return { valid: false, reason: `Category "${cat}" exceeds total overall budget.` };
    }

    const aiHistAvg = item.supportingHistoricalAverageInRupees;
    const realHistAvg = history.categories[cat].averageMonthlyRupees;
    if (typeof aiHistAvg !== 'number' || !Number.isFinite(aiHistAvg) || aiHistAvg < 0) {
      return { valid: false, reason: `Invalid supportingHistoricalAverageInRupees for "${cat}".` };
    }

    // Reject fabricated historical claims (must stay within ₹5 tolerance of verified backend figure)
    if (Math.abs(aiHistAvg - realHistAvg) > 5) {
      return {
        valid: false,
        reason: `Unsupported historical average for "${cat}" (model returned ${aiHistAvg}, verified is ${realHistAvg}).`,
      };
    }

    if (typeof item.explanation !== 'string' || !item.explanation.trim()) {
      return { valid: false, reason: `Missing explanation for "${cat}".` };
    }

    const actionRaw = typeof item.action === 'string' ? item.action : 'maintain';
    const action: BudgetRecommendationItem['action'] = ['increase', 'reduce', 'maintain'].includes(actionRaw)
      ? (actionRaw as 'increase' | 'reduce' | 'maintain')
      : 'maintain';

    sumPaise += amtPaise;
    parsedItems.push({
      categoryId: cat,
      recommendedAmountInPaise: amtPaise,
      recommendedAmountInRupees: amtPaise / 100,
      supportingHistoricalAverageInRupees: realHistAvg,
      action,
      explanation: sanitizeText(item.explanation, 220),
    });
  }

  // Reconcile exact sum
  const diffPaise = overallBudgetInPaise - sumPaise;
  if (diffPaise !== 0) {
    // Allow unambiguous minor rounding correction only (<= ₹8 total across 8 categories)
    if (Math.abs(diffPaise) <= 800) {
      // Adjust the largest allocation that remains non-negative after adjustment
      const sorted = [...parsedItems].sort(
        (a, b) => b.recommendedAmountInPaise - a.recommendedAmountInPaise
      );
      const target = sorted.find((it) => it.recommendedAmountInPaise + diffPaise >= 0);
      if (!target) {
        return { valid: false, reason: 'Cannot unambiguously adjust rounding discrepancy.' };
      }
      target.recommendedAmountInPaise += diffPaise;
      target.recommendedAmountInRupees = target.recommendedAmountInPaise / 100;
    } else {
      return {
        valid: false,
        reason: `Total AI allocation (₹${(sumPaise / 100).toFixed(2)}) does not match overall budget (₹${(overallBudgetInPaise / 100).toFixed(2)}).`,
      };
    }
  }

  // Order consistently according to EXPENSE_CATEGORIES
  const ordered = EXPENSE_CATEGORIES.map(
    (cat) => parsedItems.find((item) => item.categoryId === cat)!
  );

  const rawNotes = Array.isArray(obj.adviceNotes) ? obj.adviceNotes : [];
  const adviceNotes = rawNotes
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .slice(0, 5)
    .map((n) => sanitizeText(n, 240));

  return {
    valid: true,
    overallExplanation: sanitizeText(obj.overallExplanation, 400),
    adviceNotes,
    allocations: ordered,
  };
}

async function callGroqJson(prompt: string, maxTokens: number): Promise<unknown> {
  const groqApiKey = process.env.GROQ_API || process.env.GROQ_API_KEY;
  if (!groqApiKey) {
    throw new Error('GROQ_API key is not configured.');
  }

  const model = process.env.GROQ_MODEL || 'qwen/qwen3.8-27b';
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Groq API returned HTTP ${response.status}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('Empty response from Groq API');
    }

    const cleaned = content
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned);
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Generates a validated monthly budget allocation proposal.
 * Never saves automatically to the database.
 */
export async function generateBudgetRecommendation(params: {
  userId: string;
  monthKey: string;
  overallBudgetInPaise: number;
  history: SpendingHistoryAnalysis;
  fixedExpenses: IFixedExpenseItem[];
  goal?: IBudgetGoal | null;
  forceRegenerate?: boolean;
}): Promise<BudgetRecommendationResult> {
  const {
    userId,
    monthKey,
    overallBudgetInPaise,
    history,
    fixedExpenses,
    goal,
    forceRegenerate = false,
  } = params;

  const nowIso = new Date().toISOString();

  // Insufficient history: return honest, transparent starter suggestion immediately
  if (!history.hasSufficientHistory) {
    const det = computeDeterministicAllocation(overallBudgetInPaise, history, fixedExpenses, goal);
    return {
      monthKey,
      overallBudgetInPaise,
      overallBudgetInRupees: overallBudgetInPaise / 100,
      source: 'starter',
      isStarterSuggestion: true,
      monthsAnalyzedCount: history.monthsAnalyzedCount,
      confidence: history.confidence,
      overallExplanation: det.summary,
      adviceNotes: det.adviceNotes,
      allocations: det.allocations.map((a) => ({
        categoryId: a.category,
        recommendedAmountInPaise: a.allocatedInPaise,
        recommendedAmountInRupees: a.allocatedInRupees,
        supportingHistoricalAverageInRupees: a.historicalAverageInRupees,
        action: a.action,
        explanation: a.rationale,
      })),
      promptVersion: BUDGET_PROMPT_VERSION,
      generatedAt: nowIso,
    };
  }

  const cacheKey = buildRecommendationCacheKey(
    userId,
    monthKey,
    overallBudgetInPaise,
    history,
    fixedExpenses,
    goal
  );

  if (!forceRegenerate) {
    const cached = recommendationCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return { ...cached.value, cached: true };
    }
  }

  const buildDeterministicFallback = (rateLimited = false): BudgetRecommendationResult => {
    const det = computeDeterministicAllocation(overallBudgetInPaise, history, fixedExpenses, goal);
    return {
      monthKey,
      overallBudgetInPaise,
      overallBudgetInRupees: overallBudgetInPaise / 100,
      source: 'deterministic',
      isStarterSuggestion: false,
      monthsAnalyzedCount: history.monthsAnalyzedCount,
      confidence: history.confidence,
      overallExplanation: det.summary,
      adviceNotes: det.adviceNotes,
      allocations: det.allocations.map((a) => ({
        categoryId: a.category,
        recommendedAmountInPaise: a.allocatedInPaise,
        recommendedAmountInRupees: a.allocatedInRupees,
        supportingHistoricalAverageInRupees: a.historicalAverageInRupees,
        action: a.action,
        explanation: a.rationale,
      })),
      promptVersion: BUDGET_PROMPT_VERSION,
      generatedAt: nowIso,
      rateLimited,
    };
  };

  if (!process.env.GROQ_API && !process.env.GROQ_API_KEY) {
    return buildDeterministicFallback(false);
  }

  if (!checkAndRecordUserRateLimit(userId)) {
    return buildDeterministicFallback(true);
  }

  // Anonymized aggregate category payload (zero PII, zero descriptions/merchants/friend names)
  const fixedByCategory = {} as Record<ExpenseCategory, number>;
  for (const cat of EXPENSE_CATEGORIES) fixedByCategory[cat] = 0;
  for (const fx of fixedExpenses) {
    const cat = normalizeExpenseCategory(fx.category);
    fixedByCategory[cat] += fx.amountInPaise;
  }

  const categorySummary = EXPENSE_CATEGORIES.map((cat) => {
    const metric = history.categories[cat];
    return {
      categoryId: cat,
      historicalAverageInRupees: metric.averageMonthlyRupees,
      lastMonthInRupees: metric.lastMonthRupees,
      trendDirection: metric.trendDirection,
      trendPercentage: metric.trendPercentage,
      userEnteredFixedInRupees: fixedByCategory[cat] / 100,
    };
  });

  const totalFixedRupees = Object.values(fixedByCategory).reduce((s, v) => s + v, 0) / 100;
  const sanitizedGoal = goal
    ? {
        type: goal.type ? sanitizeText(goal.type, 60) : null,
        targetSavingsInRupees:
          typeof goal.targetSavingsInPaise === 'number' ? goal.targetSavingsInPaise / 100 : null,
        notes: goal.notes ? sanitizeText(goal.notes, 180) : null,
      }
    : null;

  const overallBudgetInRupees = overallBudgetInPaise / 100;

  const basePrompt = `You are the budget planning advisor for BucksBunny, a calm personal finance app in INR.
Recommend a category-wise monthly budget distribution that sums EXACTLY to ₹${overallBudgetInRupees.toFixed(2)}.

CRITICAL RULES:
1. Use ONLY the verified numbers provided below. NEVER invent income, bank balance, savings, or historical figures.
2. Output MUST cover ALL 8 exact categoryId strings without duplicates: ${JSON.stringify(EXPENSE_CATEGORIES)}.
3. The sum of recommendedAmountInRupees across all 8 categories MUST equal ${overallBudgetInRupees.toFixed(2)}.
4. supportingHistoricalAverageInRupees for each category MUST equal its historicalAverageInRupees provided below.
5. Keep userEnteredFixedInRupees respected as minimum category allocation whenever total fixed obligations (${totalFixedRupees.toFixed(2)}) <= ${overallBudgetInRupees.toFixed(2)}.
6. Do NOT use em dashes anywhere. Use commas, periods, or parentheses.
7. Return pure valid JSON only, matching the schema.

VERIFIED AGGREGATE INPUTS:
- Target Month: ${monthKey}
- Overall Monthly Budget: ₹${overallBudgetInRupees.toFixed(2)}
- History Analyzed: ${history.monthsAnalyzedCount} month(s), ${history.totalExpenseCount} recorded expenses, avg total ₹${history.averageMonthlyTotalRupees.toFixed(2)}/month
- Total User-Entered Fixed Obligations: ₹${totalFixedRupees.toFixed(2)}
- User Goal: ${sanitizedGoal ? JSON.stringify(sanitizedGoal) : 'None provided'}
- Category Metrics: ${JSON.stringify(categorySummary)}

REQUIRED JSON SCHEMA:
{
  "overallExplanation": "1-2 concise sentences explaining this allocation using actual numbers.",
  "adviceNotes": ["Practical note 1", "Practical note 2", "Practical note 3"],
  "allocations": [
    {
      "categoryId": "Food & Dining",
      "recommendedAmountInRupees": 0,
      "supportingHistoricalAverageInRupees": 0,
      "action": "increase" | "reduce" | "maintain",
      "explanation": "Concise 1-sentence reason referencing history or fixed obligations."
    }
  ]
}`;

  let lastFailureReason = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const prompt =
        attempt === 1
          ? basePrompt
          : `${basePrompt}\n\nPREVIOUS OUTPUT REJECTED BECAUSE: ${lastFailureReason}\nFix that error and ensure exact sum equals ${overallBudgetInRupees.toFixed(2)} across all 8 categories.`;

      const parsed = await callGroqJson(prompt, 1200);
      const validation = validateAiRecommendationPayload(parsed, overallBudgetInPaise, history);
      if (validation.valid) {
        const result: BudgetRecommendationResult = {
          monthKey,
          overallBudgetInPaise,
          overallBudgetInRupees,
          source: 'ai',
          isStarterSuggestion: false,
          monthsAnalyzedCount: history.monthsAnalyzedCount,
          confidence: history.confidence,
          overallExplanation: validation.overallExplanation,
          adviceNotes: validation.adviceNotes,
          allocations: validation.allocations,
          promptVersion: BUDGET_PROMPT_VERSION,
          generatedAt: new Date().toISOString(),
        };
        recommendationCache.set(cacheKey, { value: result, timestamp: Date.now() });
        return result;
      }
      lastFailureReason = validation.reason;
    } catch (err) {
      lastFailureReason = (err as Error).message;
    }
  }

  console.warn(`[BudgetAI] Falling back deterministically for ${userId}/${monthKey}: ${lastFailureReason}`);
  return buildDeterministicFallback(false);
}

function buildDeterministicBudgetAdvice(params: {
  monthKey: string;
  overallBudgetInPaise: number;
  allocations: ICategoryAllocation[];
  actual: MonthlyActualSpending;
  history: SpendingHistoryAnalysis;
  fixedExpenses: IFixedExpenseItem[];
  goal?: IBudgetGoal | null;
}): BudgetAdviceResult {
  const { monthKey, overallBudgetInPaise, allocations, actual, history, fixedExpenses, goal } = params;
  const sections: BudgetAdviceSection[] = [];

  const sortedAlloc = [...allocations].sort((a, b) => b.allocatedInPaise - a.allocatedInPaise);
  if (sortedAlloc.length > 0 && sortedAlloc[0].allocatedInPaise > 0) {
    const top = sortedAlloc[0];
    const sharePct = Math.round((top.allocatedInPaise / overallBudgetInPaise) * 100);
    const histAvg = history.categories[top.category]?.averageMonthlyRupees || 0;
    sections.push({
      id: 'adv-largest',
      topic: 'largest',
      category: top.category,
      title: `Largest allocation: ${top.category} (${sharePct}%)`,
      detail:
        histAvg > 0
          ? `₹${(top.allocatedInPaise / 100).toLocaleString('en-IN')} is allocated to ${top.category}, compared with your ₹${Math.round(histAvg).toLocaleString('en-IN')}/month historical average.`
          : `₹${(top.allocatedInPaise / 100).toLocaleString('en-IN')} (${sharePct}% of your monthly limit) is set aside for ${top.category}.`,
    });
  }

  // Categories increasing vs prior month
  const rising = EXPENSE_CATEGORIES.map((cat) => history.categories[cat])
    .filter((m) => m.trendDirection === 'up' && m.lastMonthPaise > 0)
    .sort((a, b) => (b.trendPercentage || 0) - (a.trendPercentage || 0));

  if (rising.length > 0) {
    const topRising = rising[0];
    const pctText =
      topRising.trendPercentage !== null ? ` (up ${topRising.trendPercentage}% vs prior month)` : ' compared with the prior month';
    sections.push({
      id: 'adv-trend',
      topic: 'trend',
      category: topRising.category,
      title: `${topRising.category} increased recently`,
      detail: `${topRising.category} reached ₹${Math.round(topRising.lastMonthRupees).toLocaleString('en-IN')}${pctText}. Keep an eye on this limit early in the month.`,
    });
  }

  // Categories exceeding or approaching limit
  const exceededCats = allocations
    .map((a) => ({
      cat: a.category,
      alloc: a.allocatedInPaise,
      spent: actual.byCategory[a.category]?.spentInPaise || 0,
    }))
    .filter((x) => x.spent > x.alloc)
    .sort((a, b) => b.spent - b.alloc - (a.spent - a.alloc));

  if (exceededCats.length > 0) {
    const over = exceededCats[0];
    const diff = ((over.spent - over.alloc) / 100).toLocaleString('en-IN');
    sections.push({
      id: 'adv-savings',
      topic: 'savings',
      category: over.cat,
      title: `Trim discretionary spending in ${over.cat}`,
      detail: `${over.cat} is ₹${diff} over its ₹${(over.alloc / 100).toLocaleString('en-IN')} limit. Deferring non-essential purchases here helps keep the overall budget on track.`,
    });
  } else {
    const discretionaryWithRoom = allocations
      .filter((a) => ['Shopping', 'Entertainment', 'Food & Dining'].includes(a.category))
      .map((a) => ({
        cat: a.category,
        alloc: a.allocatedInPaise,
        spent: actual.byCategory[a.category]?.spentInPaise || 0,
      }))
      .sort((a, b) => b.alloc - a.alloc);
    if (discretionaryWithRoom.length > 0 && discretionaryWithRoom[0].alloc > 0) {
      const target = discretionaryWithRoom[0];
      sections.push({
        id: 'adv-savings',
        topic: 'savings',
        category: target.cat,
        title: `Discretionary focus: ${target.cat}`,
        detail: `${target.cat} holds ₹${(target.alloc / 100).toLocaleString('en-IN')} with ₹${(Math.max(0, target.alloc - target.spent) / 100).toLocaleString('en-IN')} remaining, making it your clearest lever if you want extra savings.`,
      });
    }
  }

  // Realism vs past behavior
  if (history.hasSufficientHistory && history.averageMonthlyTotalPaise > 0) {
    const ratio = overallBudgetInPaise / history.averageMonthlyTotalPaise;
    const avgFormatted = Math.round(history.averageMonthlyTotalRupees).toLocaleString('en-IN');
    if (ratio < 0.85) {
      sections.push({
        id: 'adv-realism',
        topic: 'realism',
        category: null,
        title: 'Ambitious target compared with recent history',
        detail: `Your ₹${(overallBudgetInPaise / 100).toLocaleString('en-IN')} budget is below your ₹${avgFormatted}/month average over the last ${history.monthsAnalyzedCount} month(s). Track mid-month spending closely to hit this target.`,
      });
    } else {
      sections.push({
        id: 'adv-realism',
        topic: 'realism',
        category: null,
        title: 'Realistic against historical spending',
        detail: `Your ₹${(overallBudgetInPaise / 100).toLocaleString('en-IN')} limit aligns closely with your ₹${avgFormatted}/month average across ${history.monthsAnalyzedCount} month(s).`,
      });
    }
  } else {
    sections.push({
      id: 'adv-realism',
      topic: 'realism',
      category: null,
      title: 'Limited historical baseline',
      detail: `Only ${history.totalExpenseCount} expense record(s) are available so far. Realism comparisons will sharpen automatically as you log more months.`,
    });
  }

  // Fixed obligations effect
  const totalFixedPaise = fixedExpenses.reduce((s, f) => s + f.amountInPaise, 0);
  if (totalFixedPaise > 0) {
    const fixedPct = Math.round((totalFixedPaise / overallBudgetInPaise) * 100);
    const discretionaryRupees = Math.max(0, (overallBudgetInPaise - totalFixedPaise) / 100);
    sections.push({
      id: 'adv-fixed',
      topic: 'fixed',
      category: null,
      title: `Fixed obligations use ${fixedPct}% of budget`,
      detail:
        totalFixedPaise > overallBudgetInPaise
          ? `Entered fixed expenses (₹${(totalFixedPaise / 100).toLocaleString('en-IN')}) exceed your ₹${(overallBudgetInPaise / 100).toLocaleString('en-IN')} limit, leaving no discretionary room.`
          : `Fixed obligations account for ₹${(totalFixedPaise / 100).toLocaleString('en-IN')}, leaving ₹${discretionaryRupees.toLocaleString('en-IN')} for flexible monthly spending.`,
    });
  }

  if (goal && (goal.type || goal.targetSavingsInPaise || goal.notes)) {
    const goalDesc = goal.targetSavingsInPaise
      ? `your ₹${(goal.targetSavingsInPaise / 100).toLocaleString('en-IN')} goal`
      : goal.type || 'your stated financial goal';
    sections.push({
      id: 'adv-goal',
      topic: 'goal',
      category: null,
      title: 'Supporting your financial goal',
      detail: `Staying within category caps preserves headroom for ${goalDesc}. Review any category crossing 80% early in the month.`,
    });
  }

  const remainingTotal = (overallBudgetInPaise - actual.totalSpentInPaise) / 100;
  const summary =
    remainingTotal < 0
      ? `You have spent ₹${actual.totalSpentInRupees.toLocaleString('en-IN')} against your ₹${(overallBudgetInPaise / 100).toLocaleString('en-IN')} plan (over by ₹${Math.abs(remainingTotal).toLocaleString('en-IN')}).`
      : `You have spent ₹${actual.totalSpentInRupees.toLocaleString('en-IN')} of ₹${(overallBudgetInPaise / 100).toLocaleString('en-IN')}, with ₹${remainingTotal.toLocaleString('en-IN')} remaining for ${monthKey}.`;

  return {
    monthKey,
    source: 'deterministic',
    summary,
    sections: sections.slice(0, 5),
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Generates grounded "Bunny's Budget Advice" for an active saved budget.
 */
export async function getBudgetAdviceForPlan(params: {
  userId: string;
  monthKey: string;
  overallBudgetInPaise: number;
  allocations: ICategoryAllocation[];
  actual: MonthlyActualSpending;
  history: SpendingHistoryAnalysis;
  fixedExpenses: IFixedExpenseItem[];
  goal?: IBudgetGoal | null;
}): Promise<BudgetAdviceResult> {
  const { userId, monthKey, overallBudgetInPaise, allocations, actual, history, fixedExpenses, goal } = params;

  const cacheKey = buildAdviceCacheKey(
    userId,
    monthKey,
    overallBudgetInPaise,
    allocations,
    actual,
    fixedExpenses,
    goal
  );

  const cached = adviceCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { ...cached.value, cached: true };
  }

  const fallback = buildDeterministicBudgetAdvice(params);

  if ((!process.env.GROQ_API && !process.env.GROQ_API_KEY) || !history.hasSufficientHistory) {
    return fallback;
  }

  if (!checkAndRecordUserRateLimit(userId)) {
    return fallback;
  }

  const categoryRows = allocations.map((a) => ({
    category: a.category,
    allocatedInRupees: a.allocatedInPaise / 100,
    actualSpentInRupees: actual.byCategory[a.category]?.spentInRupees || 0,
    historicalAverageInRupees: history.categories[a.category]?.averageMonthlyRupees || 0,
    lastMonthInRupees: history.categories[a.category]?.lastMonthRupees || 0,
    trendDirection: history.categories[a.category]?.trendDirection || 'stable',
    trendPercentage: history.categories[a.category]?.trendPercentage ?? null,
  }));

  const totalFixedRupees = fixedExpenses.reduce((s, f) => s + f.amountInPaise, 0) / 100;

  const prompt = `You are Bunny, the calm personal finance advisor for BucksBunny in INR.
Explain the user's active monthly budget using ONLY the verified metrics below.

RULES:
1. Reference ONLY verified numbers below. Never invent income, bank balance, or extra expenses.
2. No em dashes anywhere. Use commas, periods, or parentheses.
3. Be practical, supportive, and specific (mention actual category names and rupee figures).
4. Return pure JSON only.

VERIFIED BUDGET DATA:
- Month: ${monthKey}
- Overall Limit: ₹${(overallBudgetInPaise / 100).toFixed(2)}
- Actual Spent (Personal Share): ₹${actual.totalSpentInRupees.toFixed(2)}
- History Coverage: ${history.monthsAnalyzedCount} month(s), avg monthly spend ₹${history.averageMonthlyTotalRupees.toFixed(2)}
- Entered Fixed Obligations Total: ₹${totalFixedRupees.toFixed(2)}
- Goal: ${goal ? JSON.stringify({ type: goal.type, targetSavingsInRupees: goal.targetSavingsInPaise ? goal.targetSavingsInPaise / 100 : null }) : 'None'}
- Category Breakdown: ${JSON.stringify(categoryRows)}

REQUIRED JSON SCHEMA:
{
  "summary": "1-2 concise sentences summarizing overall status and key takeaway.",
  "sections": [
    {
      "id": "adv-1",
      "topic": "largest" | "trend" | "savings" | "realism" | "fixed" | "goal",
      "category": "Food & Dining" | null,
      "title": "Short heading under 60 chars",
      "detail": "1-2 practical sentences referencing actual rupees/percentages."
    }
  ]
}
Include 3 to 5 sections covering largest allocations, rising trends, potential reductions, realism vs history, fixed expenses impact, or goal alignment where applicable.`;

  try {
    const parsed = (await callGroqJson(prompt, 950)) as Record<string, unknown>;
    if (
      parsed &&
      typeof parsed.summary === 'string' &&
      parsed.summary.trim() &&
      Array.isArray(parsed.sections) &&
      parsed.sections.length > 0
    ) {
      const validTopics = ['largest', 'trend', 'savings', 'realism', 'fixed', 'goal'];
      const sections: BudgetAdviceSection[] = [];
      for (let i = 0; i < Math.min(parsed.sections.length, 5); i++) {
        const s = parsed.sections[i] as Record<string, unknown>;
        if (s && typeof s.title === 'string' && typeof s.detail === 'string') {
          sections.push({
            id: `adv-ai-${i + 1}`,
            topic: validTopics.includes(String(s.topic))
              ? (String(s.topic) as BudgetAdviceSection['topic'])
              : 'realism',
            category:
              typeof s.category === 'string' &&
              (EXPENSE_CATEGORIES as readonly string[]).includes(s.category)
                ? (s.category as ExpenseCategory)
                : null,
            title: sanitizeText(s.title, 80),
            detail: sanitizeText(s.detail, 260),
          });
        }
      }

      if (sections.length > 0) {
        const result: BudgetAdviceResult = {
          monthKey,
          source: 'ai',
          summary: sanitizeText(parsed.summary, 350),
          sections,
          generatedAt: new Date().toISOString(),
        };
        adviceCache.set(cacheKey, { value: result, timestamp: Date.now() });
        return result;
      }
    }
  } catch (err) {
    console.warn('[BudgetAI] Advice fallback:', (err as Error).message);
  }

  return fallback;
}

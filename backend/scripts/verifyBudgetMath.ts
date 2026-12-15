import assert from 'node:assert/strict';
import {
  parseMonthPeriod,
  calculatePeriodTiming,
  calculateActualSpendingFromExpenses,
  evaluateConsumptionStatus,
  validateAndNormalizeAllocations,
  distributePaiseProportionally,
  analyzeSpendingHistory,
  computeDeterministicAllocation,
} from '../src/services/budget.service';
import { EXPENSE_CATEGORIES } from '../src/models/Expense';
import {
  validateAiRecommendationPayload,
  generateBudgetRecommendation,
} from '../src/services/budgetAi.service';

async function runTests() {
  console.log('Running deterministic budget calculation tests...');

  // 1. Month parsing & local period timing
  const period = parseMonthPeriod('2026-12');
  assert.equal(period.monthKey, '2026-12');
  assert.equal(period.year, 2026);
  assert.equal(period.month, 12);
  const timingCurrent = calculatePeriodTiming(period, new Date(2026, 11, 15, 10, 0, 0));
  assert.equal(timingCurrent.isCurrentMonth, true);
  assert.equal(timingCurrent.daysElapsed, 15);
  assert.equal(timingCurrent.totalDaysInMonth, 31);
  assert.equal(timingCurrent.daysRemaining, 16);

  const timingPast = calculatePeriodTiming(parseMonthPeriod('2026-11'), new Date(2026, 11, 15));
  assert.equal(timingPast.isPastMonth, true);
  assert.equal(timingPast.daysRemaining, 0);

  // 2. Actual spending uses personalExpenseInPaise (₹900 3-person split -> ₹300)
  const actual = calculateActualSpendingFromExpenses('2026-12', [
    {
      amountInPaise: 90000, // ₹900 total bill paid by user
      category: 'Food & Dining',
      isSplit: true,
      splitDetails: {
        payerType: 'YOU',
        payerName: 'You',
        allocationRule: 'EQUAL',
        participants: [
          { name: 'You', isCurrentUser: true, shareInPaise: 30000 },
          { name: 'Rahul', isCurrentUser: false, shareInPaise: 30000 },
          { name: 'Priya', isCurrentUser: false, shareInPaise: 30000 },
        ],
        personalExpenseInPaise: 30000, // ₹300 share
        owedToUserInPaise: 60000,
        userOwesInPaise: 0,
      },
    },
    {
      amountInPaise: 50000, // ₹500 friend paid, user's share ₹250
      category: 'Transport',
      isSplit: true,
      splitDetails: {
        payerType: 'OTHER',
        payerName: 'Rahul',
        allocationRule: 'EQUAL',
        participants: [
          { name: 'You', isCurrentUser: true, shareInPaise: 25000 },
          { name: 'Rahul', isCurrentUser: false, shareInPaise: 25000 },
        ],
        personalExpenseInPaise: 25000,
        owedToUserInPaise: 0,
        userOwesInPaise: 25000,
      },
    },
    {
      amountInPaise: 15000, // ₹150 uncategorized / invalid category fallback
      category: 'UnknownLegacy' as any,
      isSplit: false,
      splitDetails: null,
    },
  ]);

  assert.equal(actual.byCategory['Food & Dining'].spentInPaise, 30000);
  assert.equal(actual.byCategory['Transport'].spentInPaise, 25000);
  assert.equal(actual.byCategory['Other'].spentInPaise, 15000);
  assert.equal(actual.totalSpentInPaise, 70000);
  const categorySum = EXPENSE_CATEGORIES.reduce(
    (s, c) => s + actual.byCategory[c].spentInPaise,
    0
  );
  assert.equal(categorySum, actual.totalSpentInPaise);

  // 3. Consumption percentage & status
  const statusMid = evaluateConsumptionStatus(2000000, 1245000);
  assert.equal(statusMid.percentageConsumed, 62.25);
  assert.equal(statusMid.remainingInPaise, 755000);
  assert.equal(statusMid.status, 'within');

  const statusWarn = evaluateConsumptionStatus(100000, 80000);
  assert.equal(statusWarn.status, 'warning');
  assert.equal(statusWarn.alertLevel, 'warning');

  const statusOver = evaluateConsumptionStatus(100000, 100001);
  assert.equal(statusOver.status, 'exceeded');
  assert.equal(statusOver.alertLevel, 'exceeded');

  // 4. Allocation validation (reject negatives, duplicates, unknown, non-integer, mismatch)
  const validAllocations = EXPENSE_CATEGORIES.map((category, idx) => ({
    category,
    allocatedInPaise: idx === 0 ? 1300000 : 100000, // 13000 + 7*1000 = 20000
  }));
  const ok = validateAndNormalizeAllocations(2000000, validAllocations);
  assert.equal(ok.valid, true);

  const negCheck = validateAndNormalizeAllocations(2000000, [
    { category: 'Food & Dining', allocatedInPaise: -100 },
    ...EXPENSE_CATEGORIES.slice(1).map((c) => ({ category: c, allocatedInPaise: 0 })),
  ]);
  assert.equal(negCheck.valid, false);

  const mismatchCheck = validateAndNormalizeAllocations(
    2000000,
    EXPENSE_CATEGORIES.map((c) => ({ category: c, allocatedInPaise: 100000 }))
  );
  assert.equal(mismatchCheck.valid, false);

  const dupCheck = validateAndNormalizeAllocations(2000000, [
    { category: 'Food & Dining', allocatedInPaise: 1000000 },
    { category: 'Food & Dining', allocatedInPaise: 1000000 },
  ]);
  assert.equal(dupCheck.valid, false);

  const floatCheck = validateAndNormalizeAllocations(2000000, [
    { category: 'Food & Dining', allocatedInPaise: 100.5 },
  ]);
  assert.equal(floatCheck.valid, false);

  // 5. Proportional distribution with odd paise totals + fixed floors
  const oddTarget = 2000001; // ₹20,000.01
  const distributed = distributePaiseProportionally(
    oddTarget,
    {
      'Food & Dining': 33,
      Transport: 17,
      Shopping: 13,
      'Bills & Utilities': 21,
      Entertainment: 7,
      Health: 3,
      Education: 3,
      Other: 3,
    },
    { 'Bills & Utilities': 500000 }
  );
  const distSum = EXPENSE_CATEGORIES.reduce((s, c) => s + distributed[c], 0);
  assert.equal(distSum, oddTarget);
  assert.ok(distributed['Bills & Utilities'] >= 500000);

  // 6. Insufficient history -> starter suggestion summing exactly to overall budget
  const emptyHistory = analyzeSpendingHistory('2026-12', []);
  assert.equal(emptyHistory.hasSufficientHistory, false);
  assert.equal(emptyHistory.confidence, 'none');
  const starter = computeDeterministicAllocation(2000000, emptyHistory, []);
  assert.equal(starter.isStarterSuggestion, true);
  assert.equal(
    starter.allocations.reduce((s, a) => s + a.allocatedInPaise, 0),
    2000000
  );

  // 7. Rich history -> personalized deterministic allocation + recurring detection
  const historyWithData = analyzeSpendingHistory('2026-12', [
    {
      amountInPaise: 150000,
      category: 'Bills & Utilities',
      date: new Date('2026-10-05'),
      title: 'Home Broadband',
      merchant: 'JioFiber',
      item: 'Broadband',
      isSplit: false,
      splitDetails: null,
    },
    {
      amountInPaise: 150000,
      category: 'Bills & Utilities',
      date: new Date('2026-11-05'),
      title: 'Home Broadband',
      merchant: 'JioFiber',
      item: 'Broadband',
      isSplit: false,
      splitDetails: null,
    },
    {
      amountInPaise: 600000,
      category: 'Food & Dining',
      date: new Date('2026-11-12'),
      title: 'Groceries & Meals',
      merchant: 'Supermarket',
      item: 'Groceries',
      isSplit: false,
      splitDetails: null,
    },
  ]);
  assert.equal(historyWithData.hasSufficientHistory, true);
  assert.equal(historyWithData.monthsAnalyzedCount, 2);
  assert.ok(historyWithData.detectedRecurring.some((r) => r.label === 'JioFiber'));

  const histRec = computeDeterministicAllocation(2000000, historyWithData, [
    {
      id: 'fx1',
      label: 'Rent',
      amountInPaise: 800000,
      category: 'Bills & Utilities',
    },
  ]);
  assert.equal(histRec.isStarterSuggestion, false);
  assert.equal(
    histRec.allocations.reduce((s, a) => s + a.allocatedInPaise, 0),
    2000000
  );
  const billsAlloc = histRec.allocations.find((a) => a.category === 'Bills & Utilities');
  assert.ok(billsAlloc && billsAlloc.allocatedInPaise >= 800000);

  // 8. AI payload validation: reject fabricated history average, negative values, bad sum
  const validAiPayload = {
    overallExplanation: 'Balanced budget based on 2 months of spending.',
    adviceNotes: ['Keep food close to average.'],
    allocations: EXPENSE_CATEGORIES.map((cat) => ({
      categoryId: cat,
      recommendedAmountInRupees: cat === 'Food & Dining' ? 6000 : cat === 'Bills & Utilities' ? 8000 : 1000,
      supportingHistoricalAverageInRupees: historyWithData.categories[cat].averageMonthlyRupees,
      action: 'maintain',
      explanation: 'Matched to historical average.',
    })),
  };
  const aiOk = validateAiRecommendationPayload(validAiPayload, 2000000, historyWithData);
  assert.equal(aiOk.valid, true);

  // Reject fabricated supportingHistoricalAverageInRupees (e.g. AI hallucinated ₹9999 average)
  const fabricatedPayload = {
    ...validAiPayload,
    allocations: validAiPayload.allocations.map((a) =>
      a.categoryId === 'Transport' ? { ...a, supportingHistoricalAverageInRupees: 9999 } : a
    ),
  };
  const aiFab = validateAiRecommendationPayload(fabricatedPayload, 2000000, historyWithData);
  assert.equal(aiFab.valid, false);

  // Reject large total mismatch (> ₹8 rounding tolerance)
  const badSumPayload = {
    ...validAiPayload,
    allocations: validAiPayload.allocations.map((a) =>
      a.categoryId === 'Other' ? { ...a, recommendedAmountInRupees: 5000 } : a
    ),
  };
  const aiBadSum = validateAiRecommendationPayload(badSumPayload, 2000000, historyWithData);
  assert.equal(aiBadSum.valid, false);

  // Reject negative amount
  const negativeAiPayload = {
    ...validAiPayload,
    allocations: validAiPayload.allocations.map((a) =>
      a.categoryId === 'Shopping' ? { ...a, recommendedAmountInRupees: -500 } : a
    ),
  };
  const aiNeg = validateAiRecommendationPayload(negativeAiPayload, 2000000, historyWithData);
  assert.equal(aiNeg.valid, false);

  // 9. Graceful fallback when AI key is absent
  const savedKey = process.env.GROQ_API;
  delete process.env.GROQ_API;
  const fallbackRec = await generateBudgetRecommendation({
    userId: 'test-user-1',
    monthKey: '2026-12',
    overallBudgetInPaise: 2000000,
    history: historyWithData,
    fixedExpenses: [],
  });
  if (savedKey !== undefined) process.env.GROQ_API = savedKey;
  assert.equal(fallbackRec.source, 'deterministic');
  assert.equal(
    fallbackRec.allocations.reduce((s, a) => s + a.recommendedAmountInPaise, 0),
    2000000
  );

  console.log('ALL deterministic budget calculation & AI validation tests PASSED.');
}

void runTests();

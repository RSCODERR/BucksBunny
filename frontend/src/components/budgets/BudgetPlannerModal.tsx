import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
  RefreshCw,
  RotateCcw,
  Plus,
  Trash2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  SlidersHorizontal,
  ArrowRight,
  ChevronLeft,
} from 'lucide-react';
import { EXPENSE_CATEGORIES, ExpenseCategory } from '../../services/expenseService';
import { useEscapeKey } from '../../utils/useEscapeKey';
import {
  AllocationSource,
  BudgetAllocationMode,
  BudgetData,
  BudgetRecommendationItem,
  DetectedRecurringCandidate,
  budgetService,
} from '../../services/budgetService';

interface FixedDraft {
  id: string;
  label: string;
  amountText: string;
  category: ExpenseCategory;
  isFromDetectedRecurring?: boolean;
}

interface EditableAllocationRow {
  category: ExpenseCategory;
  amountText: string;
  allocatedInPaise: number;
  source: AllocationSource;
  rationale: string | null;
  historicalAverageInRupees: number;
}

interface BudgetPlannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthKey: string;
  periodLabel: string;
  existingWorkspace: BudgetData | null;
  initialFocusStep?: 1 | 2;
  onSaved: (updated: BudgetData) => void;
}

const GOAL_TYPES = [
  'Stay under monthly ceiling',
  'Build emergency savings',
  'Trim discretionary dining & shopping',
  'Cover fixed obligations smoothly',
  'Save for a planned purchase',
];

function formatRupees(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export const BudgetPlannerModal: React.FC<BudgetPlannerModalProps> = ({
  isOpen,
  onClose,
  monthKey,
  periodLabel,
  existingWorkspace,
  initialFocusStep = 1,
  onSaved,
}) => {
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1 inputs
  const [overallText, setOverallText] = useState<string>('');
  const [fixedDrafts, setFixedDrafts] = useState<FixedDraft[]>([]);
  const [newFixedLabel, setNewFixedLabel] = useState<string>('');
  const [newFixedAmount, setNewFixedAmount] = useState<string>('');
  const [newFixedCategory, setNewFixedCategory] = useState<ExpenseCategory>('Bills & Utilities');

  const [goalType, setGoalType] = useState<string>('');
  const [targetSavingsText, setTargetSavingsText] = useState<string>('');
  const [goalNotes, setGoalNotes] = useState<string>('');

  // Step 2 allocation state
  const [rows, setRows] = useState<EditableAllocationRow[]>([]);
  const [recommendedSnapshot, setRecommendedSnapshot] = useState<{
    items: BudgetRecommendationItem[];
    source: 'ai' | 'deterministic' | 'starter';
    isStarterSuggestion: boolean;
    monthsAnalyzedCount: number;
    overallExplanation: string;
    adviceNotes: string[];
    promptVersion: string;
    generatedAt: string;
    notice?: string | null;
  } | null>(null);

  const [hasManualEdits, setHasManualEdits] = useState<boolean>(false);
  const [confirmRegenerateOverwrite, setConfirmRegenerateOverwrite] = useState<boolean>(false);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initialize state whenever modal opens
  useEffect(() => {
    if (!isOpen) return;

    setErrorMsg(null);
    setConfirmRegenerateOverwrite(false);

    const existingBudget = existingWorkspace?.budget || null;
    const historyCategories = existingWorkspace?.historySummary?.categories || [];
    const histMap = new Map(historyCategories.map((c) => [c.category, c.averageMonthlyRupees]));

    if (existingBudget && existingWorkspace?.isConfigured) {
      setOverallText(String(existingBudget.overallLimitInRupees));
      setFixedDrafts(
        (existingBudget.fixedExpenses || []).map((fx) => ({
          id: fx.id,
          label: fx.label,
          amountText: String(fx.amountInRupees),
          category: fx.category,
          isFromDetectedRecurring: fx.isFromDetectedRecurring,
        }))
      );
      setGoalType(existingBudget.goal?.type || '');
      setTargetSavingsText(
        existingBudget.goal?.targetSavingsInRupees != null
          ? String(existingBudget.goal.targetSavingsInRupees)
          : ''
      );
      setGoalNotes(existingBudget.goal?.notes || '');

      const allocMap = new Map(
        (existingBudget.categoryBreakdown || []).map((c) => [c.category, c])
      );

      setRows(
        EXPENSE_CATEGORIES.map((cat) => {
          const saved = allocMap.get(cat);
          return {
            category: cat,
            amountText: saved ? String(saved.allocatedInRupees) : '0',
            allocatedInPaise: saved ? saved.allocatedInPaise : 0,
            source: saved?.source || 'manual',
            rationale: saved?.rationale || null,
            historicalAverageInRupees: saved?.historicalAverageInRupees ?? histMap.get(cat) ?? 0,
          };
        })
      );

      setHasManualEdits(Boolean(existingBudget.allocationMeta?.hasManualEdits));
      setRecommendedSnapshot(null);
      setStep(existingBudget.hasCategoryAllocations ? initialFocusStep : 1);
    } else {
      setOverallText('');
      setFixedDrafts([]);
      setGoalType('');
      setTargetSavingsText('');
      setGoalNotes('');
      setRows(
        EXPENSE_CATEGORIES.map((cat) => ({
          category: cat,
          amountText: '0',
          allocatedInPaise: 0,
          source: 'manual',
          rationale: null,
          historicalAverageInRupees: histMap.get(cat) ?? 0,
        }))
      );
      setHasManualEdits(false);
      setRecommendedSnapshot(null);
      setStep(1);
    }
  }, [isOpen, existingWorkspace, initialFocusStep]);

  const parsedOverallPaise = useMemo(() => {
    const val = parseFloat(overallText);
    if (!overallText.trim() || !Number.isFinite(val) || val <= 0) return 0;
    return Math.round(val * 100);
  }, [overallText]);

  const totalFixedPaise = useMemo(() => {
    return fixedDrafts.reduce((sum, fx) => {
      const val = parseFloat(fx.amountText);
      if (!Number.isFinite(val) || val <= 0) return sum;
      return sum + Math.round(val * 100);
    }, 0);
  }, [fixedDrafts]);

  const allocationValidation = useMemo(() => {
    let totalAllocatedPaise = 0;
    let hasInvalidRow = false;

    for (const row of rows) {
      const trimmed = row.amountText.trim();
      if (trimmed === '') {
        hasInvalidRow = true;
        continue;
      }
      const num = Number(trimmed);
      if (!Number.isFinite(num) || num < 0) {
        hasInvalidRow = true;
        continue;
      }
      totalAllocatedPaise += row.allocatedInPaise;
    }

    const unallocatedPaise = parsedOverallPaise - totalAllocatedPaise;
    const isReconciled =
      parsedOverallPaise >= 100 && !hasInvalidRow && unallocatedPaise === 0;

    return {
      totalAllocatedPaise,
      unallocatedPaise,
      hasInvalidRow,
      isReconciled,
    };
  }, [rows, parsedOverallPaise]);

  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  const detectedRecurring = existingWorkspace?.detectedRecurring || [];

  const handleAddFixedExpense = () => {
    setErrorMsg(null);
    const label = newFixedLabel.trim();
    const amt = parseFloat(newFixedAmount);
    if (!label) {
      setErrorMsg('Enter a name for the fixed monthly expense.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg('Enter a valid positive amount for the fixed expense.');
      return;
    }
    setFixedDrafts((prev) => [
      ...prev,
      {
        id: `fx_${Date.now()}`,
        label,
        amountText: String(Math.round(amt * 100) / 100),
        category: newFixedCategory,
        isFromDetectedRecurring: false,
      },
    ]);
    setNewFixedLabel('');
    setNewFixedAmount('');
  };

  const handleIncludeRecurringCandidate = (candidate: DetectedRecurringCandidate) => {
    const alreadyAdded = fixedDrafts.some(
      (f) => f.label.toLowerCase() === candidate.label.toLowerCase()
    );
    if (alreadyAdded) return;
    setFixedDrafts((prev) => [
      ...prev,
      {
        id: `fx_rec_${Date.now()}_${candidate.id}`,
        label: candidate.label,
        amountText: String(candidate.estimatedAmountInRupees),
        category: candidate.category,
        isFromDetectedRecurring: true,
      },
    ]);
  };

  const handleRemoveFixed = (id: string) => {
    setFixedDrafts((prev) => prev.filter((f) => f.id !== id));
  };

  const buildFixedPayload = () => {
    return fixedDrafts
      .map((fx) => {
        const val = parseFloat(fx.amountText);
        if (!fx.label.trim() || !Number.isFinite(val) || val <= 0) return null;
        return {
          id: fx.id,
          label: fx.label.trim(),
          amountInPaise: Math.round(val * 100),
          category: fx.category,
          isFromDetectedRecurring: Boolean(fx.isFromDetectedRecurring),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  };

  const buildGoalPayload = () => {
    const savingsVal = targetSavingsText.trim() ? parseFloat(targetSavingsText) : null;
    const savingsPaise =
      savingsVal !== null && Number.isFinite(savingsVal) && savingsVal >= 0
        ? Math.round(savingsVal * 100)
        : null;

    if (!goalType.trim() && savingsPaise === null && !goalNotes.trim()) {
      return null;
    }
    return {
      type: goalType.trim() || null,
      targetSavingsInPaise: savingsPaise,
      notes: goalNotes.trim() || null,
    };
  };

  const handleGenerateRecommendation = async (forceRegenerate = false) => {
    setErrorMsg(null);
    if (parsedOverallPaise < 100) {
      setErrorMsg('Please enter an overall monthly budget of at least ₹1.00.');
      return;
    }

    if (targetSavingsText.trim()) {
      const sav = parseFloat(targetSavingsText);
      if (!Number.isFinite(sav) || sav < 0) {
        setErrorMsg('Target savings cannot be negative.');
        return;
      }
    }

    // Never overwrite manual edits without explicit user confirmation
    if (forceRegenerate && hasManualEdits && !confirmRegenerateOverwrite) {
      setConfirmRegenerateOverwrite(true);
      return;
    }

    setConfirmRegenerateOverwrite(false);
    setIsGenerating(true);

    try {
      const res = await budgetService.recommendAllocations({
        monthKey,
        overallBudgetInPaise: parsedOverallPaise,
        fixedExpenses: buildFixedPayload(),
        goal: buildGoalPayload(),
        // Only a repeat request needs a new answer. The first one can use a saved answer.
        forceRegenerate: forceRegenerate && recommendedSnapshot !== null,
      });

      const rec = res.data;
      setRecommendedSnapshot({
        items: rec.allocations,
        source: rec.source,
        isStarterSuggestion: rec.isStarterSuggestion,
        monthsAnalyzedCount: rec.monthsAnalyzedCount,
        overallExplanation: rec.overallExplanation,
        adviceNotes: rec.adviceNotes,
        promptVersion: rec.promptVersion,
        generatedAt: rec.generatedAt,
        notice: rec.notice,
      });

      const rowSource: AllocationSource =
        rec.source === 'ai' ? 'ai' : rec.source === 'starter' ? 'starter' : 'manual';

      setRows(
        rec.allocations.map((item) => ({
          category: item.categoryId,
          amountText: String(item.recommendedAmountInRupees),
          allocatedInPaise: item.recommendedAmountInPaise,
          source: rowSource,
          rationale: item.explanation,
          historicalAverageInRupees: item.supportingHistoricalAverageInRupees,
        }))
      );
      setHasManualEdits(false);
      setStep(2);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not generate allocation suggestions. You can enter category limits manually.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRowAmountChange = (category: ExpenseCategory, nextText: string) => {
    setErrorMsg(null);
    setConfirmRegenerateOverwrite(false);
    const num = Number(nextText.trim());
    const nextPaise =
      nextText.trim() !== '' && Number.isFinite(num) && num >= 0
        ? Math.round(num * 100)
        : -1;

    setRows((prev) =>
      prev.map((row) =>
        row.category === category
          ? {
              ...row,
              amountText: nextText,
              allocatedInPaise: nextPaise >= 0 ? nextPaise : row.allocatedInPaise,
              source: 'manual',
            }
          : row
      )
    );
    setHasManualEdits(true);
  };

  const handleNudgeCategory = (category: ExpenseCategory, deltaRupees: number) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.category !== category) return row;
        const currentPaise = Math.max(0, row.allocatedInPaise);
        const nextPaise = Math.max(0, currentPaise + Math.round(deltaRupees * 100));
        return {
          ...row,
          amountText: String(nextPaise / 100),
          allocatedInPaise: nextPaise,
          source: 'manual',
        };
      })
    );
    setHasManualEdits(true);
    setConfirmRegenerateOverwrite(false);
  };

  const handleResetToRecommended = () => {
    if (!recommendedSnapshot) return;
    setErrorMsg(null);
    setConfirmRegenerateOverwrite(false);
    const rowSource: AllocationSource =
      recommendedSnapshot.source === 'ai'
        ? 'ai'
        : recommendedSnapshot.source === 'starter'
        ? 'starter'
        : 'manual';
    setRows(
      recommendedSnapshot.items.map((item) => ({
        category: item.categoryId,
        amountText: String(item.recommendedAmountInRupees),
        allocatedInPaise: item.recommendedAmountInPaise,
        source: rowSource,
        rationale: item.explanation,
        historicalAverageInRupees: item.supportingHistoricalAverageInRupees,
      }))
    );
    setHasManualEdits(false);
  };

  const handleSaveBudget = async () => {
    setErrorMsg(null);
    if (parsedOverallPaise < 100) {
      setErrorMsg('Overall monthly budget must be at least ₹1.00.');
      return;
    }
    if (!allocationValidation.isReconciled) {
      setErrorMsg('Category allocations must exactly equal the overall monthly budget before saving.');
      return;
    }

    setIsSaving(true);
    try {
      let mode: BudgetAllocationMode = 'manual';
      if (recommendedSnapshot) {
        if (recommendedSnapshot.source === 'ai') {
          mode = hasManualEdits ? 'hybrid' : 'ai';
        } else if (recommendedSnapshot.source === 'starter') {
          mode = hasManualEdits ? 'hybrid' : 'starter';
        } else {
          mode = 'manual';
        }
      } else if (existingWorkspace?.budget?.allocationMeta?.isAiRecommended) {
        mode = hasManualEdits ? 'hybrid' : existingWorkspace.budget.allocationMeta.mode;
      }

      const res = await budgetService.saveBudgetPlan({
        monthKey,
        overallBudgetInPaise: parsedOverallPaise,
        allocations: rows.map((r) => ({
          category: r.category,
          allocatedInPaise: r.allocatedInPaise,
          source: r.source,
          rationale: r.rationale,
        })),
        fixedExpenses: buildFixedPayload(),
        goal: buildGoalPayload(),
        allocationMeta: {
          mode,
          isAiRecommended:
            recommendedSnapshot?.source === 'ai' ||
            Boolean(existingWorkspace?.budget?.allocationMeta?.isAiRecommended),
          hasManualEdits,
          summary:
            recommendedSnapshot?.overallExplanation ||
            existingWorkspace?.budget?.allocationMeta?.summary ||
            null,
          adviceNotes:
            recommendedSnapshot?.adviceNotes ||
            existingWorkspace?.budget?.allocationMeta?.adviceNotes ||
            [],
          promptVersion: recommendedSnapshot?.promptVersion || null,
          generatedAt: recommendedSnapshot?.generatedAt || null,
        },
      });

      onSaved(res.data);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save budget.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/45 backdrop-blur-xs">
      <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden text-[#141C17]">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#E2E8E4] bg-[#F8FAFC] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center text-[#1B6E4A] shrink-0">
              <SlidersHorizontal className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#141C17] truncate">
                {existingWorkspace?.isConfigured ? `Edit Budget: ${periodLabel}` : `Plan Budget: ${periodLabel}`}
              </h2>
              <p className="text-xs text-[#556159]">
                {step === 1
                  ? 'Step 1 of 2: Enter your monthly limit and optional context'
                  : 'Step 2 of 2: Review, customize, and confirm category allocations'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#7A867E] hover:text-[#141C17] hover:bg-[#EFF3F1] rounded-xl transition-colors cursor-pointer"
            aria-label="Close budget planner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator Bar */}
        <div className="px-5 py-2.5 bg-white border-b border-[#E2E8E4] flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
              step === 1
                ? 'bg-[#18231E] text-white'
                : 'bg-[#F8FAFC] text-[#556159] hover:text-[#141C17]'
            }`}
          >
            1. Overall Limit & Context
          </button>
          <span className="text-[#B4BEB7]">/</span>
          <button
            type="button"
            onClick={() => {
              if (parsedOverallPaise >= 100) setStep(2);
            }}
            disabled={parsedOverallPaise < 100}
            className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              step === 2
                ? 'bg-[#18231E] text-white'
                : 'bg-[#F8FAFC] text-[#556159] hover:text-[#141C17]'
            }`}
          >
            2. Category Allocations
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 bg-[#FDF2F2] border border-[#F9D2D2] rounded-xl text-xs text-[#C24141] flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="font-medium">{errorMsg}</span>
            </div>
          )}

          {step === 1 ? (
            <div className="space-y-6">
              {/* Overall Monthly Budget Input */}
              <div className="space-y-2">
                <label htmlFor="planner-overall-budget" className="block text-xs font-bold uppercase tracking-wider text-[#141C17]">
                  Overall Monthly Spending Budget ({periodLabel}) <span className="text-[#C24141]">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-[#1B6E4A]">
                    ₹
                  </span>
                  <input
                    id="planner-overall-budget"
                    type="number"
                    min="1"
                    step="100"
                    placeholder="e.g. 20000"
                    value={overallText}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setOverallText(e.target.value);
                    }}
                    className="w-full pl-9 pr-4 py-3 text-xl font-extrabold font-mono text-[#141C17] bg-white border border-[#D5DDD8] rounded-xl shadow-2xs focus:outline-none focus:border-[#1B6E4A] focus:ring-2 focus:ring-[#1B6E4A]/15"
                  />
                </div>
                <p className="text-xs text-[#556159]">
                  This is your planned spending cap for {periodLabel}. BucksBunny never assumes this equals your income or bank balance.
                </p>
                {existingWorkspace?.historySummary && existingWorkspace.historySummary.hasSufficientHistory && (
                  <p className="text-xs font-medium text-[#1B6E4A] flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Your recent monthly spending average is{' '}
                      {formatRupees(existingWorkspace.historySummary.averageMonthlyTotalRupees)} across{' '}
                      {existingWorkspace.historySummary.monthsAnalyzedCount} month(s).
                    </span>
                  </p>
                )}
              </div>

              {/* Optional Fixed Obligations & Detected Recurring Candidates */}
              <div className="p-4 bg-[#F8FAFC] border border-[#E2E8E4] rounded-2xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <h3 className="text-sm font-bold text-[#141C17]">
                      Fixed Monthly Obligations <span className="text-xs font-normal text-[#556159]">(optional)</span>
                    </h3>
                    <p className="text-xs text-[#556159]">
                      Rent, broadband, tuition, or subscriptions you want prioritized before discretionary categories.
                    </p>
                  </div>
                  {totalFixedPaise > 0 && (
                    <span className="text-xs font-mono font-bold text-[#141C17] bg-white px-2.5 py-1 rounded-lg border border-[#E2E8E4] self-start">
                      Total fixed: {formatRupees(totalFixedPaise / 100)}
                    </span>
                  )}
                </div>

                {/* Reviewable Detected Recurring Expenses (Explicit user approval required) */}
                {detectedRecurring.length > 0 && (
                  <div className="p-3 bg-white border border-[#E2E8E4] rounded-xl space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141C17]">
                      <Info className="w-3.5 h-3.5 text-[#1B6E4A]" />
                      <span>Detected repeated expenses (review to include)</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {detectedRecurring.map((cand) => {
                        const included = fixedDrafts.some(
                          (f) => f.label.toLowerCase() === cand.label.toLowerCase()
                        );
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            disabled={included}
                            onClick={() => handleIncludeRecurringCandidate(cand)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-xl border transition-colors cursor-pointer ${
                              included
                                ? 'bg-[#EAF7EE] text-[#1B6E4A] border-[#CDEED6] cursor-default'
                                : 'bg-[#F8FAFC] hover:bg-[#EFF3F1] text-[#141C17] border-[#E2E8E4]'
                            }`}
                          >
                            <span className="font-semibold">{cand.label}</span>
                            <span className="font-mono text-[#556159]">
                              ~{formatRupees(cand.estimatedAmountInRupees)}
                            </span>
                            <span className="text-xs text-[#7A867E]">
                              ({cand.occurrenceMonthsCount}m)
                            </span>
                            {included ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6E4A]" />
                            ) : (
                              <Plus className="w-3.5 h-3.5 text-[#1B6E4A]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Current Fixed Draft List */}
                {fixedDrafts.length > 0 && (
                  <div className="space-y-2">
                    {fixedDrafts.map((fx) => (
                      <div
                        key={fx.id}
                        className="flex items-center justify-between gap-2 p-2.5 bg-white border border-[#E2E8E4] rounded-xl text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#141C17] block truncate">
                            {fx.label}
                          </span>
                          <span className="text-xs text-[#556159]">{fx.category}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold text-[#141C17]">
                            {formatRupees(parseFloat(fx.amountText) || 0)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFixed(fx.id)}
                            className="p-1 text-[#8C9890] hover:text-[#C24141] rounded-lg transition-colors cursor-pointer"
                            aria-label={`Remove ${fx.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add Fixed Expense Row */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    placeholder="Expense name (e.g. Rent)"
                    value={newFixedLabel}
                    onChange={(e) => setNewFixedLabel(e.target.value)}
                    className="sm:col-span-4 px-3 py-2 text-xs bg-white border border-[#E2E8E4] rounded-xl text-[#141C17] focus:outline-none focus:border-[#1B6E4A]"
                  />
                  <input
                    type="number"
                    min="1"
                    placeholder="Amount (₹)"
                    value={newFixedAmount}
                    onChange={(e) => setNewFixedAmount(e.target.value)}
                    className="sm:col-span-3 px-3 py-2 text-xs font-mono bg-white border border-[#E2E8E4] rounded-xl text-[#141C17] focus:outline-none focus:border-[#1B6E4A]"
                  />
                  <select
                    value={newFixedCategory}
                    onChange={(e) => setNewFixedCategory(e.target.value as ExpenseCategory)}
                    className="sm:col-span-3 px-2.5 py-2 text-xs bg-white border border-[#E2E8E4] rounded-xl text-[#141C17] focus:outline-none focus:border-[#1B6E4A]"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddFixedExpense}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 bg-white hover:bg-[#EFF3F1] text-[#1B6E4A] border border-[#E2E8E4] rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {parsedOverallPaise > 0 && totalFixedPaise > parsedOverallPaise && (
                  <div className="p-3 bg-[#FEF6EE] border border-[#FDE68A] rounded-xl text-xs text-[#C26118] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Your fixed obligations ({formatRupees(totalFixedPaise / 100)}) exceed your overall budget ({formatRupees(parsedOverallPaise / 100)}). Consider increasing the overall limit or adjusting fixed items.
                    </span>
                  </div>
                )}
              </div>

              {/* Optional Financial Goal & Context */}
              <div className="p-4 bg-[#F8FAFC] border border-[#E2E8E4] rounded-2xl space-y-3">
                <h3 className="text-sm font-bold text-[#141C17]">
                  Financial Goal & Context <span className="text-xs font-normal text-[#556159]">(optional)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="goal-type" className="block text-xs font-semibold text-[#556159] mb-1">
                      Priority / Preference
                    </label>
                    <select
                      id="goal-type"
                      value={goalType}
                      onChange={(e) => setGoalType(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8E4] rounded-xl text-[#141C17] focus:outline-none focus:border-[#1B6E4A]"
                    >
                      <option value="">No specific preference</option>
                      {GOAL_TYPES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="goal-savings" className="block text-xs font-semibold text-[#556159] mb-1">
                      Target Monthly Savings Goal (₹)
                    </label>
                    <input
                      id="goal-savings"
                      type="number"
                      min="0"
                      placeholder="Optional (e.g. 5000)"
                      value={targetSavingsText}
                      onChange={(e) => setTargetSavingsText(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E2E8E4] rounded-xl text-[#141C17] focus:outline-none focus:border-[#1B6E4A]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="goal-notes" className="block text-xs font-semibold text-[#556159] mb-1">
                    Notes for this month
                  </label>
                  <textarea
                    id="goal-notes"
                    rows={2}
                    maxLength={400}
                    placeholder="e.g. Family visit mid-month, expect higher groceries..."
                    value={goalNotes}
                    onChange={(e) => setGoalNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8E4] rounded-xl text-[#141C17] placeholder:text-[#8C9890] focus:outline-none focus:border-[#1B6E4A] resize-none"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Source / Transparency Banner */}
              {recommendedSnapshot && (
                <div
                  className={`p-4 rounded-2xl border space-y-2 ${
                    recommendedSnapshot.isStarterSuggestion
                      ? 'bg-[#FEF6EE] border-[#FDE68A] text-[#141C17]'
                      : 'bg-[#15241C] border-[#23352A] text-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles
                        className={`w-4 h-4 ${
                          recommendedSnapshot.isStarterSuggestion ? 'text-[#C26118]' : 'text-[#34D399]'
                        }`}
                      />
                      <span className="text-xs font-bold">
                        {recommendedSnapshot.isStarterSuggestion
                          ? 'Starter Allocation Suggestion (Limited History)'
                          : recommendedSnapshot.source === 'ai'
                          ? `Bunny AI Allocation (${recommendedSnapshot.monthsAnalyzedCount} month(s) analyzed)`
                          : `History-Based Allocation (${recommendedSnapshot.monthsAnalyzedCount} month(s) analyzed)`}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-lg ${
                        recommendedSnapshot.isStarterSuggestion
                          ? 'bg-white text-[#C26118] border border-[#FDE68A]'
                          : 'bg-[#1F3D2E] text-[#CDEED6]'
                      }`}
                    >
                      Not saved until you confirm
                    </span>
                  </div>
                  <p
                    className={`text-xs leading-relaxed ${
                      recommendedSnapshot.isStarterSuggestion ? 'text-[#556159]' : 'text-[#C8D5CE]'
                    }`}
                  >
                    {recommendedSnapshot.overallExplanation}
                  </p>
                  {recommendedSnapshot.notice && (
                    <p className="text-xs text-[#FCD34D]">
                      {recommendedSnapshot.notice}
                      {recommendedSnapshot.source === 'ai'
                        ? ' This is your previous suggestion.'
                        : ' This suggestion is calculated from your spending history.'}
                    </p>
                  )}
                </div>
              )}

              {/* Live Reconciliation Strip */}
              <div
                className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  allocationValidation.isReconciled
                    ? 'bg-[#EAF7EE] border-[#CDEED6]'
                    : allocationValidation.unallocatedPaise < 0
                    ? 'bg-[#FDF2F2] border-[#F9D2D2]'
                    : 'bg-[#FEF6EE] border-[#FDE68A]'
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                  <div>
                    <span className="text-[#556159]">Budget: </span>
                    <span className="font-mono font-bold text-[#141C17]">
                      {formatRupees(parsedOverallPaise / 100)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#556159]">Allocated: </span>
                    <span className="font-mono font-bold text-[#141C17]">
                      {formatRupees(allocationValidation.totalAllocatedPaise / 100)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-bold">
                  {allocationValidation.isReconciled ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#1B6E4A]" />
                      <span className="text-[#1B6E4A]">Reconciled (₹0 unallocated)</span>
                    </>
                  ) : allocationValidation.unallocatedPaise > 0 ? (
                    <>
                      <AlertCircle className="w-4 h-4 text-[#C26118]" />
                      <span className="text-[#C26118]">
                        {formatRupees(allocationValidation.unallocatedPaise / 100)} remaining unallocated
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-[#C24141]" />
                      <span className="text-[#C24141]">
                        Over-allocated by {formatRupees(Math.abs(allocationValidation.unallocatedPaise) / 100)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Action Toolbar for Step 2 */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleGenerateRecommendation(true)}
                    disabled={isGenerating}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F8FAFC] hover:bg-[#EFF3F1] text-[#141C17] border border-[#E2E8E4] rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isGenerating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1B6E4A]" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-[#1B6E4A]" />
                    )}
                    <span>{recommendedSnapshot ? 'Regenerate Suggestion' : 'Suggest with AI'}</span>
                  </button>

                  {recommendedSnapshot && hasManualEdits && (
                    <button
                      type="button"
                      onClick={handleResetToRecommended}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#F8FAFC] text-[#556159] border border-[#E2E8E4] rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset to Recommended</span>
                    </button>
                  )}
                </div>

                {/* Overall quick-edit inline */}
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#556159]">Total Limit (₹):</span>
                  <input
                    type="number"
                    min="1"
                    step="100"
                    value={overallText}
                    onChange={(e) => setOverallText(e.target.value)}
                    className="w-28 px-2.5 py-1 text-xs font-mono font-bold bg-white border border-[#D5DDD8] rounded-lg text-[#141C17] focus:outline-none focus:border-[#1B6E4A]"
                  />
                </div>
              </div>

              {/* Explicit overwrite confirmation banner */}
              {confirmRegenerateOverwrite && (
                <div className="p-3 bg-[#FEF6EE] border border-[#FDE68A] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-[#C26118] font-medium">
                    You have manual edits. Regenerating will replace your current category numbers.
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmRegenerateOverwrite(false)}
                      className="px-2.5 py-1 bg-white border border-[#E2E8E4] rounded-lg font-semibold text-[#556159] cursor-pointer"
                    >
                      Keep Edits
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGenerateRecommendation(true)}
                      className="px-2.5 py-1 bg-[#1B6E4A] text-white rounded-lg font-semibold cursor-pointer"
                    >
                      Replace & Regenerate
                    </button>
                  </div>
                </div>
              )}

              {/* Category Allocation Rows */}
              <div className="divide-y divide-[#EFF3F1] border border-[#E2E8E4] rounded-2xl overflow-hidden">
                {rows.map((row) => {
                  const pct =
                    parsedOverallPaise > 0
                      ? Math.round((Math.max(0, row.allocatedInPaise) / parsedOverallPaise) * 1000) / 10
                      : 0;
                  const num = Number(row.amountText.trim());
                  const rowInvalid = row.amountText.trim() === '' || !Number.isFinite(num) || num < 0;

                  return (
                    <div
                      key={row.category}
                      className="p-3.5 sm:p-4 bg-white hover:bg-[#F8FAFC]/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[#141C17]">{row.category}</span>
                          <span className="text-xs font-mono text-[#556159] bg-[#F8FAFC] border border-[#E2E8E4] px-2 py-0.5 rounded-md">
                            {pct}%
                          </span>
                          {row.historicalAverageInRupees > 0 ? (
                            <span className="text-xs text-[#556159]">
                              Avg: {formatRupees(row.historicalAverageInRupees)}/mo
                            </span>
                          ) : (
                            <span className="text-xs text-[#8C9890]">No prior history</span>
                          )}
                        </div>
                        {row.rationale && (
                          <p className="text-xs text-[#556159] leading-snug">{row.rationale}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleNudgeCategory(row.category, -500)}
                          className="px-2 py-1.5 text-xs font-semibold bg-[#F8FAFC] hover:bg-[#EFF3F1] border border-[#E2E8E4] rounded-lg text-[#556159] cursor-pointer"
                          title="Decrease by ₹500"
                        >
                          -500
                        </button>
                        <div className="relative w-32">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#7A867E]">
                            ₹
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="50"
                            aria-label={`${row.category} allocation in rupees`}
                            value={row.amountText}
                            onChange={(e) => handleRowAmountChange(row.category, e.target.value)}
                            className={`w-full pl-6 pr-2.5 py-1.5 text-sm font-mono font-bold rounded-xl border focus:outline-none transition-colors ${
                              rowInvalid
                                ? 'bg-[#FEF2F2] border-[#C24141] text-[#C24141]'
                                : 'bg-white border-[#D5DDD8] focus:border-[#1B6E4A] text-[#141C17]'
                            }`}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleNudgeCategory(row.category, 500)}
                          className="px-2 py-1.5 text-xs font-semibold bg-[#F8FAFC] hover:bg-[#EFF3F1] border border-[#E2E8E4] rounded-lg text-[#556159] cursor-pointer"
                          title="Increase by ₹500"
                        >
                          +500
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-4 border-t border-[#E2E8E4] bg-[#F8FAFC] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-[#556159] hover:text-[#141C17] hover:bg-[#EFF3F1] rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    if (parsedOverallPaise < 100) {
                      setErrorMsg('Please enter an overall monthly budget of at least ₹1.00.');
                      return;
                    }
                    setStep(2);
                  }}
                  className="px-4 py-2.5 bg-white hover:bg-[#EFF3F1] text-[#141C17] border border-[#E2E8E4] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Allocate Manually
                </button>
                <button
                  type="button"
                  onClick={() => handleGenerateRecommendation(false)}
                  disabled={isGenerating || parsedOverallPaise < 100}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#1B6E4A] hover:bg-[#145639] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Analyzing Spending...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Analyze & Suggest Allocations</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={isSaving}
                className="inline-flex items-center justify-center gap-1 px-4 py-2 text-xs font-semibold text-[#556159] hover:text-[#141C17] hover:bg-[#EFF3F1] rounded-xl transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to Step 1</span>
              </button>
              <div className="flex items-center gap-2.5 justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSaving}
                  className="px-4 py-2 text-xs font-semibold text-[#556159] hover:text-[#141C17] hover:bg-[#EFF3F1] rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveBudget}
                  disabled={isSaving || !allocationValidation.isReconciled}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#1B6E4A] hover:bg-[#145639] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving Budget...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Save & Activate Budget</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

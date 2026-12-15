import { Budget, BudgetAlertLevel } from '../models/Budget';
import { Expense } from '../models/Expense';
import { notificationService } from './notification.service';
import {
  calculateActualSpendingFromExpenses,
  evaluateConsumptionStatus,
  parseMonthPeriod,
  toMonthKey,
} from './budget.service';

const LEVEL_RANK: Record<BudgetAlertLevel, number> = {
  none: 0,
  warning: 1,
  exceeded: 2,
};

/**
 * Evaluates active budget thresholds after expense or budget mutations and dispatches
 * non-spammy notifications through the existing NotificationService when thresholds cross upward.
 * Safe to invoke without halting parent transactions.
 */
export async function evaluateAndDispatchBudgetAlerts(
  userId: string,
  targetDateOrMonthKey?: Date | string
): Promise<void> {
  try {
    const monthKey =
      typeof targetDateOrMonthKey === 'string'
        ? parseMonthPeriod(targetDateOrMonthKey).monthKey
        : toMonthKey(targetDateOrMonthKey || new Date());

    const period = parseMonthPeriod(monthKey);

    const budget = await Budget.findOne({
      userId,
      monthKey: period.monthKey,
      category: null,
      status: { $ne: 'archived' },
    });

    if (!budget) return;

    const expenses = await Expense.find({
      userId,
      date: { $gte: period.start, $lte: period.end },
    });

    const actual = calculateActualSpendingFromExpenses(period.monthKey, expenses);
    const prevOverallLevel: BudgetAlertLevel = budget.alertState?.overallLevel || 'none';
    const prevCatLevels: Record<string, BudgetAlertLevel> = {
      ...(budget.alertState?.categoryLevels || {}),
    };

    const overallEval = evaluateConsumptionStatus(budget.amountInPaise, actual.totalSpentInPaise);
    const nextOverallLevel = overallEval.alertLevel;

    let stateChanged = false;

    // 1. Overall budget threshold alert on upward crossing
    if (LEVEL_RANK[nextOverallLevel] > LEVEL_RANK[prevOverallLevel]) {
      const isExceeded = nextOverallLevel === 'exceeded';
      const limitRupees = (budget.amountInPaise / 100).toLocaleString('en-IN');
      const spentRupees = actual.totalSpentInRupees.toLocaleString('en-IN');

      await notificationService.createNotification({
        recipientUserId: userId,
        actorUserId: null,
        type: isExceeded ? 'budget_exceeded' : 'budget_warning',
        title: isExceeded
          ? `Monthly budget exceeded (${period.label})`
          : `Approaching monthly budget (${period.label})`,
        message: isExceeded
          ? `You have spent ₹${spentRupees} against your ₹${limitRupees} budget for ${period.label}.`
          : `You have used ${overallEval.percentageConsumed}% (₹${spentRupees} of ₹${limitRupees}) of your ${period.label} budget.`,
        relatedEntityType: 'budget',
        relatedEntityId: budget._id,
        data: {
          monthKey: period.monthKey,
          level: nextOverallLevel,
          percentageConsumed: overallEval.percentageConsumed,
        },
        deduplicationKey: `budget:${userId}:${period.monthKey}:overall:${nextOverallLevel}`,
      });
      stateChanged = true;
    } else if (nextOverallLevel !== prevOverallLevel) {
      // Spending dropped below previous threshold (e.g., expense deleted/edited) -> update silently
      stateChanged = true;
    }

    // 2. Category-level threshold alerts on upward crossing
    const nextCatLevels: Record<string, BudgetAlertLevel> = { ...prevCatLevels };

    if (Array.isArray(budget.allocations)) {
      for (const alloc of budget.allocations) {
        if (alloc.allocatedInPaise <= 0) continue;

        const catSpentPaise = actual.byCategory[alloc.category]?.spentInPaise || 0;
        const catEval = evaluateConsumptionStatus(alloc.allocatedInPaise, catSpentPaise);
        const prevCatLevel: BudgetAlertLevel = prevCatLevels[alloc.category] || 'none';
        const nextCatLevel = catEval.alertLevel;

        if (LEVEL_RANK[nextCatLevel] > LEVEL_RANK[prevCatLevel]) {
          const isExceeded = nextCatLevel === 'exceeded';
          const catLimitRupees = (alloc.allocatedInPaise / 100).toLocaleString('en-IN');
          const catSpentRupees = (catSpentPaise / 100).toLocaleString('en-IN');

          await notificationService.createNotification({
            recipientUserId: userId,
            actorUserId: null,
            type: isExceeded ? 'budget_exceeded' : 'budget_warning',
            title: isExceeded
              ? `${alloc.category} limit exceeded`
              : `${alloc.category} approaching limit`,
            message: isExceeded
              ? `${alloc.category} spending reached ₹${catSpentRupees} (limit ₹${catLimitRupees}) in ${period.label}.`
              : `${alloc.category} reached ${catEval.percentageConsumed}% (₹${catSpentRupees} of ₹${catLimitRupees}) in ${period.label}.`,
            relatedEntityType: 'budget',
            relatedEntityId: budget._id,
            data: {
              monthKey: period.monthKey,
              category: alloc.category,
              level: nextCatLevel,
              percentageConsumed: catEval.percentageConsumed,
            },
            deduplicationKey: `budget:${userId}:${period.monthKey}:cat:${alloc.category}:${nextCatLevel}`,
          });
          stateChanged = true;
        } else if (nextCatLevel !== prevCatLevel) {
          stateChanged = true;
        }

        nextCatLevels[alloc.category] = nextCatLevel;
      }
    }

    if (stateChanged) {
      await Budget.updateOne(
        { _id: budget._id },
        {
          $set: {
            alertState: {
              overallLevel: nextOverallLevel,
              categoryLevels: nextCatLevels,
            },
          },
        }
      );
    }
  } catch (err) {
    console.error('[BudgetAlerts] Non-fatal alert evaluation error:', err);
  }
}

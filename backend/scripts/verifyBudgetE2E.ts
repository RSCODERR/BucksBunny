import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app';
import { connectToDatabase, disconnectFromDatabase } from '../src/config/database';
import { User } from '../src/models/User';
import { Budget } from '../src/models/Budget';
import { Expense, EXPENSE_CATEGORIES } from '../src/models/Expense';
import { Debt } from '../src/models/Debt';
import { Repayment } from '../src/models/Repayment';
import { Notification } from '../src/models/Notification';
import { generateAuthToken } from '../src/utils/auth.token';

async function apiRequest(
  baseUrl: string,
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function runE2E() {
  await connectToDatabase();

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Could not determine test server port');
  }
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  const ts = String(Date.now()).slice(-8);
  const userA = await User.create({
    name: 'Budget Test A',
    username: `ba_${ts}`,
    email: `btest_a_${ts}@example.com`,
    password: 'TestPassword123!',
    agreedToTerms: true,
    agreedToTermsAt: new Date(),
    isEmailVerified: true,
  });
  const userB = await User.create({
    name: 'Budget Test B',
    username: `bb_${ts}`,
    email: `btest_b_${ts}@example.com`,
    password: 'TestPassword123!',
    agreedToTerms: true,
    agreedToTermsAt: new Date(),
    isEmailVerified: true,
  });

  const tokenA = generateAuthToken({ id: String(userA._id), email: userA.email });
  const tokenB = generateAuthToken({ id: String(userB._id), email: userB.email });

  try {
    console.log('1. Testing insufficient history starter recommendation (no auto-save)...');
    const recRes = await apiRequest(baseUrl, '/budgets/recommend', {
      method: 'POST',
      token: tokenA,
      body: {
        monthKey: '2026-12',
        overallBudgetInPaise: 2000000, // ₹20,000
      },
    });
    assert.equal(recRes.status, 200);
    assert.equal(recRes.json.data.isStarterSuggestion, true);
    assert.equal(recRes.json.data.source, 'starter');
    assert.equal(recRes.json.data.isApproved, false);
    const starterSum = recRes.json.data.allocations.reduce(
      (s: number, a: any) => s + a.recommendedAmountInPaise,
      0
    );
    assert.equal(starterSum, 2000000);

    // Confirm nothing was saved automatically
    const beforeSaveRes = await apiRequest(baseUrl, '/budgets?monthKey=2026-12', {
      token: tokenA,
    });
    assert.equal(beforeSaveRes.status, 200);
    assert.equal(beforeSaveRes.json.data.isConfigured, false);

    console.log('2. Testing rejection of mismatched and negative allocations...');
    const badMismatch = await apiRequest(baseUrl, '/budgets', {
      method: 'PUT',
      token: tokenA,
      body: {
        monthKey: '2026-12',
        overallBudgetInPaise: 2000000,
        allocations: EXPENSE_CATEGORIES.map((c) => ({
          category: c,
          allocatedInPaise: 100000, // 800,000 != 2,000,000
          source: 'manual',
        })),
      },
    });
    assert.equal(badMismatch.status, 400);

    const badNegative = await apiRequest(baseUrl, '/budgets', {
      method: 'PUT',
      token: tokenA,
      body: {
        monthKey: '2026-12',
        overallBudgetInPaise: 2000000,
        allocations: EXPENSE_CATEGORIES.map((c, idx) => ({
          category: c,
          allocatedInPaise: idx === 0 ? -500 : 2000500,
          source: 'manual',
        })),
      },
    });
    assert.equal(badNegative.status, 400);

    console.log('3. Saving confirmed November (historical) and December budgets...');
    const novAllocations = EXPENSE_CATEGORIES.map((c) => ({
      category: c,
      allocatedInPaise: c === 'Food & Dining' ? 600000 : 200000, // 6k + 7*2k = 20k
      source: 'manual',
    }));
    const saveNov = await apiRequest(baseUrl, '/budgets', {
      method: 'PUT',
      token: tokenA,
      body: {
        monthKey: '2026-11',
        overallBudgetInPaise: 2000000,
        allocations: novAllocations,
      },
    });
    assert.equal(saveNov.status, 200);

    // December must NOT auto-copy November!
    const decCheckBefore = await apiRequest(baseUrl, '/budgets?monthKey=2026-12', {
      token: tokenA,
    });
    assert.equal(decCheckBefore.json.data.isConfigured, false);

    // Save December budget with Food & Dining = ₹1,000 (100,000 paise) and Bills & Utilities = ₹12,000 so ₹900 split (₹300 share) -> 30%, then ₹600 -> 90% warning!
    const decAllocations = EXPENSE_CATEGORIES.map((c) => ({
      category: c,
      allocatedInPaise:
        c === 'Food & Dining'
          ? 100000
          : c === 'Bills & Utilities'
          ? 1200000
          : c === 'Transport'
          ? 200000
          : 100000, // 1k + 12k + 2k + 5*1k = 20k
      source: 'ai',
    }));
    const saveDec = await apiRequest(baseUrl, '/budgets', {
      method: 'PUT',
      token: tokenA,
      body: {
        monthKey: '2026-12',
        overallBudgetInPaise: 2000000,
        allocations: decAllocations,
        fixedExpenses: [
          {
            id: 'fx-rent',
            label: 'Rent',
            amountInPaise: 1000000,
            category: 'Bills & Utilities',
          },
        ],
        goal: {
          type: 'Build emergency savings',
          targetSavingsInPaise: 500000,
        },
      },
    });
    assert.equal(saveDec.status, 200);
    assert.equal(saveDec.json.data.isConfigured, true);

    console.log('4. Recording ₹900 3-person split -> verifying ₹300 budget usage & debt exclusion...');
    const splitRes = await apiRequest(baseUrl, '/expenses', {
      method: 'POST',
      token: tokenA,
      body: {
        amount: 900,
        title: 'Group Dinner',
        category: 'Food & Dining',
        date: '2026-12-10',
        merchant: 'Bistro',
        item: 'Dinner',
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
        },
      },
    });
    assert.equal(splitRes.status, 201);
    const dinnerExpenseId = splitRes.json.data.expense.id;

    // Verify spent is ₹300 (30000 paise), NOT ₹900 (90000 paise)
    const decAfterSplit = await apiRequest(baseUrl, '/budgets?monthKey=2026-12', {
      token: tokenA,
    });
    assert.equal(decAfterSplit.json.data.spentInPaise, 30000);
    const foodRow = decAfterSplit.json.data.budget.categoryBreakdown.find(
      (c: any) => c.category === 'Food & Dining'
    );
    assert.equal(foodRow.spentInPaise, 30000);
    assert.equal(foodRow.remainingInPaise, 70000);

    console.log('5. Verifying repayment does NOT alter budget spending...');
    const debts = await Debt.find({ userId: userA._id, isSettled: false });
    assert.ok(debts.length >= 1);
    const repayRes = await apiRequest(
      baseUrl,
      `/expenses/debts/${String(debts[0]._id)}/repay`,
      {
        method: 'POST',
        token: tokenA,
        body: { amount: 300, channel: 'UPI Transfer', memo: 'Dinner payback' },
      }
    );
    assert.equal(repayRes.status, 200);

    const decAfterRepay = await apiRequest(baseUrl, '/budgets?monthKey=2026-12', {
      token: tokenA,
    });
    assert.equal(decAfterRepay.json.data.spentInPaise, 30000);

    console.log('6. Verifying alert creation (>= 80%), expense edit & delete sync...');
    const extraFood = await apiRequest(baseUrl, '/expenses', {
      method: 'POST',
      token: tokenA,
      body: {
        amount: 600,
        title: 'Lunch',
        category: 'Food & Dining',
        date: '2026-12-12',
        merchant: 'Cafe',
        item: 'Lunch',
      },
    });
    assert.equal(extraFood.status, 201);
    const lunchId = extraFood.json.data.expense.id;

    // Total Food & Dining = ₹900 / ₹1,000 = 90% -> warning notification should exist
    const notifRes = await apiRequest(baseUrl, '/notifications?page=1&limit=20', {
      token: tokenA,
    });
    assert.equal(notifRes.status, 200);
    assert.ok(
      notifRes.json.data.notifications.some((n: any) => n.type === 'budget_warning'),
      'Expected budget_warning notification when Food & Dining reached 90%'
    );

    // Edit Lunch from ₹600 -> ₹800 -> Food = ₹1,100 > ₹1,000 -> exceeded
    const editRes = await apiRequest(baseUrl, `/expenses/${lunchId}`, {
      method: 'PUT',
      token: tokenA,
      body: {
        amount: 800,
        title: 'Lunch Updated',
        category: 'Food & Dining',
        date: '2026-12-12',
        merchant: 'Cafe',
        item: 'Lunch',
      },
    });
    assert.equal(editRes.status, 200);

    const decAfterEdit = await apiRequest(baseUrl, '/budgets?monthKey=2026-12', {
      token: tokenA,
    });
    assert.equal(decAfterEdit.json.data.spentInPaise, 110000);
    const foodAfterEdit = decAfterEdit.json.data.budget.categoryBreakdown.find(
      (c: any) => c.category === 'Food & Dining'
    );
    assert.equal(foodAfterEdit.status, 'exceeded');

    // Delete Lunch -> back to ₹300
    const delRes = await apiRequest(baseUrl, `/expenses/${lunchId}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(delRes.status, 200);

    const decAfterDelete = await apiRequest(baseUrl, '/budgets?monthKey=2026-12', {
      token: tokenA,
    });
    assert.equal(decAfterDelete.json.data.spentInPaise, 30000);

    console.log('7. Verifying Budget History & Cross-User Isolation...');
    const histResA = await apiRequest(baseUrl, '/budgets/history', { token: tokenA });
    assert.equal(histResA.status, 200);
    assert.equal(histResA.json.data.history.length, 2); // Both 2026-12 and 2026-11 retained

    const userBCheck = await apiRequest(baseUrl, '/budgets?monthKey=2026-12', {
      token: tokenB,
    });
    assert.equal(userBCheck.status, 200);
    assert.equal(userBCheck.json.data.isConfigured, false);

    const userBHistory = await apiRequest(baseUrl, '/budgets/history', { token: tokenB });
    assert.equal(userBHistory.status, 200);
    assert.equal(userBHistory.json.data.history.length, 0);

    console.log('8. Verifying Budget Advice, Overview & Insights regression checks...');
    const adviceRes = await apiRequest(baseUrl, '/budgets/advice?monthKey=2026-12', {
      token: tokenA,
    });
    assert.equal(adviceRes.status, 200);
    assert.ok(adviceRes.json.data.advice && adviceRes.json.data.advice.sections.length > 0);

    const overviewRes = await apiRequest(baseUrl, '/expenses/overview', { token: tokenA });
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.json.data.personalShareInPaise, 30000);

    const insightsRes = await apiRequest(baseUrl, '/insights?range=this-month', { token: tokenA });
    assert.equal(insightsRes.status, 200);

    // Cleanup dinner expense too
    await apiRequest(baseUrl, `/expenses/${dinnerExpenseId}`, {
      method: 'DELETE',
      token: tokenA,
    });

    console.log('ALL E2E Budget & Regression tests PASSED.');
  } finally {
    await Promise.all([
      Budget.deleteMany({ userId: { $in: [userA._id, userB._id] } }),
      Expense.deleteMany({ userId: { $in: [userA._id, userB._id] } }),
      Debt.deleteMany({ userId: { $in: [userA._id, userB._id] } }),
      Repayment.deleteMany({ userId: { $in: [userA._id, userB._id] } }),
      Notification.deleteMany({ recipientUserId: { $in: [userA._id, userB._id] } }),
      User.deleteMany({ _id: { $in: [userA._id, userB._id] } }),
    ]);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectFromDatabase();
  }
}

void runE2E();

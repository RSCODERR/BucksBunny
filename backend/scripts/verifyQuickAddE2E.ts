import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app';
import { connectToDatabase, disconnectFromDatabase } from '../src/config/database';
import { User } from '../src/models/User';
import { QuickAddItem } from '../src/models/QuickAddItem';
import { Expense } from '../src/models/Expense';
import { Budget } from '../src/models/Budget';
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
    name: 'QuickAdd Test A',
    username: `qa_${ts}`,
    email: `qtest_a_${ts}@example.com`,
    password: 'TestPassword123!',
    agreedToTerms: true,
    agreedToTermsAt: new Date(),
    isEmailVerified: true,
  });
  const userB = await User.create({
    name: 'QuickAdd Test B',
    username: `qb_${ts}`,
    email: `qtest_b_${ts}@example.com`,
    password: 'TestPassword123!',
    agreedToTerms: true,
    agreedToTermsAt: new Date(),
    isEmailVerified: true,
  });

  const tokenA = generateAuthToken({ id: String(userA._id), email: userA.email });
  const tokenB = generateAuthToken({ id: String(userB._id), email: userB.email });

  try {
    console.log('1. Checking unauthenticated access returns 401...');
    const unauthRes = await apiRequest(baseUrl, '/quick-adds');
    assert.equal(unauthRes.status, 401);

    console.log('2. Creating 5 Quick Add items for User A...');
    const presets = [
      { label: 'Milk', amount: 60, category: 'Food & Dining', merchant: 'Mother Dairy', paymentMethod: 'UPI' },
      { label: 'Coffee', amount: 120, category: 'Entertainment', paymentMethod: 'UPI' },
      { label: 'Metro', amount: 40, category: 'Transport', paymentMethod: 'Card' },
      { label: 'Bread', amount: 45, category: 'Food & Dining', paymentMethod: 'Cash' },
      { label: 'Newspaper', amount: 15, category: 'Other', paymentMethod: 'Cash' },
    ];

    const createdIds: string[] = [];
    for (const preset of presets) {
      const res = await apiRequest(baseUrl, '/quick-adds', {
        method: 'POST',
        token: tokenA,
        body: preset,
      });
      assert.equal(res.status, 201);
      assert.equal(res.json.data.item.label, preset.label);
      assert.equal(res.json.data.item.amountInPaise, Math.round(preset.amount * 100));
      createdIds.push(res.json.data.item.id);
    }
    const milkId = createdIds[0];

    console.log('3. Verifying 6th Quick Add item is rejected with 400...');
    const sixthRes = await apiRequest(baseUrl, '/quick-adds', {
      method: 'POST',
      token: tokenA,
      body: { label: 'Extra Tea', amount: 20, category: 'Food & Dining' },
    });
    assert.equal(sixthRes.status, 400);

    console.log('4. Triggering "Milk" Quick Add and verifying expense + overview...');
    const trigRes = await apiRequest(baseUrl, `/quick-adds/${milkId}/trigger`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(trigRes.status, 201);
    assert.equal(trigRes.json.data.expense.amountInPaise, 6000);
    assert.equal(trigRes.json.data.preset.usageCount, 1);

    const overviewRes = await apiRequest(baseUrl, '/expenses/overview', {
      token: tokenA,
    });
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.json.data.totalSpendingInPaise, 6000);
    assert.equal(overviewRes.json.data.transactionCount, 1);

    console.log('5. Editing "Milk" preset amount to ₹65...');
    const patchRes = await apiRequest(baseUrl, `/quick-adds/${milkId}`, {
      method: 'PATCH',
      token: tokenA,
      body: { amount: 65 },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json.data.item.amountInPaise, 6500);

    console.log('6. Checking cross-user isolation for User B...');
    const listB = await apiRequest(baseUrl, '/quick-adds', { token: tokenB });
    assert.equal(listB.status, 200);
    assert.equal(listB.json.data.items.length, 0);

    const trigB = await apiRequest(baseUrl, `/quick-adds/${milkId}/trigger`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(trigB.status, 404);

    const delB = await apiRequest(baseUrl, `/quick-adds/${milkId}`, {
      method: 'DELETE',
      token: tokenB,
    });
    assert.equal(delB.status, 404);

    console.log('7. Deleting 1 item frees up a slot for a replacement item...');
    const delA = await apiRequest(baseUrl, `/quick-adds/${createdIds[4]}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(delA.status, 200);

    const replaceRes = await apiRequest(baseUrl, '/quick-adds', {
      method: 'POST',
      token: tokenA,
      body: { label: 'Eggs', amount: 80, category: 'Food & Dining' },
    });
    assert.equal(replaceRes.status, 201);

    const finalList = await apiRequest(baseUrl, '/quick-adds', { token: tokenA });
    assert.equal(finalList.status, 200);
    assert.equal(finalList.json.data.items.length, 5);
    assert.equal(finalList.json.data.maxItems, 5);

    console.log('ALL QUICK ADD E2E TESTS PASSED!');
  } finally {
    const userIds = [userA._id, userB._id];
    await Promise.all([
      QuickAddItem.deleteMany({ userId: { $in: userIds } }),
      Expense.deleteMany({ userId: { $in: userIds } }),
      Budget.deleteMany({ userId: { $in: userIds } }),
      Notification.deleteMany({ userId: { $in: userIds } }),
      User.deleteMany({ _id: { $in: userIds } }),
    ]);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectFromDatabase();
  }
}

runE2E().catch((err) => {
  console.error('Quick Add E2E failed:', err);
  process.exit(1);
});

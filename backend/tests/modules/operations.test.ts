import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/common/logger.js';
import { loadConfig } from '../../src/config/env.js';
import { createDatabaseClient } from '../../src/database/client.js';
import { runMigrations } from '../../src/database/migrator.js';
import { AuthRepository } from '../../src/modules/auth/auth.repository.js';

interface TestServer {
  baseUrl: string;
  repo: AuthRepository;
  close: () => Promise<void>;
}

const servers: TestServer[] = [];

async function startServer(): Promise<TestServer> {
  const config = loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'error',
    PORT: '0',
    JWT_SECRET: 'operations-test-secret-minimum-32-characters-ok',
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: '80',
  });
  const logger = createLogger(config.logLevel);
  const dbClient = createDatabaseClient(':memory:', logger);
  const db = dbClient.connect();
  runMigrations(db, logger);

  const repo = new AuthRepository(dbClient);
  const { app } = createApp({ config, logger, dbClient });
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address() as AddressInfo;

  const instance: TestServer = {
    baseUrl: `http://127.0.0.1:${address.port}`,
    repo,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      dbClient.close();
    },
  };
  servers.push(instance);
  return instance;
}

async function apiJson(
  baseUrl: string,
  method: string,
  path: string,
  body?: unknown,
  token?: string,
  tenantId?: string
) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (tenantId) headers['X-Tenant-Id'] = tenantId;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = (await response.json()) as {
    success: boolean;
    data: any;
    error: { code: string; message: string; details: any };
  };
  return { response, json };
}

interface OwnerContext {
  token: string;
  tenantId: string;
  farmId: string;
  userId: string;
}

async function registerOwner(
  baseUrl: string,
  email: string,
  farmName: string
): Promise<OwnerContext> {
  const { response, json } = await apiJson(baseUrl, 'POST', '/api/v1/auth/register', {
    name: `${farmName} Owner`,
    email,
    password: 'Password123',
    farmName,
    location: 'Baramati, Pune',
    district: 'Pune, Maharashtra',
  });
  assert.equal(response.status, 201, JSON.stringify(json));
  return {
    token: json.data.accessToken,
    tenantId: json.data.activeTenant.id,
    farmId: json.data.farms[0].id,
    userId: json.data.user.id,
  };
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

function daysAhead(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

async function createBatch(
  ctx: OwnerContext,
  baseUrl: string,
  code: string,
  opening: number
): Promise<string> {
  const { response, json } = await apiJson(
    baseUrl,
    'POST',
    '/api/v1/batches',
    {
      farmId: ctx.farmId,
      batchCode: code,
      breed: 'Gavran',
      placementDate: daysAgo(10),
      openingQuantity: opening,
    },
    ctx.token,
    ctx.tenantId
  );
  assert.equal(response.status, 201, JSON.stringify(json));
  return json.data.batch.id as string;
}

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()!.close();
  }
});

describe('Module 4: Operations, commerce, finance, reports & notifications', () => {
  it('runs the inventory and hydroponic ledger lifecycle with alerts, expiry blocking, and RBAC', async () => {
    const srv = await startServer();
    const owner = await registerOwner(srv.baseUrl, 'ops.inv@farm.in', 'Ops Inventory Farm');

    const item = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/inventory/items',
      {
        farmId: owner.farmId,
        category: 'feed',
        name: 'Layer Mash',
        unit: 'kg',
        reorderLevel: 10,
        unitCost: 30,
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(item.response.status, 201);
    assert.equal(item.json.data.item.balance, 0);
    assert.equal(item.json.data.item.isLowStock, true);

    const duplicate = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/inventory/items',
      {
        farmId: owner.farmId,
        category: 'feed',
        name: 'layer mash',
        unit: 'kg',
        reorderLevel: 5,
        unitCost: 25,
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(duplicate.response.status, 409);
    assert.equal(duplicate.json.error.code, 'DUPLICATE_ITEM');

    const invalid = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/inventory/items',
      { farmId: owner.farmId, category: 'chemicals', name: 'X', unit: '' },
      owner.token,
      owner.tenantId
    );
    assert.equal(invalid.response.status, 400);
    assert.equal(invalid.json.error.code, 'VALIDATION_ERROR');

    const purchase = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/inventory/items/${item.json.data.item.id}/purchase`,
      {
        date: todayISO(),
        quantity: 50,
        rate: 28,
        paymentMode: 'cash',
        recordExpense: true,
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(purchase.response.status, 201);
    assert.equal(purchase.json.data.item.balance, 50);
    assert.equal(purchase.json.data.item.unitCost, 28);

    const oversell = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/inventory/items/${item.json.data.item.id}/issue`,
      { date: todayISO(), quantity: 60, reason: 'Daily feeding' },
      owner.token,
      owner.tenantId
    );
    assert.equal(oversell.response.status, 409);
    assert.equal(oversell.json.error.code, 'INSUFFICIENT_STOCK');

    const issue = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/inventory/items/${item.json.data.item.id}/issue`,
      { date: todayISO(), quantity: 40, reason: 'Daily feeding' },
      owner.token,
      owner.tenantId
    );
    assert.equal(issue.response.status, 201);
    assert.equal(issue.json.data.item.balance, 10);

    const adjustNegative = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/inventory/items/${item.json.data.item.id}/adjust`,
      { date: todayISO(), signedDelta: -50, reason: 'Attempt to force negative stock' },
      owner.token,
      owner.tenantId
    );
    assert.equal(adjustNegative.response.status, 409);
    assert.equal(adjustNegative.json.error.code, 'INSUFFICIENT_STOCK');

    const alertsLow = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/notifications?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(alertsLow.response.status, 200);
    assert.ok(
      alertsLow.json.data.notifications.some((n: any) => n.category === 'low_stock'),
      'expected low-stock alert at reorder threshold'
    );

    const restock = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/inventory/items/${item.json.data.item.id}/purchase`,
      { date: todayISO(), quantity: 20, rate: 30, paymentMode: 'upi', recordExpense: false },
      owner.token,
      owner.tenantId
    );
    assert.equal(restock.response.status, 201);
    assert.equal(restock.json.data.item.balance, 30);

    const alertsRecovered = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/notifications?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(
      alertsRecovered.json.data.notifications.filter((n: any) => n.category === 'low_stock')
        .length,
      0,
      'low-stock alert must auto-resolve when stock recovers'
    );

    // Finance integration: purchase expense posted, and reversal preserves the original entry.
    const finance = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/finance?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(finance.response.status, 200);
    assert.equal(finance.json.data.expense, 1400);
    const expenseEntry = finance.json.data.entries.find(
      (e: any) => e.kind === 'expense' && e.referenceId
    );
    assert.ok(expenseEntry);

    const reversal = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/finance/entries/${expenseEntry.id}/reverse`,
      { reason: 'Supplier credit note correction' },
      owner.token,
      owner.tenantId
    );
    assert.equal(reversal.response.status, 201);
    assert.equal(reversal.json.data.entry.kind, 'reversal');
    assert.equal(reversal.json.data.entry.amount, -1400);

    const doubleReverse = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/finance/entries/${expenseEntry.id}/reverse`,
      { reason: 'Second attempt' },
      owner.token,
      owner.tenantId
    );
    assert.equal(doubleReverse.response.status, 409);
    assert.equal(doubleReverse.json.error.code, 'ALREADY_REVERSED');

    const financeAfter = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/finance?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(financeAfter.json.data.expense, 0);
    assert.equal(financeAfter.json.data.operatingResult, 0);

    // Expired medicine: issue blocked without override; owner override permitted.
    const medicine = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/inventory/items',
      {
        farmId: owner.farmId,
        category: 'medicine',
        name: 'Dewormer',
        unit: 'ml',
        reorderLevel: 0,
        unitCost: 40,
        expiryDate: daysAgo(1),
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(medicine.response.status, 201);

    await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/inventory/items/${medicine.json.data.item.id}/purchase`,
      { date: todayISO(), quantity: 5, rate: 40, paymentMode: 'cash', recordExpense: false },
      owner.token,
      owner.tenantId
    );

    const blockedIssue = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/inventory/items/${medicine.json.data.item.id}/issue`,
      { date: todayISO(), quantity: 1, reason: 'Treatment attempt' },
      owner.token,
      owner.tenantId
    );
    assert.equal(blockedIssue.response.status, 409);
    assert.equal(blockedIssue.json.error.code, 'MEDICINE_EXPIRED');

    const overrideIssue = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/inventory/items/${medicine.json.data.item.id}/issue`,
      {
        date: todayISO(),
        quantity: 1,
        reason: 'Authorized use under veterinary guidance',
        allowExpiredOverride: true,
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(overrideIssue.response.status, 201);

    // Hydroponic fodder: start, duplicate guard, harvest into stock, partial issue, depletion.
    const fodderItem = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/inventory/items',
      {
        farmId: owner.farmId,
        category: 'hydroponic',
        name: 'Maize Fodder',
        unit: 'kg',
        reorderLevel: 0,
        unitCost: 0,
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(fodderItem.response.status, 201);

    const hydro = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/hydroponics',
      {
        farmId: owner.farmId,
        batchCode: 'HYD-01',
        grainType: 'Maize',
        rawInputKg: 10,
        expectedYieldKg: 12,
        seedCost: 120,
        startDate: daysAgo(7),
        expectedReadyDate: daysAhead(1),
        linkedItemId: fodderItem.json.data.item.id,
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(hydro.response.status, 201);
    assert.equal(hydro.json.data.batch.status, 'growing');

    const hydroDup = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/hydroponics',
      {
        farmId: owner.farmId,
        batchCode: 'HYD-01',
        grainType: 'Maize',
        rawInputKg: 5,
        expectedYieldKg: 6,
        seedCost: 60,
        startDate: todayISO(),
        expectedReadyDate: daysAhead(2),
        linkedItemId: fodderItem.json.data.item.id,
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(hydroDup.response.status, 409);
    assert.equal(hydroDup.json.error.code, 'DUPLICATE_BATCH_CODE');

    const harvest = await apiJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/hydroponics/${hydro.json.data.batch.id}/complete`,
      { readyDate: todayISO(), actualYieldKg: 11 },
      owner.token,
      owner.tenantId
    );
    assert.equal(harvest.response.status, 200);
    assert.equal(harvest.json.data.batch.status, 'ready');
    assert.equal(harvest.json.data.batch.remainingKg, 11);

    const hydroOver = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/hydroponics/${hydro.json.data.batch.id}/issue`,
      { date: todayISO(), quantityKg: 12, reason: 'Over-issue attempt' },
      owner.token,
      owner.tenantId
    );
    assert.equal(hydroOver.response.status, 409);
    assert.equal(hydroOver.json.error.code, 'INSUFFICIENT_STOCK');

    const hydroIssue = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/hydroponics/${hydro.json.data.batch.id}/issue`,
      { date: todayISO(), quantityKg: 5, reason: 'Morning fodder' },
      owner.token,
      owner.tenantId
    );
    assert.equal(hydroIssue.response.status, 200);
    assert.equal(hydroIssue.json.data.batch.remainingKg, 6);

    const hydroDrain = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/hydroponics/${hydro.json.data.batch.id}/issue`,
      { date: todayISO(), quantityKg: 6, reason: 'Evening fodder' },
      owner.token,
      owner.tenantId
    );
    assert.equal(hydroDrain.response.status, 200);
    assert.equal(hydroDrain.json.data.batch.status, 'depleted');

    const hydroDrainedIssue = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/hydroponics/${hydro.json.data.batch.id}/issue`,
      { date: todayISO(), quantityKg: 1, reason: 'Extra attempt' },
      owner.token,
      owner.tenantId
    );
    assert.equal(hydroDrainedIssue.response.status, 409);
    assert.equal(hydroDrainedIssue.json.error.code, 'INVALID_STATUS');

    const inventorySnapshot = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/inventory?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(inventorySnapshot.response.status, 200);
    const fodder = inventorySnapshot.json.data.items.find((i: any) => i.name === 'Maize Fodder');
    assert.equal(fodder.balance, 0); // 11 kg harvested, 11 kg issued
    assert.equal(inventorySnapshot.json.data.hydroponicBatches.length, 1);
    assert.ok(inventorySnapshot.json.data.totalValue > 0);

    // Cross-tenant isolation: another owner cannot read this farm's inventory.
    const stranger = await registerOwner(srv.baseUrl, 'stranger@farm.in', 'Stranger Farm');
    const strangerRead = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/inventory?farmId=${owner.farmId}`,
      undefined,
      stranger.token,
      stranger.tenantId
    );
    assert.equal(strangerRead.response.status, 404);
    assert.equal(strangerRead.json.error.code, 'NOT_FOUND');

    // RBAC: employee can read inventory but cannot manage items or post finance entries.
    const invite = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/users/invitations',
      { name: 'Field Staff', phone: '98222 00004', role: 'employee' },
      owner.token,
      owner.tenantId
    );
    assert.equal(invite.response.status, 201);
    const employeeLogin = await apiJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: '+919822200004',
      password: invite.json.data.temporaryPassword,
    });
    assert.equal(employeeLogin.response.status, 200);
    const employeeUserId = employeeLogin.json.data.user.id;
    const employeeToken = employeeLogin.json.data.accessToken;

    // Invited memberships cannot resolve tenant context until the owner activates them.
    const invitedDeny = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/inventory?farmId=${owner.farmId}`,
      undefined,
      employeeToken,
      owner.tenantId
    );
    assert.equal(invitedDeny.response.status, 403);
    assert.equal(invitedDeny.json.error.code, 'TENANT_ACCESS_DENIED');

    const activate = await apiJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/users/${employeeUserId}`,
      { status: 'active', reason: 'Staff onboarding completed' },
      owner.token,
      owner.tenantId
    );
    assert.equal(activate.response.status, 200);
    assert.equal(activate.json.data.member.status, 'active');

    const employeeRead = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/inventory?farmId=${owner.farmId}`,
      undefined,
      employeeToken,
      owner.tenantId
    );
    assert.equal(employeeRead.response.status, 200);

    const employeeCreate = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/inventory/items',
      {
        farmId: owner.farmId,
        category: 'feed',
        name: 'Forbidden Item',
        unit: 'kg',
        reorderLevel: 1,
        unitCost: 1,
      },
      employeeToken,
      owner.tenantId
    );
    assert.equal(employeeCreate.response.status, 403);
    assert.equal(employeeCreate.json.error.code, 'FORBIDDEN');

    const employeeFinance = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/finance/entries',
      {
        farmId: owner.farmId,
        kind: 'expense',
        category: 'misc',
        date: todayISO(),
        amount: 10,
        paymentMode: 'cash',
        description: 'Should be forbidden',
      },
      employeeToken,
      owner.tenantId
    );
    assert.equal(employeeFinance.response.status, 403);
  });

  it('covers health, reminders, eggs, contacts, sales idempotency, payment/cancellation reversal, dashboard, reports, and audit trail', async () => {
    const srv = await startServer();
    const owner = await registerOwner(srv.baseUrl, 'ops.com@farm.in', 'Ops Commerce Farm');

    const eggBatchId = await createBatch(owner, srv.baseUrl, 'EGG-01', 100);
    const birdBatchId = await createBatch(owner, srv.baseUrl, 'BRD-01', 20);

    // Health event + auto reminder follow-up, and a manual overdue reminder.
    const health = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/health-records',
      {
        farmId: owner.farmId,
        batchId: eggBatchId,
        date: todayISO(),
        category: 'vaccination',
        title: 'Fowl pox booster',
        notes: 'Administered to entire flock',
        nextReminderDate: daysAhead(3),
        nextReminderTitle: 'Fowl pox re-check',
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(health.response.status, 201);
    assert.ok(health.json.data.reminder);

    const overdueReminder = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/reminders',
      {
        farmId: owner.farmId,
        batchId: birdBatchId,
        title: 'Shed sanitation check',
        category: 'stock_check',
        dueDate: daysAgo(1),
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(overdueReminder.response.status, 201);
    assert.equal(overdueReminder.json.data.reminder.isOverdue, true);

    const remindersDue = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/notifications?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    const dueAlert = remindersDue.json.data.notifications.find(
      (n: any) => n.category === 'vaccination_due'
    );
    assert.ok(dueAlert, 'overdue reminder must surface as a vaccination_due alert');

    const readAlert = await apiJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/notifications/${dueAlert.id}/read`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(readAlert.response.status, 200);
    assert.equal(readAlert.json.data.read, true);

    const rescheduled = await apiJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/reminders/${overdueReminder.json.data.reminder.id}/reschedule`,
      { dueDate: daysAhead(4), reason: 'Awaiting new bedding stock' },
      owner.token,
      owner.tenantId
    );
    assert.equal(rescheduled.response.status, 200);
    assert.equal(rescheduled.json.data.reminder.status, 'rescheduled');
    assert.equal(rescheduled.json.data.reminder.isOverdue, false);

    const completed = await apiJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/reminders/${overdueReminder.json.data.reminder.id}/complete`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(completed.response.status, 200);
    assert.equal(completed.json.data.reminder.status, 'completed');

    const healthList = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/health-records?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(healthList.response.status, 200);
    assert.equal(healthList.json.data.events.length, 1);
    assert.equal(healthList.json.data.reminders.length, 2);

    // Eggs: collection, grading, adjustment availability guard.
    const collect1 = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/eggs/collections',
      {
        farmId: owner.farmId,
        batchId: eggBatchId,
        date: todayISO(),
        grade: 'standard',
        quantity: 120,
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(collect1.response.status, 201);

    const collect2 = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/eggs/collections',
      {
        farmId: owner.farmId,
        batchId: eggBatchId,
        date: todayISO(),
        grade: 'large',
        quantity: 30,
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(collect2.response.status, 201);

    const badEggs = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/eggs/collections',
      {
        farmId: owner.farmId,
        batchId: 'missing-batch',
        date: todayISO(),
        grade: 'standard',
        quantity: 5,
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(badEggs.response.status, 404);

    const adjustOk = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/eggs/adjustments',
      {
        farmId: owner.farmId,
        date: todayISO(),
        grade: 'standard',
        quantity: 20,
        reason: 'broken',
        notes: 'Tray breakage during collection',
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(adjustOk.response.status, 201);

    const adjustOver = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/eggs/adjustments',
      {
        farmId: owner.farmId,
        date: todayISO(),
        grade: 'standard',
        quantity: 500,
        reason: 'reconciliation',
        notes: 'Over-adjustment attempt',
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(adjustOver.response.status, 409);
    assert.equal(adjustOver.json.error.code, 'INSUFFICIENT_STOCK');

    const eggsSnapshot = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/eggs?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(eggsSnapshot.json.data.stockByGrade.standard.available, 100);
    assert.equal(eggsSnapshot.json.data.collections.length, 2);

    // Contacts with search/filter and validation.
    const customer = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/contacts',
      {
        farmId: owner.farmId,
        kind: 'customer',
        name: 'Kaveri Traders',
        phone: '98222 11111',
        address: 'Pune Market Yard',
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(customer.response.status, 201);

    const badContact = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/contacts',
      { farmId: owner.farmId, kind: 'dealer', name: 'Bad', phone: '1' },
      owner.token,
      owner.tenantId
    );
    assert.equal(badContact.response.status, 400);
    assert.equal(badContact.json.error.code, 'VALIDATION_ERROR');

    const contactsList = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/contacts?farmId=${owner.farmId}&kind=customer&search=Kaveri`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(contactsList.json.data.contacts.length, 1);
    assert.equal(contactsList.json.data.contacts[0].totalSalesAmount, 0);

    // Sales: pending egg invoice (payment alert), idempotent retry, paid bird invoice.
    const eggSale = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/sales',
      {
        farmId: owner.farmId,
        idempotencyKey: 'egg-sale-key-0001',
        saleType: 'eggs',
        date: todayISO(),
        customerId: customer.json.data.contact.id,
        eggGrade: 'standard',
        quantity: 80,
        rate: 5,
        discount: 10,
        paymentMode: 'upi',
        paymentStatus: 'pending',
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(eggSale.response.status, 201);
    assert.match(eggSale.json.data.invoice.invoiceNumber, /^DF-\d{4}-0001$/);
    assert.equal(eggSale.json.data.duplicate, false);

    const eggSaleRetry = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/sales',
      {
        farmId: owner.farmId,
        idempotencyKey: 'egg-sale-key-0001',
        saleType: 'eggs',
        date: todayISO(),
        customerId: customer.json.data.contact.id,
        eggGrade: 'standard',
        quantity: 80,
        rate: 5,
        discount: 10,
        paymentMode: 'upi',
        paymentStatus: 'pending',
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(eggSaleRetry.response.status, 200);
    assert.equal(eggSaleRetry.json.data.duplicate, true);
    assert.equal(eggSaleRetry.json.data.invoice.id, eggSale.json.data.invoice.id);

    const eggStockAfterSale = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/eggs?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(eggStockAfterSale.json.data.stockByGrade.standard.available, 20);

    const eggSaleOver = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/sales',
      {
        farmId: owner.farmId,
        idempotencyKey: 'egg-sale-key-0002',
        saleType: 'eggs',
        date: todayISO(),
        customerId: customer.json.data.contact.id,
        eggGrade: 'standard',
        quantity: 50,
        rate: 5,
        discount: 0,
        paymentMode: 'cash',
        paymentStatus: 'paid',
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(eggSaleOver.response.status, 409);
    assert.equal(eggSaleOver.json.error.code, 'INSUFFICIENT_STOCK');

    const birdSale = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/sales',
      {
        farmId: owner.farmId,
        idempotencyKey: 'bird-sale-key-0001',
        saleType: 'birds',
        date: todayISO(),
        customerId: customer.json.data.contact.id,
        batchId: birdBatchId,
        quantity: 5,
        rate: 300,
        discount: 0,
        paymentMode: 'cash',
        paymentStatus: 'paid',
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(birdSale.response.status, 201);

    const birdLedger = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/batches/${birdBatchId}/ledger`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(birdLedger.json.data.batch.stats.current, 15);
    assert.ok(
      birdLedger.json.data.transactions.some((tx: any) => tx.type === 'sale' && tx.quantity === 5)
    );

    const paymentAlertBefore = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/notifications?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.ok(
      paymentAlertBefore.json.data.notifications.some(
        (n: any) => n.category === 'payment_pending'
      )
    );

    const markPaid = await apiJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/sales/${eggSale.json.data.invoice.id}/payment`,
      { paymentStatus: 'paid', paymentReference: 'UPI-8837261' },
      owner.token,
      owner.tenantId
    );
    assert.equal(markPaid.response.status, 200);
    assert.equal(markPaid.json.data.invoice.paymentStatus, 'paid');

    const paymentAlertAfter = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/notifications?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(
      paymentAlertAfter.json.data.notifications.filter(
        (n: any) => n.category === 'payment_pending'
      ).length,
      0,
      'paid invoice must clear its pending-payment alert'
    );

    const contactSales = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/contacts?farmId=${owner.farmId}&kind=customer`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(contactSales.json.data.contacts[0].totalSalesAmount, 1890);

    // Manual expense; then cancel the bird invoice to reverse income and restore stock.
    const expense = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/finance/entries',
      {
        farmId: owner.farmId,
        kind: 'expense',
        category: 'electricity',
        date: todayISO(),
        amount: 200,
        paymentMode: 'cash',
        batchId: birdBatchId,
        description: 'Monthly shed electricity',
      },
      owner.token,
      owner.tenantId
    );
    assert.equal(expense.response.status, 201);

    const cancelBird = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/sales/${birdSale.json.data.invoice.id}/cancel`,
      { reason: 'Customer returned birds due to transport delay' },
      owner.token,
      owner.tenantId
    );
    assert.equal(cancelBird.response.status, 200);
    assert.equal(cancelBird.json.data.invoice.invoiceStatus, 'cancelled');

    const birdLedgerAfterCancel = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/batches/${birdBatchId}/ledger`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(birdLedgerAfterCancel.json.data.batch.stats.current, 20);
    assert.ok(
      birdLedgerAfterCancel.json.data.transactions.some(
        (tx: any) => tx.type === 'adjustment' && tx.signedDelta === 5
      )
    );

    const batchAudit = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/batches/${birdBatchId}/audit`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(batchAudit.response.status, 200);
    const batchAuditActions = batchAudit.json.data.events.map((e: any) => e.action);
    assert.ok(batchAuditActions.includes('BATCH_CREATED'));
    assert.ok(batchAuditActions.includes('BIRD_TRANSFER') === false);

    const financeFinal = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/finance?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(financeFinal.json.data.income, 390); // only the paid egg invoice remains
    assert.equal(financeFinal.json.data.expense, 200);
    assert.equal(financeFinal.json.data.operatingResult, 190);
    assert.ok(
      financeFinal.json.data.entries.some(
        (e: any) => e.kind === 'reversal' && e.amount === -1500
      )
    );

    // Dashboard and period report aggregate every ledger coherently.
    const dashboard = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/dashboard?farmId=${owner.farmId}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(dashboard.response.status, 200);
    assert.equal(dashboard.json.data.liveBirds, 120); // EGG-01 100 + restored BRD-01 20
    assert.equal(dashboard.json.data.activeBatches, 2);
    assert.equal(dashboard.json.data.availableEggs, 50); // 20 standard + 30 large
    assert.equal(dashboard.json.data.monthIncome, 390);
    assert.equal(dashboard.json.data.monthExpense, 200);
    assert.equal(dashboard.json.data.operatingResult, 190);
    assert.equal(dashboard.json.data.unreadNotifications, 0);
    assert.equal(dashboard.json.data.recentSales.length, 2);

    const monthStart = `${todayISO().slice(0, 7)}-01`;
    const report = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/reports/summary?farmId=${owner.farmId}&fromDate=${monthStart}&toDate=${todayISO()}`,
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(report.response.status, 200);
    assert.equal(report.json.data.eggs.collected, 150);
    assert.equal(report.json.data.eggs.sold, 80);
    assert.equal(report.json.data.eggs.adjusted, 20);
    assert.equal(report.json.data.eggs.closing, 50);
    assert.equal(report.json.data.sales.invoiceCount, 1); // cancelled invoice excluded
    assert.equal(report.json.data.sales.eggSalesAmount, 390);
    assert.equal(report.json.data.sales.paidAmount, 390);
    assert.equal(report.json.data.finance.income, 390);
    assert.equal(report.json.data.finance.expense, 200);
    assert.equal(report.json.data.flock.periodMortality, 0);

    // Tenant audit trail remains available and tenant-scoped for identity/admin events.
    const audit = await apiJson(
      srv.baseUrl,
      'GET',
      '/api/v1/audit?limit=100',
      undefined,
      owner.token,
      owner.tenantId
    );
    assert.equal(audit.response.status, 200);
    const auditActions = audit.json.data.events.map((e: any) => e.action);
    assert.ok(auditActions.includes('REGISTER'));
    const registerEvent = audit.json.data.events.find((e: any) => e.action === 'REGISTER');
    assert.equal(registerEvent.actorName, 'Ops Commerce Farm Owner');
  });
});

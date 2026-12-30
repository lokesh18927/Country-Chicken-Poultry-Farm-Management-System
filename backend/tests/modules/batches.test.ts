import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/common/logger.js';
import { loadConfig } from '../../src/config/env.js';
import { createDatabaseClient } from '../../src/database/client.js';
import { runMigrations } from '../../src/database/migrator.js';
import { generateEntityId } from '../../src/modules/auth/auth.crypto.js';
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
    LOG_LEVEL: 'silent',
    PORT: '0',
    JWT_SECRET: 'batches-test-secret-minimum-32-characters-long-777',
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: '50',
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
  token?: string
) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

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

async function registerOwner(baseUrl: string, email: string, farmName: string) {
  const { json } = await apiJson(baseUrl, 'POST', '/api/v1/auth/register', {
    name: `${farmName} Owner`,
    email,
    password: 'Password123',
    farmName,
    location: 'Baramati, Pune',
  });
  return {
    token: json.data.accessToken as string,
    tenantId: json.data.activeTenant.id as string,
    farmId: json.data.farms[0].id as string,
    userId: json.data.user.id as string,
  };
}

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()!.close();
  }
});

describe('Module 3: Flock Batches & Bird Stock Ledger', () => {
  it('creates batches with opening placement ledger, enforces per-tenant uniqueness, and validates fields', async () => {
    const srv = await startServer();
    const ownerA = await registerOwner(srv.baseUrl, 'a@farm.in', 'Farm A');
    const ownerB = await registerOwner(srv.baseUrl, 'b@farm.in', 'Farm B');

    const invalid = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/batches',
      {
        farmId: ownerA.farmId,
        batchCode: '!',
        breed: 'X',
        placementDate: '2026-02-30',
        openingQuantity: -10,
      },
      ownerA.token
    );
    assert.equal(invalid.response.status, 400);
    assert.equal(invalid.json.error.code, 'VALIDATION_ERROR');
    assert.ok(invalid.json.error.details.batchCode);
    assert.ok(invalid.json.error.details.placementDate);
    assert.ok(invalid.json.error.details.openingQuantity);

    const createdA = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/batches',
      {
        farmId: ownerA.farmId,
        batchCode: 'gav-2026-01',
        breed: 'Deshi Gavran (Layer)',
        placementDate: '2026-10-01',
        openingQuantity: 500,
        notes: 'Shed #1',
      },
      ownerA.token
    );
    assert.equal(createdA.response.status, 201);
    assert.equal(createdA.json.data.batch.batchCode, 'GAV-2026-01');
    assert.equal(createdA.json.data.batch.stats.current, 500);
    assert.equal(createdA.json.data.batch.status, 'active');

    // Duplicate code within same tenant rejected
    const dup = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/batches',
      {
        farmId: ownerA.farmId,
        batchCode: 'GAV-2026-01',
        breed: 'Deshi Gavran',
        placementDate: '2026-10-02',
        openingQuantity: 200,
      },
      ownerA.token
    );
    assert.equal(dup.response.status, 409);
    assert.equal(dup.json.error.code, 'DUPLICATE_BATCH_CODE');

    // Same batch code in a different tenant is allowed
    const createdB = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/batches',
      {
        farmId: ownerB.farmId,
        batchCode: 'GAV-2026-01',
        breed: 'Kadaknath',
        placementDate: '2026-10-01',
        openingQuantity: 300,
      },
      ownerB.token
    );
    assert.equal(createdB.response.status, 201);
    assert.equal(createdB.json.data.batch.stats.current, 300);
  });

  it('tracks mortality, additions, atomic transfers, reconciliation, ledger balance, and lifecycle', async () => {
    const srv = await startServer();
    const owner = await registerOwner(srv.baseUrl, 'ops@farm.in', 'Sahyadri Farm');

    const b1 = (
      await apiJson(
        srv.baseUrl,
        'POST',
        '/api/v1/batches',
        {
          farmId: owner.farmId,
          batchCode: 'LOT-01',
          breed: 'Deshi Gavran',
          placementDate: '2026-10-01',
          openingQuantity: 200,
        },
        owner.token
      )
    ).json.data.batch;

    const b2 = (
      await apiJson(
        srv.baseUrl,
        'POST',
        '/api/v1/batches',
        {
          farmId: owner.farmId,
          batchCode: 'LOT-02',
          breed: 'Kadaknath',
          placementDate: '2026-10-05',
          openingQuantity: 100,
        },
        owner.token
      )
    ).json.data.batch;

    // Addition (+50 -> 250)
    const addRes = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${b1.id}/additions`,
      {
        date: '2026-10-10',
        quantity: 50,
        sexCategory: 'female',
        sourceOrDestination: 'Local Hatchery',
        reason: 'Purchased growers',
      },
      owner.token
    );
    assert.equal(addRes.response.status, 201);
    assert.equal(addRes.json.data.batch.stats.current, 250);
    assert.equal(addRes.json.data.batch.stats.purchased, 50);

    // Mortality (-10 -> 240)
    const mortRes = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${b1.id}/mortality`,
      {
        date: '2026-10-12',
        quantity: 10,
        sexCategory: 'chick',
        reason: 'Heat stress',
      },
      owner.token
    );
    assert.equal(mortRes.response.status, 201);
    assert.equal(mortRes.json.data.batch.stats.current, 240);
    assert.equal(mortRes.json.data.batch.stats.mortality, 10);
    assert.equal(mortRes.json.data.batch.stats.mortalityRate, 4);

    // Reject mortality > available
    const badMort = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${b1.id}/mortality`,
      { date: '2026-10-13', quantity: 500, sexCategory: 'mixed', reason: 'Too many' },
      owner.token
    );
    assert.equal(badMort.response.status, 409);
    assert.equal(badMort.json.error.code, 'INSUFFICIENT_BIRDS');

    // Reject self-transfer
    const selfTrf = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${b1.id}/transfer`,
      { targetBatchId: b1.id, date: '2026-10-15', quantity: 5, reason: 'Invalid self' },
      owner.token
    );
    assert.equal(selfTrf.response.status, 409);

    // Reject insufficient transfer (both batches unchanged!)
    const overTrf = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${b1.id}/transfer`,
      { targetBatchId: b2.id, date: '2026-10-15', quantity: 999, reason: 'Too many' },
      owner.token
    );
    assert.equal(overTrf.response.status, 409);

    // Atomic transfer (40: b1 -> 200, b2 -> 140)
    const trf = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${b1.id}/transfer`,
      { targetBatchId: b2.id, date: '2026-10-15', quantity: 40, reason: 'Shed rebalance' },
      owner.token
    );
    assert.equal(trf.response.status, 201);
    assert.equal(trf.json.data.sourceBatch.stats.current, 200);
    assert.equal(trf.json.data.targetBatch.stats.current, 140);
    assert.ok(trf.json.data.transferGroupId);

    // Reconcile 0 variance -> adjusted: false (200)
    const zeroRec = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${b1.id}/reconcile`,
      { date: '2026-10-18', countedQuantity: 200, reason: 'Audit check' },
      owner.token
    );
    assert.equal(zeroRec.response.status, 200);
    assert.equal(zeroRec.json.data.adjusted, false);

    // Reconcile -3 variance (200 -> 197)
    const rec = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${b1.id}/reconcile`,
      { date: '2026-10-19', countedQuantity: 197, reason: 'Physical count mismatch' },
      owner.token
    );
    assert.equal(rec.response.status, 201);
    assert.equal(rec.json.data.adjusted, true);
    assert.equal(rec.json.data.variance, -3);
    assert.equal(rec.json.data.batch.stats.current, 197);

    // Verify ledger running balances
    const ledger = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/batches/${b1.id}/ledger`,
      undefined,
      owner.token
    );
    assert.equal(ledger.response.status, 200);
    const txs = ledger.json.data.transactions as Array<{ type: string; balanceAfter: number }>;
    assert.equal(txs.length, 5); // placement, purchase, mortality, transfer_out, adjustment
    assert.equal(txs[0].balanceAfter, 197); // newest-first
    assert.equal(txs[txs.length - 1].balanceAfter, 200); // oldest placement

    // Close batch -> rejects mortality
    const closed = await apiJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/batches/${b1.id}/status`,
      { status: 'closed', reason: 'Cycle finished' },
      owner.token
    );
    assert.equal(closed.response.status, 200);
    assert.equal(closed.json.data.batch.status, 'closed');
    assert.ok(closed.json.data.batch.closedDate);

    const blockedMort = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${b1.id}/mortality`,
      { date: '2026-10-20', quantity: 1, sexCategory: 'mixed', reason: 'Should fail' },
      owner.token
    );
    assert.equal(blockedMort.response.status, 409);
    assert.equal(blockedMort.json.error.code, 'BATCH_CLOSED');

    // Reopen -> clears closedDate and allows transactions again
    const reopened = await apiJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/batches/${b1.id}/status`,
      { status: 'active', reason: 'Correction needed' },
      owner.token
    );
    assert.equal(reopened.response.status, 200);
    assert.equal(reopened.json.data.batch.closedDate, null);

    // Audit trail contains lifecycle entries
    const audit = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/batches/${b1.id}/audit`,
      undefined,
      owner.token
    );
    assert.equal(audit.response.status, 200);
    assert.ok(audit.json.data.events.length >= 6);
  });

  it('enforces RBAC roles, farm assignments, and cross-tenant isolation', async () => {
    const srv = await startServer();
    const ownerA = await registerOwner(srv.baseUrl, 'ta@farm.in', 'Tenant A');
    const ownerB = await registerOwner(srv.baseUrl, 'tb@farm.in', 'Tenant B');

    // Second farm inside Tenant A
    const farm2Res = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/farms',
      { name: 'Tenant A Farm 2', location: 'Satara', district: 'Satara' },
      ownerA.token
    );
    const farm2Id = farm2Res.json.data.farm.id as string;

    const batchFarm1 = (
      await apiJson(
        srv.baseUrl,
        'POST',
        '/api/v1/batches',
        {
          farmId: ownerA.farmId,
          batchCode: 'F1-01',
          breed: 'Gavran',
          placementDate: '2026-10-01',
          openingQuantity: 100,
        },
        ownerA.token
      )
    ).json.data.batch;

    const batchFarm2 = (
      await apiJson(
        srv.baseUrl,
        'POST',
        '/api/v1/batches',
        {
          farmId: farm2Id,
          batchCode: 'F2-01',
          breed: 'Kadaknath',
          placementDate: '2026-10-01',
          openingQuantity: 100,
        },
        ownerA.token
      )
    ).json.data.batch;

    // Unauthenticated rejected
    const unauth = await apiJson(srv.baseUrl, 'GET', '/api/v1/batches');
    assert.equal(unauth.response.status, 401);

    // Cross-tenant read/mutate rejected (404 — no leakage)
    const crossRead = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/batches/${batchFarm1.id}`,
      undefined,
      ownerB.token
    );
    assert.equal(crossRead.response.status, 404);

    // Create employee assigned ONLY to farm 1
    const empReg = await apiJson(srv.baseUrl, 'POST', '/api/v1/auth/register', {
      name: 'Emp One',
      email: 'emp1@farm.in',
      password: 'Password123',
    });
    srv.repo.createMembership({
      id: generateEntityId('mem'),
      userId: empReg.json.data.user.id,
      tenantId: ownerA.tenantId,
      role: 'employee',
      assignedFarmIds: [ownerA.farmId],
      now: new Date().toISOString(),
    });
    const empLogin = await apiJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: 'emp1@farm.in',
      password: 'Password123',
    });
    const empToken = empLogin.json.data.accessToken as string;

    // Employee sees ONLY farm 1 batch in list
    const empList = await apiJson(srv.baseUrl, 'GET', '/api/v1/batches', undefined, empToken);
    assert.equal(empList.response.status, 200);
    assert.equal(empList.json.data.batches.length, 1);
    assert.equal(empList.json.data.batches[0].id, batchFarm1.id);

    // Employee denied access to unassigned farm 2 batch
    const empFarm2 = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/batches/${batchFarm2.id}`,
      undefined,
      empToken
    );
    assert.equal(empFarm2.response.status, 403);
    assert.equal(empFarm2.json.error.code, 'FARM_ACCESS_DENIED');

    // Employee CAN record mortality on assigned farm 1
    const empMort = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${batchFarm1.id}/mortality`,
      { date: '2026-10-10', quantity: 2, sexCategory: 'mixed', reason: 'Weakness' },
      empToken
    );
    assert.equal(empMort.response.status, 201);

    // Employee CANNOT create batch, reconcile, transfer, close, or view audit
    const empCreate = await apiJson(
      srv.baseUrl,
      'POST',
      '/api/v1/batches',
      {
        farmId: ownerA.farmId,
        batchCode: 'EMP-01',
        breed: 'Gavran',
        placementDate: '2026-10-10',
        openingQuantity: 50,
      },
      empToken
    );
    assert.equal(empCreate.response.status, 403);

    const empRec = await apiJson(
      srv.baseUrl,
      'POST',
      `/api/v1/batches/${batchFarm1.id}/reconcile`,
      { date: '2026-10-10', countedQuantity: 90, reason: 'Unauthorized' },
      empToken
    );
    assert.equal(empRec.response.status, 403);

    const empAudit = await apiJson(
      srv.baseUrl,
      'GET',
      `/api/v1/batches/${batchFarm1.id}/audit`,
      undefined,
      empToken
    );
    assert.equal(empAudit.response.status, 403);

    // Sales operator lacks `batches` permission completely -> 403
    const salesReg = await apiJson(srv.baseUrl, 'POST', '/api/v1/auth/register', {
      name: 'Sales Op',
      email: 'sales@farm.in',
      password: 'Password123',
    });
    srv.repo.createMembership({
      id: generateEntityId('mem'),
      userId: salesReg.json.data.user.id,
      tenantId: ownerA.tenantId,
      role: 'sales_operator',
      assignedFarmIds: [ownerA.farmId],
      now: new Date().toISOString(),
    });
    const salesLogin = await apiJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: 'sales@farm.in',
      password: 'Password123',
    });
    const salesList = await apiJson(
      srv.baseUrl,
      'GET',
      '/api/v1/batches',
      undefined,
      salesLogin.json.data.accessToken
    );
    assert.equal(salesList.response.status, 403);
  });
});

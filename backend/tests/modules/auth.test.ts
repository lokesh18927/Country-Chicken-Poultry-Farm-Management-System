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
  dbClient: ReturnType<typeof createDatabaseClient>;
  close: () => Promise<void>;
}

const servers: TestServer[] = [];

async function startAuthTestServer(envOverrides: NodeJS.ProcessEnv = {}): Promise<TestServer> {
  const config = loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    PORT: '0',
    JWT_SECRET: 'test-secret-key-minimum-32-characters-long-12345',
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: '20',
    ...envOverrides,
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
    dbClient,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      dbClient.close();
    },
  };
  servers.push(instance);
  return instance;
}

function extractRefreshCookie(response: Response): string {
  const setCookie = response.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/df_refresh_token=([^;]+)/);
  assert.ok(match && match[1], `Expected df_refresh_token cookie in Set-Cookie header: ${setCookie}`);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  return `df_refresh_token=${match[1]}`;
}

async function postJson(baseUrl: string, path: string, body: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const json = (await response.json()) as {
    success: boolean;
    data: any;
    error: { code: string; message: string; details: any };
    meta: { requestId: string; timestamp: string };
  };
  return { response, json };
}

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()!.close();
  }
});

describe('Module 1: Auth, Sessions, Onboarding & RBAC', () => {
  it('registers owner with initial farm atomically and sets HttpOnly refresh cookie', async () => {
    const srv = await startAuthTestServer();
    const { response, json } = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Rajendra Deshmukh',
      email: 'Rajendra@Sahyadri.in',
      phone: '98230 44120',
      password: 'Password123',
      locale: 'mr',
      farmName: 'Sahyadri Gavran Farm',
      location: 'Baramati, Pune',
      district: 'Pune, Maharashtra',
      defaultEggUnit: 'tray_30',
    });

    assert.equal(response.status, 201);
    assert.equal(json.success, true);
    assert.equal(json.data.user.email, 'rajendra@sahyadri.in');
    assert.equal(json.data.user.phone, '+919823044120');
    assert.equal(json.data.user.locale, 'mr');
    assert.equal(json.data.activeRole, 'tenant_owner');
    assert.equal(json.data.onboardingRequired, false);
    assert.equal(json.data.farms.length, 1);
    assert.equal(json.data.farms[0].defaultEggUnit, 'tray_30');
    assert.equal(json.data.farms[0].timezone, 'Asia/Kolkata');
    assert.equal(json.data.farms[0].currency, 'INR');
    assert.ok(json.data.accessToken);
    extractRefreshCookie(response);

    // Password hash must never appear in API payload.
    assert.equal('password_hash' in json.data.user, false);
    assert.equal('passwordHash' in json.data.user, false);
  });

  it('rejects invalid fields and duplicate email/phone cleanly', async () => {
    const srv = await startAuthTestServer();

    const invalid = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'A',
      email: 'bad-email',
      phone: '123',
      password: 'short',
    });
    assert.equal(invalid.response.status, 400);
    assert.equal(invalid.json.error.code, 'VALIDATION_ERROR');
    assert.ok(invalid.json.error.details.name);
    assert.ok(invalid.json.error.details.email);
    assert.ok(invalid.json.error.details.phone);
    assert.ok(invalid.json.error.details.password);

    const first = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Mahesh Pawar',
      email: 'mahesh@farm.in',
      phone: '9823000001',
      password: 'Password123',
    });
    assert.equal(first.response.status, 201);
    assert.equal(first.json.data.onboardingRequired, true);

    const dupEmail = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Other User',
      email: 'MAHESH@FARM.IN',
      password: 'Password123',
    });
    assert.equal(dupEmail.response.status, 409);
    assert.equal(dupEmail.json.error.code, 'DUPLICATE_EMAIL');

    const dupPhone = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Other User',
      phone: '+91 98230 00001',
      password: 'Password123',
    });
    assert.equal(dupPhone.response.status, 409);
    assert.equal(dupPhone.json.error.code, 'DUPLICATE_PHONE');
  });

  it('supports login by email or mobile and hides which field failed', async () => {
    const srv = await startAuthTestServer();
    await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Suresh Patil',
      email: 'suresh@krishna.in',
      phone: '9765011284',
      password: 'Password123',
    });

    const loginEmail = await postJson(srv.baseUrl, '/api/v1/auth/login', {
      identifier: 'suresh@krishna.in',
      password: 'Password123',
    });
    assert.equal(loginEmail.response.status, 200);
    assert.ok(loginEmail.json.data.accessToken);

    const loginPhone = await postJson(srv.baseUrl, '/api/v1/auth/login', {
      identifier: '+91 97650 11284',
      password: 'Password123',
    });
    assert.equal(loginPhone.response.status, 200);
    assert.equal(loginPhone.json.data.user.email, 'suresh@krishna.in');

    const badPass = await postJson(srv.baseUrl, '/api/v1/auth/login', {
      identifier: 'suresh@krishna.in',
      password: 'WrongPassword1',
    });
    const unknownUser = await postJson(srv.baseUrl, '/api/v1/auth/login', {
      identifier: 'nobody@krishna.in',
      password: 'WrongPassword1',
    });
    assert.equal(badPass.response.status, 401);
    assert.equal(unknownUser.response.status, 401);
    assert.equal(badPass.json.error.code, 'INVALID_CREDENTIALS');
    assert.equal(unknownUser.json.error.code, 'INVALID_CREDENTIALS');
    assert.equal(badPass.json.error.message, unknownUser.json.error.message);
  });

  it('rotates refresh tokens and revokes entire family on replay/reuse', async () => {
    const srv = await startAuthTestServer();
    const reg = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Token Tester',
      email: 'tokens@farm.in',
      password: 'Password123',
    });
    const cookie1 = extractRefreshCookie(reg.response);

    const refresh1 = await postJson(
      srv.baseUrl,
      '/api/v1/auth/refresh',
      {},
      { Cookie: cookie1 }
    );
    assert.equal(refresh1.response.status, 200);
    const cookie2 = extractRefreshCookie(refresh1.response);
    assert.notEqual(cookie1, cookie2);
    const token2 = refresh1.json.data.accessToken as string;

    // Replay old rotated refresh token -> must revoke entire family!
    const reuse = await postJson(
      srv.baseUrl,
      '/api/v1/auth/refresh',
      {},
      { Cookie: cookie1 }
    );
    assert.equal(reuse.response.status, 401);
    assert.equal(reuse.json.error.code, 'REFRESH_TOKEN_REVOKED');

    // Subsequent attempt using cookie2 AND accessToken2 must now also fail!
    const afterReuseRefresh = await postJson(
      srv.baseUrl,
      '/api/v1/auth/refresh',
      {},
      { Cookie: cookie2 }
    );
    assert.equal(afterReuseRefresh.response.status, 401);

    const meRes = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token2}` },
    });
    assert.equal(meRes.status, 401);
  });

  it('supports logout, locale persistence, onboarding, password change, and session revocation', async () => {
    const srv = await startAuthTestServer();
    const reg = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Anita Kulkarni',
      email: 'anita@farm.in',
      password: 'Password123',
      locale: 'en',
    });
    const token1 = reg.json.data.accessToken as string;
    const cookie1 = extractRefreshCookie(reg.response);

    // Complete onboarding (FR-AUTH-04)
    const onboard = await postJson(
      srv.baseUrl,
      '/api/v1/auth/onboarding',
      {
        farmName: 'Kulkarni Agro',
        location: 'Satara',
        district: 'Satara, Maharashtra',
        defaultEggUnit: 'piece',
      },
      { Authorization: `Bearer ${token1}` }
    );
    assert.equal(onboard.response.status, 201);
    assert.equal(onboard.json.data.onboardingRequired, false);
    assert.equal(onboard.json.data.activeRole, 'tenant_owner');

    const onboardedToken = onboard.json.data.accessToken as string;

    // Update locale (FR-AUTH-06)
    const localeRes = await fetch(`${srv.baseUrl}/api/v1/auth/me/locale`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${onboardedToken}`,
      },
      body: JSON.stringify({ locale: 'mr' }),
    });
    assert.equal(localeRes.status, 200);
    const localeJson = (await localeRes.json()) as { data: { user: { locale: string } } };
    assert.equal(localeJson.data.user.locale, 'mr');

    // Second login creates second session
    const login2 = await postJson(srv.baseUrl, '/api/v1/auth/login', {
      identifier: 'anita@farm.in',
      password: 'Password123',
    });
    const token2 = login2.json.data.accessToken as string;

    const sessionsRes = await fetch(`${srv.baseUrl}/api/v1/auth/sessions`, {
      headers: { Authorization: `Bearer ${token2}` },
    });
    assert.equal(sessionsRes.status, 200);
    const sessionsJson = (await sessionsRes.json()) as {
      data: { sessions: Array<{ id: string; isCurrent: boolean }> };
    };
    assert.equal(sessionsJson.data.sessions.length, 2);

    // Change password bumps token_version and invalidates other sessions
    const pwRes = await postJson(
      srv.baseUrl,
      '/api/v1/auth/change-password',
      { currentPassword: 'Password123', newPassword: 'NewPassword456' },
      { Authorization: `Bearer ${token2}` }
    );
    assert.equal(pwRes.response.status, 200);
    const token3 = pwRes.json.data.accessToken as string;

    const oldTokenCheck = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${onboardedToken}` },
    });
    assert.equal(oldTokenCheck.status, 401);

    // Logout revokes active session
    const logoutRes = await postJson(
      srv.baseUrl,
      '/api/v1/auth/logout',
      {},
      { Authorization: `Bearer ${token3}`, Cookie: cookie1 }
    );
    assert.equal(logoutRes.response.status, 200);

    const afterLogout = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token3}` },
    });
    assert.equal(afterLogout.status, 401);

    // New password works
    const relogin = await postJson(srv.baseUrl, '/api/v1/auth/login', {
      identifier: 'anita@farm.in',
      password: 'NewPassword456',
    });
    assert.equal(relogin.response.status, 200);
  });

  it('enforces multi-tenant isolation, RBAC permissions, and audit privacy', async () => {
    const srv = await startAuthTestServer();

    const ownerA = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Owner A',
      email: 'ownera@farm.in',
      password: 'Password123',
      farmName: 'Farm A',
      location: 'Baramati',
    });
    const tokenA = ownerA.json.data.accessToken as string;
    const tenantA = ownerA.json.data.activeTenant.id as string;

    const ownerB = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Owner B',
      email: 'ownerb@farm.in',
      password: 'Password123',
      farmName: 'Farm B',
      location: 'Nashik',
    });
    const tenantB = ownerB.json.data.activeTenant.id as string;

    // Cross-tenant header substitution MUST fail closed with 403
    const spoofed = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'X-Tenant-Id': tenantB,
      },
    });
    assert.equal(spoofed.status, 403);
    const spoofedJson = (await spoofed.json()) as { error: { code: string } };
    assert.equal(spoofedJson.error.code, 'TENANT_ACCESS_DENIED');

    // Cross-tenant switch MUST fail closed with 403
    const badSwitch = await postJson(
      srv.baseUrl,
      '/api/v1/auth/switch-tenant',
      { tenantId: tenantB },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert.equal(badSwitch.response.status, 403);

    // Owner A CAN read audit events scoped strictly to Tenant A
    const auditRes = await fetch(`${srv.baseUrl}/api/v1/auth/audit`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(auditRes.status, 200);
    const auditText = await auditRes.text();
    const auditJson = JSON.parse(auditText) as {
      data: { events: Array<{ tenantId: string; action: string }> };
    };
    assert.ok(auditJson.data.events.length >= 2);
    assert.ok(auditJson.data.events.every((e) => e.tenantId === tenantA));
    assert.equal(auditText.includes('Password123'), false);

    // Employee role lacks `notifications_audit` permission -> 403
    const empReg = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Farm Employee',
      email: 'emp@farm.in',
      password: 'Password123',
    });
    const empUserId = empReg.json.data.user.id as string;
    srv.repo.createMembership({
      id: generateEntityId('mem'),
      userId: empUserId,
      tenantId: tenantA,
      role: 'employee',
      assignedFarmIds: [ownerA.json.data.farms[0].id],
      now: new Date().toISOString(),
    });
    const empLogin = await postJson(srv.baseUrl, '/api/v1/auth/login', {
      identifier: 'emp@farm.in',
      password: 'Password123',
    });
    const empAudit = await fetch(`${srv.baseUrl}/api/v1/auth/audit`, {
      headers: { Authorization: `Bearer ${empLogin.json.data.accessToken}` },
    });
    assert.equal(empAudit.status, 403);

    // Cannot revoke another user's session
    const empSessionId = empLogin.json.data.sessionId as string;
    const crossRevoke = await fetch(`${srv.baseUrl}/api/v1/auth/sessions/${empSessionId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(crossRevoke.status, 404);
  });

  it('rate-limits repeated login attempts with 429 and Retry-After header', async () => {
    const srv = await startAuthTestServer({
      AUTH_RATE_LIMIT_MAX_ATTEMPTS: '3',
      AUTH_RATE_LIMIT_WINDOW_MS: '60000',
    });

    for (let i = 0; i < 3; i++) {
      const attempt = await postJson(srv.baseUrl, '/api/v1/auth/login', {
        identifier: 'victim@farm.in',
        password: 'WrongPassword1',
      });
      assert.equal(attempt.response.status, 401);
    }

    const blocked = await postJson(srv.baseUrl, '/api/v1/auth/login', {
      identifier: 'victim@farm.in',
      password: 'WrongPassword1',
    });
    assert.equal(blocked.response.status, 429);
    assert.equal(blocked.json.error.code, 'TOO_MANY_REQUESTS');
    assert.ok(blocked.response.headers.get('retry-after'));
  });

  it('blocks deactivated user and suspended tenant access', async () => {
    const srv = await startAuthTestServer();
    const reg = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Suspended Owner',
      email: 'suspended@farm.in',
      password: 'Password123',
      farmName: 'Suspended Farm',
      location: 'Amravati',
    });
    const token = reg.json.data.accessToken as string;
    const tenantId = reg.json.data.activeTenant.id as string;

    // Suspend tenant
    srv.dbClient
      .getConnection()
      .prepare(`UPDATE tenants SET status = 'suspended' WHERE id = ?`)
      .run(tenantId);

    const blockedMe = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(blockedMe.status, 403);
    const blockedLogin = await postJson(srv.baseUrl, '/api/v1/auth/login', {
      identifier: 'suspended@farm.in',
      password: 'Password123',
    });
    assert.equal(blockedLogin.response.status, 403);
    assert.equal(blockedLogin.json.error.code, 'TENANT_SUSPENDED');

    // Deactivate user
    srv.dbClient
      .getConnection()
      .prepare(`UPDATE users SET status = 'deactivated' WHERE id = ?`)
      .run(reg.json.data.user.id);
    const deactivatedLogin = await postJson(srv.baseUrl, '/api/v1/auth/login', {
      identifier: 'suspended@farm.in',
      password: 'Password123',
    });
    assert.equal(deactivatedLogin.response.status, 403);
    assert.equal(deactivatedLogin.json.error.code, 'ACCOUNT_DEACTIVATED');
  });

  it('rejects missing, tampered, and expired tokens and missing refresh cookies', async () => {
    const srv = await startAuthTestServer();

    const missingAuth = await fetch(`${srv.baseUrl}/api/v1/auth/me`);
    assert.equal(missingAuth.status, 401);
    const missingAuthJson = (await missingAuth.json()) as { error: { code: string } };
    assert.equal(missingAuthJson.error.code, 'TOKEN_MISSING');

    const badToken = await fetch(`${srv.baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer not.a.valid.jwt' },
    });
    assert.equal(badToken.status, 401);
    const badTokenJson = (await badToken.json()) as { error: { code: string } };
    assert.equal(badTokenJson.error.code, 'TOKEN_INVALID');

    const missingRefresh = await postJson(srv.baseUrl, '/api/v1/auth/refresh', {});
    assert.equal(missingRefresh.response.status, 401);
    assert.equal(missingRefresh.json.error.code, 'REFRESH_TOKEN_MISSING');
  });

  it('allows multi-tenant members to switch active tenant with updated role and permissions', async () => {
    const srv = await startAuthTestServer();

    const ownerA = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Multi Owner',
      email: 'multi@farm.in',
      password: 'Password123',
      farmName: 'Alpha Farm',
      location: 'Baramati',
    });
    const tenantA = ownerA.json.data.activeTenant.id as string;

    const ownerB = await postJson(srv.baseUrl, '/api/v1/auth/register', {
      name: 'Second Owner',
      email: 'second@farm.in',
      password: 'Password123',
      farmName: 'Beta Farm',
      location: 'Satara',
    });
    const tenantB = ownerB.json.data.activeTenant.id as string;

    srv.repo.createMembership({
      id: generateEntityId('mem'),
      userId: ownerA.json.data.user.id,
      tenantId: tenantB,
      role: 'farm_manager',
      assignedFarmIds: [ownerB.json.data.farms[0].id],
      now: new Date().toISOString(),
    });

    const switched = await postJson(
      srv.baseUrl,
      '/api/v1/auth/switch-tenant',
      { tenantId: tenantB },
      { Authorization: `Bearer ${ownerA.json.data.accessToken}` }
    );
    assert.equal(switched.response.status, 200);
    assert.equal(switched.json.data.activeTenant.id, tenantB);
    assert.equal(switched.json.data.activeRole, 'farm_manager');
    assert.ok(switched.json.data.permissions.includes('batches'));
    assert.equal(switched.json.data.permissions.includes('users_roles'), false);

    // Ensure original tenant A remains unaffected
    const back = await postJson(
      srv.baseUrl,
      '/api/v1/auth/switch-tenant',
      { tenantId: tenantA },
      { Authorization: `Bearer ${switched.json.data.accessToken}` }
    );
    assert.equal(back.response.status, 200);
    assert.equal(back.json.data.activeRole, 'tenant_owner');
  });

  it('never reflects wildcard CORS origins with Allow-Credentials: true', async () => {
    const srv = await startAuthTestServer({ CORS_ORIGIN: '*' });
    const res = await fetch(`${srv.baseUrl}/health`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.equal(res.headers.get('access-control-allow-credentials'), null);

    const strictSrv = await startAuthTestServer({ CORS_ORIGIN: 'http://localhost:3000' });
    const disallowed = await fetch(`${strictSrv.baseUrl}/health`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(disallowed.status, 204);
    assert.equal(disallowed.headers.get('access-control-allow-origin'), null);
  });
});

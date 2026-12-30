import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/common/logger.js';
import { loadConfig } from '../../src/config/env.js';
import { createDatabaseClient } from '../../src/database/client.js';
import { runMigrations } from '../../src/database/migrator.js';
import {
  generateEntityId,
  hashPassword,
} from '../../src/modules/auth/auth.crypto.js';
import { AuthRepository } from '../../src/modules/auth/auth.repository.js';

interface TestServer {
  baseUrl: string;
  repo: AuthRepository;
  dbClient: ReturnType<typeof createDatabaseClient>;
  close: () => Promise<void>;
}

const servers: TestServer[] = [];

async function startOrganizationTestServer(
  envOverrides: NodeJS.ProcessEnv = {}
): Promise<TestServer> {
  const config = loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'error',
    PORT: '0',
    JWT_SECRET: 'test-secret-key-minimum-32-characters-long-12345',
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: '50',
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

interface Envelope {
  success: boolean;
  data: any;
  error: { code: string; message: string; details: any };
  meta: { requestId: string; timestamp: string };
}

async function requestJson(
  baseUrl: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body: unknown = undefined,
  headers: Record<string, string> = {}
) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = (await response.json()) as Envelope;
  return { response, json };
}

async function registerTenant(
  srv: TestServer,
  suffix: string,
  tenantName = `Sahyadri Farm ${suffix}`
) {
  const { response, json } = await requestJson(srv.baseUrl, 'POST', '/api/v1/auth/register', {
    name: `Owner ${suffix}`,
    email: `owner.${suffix}@farm.in`,
    phone: `98200${suffix.padStart(5, '0').slice(-5)}`,
    password: 'Password123',
    farmName: `${tenantName} Unit`,
    location: 'Baramati, Pune',
    district: 'Pune, Maharashtra',
  });
  assert.equal(response.status, 201, JSON.stringify(json));
  const tenantId = json.data.activeTenant.id;
  const token = json.data.accessToken;
  return { tenantId, token, userId: json.data.user.id };
}

function authHeaders(token: string, tenantId: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId };
}

async function createSuperAdmin(srv: TestServer): Promise<{ email: string; password: string }> {
  const email = 'platform.admin@deshiflock.in';
  const password = 'Password123';
  const now = new Date().toISOString();
  srv.repo.withTransaction(() => {
    const user = srv.repo.createUser({
      id: generateEntityId('usr'),
      name: 'Platform Admin',
      email,
      phone: null,
      passwordHash: hashPassword(password),
      locale: 'en',
      now,
    });
    const tenant = srv.repo.createTenant({
      id: generateEntityId('ten'),
      name: 'DeshiFlock Platform',
      ownerUserId: user.id,
      district: 'Platform',
      onboardingCompleted: true,
      now,
    });
    srv.repo.createMembership({
      id: generateEntityId('mem'),
      userId: user.id,
      tenantId: tenant.id,
      role: 'super_admin',
      assignedFarmIds: [],
      now,
    });
  });
  return { email, password };
}

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()!.close();
  }
});

describe('Module 2: Farm profiles, members & platform administration', () => {
  it('manages farm units with duplicate protection, audit trail and tenant profile updates', async () => {
    const srv = await startOrganizationTestServer();
    const tenant = await registerTenant(srv, '10001');
    const headers = authHeaders(tenant.token, tenant.tenantId);

    const initial = await requestJson(srv.baseUrl, 'GET', '/api/v1/farms', undefined, headers);
    assert.equal(initial.response.status, 200);
    assert.equal(initial.json.data.farms.length, 1);

    const duplicate = await requestJson(
      srv.baseUrl,
      'POST',
      '/api/v1/farms',
      { name: initial.json.data.farms[0].name, location: 'Shed 2, Baramati', district: 'Pune' },
      headers
    );
    assert.equal(duplicate.response.status, 409);
    assert.equal(duplicate.json.error.code, 'DUPLICATE_FARM');

    const created = await requestJson(
      srv.baseUrl,
      'POST',
      '/api/v1/farms',
      {
        name: 'Sahyadri Layer Shed #2',
        location: 'Shirur, Pune',
        district: 'Pune, Maharashtra',
        defaultEggUnit: 'tray_30',
      },
      headers
    );
    assert.equal(created.response.status, 201);
    assert.equal(created.json.data.farm.defaultEggUnit, 'tray_30');
    assert.equal(created.json.data.farm.lowStockAlertEnabled, true);

    const updated = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/farms/${created.json.data.farm.id}`,
      {
        name: 'Sahyadri Layer Shed #2 (North)',
        allowNegativeStock: true,
        defaultEggUnit: 'piece',
      },
      headers
    );
    assert.equal(updated.response.status, 200);
    assert.equal(updated.json.data.farm.allowNegativeStock, true);
    assert.equal(updated.json.data.farm.defaultEggUnit, 'piece');

    const tenantProfile = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/tenants/me',
      undefined,
      headers
    );
    assert.equal(tenantProfile.response.status, 200);
    assert.equal(tenantProfile.json.data.tenant.farmCount, 2);
    assert.equal(tenantProfile.json.data.tenant.owner.email, 'owner.10001@farm.in');

    const tenantUpdate = await requestJson(
      srv.baseUrl,
      'PATCH',
      '/api/v1/tenants/me',
      { district: 'Ahmednagar, Maharashtra' },
      headers
    );
    assert.equal(tenantUpdate.response.status, 200);
    assert.equal(tenantUpdate.json.data.tenant.district, 'Ahmednagar, Maharashtra');

    const audit = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/audit?limit=50',
      undefined,
      headers
    );
    assert.equal(audit.response.status, 200);
    const actions = audit.json.data.events.map((event: any) => event.action);
    assert.ok(actions.includes('FARM_CREATED'));
    assert.ok(actions.includes('FARM_UPDATED'));
    assert.ok(actions.includes('TENANT_PROFILE_UPDATED'));
    const farmCreated = audit.json.data.events.find(
      (event: any) => event.action === 'FARM_CREATED'
    );
    assert.equal(farmCreated.actorName, 'Owner 10001');
    assert.ok(farmCreated.entity.length > 0);
    assert.ok(farmCreated.summary.length > 0);
  });

  it('invites members, links existing accounts, and enforces role/status safety guards', async () => {
    const srv = await startOrganizationTestServer();
    const tenant = await registerTenant(srv, '20002');
    const headers = authHeaders(tenant.token, tenant.tenantId);

    const invite = await requestJson(
      srv.baseUrl,
      'POST',
      '/api/v1/users/invitations',
      {
        name: 'Meera Kadam',
        phone: '98211 20002',
        email: 'meera@farm.in',
        role: 'farm_manager',
      },
      headers
    );
    assert.equal(invite.response.status, 201);
    assert.equal(invite.json.data.member.role, 'farm_manager');
    assert.equal(invite.json.data.member.status, 'invited');
    assert.ok(invite.json.data.temporaryPassword);

    // The invited member can sign in immediately with the one-time password.
    const memberLogin = await requestJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: 'meera@farm.in',
      password: invite.json.data.temporaryPassword,
    });
    assert.equal(memberLogin.response.status, 200);
    const memberToken = memberLogin.json.data.accessToken;
    const memberUserId = memberLogin.json.data.user.id;

    const memberHeaders = authHeaders(memberToken, tenant.tenantId);
    // Invited (not yet activated) memberships cannot resolve tenant context — deny by default.
    const forbiddenUsers = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/users',
      undefined,
      memberHeaders
    );
    assert.equal(forbiddenUsers.response.status, 403);
    assert.equal(forbiddenUsers.json.error.code, 'TENANT_ACCESS_DENIED');

    // Re-inviting the same person is rejected.
    const reinvite = await requestJson(
      srv.baseUrl,
      'POST',
      '/api/v1/users/invitations',
      { name: 'Meera Kadam', email: 'meera@farm.in', role: 'employee' },
      headers
    );
    assert.equal(reinvite.response.status, 409);
    assert.equal(reinvite.json.error.code, 'MEMBER_ALREADY_EXISTS');

    // Activate the invited membership and assign farms explicitly.
    const farms = await requestJson(srv.baseUrl, 'GET', '/api/v1/farms', undefined, headers);
    const activate = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/users/${memberUserId}`,
      {
        status: 'active',
        assignedFarmIds: farms.json.data.farms.map((farm: any) => farm.id),
        reason: 'Onboarding completed for Meera',
      },
      headers
    );
    assert.equal(activate.response.status, 200);
    assert.equal(activate.json.data.member.status, 'active');
    assert.equal(activate.json.data.member.assignedFarmIds.length, 1);

    // Owner cannot edit their own membership.
    const selfEdit = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/users/${tenant.userId}`,
      { role: 'employee', reason: 'Self demotion attempt' },
      headers
    );
    assert.equal(selfEdit.response.status, 403);
    assert.equal(selfEdit.json.error.code, 'SELF_MODIFICATION_NOT_ALLOWED');

    // Reason is mandatory for role/status membership changes.
    const missingReason = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/users/${memberUserId}`,
      { role: 'employee' },
      headers
    );
    assert.equal(missingReason.response.status, 400);
    assert.equal(missingReason.json.error.code, 'VALIDATION_ERROR');

    // Deactivating a member revokes their tenant-scoped access immediately.
    const deactivate = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/users/${memberUserId}`,
      { status: 'deactivated', reason: 'Seasonal staff exit' },
      headers
    );
    assert.equal(deactivate.response.status, 200);

    const blockedFarms = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/farms',
      undefined,
      memberHeaders
    );
    assert.equal(blockedFarms.response.status, 403);
    assert.equal(blockedFarms.json.error.code, 'TENANT_ACCESS_DENIED');

    // Last active owner is protected: promote Meera, deactivate her, then demotion must fail
    // because only the inviting owner remains active.
    const promote = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/users/${memberUserId}`,
      { role: 'tenant_owner', reason: 'Promoted to co-owner' },
      headers
    );
    assert.equal(promote.response.status, 200);
    assert.equal(promote.json.data.member.role, 'tenant_owner');

    const demoteCoOwner = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/users/${memberUserId}`,
      { role: 'employee', reason: 'Co-owner exit' },
      headers
    );
    assert.equal(demoteCoOwner.response.status, 409);
    assert.equal(demoteCoOwner.json.error.code, 'LAST_OWNER_PROTECTED');

    // Inviting an existing platform user by phone links their account without a new password.
    const external = await requestJson(srv.baseUrl, 'POST', '/api/v1/auth/register', {
      name: 'Outside User',
      phone: '98200 30003',
      password: 'Password123',
    });
    assert.equal(external.response.status, 201);

    const linkInvite = await requestJson(
      srv.baseUrl,
      'POST',
      '/api/v1/users/invitations',
      { name: 'Outside User', phone: '+91 98200 30003', role: 'employee' },
      headers
    );
    assert.equal(linkInvite.response.status, 201);
    assert.equal(linkInvite.json.data.linkedExistingAccount, true);
    assert.equal(linkInvite.json.data.temporaryPassword, undefined);
  });

  it('exposes the platform control plane only to super administrators', async () => {
    const srv = await startOrganizationTestServer();
    const tenant = await registerTenant(srv, '40004');
    const ownerHeaders = authHeaders(tenant.token, tenant.tenantId);

    const ownerDenied = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/admin/tenants',
      undefined,
      ownerHeaders
    );
    assert.equal(ownerDenied.response.status, 403);
    assert.equal(ownerDenied.json.error.code, 'FORBIDDEN');

    const superAdmin = await createSuperAdmin(srv);
    const adminLogin = await requestJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: superAdmin.email,
      password: superAdmin.password,
    });
    assert.equal(adminLogin.response.status, 200);
    assert.equal(adminLogin.json.data.activeRole, 'super_admin');
    const adminHeaders = authHeaders(
      adminLogin.json.data.accessToken,
      adminLogin.json.data.activeTenant.id
    );

    const overview = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/admin/overview',
      undefined,
      adminHeaders
    );
    assert.equal(overview.response.status, 200);
    assert.equal(overview.json.data.tenantsTotal, 2);
    assert.equal(overview.json.data.farmsTotal, 1);

    const registry = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/admin/tenants',
      undefined,
      adminHeaders
    );
    assert.equal(registry.response.status, 200);
    const listedTenant = registry.json.data.tenants.find(
      (row: any) => row.id === tenant.tenantId
    );
    assert.ok(listedTenant);
    assert.equal(listedTenant.ownerName, 'Owner 40004');
    assert.equal(listedTenant.farmCount, 1);
    assert.equal(listedTenant.status, 'active');

    const license = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/admin/tenants/${tenant.tenantId}/license`,
      { licenseType: 'one_time_lifetime', licenseStatus: 'pending_review' },
      adminHeaders
    );
    assert.equal(license.response.status, 200);
    assert.equal(license.json.data.tenant.licenseType, 'one_time_lifetime');
    assert.equal(license.json.data.tenant.licenseStatus, 'pending_review');

    const noReason = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/admin/tenants/${tenant.tenantId}/status`,
      { status: 'suspended', reason: '' },
      adminHeaders
    );
    assert.equal(noReason.response.status, 400);
    assert.equal(noReason.json.error.code, 'VALIDATION_ERROR');

    const suspend = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/admin/tenants/${tenant.tenantId}/status`,
      { status: 'suspended', reason: 'License verification pending (Ticket #SUP-104)' },
      adminHeaders
    );
    assert.equal(suspend.response.status, 200);
    assert.equal(suspend.json.data.tenant.status, 'suspended');

    const repeatSuspend = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/admin/tenants/${tenant.tenantId}/status`,
      { status: 'suspended', reason: 'Duplicate suspension attempt' },
      adminHeaders
    );
    assert.equal(repeatSuspend.response.status, 400);
    assert.equal(repeatSuspend.json.error.code, 'TENANT_STATUS_UNCHANGED');

    // Suspended tenant members cannot sign in to that organization anymore.
    const ownerLogin = await requestJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: 'owner.40004@farm.in',
      password: 'Password123',
    });
    assert.equal(ownerLogin.response.status, 403);
    assert.equal(ownerLogin.json.error.code, 'TENANT_SUSPENDED');

    const diagnostics = await requestJson(
      srv.baseUrl,
      'POST',
      `/api/v1/admin/tenants/${tenant.tenantId}/diagnostics`,
      { reason: 'Ticket #SUP-105 — owner requested invoice sync check' },
      adminHeaders
    );
    assert.equal(diagnostics.response.status, 200);
    assert.equal(diagnostics.json.data.diagnostics.ownerEmail, 'owner.40004@farm.in');

    const restore = await requestJson(
      srv.baseUrl,
      'PATCH',
      `/api/v1/admin/tenants/${tenant.tenantId}/status`,
      { status: 'active', reason: 'License verified; access restored' },
      adminHeaders
    );
    assert.equal(restore.response.status, 200);
    assert.equal(restore.json.data.tenant.status, 'active');

    const platformAudit = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/admin/audit?limit=100',
      undefined,
      adminHeaders
    );
    assert.equal(platformAudit.response.status, 200);
    const platformActions = platformAudit.json.data.events.map((event: any) => event.action);
    assert.ok(platformActions.includes('TENANT_SUSPENDED'));
    assert.ok(platformActions.includes('TENANT_RESTORED'));
    assert.ok(platformActions.includes('LICENSE_UPDATED'));
    assert.ok(platformActions.includes('SUPPORT_DIAGNOSTIC_ACCESS'));
    assert.ok(platformActions.includes('ACCESS_DENIED'));

    // Scoped login separation: farm owner cannot use Admin Login; super admin cannot use Farm Login.
    const ownerAsAdmin = await requestJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: 'owner.40004@farm.in',
      password: 'Password123',
      loginScope: 'admin',
    });
    assert.equal(ownerAsAdmin.response.status, 403);
    assert.equal(ownerAsAdmin.json.error.code, 'ADMIN_ACCESS_REQUIRED');

    const adminAsFarm = await requestJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: superAdmin.email,
      password: superAdmin.password,
      loginScope: 'farm',
    });
    assert.equal(adminAsFarm.response.status, 403);
    assert.equal(adminAsFarm.json.error.code, 'FARM_ACCOUNT_REQUIRED');

    const adminPhoneRejected = await requestJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: '9822200001',
      password: superAdmin.password,
      loginScope: 'admin',
    });
    assert.equal(adminPhoneRejected.response.status, 400);
    assert.equal(adminPhoneRejected.json.error.code, 'VALIDATION_ERROR');

    const adminScopedOk = await requestJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: superAdmin.email,
      password: superAdmin.password,
      loginScope: 'admin',
    });
    assert.equal(adminScopedOk.response.status, 200);
    assert.equal(adminScopedOk.json.data.activeRole, 'super_admin');

    // Farm owner can sign in using Farm Login after tenant is restored.
    const ownerFarmLogin = await requestJson(srv.baseUrl, 'POST', '/api/v1/auth/login', {
      identifier: 'owner.40004@farm.in',
      password: 'Password123',
      loginScope: 'farm',
    });
    assert.equal(ownerFarmLogin.response.status, 200);
    assert.equal(ownerFarmLogin.json.data.activeRole, 'tenant_owner');
    const freshOwnerHeaders = authHeaders(
      ownerFarmLogin.json.data.accessToken,
      ownerFarmLogin.json.data.activeTenant.id
    );
    const ownerFarmId = ownerFarmLogin.json.data.farms[0].id;

    // Read-only platform farms registry includes live active bird counts & blocks non-admins.
    const batch = await requestJson(
      srv.baseUrl,
      'POST',
      '/api/v1/batches',
      {
        farmId: ownerFarmId,
        batchCode: 'ADM-CHK-01',
        breed: 'Gavran',
        placementDate: new Date().toISOString().slice(0, 10),
        openingQuantity: 125,
      },
      freshOwnerHeaders
    );
    assert.equal(batch.response.status, 201, JSON.stringify(batch.json));

    const ownerAdminFarms = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/admin/farms',
      undefined,
      freshOwnerHeaders
    );
    assert.equal(ownerAdminFarms.response.status, 403);

    const adminFarms = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/admin/farms',
      undefined,
      adminHeaders
    );
    assert.equal(adminFarms.response.status, 200);
    const foundFarm = adminFarms.json.data.farms.find((f: any) => f.id === ownerFarmId);
    assert.ok(foundFarm);
    assert.equal(foundFarm.tenantStatus, 'active');
    assert.equal(foundFarm.activeBatchCount, 1);
    assert.equal(foundFarm.activeBirdCount, 125);

    const updatedOverview = await requestJson(
      srv.baseUrl,
      'GET',
      '/api/v1/admin/overview',
      undefined,
      adminHeaders
    );
    assert.equal(updatedOverview.response.status, 200);
    assert.equal(updatedOverview.json.data.activeBirdsTotal, 125);
    assert.ok(updatedOverview.json.data.farmsActive >= 1);
  });
});

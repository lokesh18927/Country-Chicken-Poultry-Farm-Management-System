import { DatabaseClient } from '../../database/client.js';
import {
  AuditEventRecord,
  AuthAuditAction,
  FarmRecord,
  Locale,
  MembershipRecord,
  SessionRecord,
  TenantRecord,
  UserRecord,
  UserRole,
} from './auth.types.js';

export interface MembershipWithTenant extends MembershipRecord {
  tenant_name: string;
  tenant_district: string;
  tenant_status: TenantRecord['status'];
  license_type: TenantRecord['license_type'];
  license_status: TenantRecord['license_status'];
  license_effective_date: string;
  onboarding_completed: number;
}

export interface TenantMemberRow {
  membership_id: string;
  user_id: string;
  role: UserRole;
  status: MembershipRecord['status'];
  assigned_farm_ids: string;
  invited_by_user_id: string | null;
  membership_created_at: string;
  name: string;
  email: string | null;
  phone: string | null;
  locale: Locale;
  user_status: UserRecord['status'];
  last_login_at: string | null;
}

export interface DetailedAuditEventRow extends AuditEventRecord {
  actor_name: string | null;
}

export interface PlatformTenantRow {
  id: string;
  name: string;
  district: string;
  status: TenantRecord['status'];
  license_type: TenantRecord['license_type'];
  license_status: TenantRecord['license_status'];
  license_effective_date: string;
  onboarding_completed: number;
  created_at: string;
  owner_user_id: string;
  owner_name: string;
  owner_phone: string | null;
  owner_email: string | null;
  farm_count: number;
  member_count: number;
}

export interface PlatformFarmRow {
  id: string;
  name: string;
  location: string;
  district: string;
  timezone: string;
  currency: string;
  default_egg_unit: 'piece' | 'tray_30';
  allow_negative_stock: number;
  low_stock_alert_enabled: number;
  created_at: string;
  tenant_id: string;
  tenant_name: string;
  tenant_status: TenantRecord['status'];
  license_type: TenantRecord['license_type'];
  license_status: TenantRecord['license_status'];
  owner_name: string;
  owner_email: string | null;
  owner_phone: string | null;
  member_count: number;
  active_batch_count: number;
  total_batch_count: number;
  active_bird_count: number;
}


export class AuthRepository {
  constructor(private readonly dbClient: DatabaseClient) {}

  withTransaction<T>(fn: () => T): T {
    const db = this.dbClient.getConnection();
    db.exec('BEGIN IMMEDIATE;');
    try {
      const result = fn();
      db.exec('COMMIT;');
      return result;
    } catch (error) {
      db.exec('ROLLBACK;');
      throw error;
    }
  }

  findUserById(userId: string): UserRecord | null {
    const db = this.dbClient.getConnection();
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRecord | undefined;
    return row ?? null;
  }

  findUserByEmail(email: string): UserRecord | null {
    const db = this.dbClient.getConnection();
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRecord | undefined;
    return row ?? null;
  }

  findUserByPhone(phone: string): UserRecord | null {
    const db = this.dbClient.getConnection();
    const row = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone) as UserRecord | undefined;
    return row ?? null;
  }

  createUser(input: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    passwordHash: string;
    locale: Locale;
    now: string;
  }): UserRecord {
    const db = this.dbClient.getConnection();
    db.prepare(
      `INSERT INTO users (id, name, email, phone, password_hash, locale, status, token_version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', 1, ?, ?)`
    ).run(input.id, input.name, input.email, input.phone, input.passwordHash, input.locale, input.now, input.now);
    return this.findUserById(input.id)!;
  }

  updateUserLastLogin(userId: string, now: string): void {
    const db = this.dbClient.getConnection();
    db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(now, now, userId);
  }

  updateUserLocale(userId: string, locale: Locale, now: string): void {
    const db = this.dbClient.getConnection();
    db.prepare('UPDATE users SET locale = ?, updated_at = ? WHERE id = ?').run(locale, now, userId);
  }

  updateUserPasswordAndBumpVersion(userId: string, passwordHash: string, now: string): number {
    const db = this.dbClient.getConnection();
    db.prepare(
      'UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?'
    ).run(passwordHash, now, userId);
    const updated = this.findUserById(userId)!;
    return updated.token_version;
  }

  createTenant(input: {
    id: string;
    name: string;
    ownerUserId: string;
    district: string;
    onboardingCompleted: boolean;
    now: string;
  }): TenantRecord {
    const db = this.dbClient.getConnection();
    const effectiveDate = input.now.slice(0, 10);
    db.prepare(
      `INSERT INTO tenants (id, name, owner_user_id, district, status, license_type, license_status, license_effective_date, onboarding_completed, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', 'trial', 'active', ?, ?, ?, ?)`
    ).run(
      input.id,
      input.name,
      input.ownerUserId,
      input.district,
      effectiveDate,
      input.onboardingCompleted ? 1 : 0,
      input.now,
      input.now
    );
    return this.findTenantById(input.id)!;
  }

  findTenantById(tenantId: string): TenantRecord | null {
    const db = this.dbClient.getConnection();
    const row = db.prepare('SELECT * FROM tenants WHERE id = ?').get(tenantId) as
      | TenantRecord
      | undefined;
    return row ?? null;
  }

  markTenantOnboardingComplete(tenantId: string, now: string): void {
    const db = this.dbClient.getConnection();
    db.prepare('UPDATE tenants SET onboarding_completed = 1, updated_at = ? WHERE id = ?').run(
      now,
      tenantId
    );
  }

  createFarm(input: {
    id: string;
    tenantId: string;
    name: string;
    location: string;
    district: string;
    timezone: string;
    defaultEggUnit: 'piece' | 'tray_30';
    now: string;
  }): FarmRecord {
    const db = this.dbClient.getConnection();
    db.prepare(
      `INSERT INTO farms (id, tenant_id, name, location, district, timezone, currency, allow_negative_stock, default_egg_unit, low_stock_alert_enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'INR', 0, ?, 1, ?, ?)`
    ).run(
      input.id,
      input.tenantId,
      input.name,
      input.location,
      input.district,
      input.timezone,
      input.defaultEggUnit,
      input.now,
      input.now
    );
    return db.prepare('SELECT * FROM farms WHERE id = ?').get(input.id) as unknown as FarmRecord;
  }

  findFarmByTenantAndName(tenantId: string, name: string): FarmRecord | null {
    const db = this.dbClient.getConnection();
    const row = db
      .prepare('SELECT * FROM farms WHERE tenant_id = ? AND LOWER(name) = LOWER(?)')
      .get(tenantId, name) as FarmRecord | undefined;
    return row ?? null;
  }

  listFarmsByTenant(tenantId: string): FarmRecord[] {
    const db = this.dbClient.getConnection();
    return db
      .prepare('SELECT * FROM farms WHERE tenant_id = ? ORDER BY created_at ASC')
      .all(tenantId) as unknown as FarmRecord[];
  }

  findFarmById(farmId: string): FarmRecord | null {
    const db = this.dbClient.getConnection();
    const row = db.prepare('SELECT * FROM farms WHERE id = ?').get(farmId) as
      | FarmRecord
      | undefined;
    return row ?? null;
  }

  updateFarm(
    farmId: string,
    patch: {
      name?: string;
      location?: string;
      district?: string;
      timezone?: string;
      defaultEggUnit?: FarmRecord['default_egg_unit'];
      allowNegativeStock?: boolean;
      lowStockAlertEnabled?: boolean;
    },
    now: string
  ): void {
    const db = this.dbClient.getConnection();
    db.prepare(
      `UPDATE farms
       SET name = COALESCE(?, name),
           location = COALESCE(?, location),
           district = COALESCE(?, district),
           timezone = COALESCE(?, timezone),
           default_egg_unit = COALESCE(?, default_egg_unit),
           allow_negative_stock = COALESCE(?, allow_negative_stock),
           low_stock_alert_enabled = COALESCE(?, low_stock_alert_enabled),
           updated_at = ?
       WHERE id = ?`
    ).run(
      patch.name ?? null,
      patch.location ?? null,
      patch.district ?? null,
      patch.timezone ?? null,
      patch.defaultEggUnit ?? null,
      patch.allowNegativeStock === undefined ? null : patch.allowNegativeStock ? 1 : 0,
      patch.lowStockAlertEnabled === undefined ? null : patch.lowStockAlertEnabled ? 1 : 0,
      now,
      farmId
    );
  }

  updateTenantProfile(
    tenantId: string,
    patch: { name?: string; district?: string },
    now: string
  ): void {
    const db = this.dbClient.getConnection();
    db.prepare(
      `UPDATE tenants
       SET name = COALESCE(?, name),
           district = COALESCE(?, district),
           updated_at = ?
       WHERE id = ?`
    ).run(patch.name ?? null, patch.district ?? null, now, tenantId);
  }

  updateTenantStatus(tenantId: string, status: TenantRecord['status'], now: string): void {
    const db = this.dbClient.getConnection();
    db.prepare('UPDATE tenants SET status = ?, updated_at = ? WHERE id = ?').run(
      status,
      now,
      tenantId
    );
  }

  updateTenantLicense(
    tenantId: string,
    patch: {
      licenseType?: TenantRecord['license_type'];
      licenseStatus?: TenantRecord['license_status'];
    },
    now: string
  ): void {
    const db = this.dbClient.getConnection();
    db.prepare(
      `UPDATE tenants
       SET license_type = COALESCE(?, license_type),
           license_status = COALESCE(?, license_status),
           updated_at = ?
       WHERE id = ?`
    ).run(patch.licenseType ?? null, patch.licenseStatus ?? null, now, tenantId);
  }

  revokeSessionsForTenant(tenantId: string, reason: string, now: string): void {
    const db = this.dbClient.getConnection();
    db.prepare(
      `UPDATE auth_sessions
       SET revoked_at = COALESCE(revoked_at, ?),
           revoked_reason = COALESCE(revoked_reason, ?)
       WHERE active_tenant_id = ?`
    ).run(now, reason, tenantId);
  }

  revokeSessionsForUserTenant(
    userId: string,
    tenantId: string,
    reason: string,
    now: string
  ): void {
    const db = this.dbClient.getConnection();
    db.prepare(
      `UPDATE auth_sessions
       SET revoked_at = COALESCE(revoked_at, ?),
           revoked_reason = COALESCE(revoked_reason, ?)
       WHERE user_id = ? AND active_tenant_id = ?`
    ).run(now, reason, userId, tenantId);
  }

  listPlatformTenants(): PlatformTenantRow[] {
    const db = this.dbClient.getConnection();
    return db
      .prepare(
        `SELECT
           t.*,
           u.name AS owner_name,
           u.phone AS owner_phone,
           u.email AS owner_email,
           (SELECT COUNT(*) FROM farms f WHERE f.tenant_id = t.id) AS farm_count,
           (SELECT COUNT(*) FROM memberships m WHERE m.tenant_id = t.id AND m.status != 'deactivated') AS member_count
         FROM tenants t
         INNER JOIN users u ON u.id = t.owner_user_id
         ORDER BY t.created_at ASC`
      )
      .all() as unknown as PlatformTenantRow[];
  }

  listPlatformFarms(): PlatformFarmRow[] {
    const db = this.dbClient.getConnection();
    return db
      .prepare(
        `SELECT
           f.id,
           f.name,
           f.location,
           f.district,
           f.timezone,
           f.currency,
           f.default_egg_unit,
           f.allow_negative_stock,
           f.low_stock_alert_enabled,
           f.created_at,
           t.id AS tenant_id,
           t.name AS tenant_name,
           t.status AS tenant_status,
           t.license_type,
           t.license_status,
           u.name AS owner_name,
           u.email AS owner_email,
           u.phone AS owner_phone,
           (SELECT COUNT(*) FROM memberships m WHERE m.tenant_id = t.id AND m.status != 'deactivated') AS member_count,
           (SELECT COUNT(*) FROM batches b WHERE b.farm_id = f.id AND b.status = 'active') AS active_batch_count,
           (SELECT COUNT(*) FROM batches b WHERE b.farm_id = f.id) AS total_batch_count,
           COALESCE((
             SELECT SUM(tx.signed_delta)
             FROM bird_stock_transactions tx
             INNER JOIN batches b ON b.id = tx.batch_id
             WHERE tx.farm_id = f.id AND b.status = 'active'
           ), 0) AS active_bird_count
         FROM farms f
         INNER JOIN tenants t ON t.id = f.tenant_id
         INNER JOIN users u ON u.id = t.owner_user_id
         ORDER BY f.created_at DESC`
      )
      .all() as unknown as PlatformFarmRow[];
  }

  platformOverviewCounts(): {
    tenantsTotal: number;
    tenantsActive: number;
    tenantsSuspended: number;
    farmsTotal: number;
    farmsActive: number;
    farmsInactive: number;
    activeBirdsTotal: number;
    usersTotal: number;
  } {
    const db = this.dbClient.getConnection();
    const tenants = db.prepare('SELECT COUNT(*) AS total FROM tenants').get() as { total: number };
    const activeTenants = db
      .prepare("SELECT COUNT(*) AS total FROM tenants WHERE status = 'active'")
      .get() as { total: number };
    const suspendedTenants = db
      .prepare("SELECT COUNT(*) AS total FROM tenants WHERE status = 'suspended'")
      .get() as { total: number };
    const farms = db.prepare('SELECT COUNT(*) AS total FROM farms').get() as { total: number };
    const farmsActive = db
      .prepare(
        "SELECT COUNT(*) AS total FROM farms f INNER JOIN tenants t ON t.id = f.tenant_id WHERE t.status = 'active'"
      )
      .get() as { total: number };
    const farmsInactive = db
      .prepare(
        "SELECT COUNT(*) AS total FROM farms f INNER JOIN tenants t ON t.id = f.tenant_id WHERE t.status != 'active'"
      )
      .get() as { total: number };
    const activeBirds = db
      .prepare(
        `SELECT COALESCE(SUM(tx.signed_delta), 0) AS total
         FROM bird_stock_transactions tx
         INNER JOIN batches b ON b.id = tx.batch_id
         INNER JOIN tenants t ON t.id = b.tenant_id
         WHERE b.status = 'active' AND t.status = 'active'`
      )
      .get() as { total: number };
    const users = db.prepare('SELECT COUNT(*) AS total FROM users').get() as { total: number };
    return {
      tenantsTotal: tenants.total,
      tenantsActive: activeTenants.total,
      tenantsSuspended: suspendedTenants.total,
      farmsTotal: farms.total,
      farmsActive: farmsActive.total,
      farmsInactive: farmsInactive.total,
      activeBirdsTotal: Number(activeBirds.total ?? 0),
      usersTotal: users.total,
    };
  }

  listDetailedAuditEvents(tenantId: string | null, limit = 50): DetailedAuditEventRow[] {
    const db = this.dbClient.getConnection();
    const clampedLimit = Math.min(Math.max(1, limit), 200);
    if (tenantId === null) {
      return db
        .prepare(
          `SELECT e.*, u.name AS actor_name
           FROM auth_audit_events e
           LEFT JOIN users u ON u.id = e.actor_user_id
           ORDER BY e.created_at DESC
           LIMIT ?`
        )
        .all(clampedLimit) as unknown as DetailedAuditEventRow[];
    }
    return db
      .prepare(
        `SELECT e.*, u.name AS actor_name
         FROM auth_audit_events e
         LEFT JOIN users u ON u.id = e.actor_user_id
         WHERE e.tenant_id = ?
         ORDER BY e.created_at DESC
         LIMIT ?`
      )
      .all(tenantId, clampedLimit) as unknown as DetailedAuditEventRow[];
  }

  createMembership(input: {
    id: string;
    userId: string;
    tenantId: string;
    role: UserRole;
    assignedFarmIds: string[];
    now: string;
    status?: MembershipRecord['status'];
    invitedByUserId?: string | null;
    statusReason?: string | null;
  }): MembershipRecord {
    const db = this.dbClient.getConnection();
    db.prepare(
      `INSERT INTO memberships (id, user_id, tenant_id, role, status, assigned_farm_ids, invited_by_user_id, status_reason, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      input.id,
      input.userId,
      input.tenantId,
      input.role,
      input.status ?? 'active',
      JSON.stringify(input.assignedFarmIds),
      input.invitedByUserId ?? null,
      input.statusReason ?? null,
      input.now,
      input.now
    );
    return this.findMembershipByUserAndTenant(input.userId, input.tenantId)!;
  }

  updateMembership(
    membershipId: string,
    patch: {
      role?: UserRole;
      status?: MembershipRecord['status'];
      assignedFarmIds?: string[];
      statusReason?: string | null;
    },
    now: string
  ): void {
    const db = this.dbClient.getConnection();
    db.prepare(
      `UPDATE memberships
       SET role = COALESCE(?, role),
           status = COALESCE(?, status),
           assigned_farm_ids = COALESCE(?, assigned_farm_ids),
           status_reason = COALESCE(?, status_reason),
           updated_at = ?
       WHERE id = ?`
    ).run(
      patch.role ?? null,
      patch.status ?? null,
      patch.assignedFarmIds ? JSON.stringify(patch.assignedFarmIds) : null,
      patch.statusReason ?? null,
      now,
      membershipId
    );
  }

  findMembershipById(membershipId: string): MembershipRecord | null {
    const db = this.dbClient.getConnection();
    const row = db.prepare('SELECT * FROM memberships WHERE id = ?').get(membershipId) as
      | MembershipRecord
      | undefined;
    return row ?? null;
  }

  findActiveSuperAdminMembership(userId: string): MembershipRecord | null {
    const db = this.dbClient.getConnection();
    const row = db
      .prepare(
        `SELECT * FROM memberships
         WHERE user_id = ? AND role = 'super_admin' AND status = 'active'
         LIMIT 1`
      )
      .get(userId) as MembershipRecord | undefined;
    return row ?? null;
  }

  countTenantMembershipsByRole(tenantId: string, role: UserRole, status: MembershipRecord['status']): number {
    const db = this.dbClient.getConnection();
    const row = db
      .prepare(
        'SELECT COUNT(*) AS total FROM memberships WHERE tenant_id = ? AND role = ? AND status = ?'
      )
      .get(tenantId, role, status) as { total: number };
    return row.total;
  }

  countTenantMemberships(tenantId: string): number {
    const db = this.dbClient.getConnection();
    const row = db
      .prepare("SELECT COUNT(*) AS total FROM memberships WHERE tenant_id = ? AND status != 'deactivated'")
      .get(tenantId) as { total: number };
    return row.total;
  }

  listTenantMembers(tenantId: string): TenantMemberRow[] {
    const db = this.dbClient.getConnection();
    return db
      .prepare(
        `SELECT
           m.id AS membership_id,
           m.user_id,
           m.role,
           m.status,
           m.assigned_farm_ids,
           m.invited_by_user_id,
           m.created_at AS membership_created_at,
           u.name,
           u.email,
           u.phone,
           u.locale,
           u.status AS user_status,
           u.last_login_at
         FROM memberships m
         INNER JOIN users u ON u.id = m.user_id
         WHERE m.tenant_id = ?
         ORDER BY m.created_at ASC, u.name ASC`
      )
      .all(tenantId) as unknown as TenantMemberRow[];
  }

  findMembershipByUserAndTenant(userId: string, tenantId: string): MembershipRecord | null {
    const db = this.dbClient.getConnection();
    const row = db
      .prepare('SELECT * FROM memberships WHERE user_id = ? AND tenant_id = ?')
      .get(userId, tenantId) as MembershipRecord | undefined;
    return row ?? null;
  }

  listMembershipsWithTenant(userId: string): MembershipWithTenant[] {
    const db = this.dbClient.getConnection();
    return db
      .prepare(
        `SELECT
           m.*,
           t.name AS tenant_name,
           t.district AS tenant_district,
           t.status AS tenant_status,
           t.license_type,
           t.license_status,
           t.license_effective_date,
           t.onboarding_completed
         FROM memberships m
         INNER JOIN tenants t ON t.id = m.tenant_id
         WHERE m.user_id = ?
         ORDER BY m.created_at ASC`
      )
      .all(userId) as unknown as MembershipWithTenant[];
  }

  createSession(input: {
    id: string;
    userId: string;
    activeTenantId: string | null;
    tokenFamilyId: string;
    refreshTokenHash: string;
    userAgent: string | null;
    ipAddress: string | null;
    rememberMe: boolean;
    expiresAt: string;
    now: string;
  }): SessionRecord {
    const db = this.dbClient.getConnection();
    db.prepare(
      `INSERT INTO auth_sessions (id, user_id, active_tenant_id, token_family_id, refresh_token_hash, user_agent, ip_address, remember_me, expires_at, last_used_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      input.id,
      input.userId,
      input.activeTenantId,
      input.tokenFamilyId,
      input.refreshTokenHash,
      input.userAgent,
      input.ipAddress,
      input.rememberMe ? 1 : 0,
      input.expiresAt,
      input.now,
      input.now
    );
    return this.findSessionById(input.id)!;
  }

  findSessionById(sessionId: string): SessionRecord | null {
    const db = this.dbClient.getConnection();
    const row = db.prepare('SELECT * FROM auth_sessions WHERE id = ?').get(sessionId) as
      | SessionRecord
      | undefined;
    return row ?? null;
  }

  findSessionByRefreshTokenHash(hash: string): SessionRecord | null {
    const db = this.dbClient.getConnection();
    const row = db
      .prepare('SELECT * FROM auth_sessions WHERE refresh_token_hash = ?')
      .get(hash) as SessionRecord | undefined;
    return row ?? null;
  }

  listActiveSessionsByUser(userId: string, now: string): SessionRecord[] {
    const db = this.dbClient.getConnection();
    return db
      .prepare(
        `SELECT * FROM auth_sessions
         WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
         ORDER BY COALESCE(last_used_at, created_at) DESC`
      )
      .all(userId, now) as unknown as SessionRecord[];
  }

  updateSessionActiveTenant(sessionId: string, tenantId: string | null, now: string): void {
    const db = this.dbClient.getConnection();
    db.prepare('UPDATE auth_sessions SET active_tenant_id = ?, last_used_at = ? WHERE id = ?').run(
      tenantId,
      now,
      sessionId
    );
  }

  revokeSession(sessionId: string, reason: string, now: string): void {
    const db = this.dbClient.getConnection();
    db.prepare(
      'UPDATE auth_sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = COALESCE(revoked_reason, ?) WHERE id = ?'
    ).run(now, reason, sessionId);
  }

  revokeSessionFamily(tokenFamilyId: string, reason: string, now: string): void {
    const db = this.dbClient.getConnection();
    db.prepare(
      'UPDATE auth_sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = COALESCE(revoked_reason, ?) WHERE token_family_id = ?'
    ).run(now, reason, tokenFamilyId);
  }

  revokeOtherSessionsForUser(userId: string, keepSessionId: string, reason: string, now: string): void {
    const db = this.dbClient.getConnection();
    db.prepare(
      'UPDATE auth_sessions SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = COALESCE(revoked_reason, ?) WHERE user_id = ? AND id != ?'
    ).run(now, reason, userId, keepSessionId);
  }

  appendAuditEvent(input: {
    id: string;
    tenantId: string | null;
    actorUserId: string | null;
    actorRole: UserRole | null;
    action: AuthAuditAction;
    identifierMasked?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
    requestId?: string | null;
    result: 'success' | 'failure' | 'denied';
    metadata?: Record<string, unknown> | null;
    now: string;
  }): void {
    const db = this.dbClient.getConnection();
    db.prepare(
      `INSERT INTO auth_audit_events (id, tenant_id, actor_user_id, actor_role, action, identifier_masked, ip_address, user_agent, request_id, result, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      input.id,
      input.tenantId,
      input.actorUserId,
      input.actorRole,
      input.action,
      input.identifierMasked ?? null,
      input.ipAddress ?? null,
      input.userAgent ?? null,
      input.requestId ?? null,
      input.result,
      input.metadata ? JSON.stringify(input.metadata) : null,
      input.now
    );
  }

  listAuditEventsByTenant(tenantId: string, limit = 50): AuditEventRecord[] {
    const db = this.dbClient.getConnection();
    const clampedLimit = Math.min(Math.max(1, limit), 200);
    return db
      .prepare(
        `SELECT * FROM auth_audit_events
         WHERE tenant_id = ?
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .all(tenantId, clampedLimit) as unknown as AuditEventRecord[];
  }
}

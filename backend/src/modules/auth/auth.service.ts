import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
  createUnauthorizedError,
} from '../../common/errors.js';
import { Logger } from '../../common/logger.js';
import { AppConfig } from '../../config/env.js';
import {
  generateEntityId,
  generateRefreshToken,
  getDummyPasswordHash,
  hashPassword,
  hashRefreshToken,
  maskIdentifier,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from './auth.crypto.js';
import { AuthRepository, MembershipWithTenant } from './auth.repository.js';
import {
  ChangePasswordInput,
  LoginInput,
  OnboardingInput,
  RegisterInput,
} from './auth.schemas.js';
import {
  AuditEventRecord,
  AuthAuditEventDto,
  AuthContextPayload,
  AuthTokenPayload,
  AuthUserDto,
  ClientMetadata,
  FarmRecord,
  FarmSummaryDto,
  Locale,
  MembershipDto,
  ROLE_PERMISSIONS,
  RequestAuthContext,
  SessionDto,
  TenantSummaryDto,
  UserRecord,
  UserRole,
} from './auth.types.js';

export interface AuthSessionResult {
  payload: AuthTokenPayload;
  refreshToken: string;
  refreshCookieMaxAgeMs: number;
}

function parseAssignedFarmIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function mapUser(user: UserRecord): AuthUserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    locale: user.locale,
    status: user.status,
    lastLoginAt: user.last_login_at,
    createdAt: user.created_at,
  };
}

function mapFarm(farm: FarmRecord): FarmSummaryDto {
  return {
    id: farm.id,
    tenantId: farm.tenant_id,
    name: farm.name,
    location: farm.location,
    district: farm.district,
    timezone: farm.timezone,
    currency: farm.currency,
    allowNegativeStock: farm.allow_negative_stock === 1,
    defaultEggUnit: farm.default_egg_unit,
    lowStockAlertEnabled: farm.low_stock_alert_enabled === 1,
  };
}

function mapMembership(m: MembershipWithTenant): MembershipDto {
  const assignedFarmIds = parseAssignedFarmIds(m.assigned_farm_ids);
  return {
    id: m.id,
    tenantId: m.tenant_id,
    tenantName: m.tenant_name,
    tenantStatus: m.tenant_status,
    role: m.role,
    status: m.status,
    assignedFarmIds,
    permissions: ROLE_PERMISSIONS[m.role] ?? [],
    onboardingCompleted: m.onboarding_completed === 1,
  };
}

function mapTenantFromMembership(m: MembershipWithTenant): TenantSummaryDto {
  return {
    id: m.tenant_id,
    name: m.tenant_name,
    district: m.tenant_district,
    status: m.tenant_status,
    licenseType: m.license_type,
    licenseStatus: m.license_status,
    licenseEffectiveDate: m.license_effective_date,
    onboardingCompleted: m.onboarding_completed === 1,
  };
}

function mapAuditEvent(event: AuditEventRecord): AuthAuditEventDto {
  let metadata: Record<string, unknown> | null = null;
  if (event.metadata_json) {
    try {
      metadata = JSON.parse(event.metadata_json) as Record<string, unknown>;
    } catch {
      metadata = null;
    }
  }
  return {
    id: event.id,
    tenantId: event.tenant_id,
    actorUserId: event.actor_user_id,
    actorRole: event.actor_role,
    action: event.action,
    identifierMasked: event.identifier_masked,
    ipAddress: event.ip_address,
    requestId: event.request_id,
    result: event.result,
    metadata,
    createdAt: event.created_at,
  };
}

function isSqliteUniqueError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes('UNIQUE constraint failed') ||
      error.message.includes('SQLITE_CONSTRAINT_UNIQUE'))
  );
}

export class AuthService {
  constructor(
    private readonly repo: AuthRepository,
    private readonly config: AppConfig,
    private readonly logger: Logger
  ) {}

  private refreshTtlMs(rememberMe: boolean): number {
    const days = rememberMe
      ? this.config.refreshTokenRememberDays
      : this.config.refreshTokenTtlDays;
    return days * 24 * 60 * 60 * 1000;
  }

  private signTokenForContext(user: UserRecord, sessionId: string, activeTenantId: string | null): string {
    return signAccessToken(
      {
        sub: user.id,
        sid: sessionId,
        tid: activeTenantId,
        tv: user.token_version,
        loc: user.locale,
      },
      {
        secret: this.config.jwtSecret,
        issuer: this.config.jwtIssuer,
        audience: this.config.jwtAudience,
        ttlSeconds: this.config.accessTokenTtlSeconds,
      }
    );
  }

  private resolveActiveMembership(
    memberships: MembershipWithTenant[],
    preferredTenantId: string | null
  ): MembershipWithTenant | null {
    const activeMemberships = memberships.filter((m) => m.status === 'active');
    if (activeMemberships.length === 0) return null;

    if (preferredTenantId) {
      const matched = activeMemberships.find((m) => m.tenant_id === preferredTenantId);
      if (matched) return matched;
    }

    return activeMemberships.find((m) => m.tenant_status === 'active') ?? activeMemberships[0];
  }

  buildAuthContext(
    user: UserRecord,
    sessionId: string,
    preferredTenantId: string | null
  ): AuthContextPayload {
    const membershipsRaw = this.repo.listMembershipsWithTenant(user.id);
    const activeMembership = this.resolveActiveMembership(membershipsRaw, preferredTenantId);

    const activeTenant = activeMembership ? mapTenantFromMembership(activeMembership) : null;
    const activeRole = activeMembership ? activeMembership.role : null;
    const permissions = activeRole ? ROLE_PERMISSIONS[activeRole] ?? [] : [];

    let farms: FarmSummaryDto[] = [];
    if (activeMembership) {
      const allTenantFarms = this.repo.listFarmsByTenant(activeMembership.tenant_id);
      const assignedIds = parseAssignedFarmIds(activeMembership.assigned_farm_ids);
      const visibleFarms =
        activeMembership.role === 'tenant_owner' ||
        activeMembership.role === 'super_admin' ||
        assignedIds.length === 0
          ? allTenantFarms
          : allTenantFarms.filter((f) => assignedIds.includes(f.id));
      farms = visibleFarms.map(mapFarm);
    }

    const onboardingRequired = !activeTenant || !activeTenant.onboardingCompleted || farms.length === 0;

    return {
      user: mapUser(user),
      activeTenant,
      activeRole,
      permissions,
      memberships: membershipsRaw.map(mapMembership),
      farms,
      onboardingRequired,
      sessionId,
    };
  }

  private issueNewSession(
    user: UserRecord,
    activeTenantId: string | null,
    rememberMe: boolean,
    meta: ClientMetadata,
    existingFamilyId?: string
  ): AuthSessionResult {
    const now = new Date().toISOString();
    const sessionId = generateEntityId('ses');
    const tokenFamilyId = existingFamilyId ?? generateEntityId('fam');
    const refreshToken = generateRefreshToken();
    const ttlMs = this.refreshTtlMs(rememberMe);
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();

    this.repo.createSession({
      id: sessionId,
      userId: user.id,
      activeTenantId,
      tokenFamilyId,
      refreshTokenHash: hashRefreshToken(refreshToken),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      rememberMe,
      expiresAt,
      now,
    });

    const context = this.buildAuthContext(user, sessionId, activeTenantId);
    const accessToken = this.signTokenForContext(
      user,
      sessionId,
      context.activeTenant?.id ?? activeTenantId
    );

    return {
      payload: {
        ...context,
        accessToken,
        accessTokenExpiresIn: this.config.accessTokenTtlSeconds,
      },
      refreshToken,
      refreshCookieMaxAgeMs: ttlMs,
    };
  }

  register(input: RegisterInput, meta: ClientMetadata): AuthSessionResult {
    if (input.email && this.repo.findUserByEmail(input.email)) {
      throw createConflictError('An account with this email already exists.', 'DUPLICATE_EMAIL', {
        email: 'This email address is already registered.',
      });
    }
    if (input.phone && this.repo.findUserByPhone(input.phone)) {
      throw createConflictError(
        'An account with this mobile number already exists.',
        'DUPLICATE_PHONE',
        { phone: 'This mobile number is already registered.' }
      );
    }

    const now = new Date().toISOString();
    const passwordHash = hashPassword(input.password);

    let createdUser: UserRecord;
    let activeTenantId: string | null = null;
    let activeRole: UserRole | null = null;

    try {
      const txResult = this.repo.withTransaction(() => {
        const user = this.repo.createUser({
          id: generateEntityId('usr'),
          name: input.name,
          email: input.email,
          phone: input.phone,
          passwordHash,
          locale: input.locale,
          now,
        });

        let tenantId: string | null = null;
        let role: UserRole | null = null;

        if (input.farm) {
          const tenant = this.repo.createTenant({
            id: generateEntityId('ten'),
            name: input.farm.tenantName,
            ownerUserId: user.id,
            district: input.farm.district,
            onboardingCompleted: true,
            now,
          });
          const farm = this.repo.createFarm({
            id: generateEntityId('frm'),
            tenantId: tenant.id,
            name: input.farm.farmName ?? input.farm.tenantName,
            location: input.farm.location,
            district: input.farm.district,
            timezone: input.farm.timezone,
            defaultEggUnit: input.farm.defaultEggUnit,
            now,
          });
          this.repo.createMembership({
            id: generateEntityId('mem'),
            userId: user.id,
            tenantId: tenant.id,
            role: 'tenant_owner',
            assignedFarmIds: [farm.id],
            now,
          });
          tenantId = tenant.id;
          role = 'tenant_owner';
        }

        this.repo.appendAuditEvent({
          id: generateEntityId('aud'),
          tenantId,
          actorUserId: user.id,
          actorRole: role,
          action: 'REGISTER',
          identifierMasked: maskIdentifier(input.email ?? input.phone ?? ''),
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          result: 'success',
          metadata: { locale: input.locale, onboardedWithFarm: Boolean(input.farm) },
          now,
        });

        return { user, tenantId, role };
      });

      createdUser = txResult.user;
      activeTenantId = txResult.tenantId;
      activeRole = txResult.role;
    } catch (error) {
      if (isSqliteUniqueError(error)) {
        throw createConflictError(
          'An account with this email or mobile number already exists.',
          'DUPLICATE_ACCOUNT'
        );
      }
      throw error;
    }

    this.logger.info('User registered', {
      userId: createdUser.id,
      tenantId: activeTenantId,
      role: activeRole,
      requestId: meta.requestId,
    });

    return this.issueNewSession(createdUser, activeTenantId, input.rememberMe, meta);
  }

  login(input: LoginInput, meta: ClientMetadata): AuthSessionResult {
    const now = new Date().toISOString();
    const user = input.normalizedEmail
      ? this.repo.findUserByEmail(input.normalizedEmail)
      : input.normalizedPhone
        ? this.repo.findUserByPhone(input.normalizedPhone)
        : null;

    // Equalize password verification work even when the user does not exist.
    const passwordMatches = verifyPassword(
      input.password,
      user ? user.password_hash : getDummyPasswordHash()
    );

    if (!user || !passwordMatches) {
      this.repo.appendAuditEvent({
        id: generateEntityId('aud'),
        tenantId: null,
        actorUserId: user?.id ?? null,
        actorRole: null,
        action: 'LOGIN_FAILED',
        identifierMasked: maskIdentifier(input.identifier),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        result: 'failure',
        metadata: { reason: !user ? 'identity_not_found' : 'password_mismatch' },
        now,
      });

      // Never reveal whether the identifier or password failed (FR-AUTH-02).
      throw createUnauthorizedError(
        'Invalid email/mobile number or password.',
        'INVALID_CREDENTIALS'
      );
    }

    if (user.status !== 'active') {
      this.repo.appendAuditEvent({
        id: generateEntityId('aud'),
        tenantId: null,
        actorUserId: user.id,
        actorRole: null,
        action: 'LOGIN_FAILED',
        identifierMasked: maskIdentifier(input.identifier),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        result: 'denied',
        metadata: { reason: 'account_deactivated' },
        now,
      });
      throw createForbiddenError(
        'This account has been deactivated. Contact your farm owner or administrator.',
        'ACCOUNT_DEACTIVATED'
      );
    }

    const memberships = this.repo.listMembershipsWithTenant(user.id);
    const activeMemberships = memberships.filter((m) => m.status === 'active');

    let activeMembership: MembershipWithTenant | null = null;
    if (input.loginScope === 'admin') {
      activeMembership = activeMemberships.find((m) => m.role === 'super_admin') ?? null;
      if (!activeMembership) {
        this.repo.appendAuditEvent({
          id: generateEntityId('aud'),
          tenantId: null,
          actorUserId: user.id,
          actorRole: activeMemberships[0]?.role ?? null,
          action: 'LOGIN_FAILED',
          identifierMasked: maskIdentifier(input.identifier),
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          result: 'denied',
          metadata: { reason: 'admin_scope_denied' },
          now,
        });
        throw createForbiddenError(
          'This account does not have Admin access. Please sign in using Farm Login.',
          'ADMIN_ACCESS_REQUIRED'
        );
      }
    } else if (input.loginScope === 'farm') {
      const farmMemberships = activeMemberships.filter((m) => m.role !== 'super_admin');
      activeMembership =
        farmMemberships.find((m) => m.tenant_status === 'active') ?? farmMemberships[0] ?? null;
      if (!activeMembership) {
        this.repo.appendAuditEvent({
          id: generateEntityId('aud'),
          tenantId: activeMemberships[0]?.tenant_id ?? null,
          actorUserId: user.id,
          actorRole: activeMemberships[0]?.role ?? null,
          action: 'LOGIN_FAILED',
          identifierMasked: maskIdentifier(input.identifier),
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          result: 'denied',
          metadata: { reason: 'farm_scope_denied' },
          now,
        });
        throw createForbiddenError(
          'This is an Administrator account. Please sign in using Admin Login.',
          'FARM_ACCOUNT_REQUIRED'
        );
      }
    } else {
      activeMembership = this.resolveActiveMembership(memberships, null);
    }

    const activeTenantId = activeMembership?.tenant_id ?? null;

    if (
      activeMembership &&
      activeMembership.tenant_status === 'suspended' &&
      activeMembership.role !== 'super_admin' &&
      !memberships.some((m) => m.status === 'active' && m.tenant_status === 'active')
    ) {
      this.repo.appendAuditEvent({
        id: generateEntityId('aud'),
        tenantId: activeTenantId,
        actorUserId: user.id,
        actorRole: activeMembership.role,
        action: 'LOGIN_FAILED',
        identifierMasked: maskIdentifier(input.identifier),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        result: 'denied',
        metadata: { reason: 'tenant_suspended' },
        now,
      });
      throw createForbiddenError(
        'Your farm organization is currently suspended. Contact platform support.',
        'TENANT_SUSPENDED'
      );
    }

    this.repo.updateUserLastLogin(user.id, now);
    const freshUser = this.repo.findUserById(user.id)!;

    this.repo.appendAuditEvent({
      id: generateEntityId('aud'),
      tenantId: activeTenantId,
      actorUserId: user.id,
      actorRole: activeMembership?.role ?? null,
      action: 'LOGIN_SUCCESS',
      identifierMasked: maskIdentifier(input.identifier),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
      result: 'success',
      metadata: { rememberMe: input.rememberMe },
      now,
    });

    return this.issueNewSession(freshUser, activeTenantId, input.rememberMe, meta);
  }

  refresh(rawRefreshToken: string | undefined, meta: ClientMetadata): AuthSessionResult {
    if (!rawRefreshToken || !rawRefreshToken.trim()) {
      throw createUnauthorizedError('Refresh token is missing.', 'REFRESH_TOKEN_MISSING');
    }

    const now = new Date().toISOString();
    const tokenHash = hashRefreshToken(rawRefreshToken.trim());
    const session = this.repo.findSessionByRefreshTokenHash(tokenHash);

    if (!session) {
      throw createUnauthorizedError('Invalid refresh session.', 'REFRESH_TOKEN_INVALID');
    }

    // Reuse detection: presenting an already-rotated/revoked refresh token revokes the entire family.
    if (session.revoked_at !== null) {
      this.repo.revokeSessionFamily(session.token_family_id, 'refresh_token_reuse', now);
      this.repo.appendAuditEvent({
        id: generateEntityId('aud'),
        tenantId: session.active_tenant_id,
        actorUserId: session.user_id,
        actorRole: null,
        action: 'REFRESH_REUSE_DETECTED',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        result: 'denied',
        metadata: { sessionId: session.id, familyId: session.token_family_id },
        now,
      });
      throw createUnauthorizedError(
        'Session is no longer valid. Please sign in again.',
        'REFRESH_TOKEN_REVOKED'
      );
    }

    if (new Date(session.expires_at).getTime() <= Date.now()) {
      this.repo.revokeSession(session.id, 'expired', now);
      throw createUnauthorizedError(
        'Your session has expired. Please sign in again.',
        'REFRESH_TOKEN_EXPIRED'
      );
    }

    const user = this.repo.findUserById(session.user_id);
    if (!user || user.status !== 'active') {
      this.repo.revokeSessionFamily(session.token_family_id, 'user_deactivated', now);
      throw createUnauthorizedError('Account is no longer active.', 'ACCOUNT_DEACTIVATED');
    }

    // Rotate refresh token atomically inside a transaction.
    return this.repo.withTransaction(() => {
      this.repo.revokeSession(session.id, 'rotated', now);

      const rotated = this.issueNewSession(
        user,
        session.active_tenant_id,
        session.remember_me === 1,
        meta,
        session.token_family_id
      );

      this.repo.appendAuditEvent({
        id: generateEntityId('aud'),
        tenantId: rotated.payload.activeTenant?.id ?? session.active_tenant_id,
        actorUserId: user.id,
        actorRole: rotated.payload.activeRole,
        action: 'TOKEN_REFRESHED',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        result: 'success',
        metadata: { previousSessionId: session.id, nextSessionId: rotated.payload.sessionId },
        now,
      });

      return rotated;
    });
  }

  logout(
    rawRefreshToken: string | undefined,
    rawAccessToken: string | undefined,
    auth: RequestAuthContext | undefined,
    meta: ClientMetadata
  ): void {
    const now = new Date().toISOString();
    let revokedUserId = auth?.userId ?? null;
    let revokedTenantId = auth?.activeTenantId ?? null;
    let revokedRole = auth?.role ?? null;

    if (rawRefreshToken && rawRefreshToken.trim()) {
      const session = this.repo.findSessionByRefreshTokenHash(hashRefreshToken(rawRefreshToken.trim()));
      if (session) {
        this.repo.revokeSession(session.id, 'logout', now);
        revokedUserId = revokedUserId ?? session.user_id;
        revokedTenantId = revokedTenantId ?? session.active_tenant_id;
      }
    }

    if (auth?.sessionId) {
      this.repo.revokeSession(auth.sessionId, 'logout', now);
    } else if (rawAccessToken && rawAccessToken.trim()) {
      const verified = verifyAccessToken(rawAccessToken.trim(), {
        secret: this.config.jwtSecret,
        issuer: this.config.jwtIssuer,
        audience: this.config.jwtAudience,
      });
      if (verified.ok) {
        this.repo.revokeSession(verified.claims.sid, 'logout', now);
        revokedUserId = revokedUserId ?? verified.claims.sub;
        revokedTenantId = revokedTenantId ?? verified.claims.tid;
      }
    }

    if (revokedUserId) {
      this.repo.appendAuditEvent({
        id: generateEntityId('aud'),
        tenantId: revokedTenantId,
        actorUserId: revokedUserId,
        actorRole: revokedRole,
        action: 'LOGOUT',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        result: 'success',
        now,
      });
    }
  }

  getMe(auth: RequestAuthContext): AuthContextPayload {
    const user = this.repo.findUserById(auth.userId);
    if (!user || user.status !== 'active') {
      throw createUnauthorizedError('Account is no longer active.', 'ACCOUNT_DEACTIVATED');
    }
    return this.buildAuthContext(user, auth.sessionId, auth.activeTenantId);
  }

  updateLocale(auth: RequestAuthContext, locale: Locale, meta: ClientMetadata): AuthUserDto {
    const now = new Date().toISOString();
    this.repo.updateUserLocale(auth.userId, locale, now);
    const updated = this.repo.findUserById(auth.userId);
    if (!updated) {
      throw createNotFoundError('User account not found.');
    }

    this.repo.appendAuditEvent({
      id: generateEntityId('aud'),
      tenantId: auth.activeTenantId,
      actorUserId: auth.userId,
      actorRole: auth.role,
      action: 'LOCALE_UPDATED',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
      result: 'success',
      metadata: { locale },
      now,
    });

    return mapUser(updated);
  }

  changePassword(
    auth: RequestAuthContext,
    input: ChangePasswordInput,
    meta: ClientMetadata
  ): AuthSessionResult {
    const now = new Date().toISOString();
    const user = this.repo.findUserById(auth.userId);
    if (!user || user.status !== 'active') {
      throw createUnauthorizedError('Account is no longer active.', 'ACCOUNT_DEACTIVATED');
    }

    if (!verifyPassword(input.currentPassword, user.password_hash)) {
      throw createUnauthorizedError('Current password is incorrect.', 'INVALID_CREDENTIALS', {
        currentPassword: 'Current password is incorrect.',
      });
    }

    const newHash = hashPassword(input.newPassword);
    const currentSession = this.repo.findSessionById(auth.sessionId);

    return this.repo.withTransaction(() => {
      this.repo.updateUserPasswordAndBumpVersion(user.id, newHash, now);
      this.repo.revokeOtherSessionsForUser(user.id, auth.sessionId, 'password_changed', now);
      this.repo.revokeSession(auth.sessionId, 'password_changed_rotated', now);

      const freshUser = this.repo.findUserById(user.id)!;
      const result = this.issueNewSession(
        freshUser,
        auth.activeTenantId,
        currentSession?.remember_me === 1,
        meta
      );

      this.repo.appendAuditEvent({
        id: generateEntityId('aud'),
        tenantId: auth.activeTenantId,
        actorUserId: user.id,
        actorRole: auth.role,
        action: 'PASSWORD_CHANGED',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        result: 'success',
        now,
      });

      return result;
    });
  }

  listSessions(auth: RequestAuthContext): SessionDto[] {
    const now = new Date().toISOString();
    return this.repo.listActiveSessionsByUser(auth.userId, now).map((s) => ({
      id: s.id,
      activeTenantId: s.active_tenant_id,
      userAgent: s.user_agent,
      ipAddress: s.ip_address,
      rememberMe: s.remember_me === 1,
      expiresAt: s.expires_at,
      lastUsedAt: s.last_used_at,
      createdAt: s.created_at,
      isCurrent: s.id === auth.sessionId,
    }));
  }

  revokeUserSession(auth: RequestAuthContext, targetSessionId: string, meta: ClientMetadata): void {
    const session = this.repo.findSessionById(targetSessionId);
    if (!session || session.user_id !== auth.userId) {
      throw createNotFoundError('Session not found.');
    }

    const now = new Date().toISOString();
    this.repo.revokeSession(targetSessionId, 'user_revoked', now);
    this.repo.appendAuditEvent({
      id: generateEntityId('aud'),
      tenantId: auth.activeTenantId,
      actorUserId: auth.userId,
      actorRole: auth.role,
      action: 'SESSION_REVOKED',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
      result: 'success',
      metadata: { revokedSessionId: targetSessionId },
      now,
    });
  }

  completeOnboarding(
    auth: RequestAuthContext,
    input: OnboardingInput,
    meta: ClientMetadata
  ): AuthTokenPayload {
    const now = new Date().toISOString();
    const user = this.repo.findUserById(auth.userId);
    if (!user || user.status !== 'active') {
      throw createUnauthorizedError('Account is no longer active.', 'ACCOUNT_DEACTIVATED');
    }

    const memberships = this.repo.listMembershipsWithTenant(user.id);
    const existingPendingMembership = memberships.find(
      (m) => m.role === 'tenant_owner' && m.status === 'active' && m.onboarding_completed === 0
    );

    const activeTenantId = this.repo.withTransaction(() => {
      if (input.locale) {
        this.repo.updateUserLocale(user.id, input.locale, now);
      }

      let tenantId: string;
      if (existingPendingMembership) {
        tenantId = existingPendingMembership.tenant_id;
        if (this.repo.findFarmByTenantAndName(tenantId, input.farmName)) {
          throw createConflictError(
            `A farm named "${input.farmName}" already exists in this organization.`,
            'DUPLICATE_FARM',
            { farmName: 'A farm with this name already exists.' }
          );
        }
        const farm = this.repo.createFarm({
          id: generateEntityId('frm'),
          tenantId,
          name: input.farmName,
          location: input.location,
          district: input.district,
          timezone: input.timezone,
          defaultEggUnit: input.defaultEggUnit,
          now,
        });
        this.repo.markTenantOnboardingComplete(tenantId, now);
        // Ensure owner assignment covers new farm
        this.repo.updateSessionActiveTenant(auth.sessionId, tenantId, now);
        this.repo.appendAuditEvent({
          id: generateEntityId('aud'),
          tenantId,
          actorUserId: user.id,
          actorRole: 'tenant_owner',
          action: 'TENANT_ONBOARDED',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          result: 'success',
          metadata: { farmId: farm.id, resumed: true },
          now,
        });
        return tenantId;
      }

      const tenant = this.repo.createTenant({
        id: generateEntityId('ten'),
        name: input.tenantName,
        ownerUserId: user.id,
        district: input.district,
        onboardingCompleted: true,
        now,
      });
      const farm = this.repo.createFarm({
        id: generateEntityId('frm'),
        tenantId: tenant.id,
        name: input.farmName,
        location: input.location,
        district: input.district,
        timezone: input.timezone,
        defaultEggUnit: input.defaultEggUnit,
        now,
      });
      this.repo.createMembership({
        id: generateEntityId('mem'),
        userId: user.id,
        tenantId: tenant.id,
        role: 'tenant_owner',
        assignedFarmIds: [farm.id],
        now,
      });
      this.repo.updateSessionActiveTenant(auth.sessionId, tenant.id, now);
      this.repo.appendAuditEvent({
        id: generateEntityId('aud'),
        tenantId: tenant.id,
        actorUserId: user.id,
        actorRole: 'tenant_owner',
        action: 'TENANT_ONBOARDED',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        result: 'success',
        metadata: { farmId: farm.id, resumed: false },
        now,
      });
      return tenant.id;
    });

    const freshUser = this.repo.findUserById(user.id)!;
    const context = this.buildAuthContext(freshUser, auth.sessionId, activeTenantId);
    const accessToken = this.signTokenForContext(freshUser, auth.sessionId, activeTenantId);

    return {
      ...context,
      accessToken,
      accessTokenExpiresIn: this.config.accessTokenTtlSeconds,
    };
  }

  switchTenant(
    auth: RequestAuthContext,
    tenantId: string,
    meta: ClientMetadata
  ): AuthTokenPayload {
    const now = new Date().toISOString();
    const user = this.repo.findUserById(auth.userId);
    if (!user || user.status !== 'active') {
      throw createUnauthorizedError('Account is no longer active.', 'ACCOUNT_DEACTIVATED');
    }

    const membership = this.repo.findMembershipByUserAndTenant(user.id, tenantId);
    const tenant = this.repo.findTenantById(tenantId);

    if (!membership || membership.status !== 'active' || !tenant) {
      this.repo.appendAuditEvent({
        id: generateEntityId('aud'),
        tenantId: auth.activeTenantId,
        actorUserId: user.id,
        actorRole: auth.role,
        action: 'ACCESS_DENIED',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        result: 'denied',
        metadata: { attemptedTenantId: tenantId, reason: 'not_a_member' },
        now,
      });
      throw createForbiddenError(
        'You do not have access to the requested organization.',
        'TENANT_ACCESS_DENIED'
      );
    }

    if (tenant.status === 'suspended' && membership.role !== 'super_admin') {
      throw createForbiddenError(
        'The requested organization is currently suspended.',
        'TENANT_SUSPENDED'
      );
    }

    this.repo.updateSessionActiveTenant(auth.sessionId, tenantId, now);
    this.repo.appendAuditEvent({
      id: generateEntityId('aud'),
      tenantId,
      actorUserId: user.id,
      actorRole: membership.role,
      action: 'TENANT_SWITCHED',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
      result: 'success',
      metadata: { fromTenantId: auth.activeTenantId, toTenantId: tenantId },
      now,
    });

    const context = this.buildAuthContext(user, auth.sessionId, tenantId);
    const accessToken = this.signTokenForContext(user, auth.sessionId, tenantId);

    return {
      ...context,
      accessToken,
      accessTokenExpiresIn: this.config.accessTokenTtlSeconds,
    };
  }

  listTenantAuditEvents(auth: RequestAuthContext, limit = 50): AuthAuditEventDto[] {
    if (!auth.activeTenantId) {
      throw createForbiddenError('Active tenant context is required.', 'TENANT_CONTEXT_REQUIRED');
    }
    return this.repo.listAuditEventsByTenant(auth.activeTenantId, limit).map(mapAuditEvent);
  }
}

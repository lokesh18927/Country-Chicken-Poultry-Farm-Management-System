import crypto from 'node:crypto';
import {
  createBadRequestError,
  createConflictError,
  createForbiddenError,
  createNotFoundError,
} from '../../common/errors.js';
import { Logger } from '../../common/logger.js';
import { AppConfig } from '../../config/env.js';
import {
  generateEntityId,
  hashPassword,
  maskIdentifier,
} from '../auth/auth.crypto.js';
import {
  AuthRepository,
  DetailedAuditEventRow,
  PlatformFarmRow,
  PlatformTenantRow,
  TenantMemberRow,
} from '../auth/auth.repository.js';
import {
  ClientMetadata,
  FarmRecord,
  RequestAuthContext,
  TenantRecord,
} from '../auth/auth.types.js';
import {
  CreateFarmInput,
  InviteMemberInput,
  TenantLicenseInput,
  TenantProfileInput,
  TenantStatusInput,
  UpdateFarmInput,
  UpdateMemberInput,
} from './organization.schemas.js';
import {
  FarmDto,
  OrganizationAuditEventDto,
  PlatformFarmDto,
  PlatformOverviewDto,
  PlatformTenantDto,
  TenantDiagnosticsDto,
  TenantMemberDto,
  TenantProfileDto,
} from './organization.types.js';

function parseAssignedFarmIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function mapFarm(farm: FarmRecord): FarmDto {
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
    createdAt: farm.created_at,
  };
}

function mapMember(row: TenantMemberRow): TenantMemberDto {
  return {
    userId: row.user_id,
    membershipId: row.membership_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    locale: row.locale,
    role: row.role,
    status: row.status,
    assignedFarmIds: parseAssignedFarmIds(row.assigned_farm_ids),
    lastLoginAt: row.last_login_at,
    invitedByUserId: row.invited_by_user_id,
    createdAt: row.membership_created_at,
  };
}

function mapPlatformFarm(row: PlatformFarmRow): PlatformFarmDto {
  return {
    id: row.id,
    name: row.name,
    location: row.location,
    district: row.district,
    timezone: row.timezone,
    currency: row.currency,
    defaultEggUnit: row.default_egg_unit,
    allowNegativeStock: row.allow_negative_stock === 1,
    lowStockAlertEnabled: row.low_stock_alert_enabled === 1,
    createdAt: row.created_at,
    tenantId: row.tenant_id,
    tenantName: row.tenant_name,
    tenantStatus: row.tenant_status,
    licenseType: row.license_type,
    licenseStatus: row.license_status,
    ownerName: row.owner_name,
    ownerEmail: row.owner_email,
    ownerPhone: row.owner_phone,
    memberCount: Number(row.member_count ?? 0),
    activeBatchCount: Number(row.active_batch_count ?? 0),
    totalBatchCount: Number(row.total_batch_count ?? 0),
    activeBirdCount: Math.max(0, Number(row.active_bird_count ?? 0)),
  };
}

function mapPlatformTenant(row: PlatformTenantRow): PlatformTenantDto {
  return {
    id: row.id,
    name: row.name,
    ownerUserId: row.owner_user_id,
    ownerName: row.owner_name,
    ownerPhone: row.owner_phone,
    ownerEmail: row.owner_email,
    district: row.district,
    status: row.status,
    licenseType: row.license_type,
    licenseStatus: row.license_status,
    licenseEffectiveDate: row.license_effective_date,
    farmCount: row.farm_count,
    memberCount: row.member_count,
    createdAt: row.created_at,
  };
}

function mapAuditEvent(event: DetailedAuditEventRow): OrganizationAuditEventDto {
  let metadata: Record<string, unknown> | null = null;
  if (event.metadata_json) {
    try {
      metadata = JSON.parse(event.metadata_json) as Record<string, unknown>;
    } catch {
      metadata = null;
    }
  }
  const readMetaString = (key: string): string | null => {
    const value = metadata?.[key];
    return typeof value === 'string' ? value : null;
  };
  return {
    id: event.id,
    tenantId: event.tenant_id,
    actorUserId: event.actor_user_id,
    actorName: event.actor_name,
    actorRole: event.actor_role,
    action: event.action,
    entity: readMetaString('entity'),
    summary: readMetaString('summary'),
    reason: readMetaString('reason'),
    result: event.result,
    createdAt: event.created_at,
  };
}

function generateTemporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const pick = (source: string): string => source[crypto.randomInt(0, source.length)];
  const chars: string[] = [pick(alphabet), pick(alphabet), pick(digits), pick(digits)];
  const all = alphabet + digits;
  while (chars.length < 12) {
    chars.push(pick(all));
  }
  // Fisher-Yates shuffle so required characters are not positionally predictable.
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export interface MemberInvitationResult {
  member: TenantMemberDto;
  linkedExistingAccount: boolean;
  temporaryPassword?: string;
}

export class OrganizationService {
  constructor(
    private readonly repo: AuthRepository,
    private readonly config: AppConfig,
    private readonly logger: Logger
  ) {}

  private requireTenantId(auth: RequestAuthContext): string {
    if (!auth.activeTenantId) {
      throw createForbiddenError('Active tenant context is required.', 'TENANT_CONTEXT_REQUIRED');
    }
    return auth.activeTenantId;
  }

  private audit(
    auth: RequestAuthContext | null,
    input: {
      tenantId: string | null;
      action: Parameters<AuthRepository['appendAuditEvent']>[0]['action'];
      entity: string;
      summary: string;
      reason?: string | null;
      identifierMasked?: string | null;
      now: string;
    }
  ): void {
    this.repo.appendAuditEvent({
      id: generateEntityId('aud'),
      tenantId: input.tenantId,
      actorUserId: auth?.userId ?? null,
      actorRole: auth?.role ?? null,
      action: input.action,
      identifierMasked: input.identifierMasked ?? null,
      result: 'success',
      metadata: {
        entity: input.entity,
        summary: input.summary,
        ...(input.reason ? { reason: input.reason } : {}),
      },
      now: input.now,
    });
  }

  listFarms(auth: RequestAuthContext): FarmDto[] {
    const tenantId = this.requireTenantId(auth);
    const all = this.repo.listFarmsByTenant(tenantId);
    const visible =
      auth.role === 'tenant_owner' ||
      auth.platformSuperAdmin ||
      auth.assignedFarmIds.length === 0
        ? all
        : all.filter((farm) => auth.assignedFarmIds.includes(farm.id));
    return visible.map(mapFarm);
  }

  createFarm(auth: RequestAuthContext, input: CreateFarmInput, _meta: ClientMetadata): FarmDto {
    const tenantId = this.requireTenantId(auth);

    if (this.repo.findFarmByTenantAndName(tenantId, input.name)) {
      throw createConflictError(
        `A farm named "${input.name}" already exists in this organization.`,
        'DUPLICATE_FARM',
        { name: 'A farm with this name already exists.' }
      );
    }

    const now = new Date().toISOString();
    const farm = this.repo.withTransaction(() => {
      const created = this.repo.createFarm({
        id: generateEntityId('frm'),
        tenantId,
        name: input.name,
        location: input.location,
        district: input.district,
        timezone: input.timezone,
        defaultEggUnit: input.defaultEggUnit,
        now,
      });
      this.repo.updateFarm(created.id, { lowStockAlertEnabled: input.lowStockAlertEnabled }, now);
      this.audit(auth, {
        tenantId,
        action: 'FARM_CREATED',
        entity: created.name,
        summary: `Created farm unit ${created.name} at ${created.location} (${created.district})`,
        now,
      });
      return created;
    });

    this.logger.info('Farm unit created', { tenantId, farmId: farm.id });
    return mapFarm(this.repo.findFarmById(farm.id)!);
  }

  updateFarm(
    auth: RequestAuthContext,
    farmId: string,
    patch: UpdateFarmInput,
    _meta: ClientMetadata
  ): FarmDto {
    const tenantId = this.requireTenantId(auth);
    const farm = this.repo.findFarmById(farmId);
    if (!farm || farm.tenant_id !== tenantId) {
      throw createNotFoundError('Farm not found in this organization.');
    }

    if (patch.name && patch.name.toLowerCase() !== farm.name.toLowerCase()) {
      const duplicate = this.repo.findFarmByTenantAndName(tenantId, patch.name);
      if (duplicate && duplicate.id !== farm.id) {
        throw createConflictError(
          `A farm named "${patch.name}" already exists in this organization.`,
          'DUPLICATE_FARM',
          { name: 'A farm with this name already exists.' }
        );
      }
    }

    const now = new Date().toISOString();
    const updated = this.repo.withTransaction(() => {
      this.repo.updateFarm(farmId, patch, now);
      this.audit(auth, {
        tenantId,
        action: 'FARM_UPDATED',
        entity: patch.name ?? farm.name,
        summary: `Updated farm profile fields: ${Object.keys(patch).join(', ')}`,
        now,
      });
      return this.repo.findFarmById(farmId)!;
    });

    this.logger.info('Farm profile updated', { tenantId, farmId });
    return mapFarm(updated);
  }

  getTenantProfile(auth: RequestAuthContext): TenantProfileDto {
    const tenantId = this.requireTenantId(auth);
    const tenant = this.repo.findTenantById(tenantId);
    if (!tenant) {
      throw createNotFoundError('Organization not found.');
    }
    const owner = this.repo.findUserById(tenant.owner_user_id);
    if (!owner) {
      throw createNotFoundError('Organization owner account not found.');
    }
    return {
      id: tenant.id,
      name: tenant.name,
      district: tenant.district,
      status: tenant.status,
      licenseType: tenant.license_type,
      licenseStatus: tenant.license_status,
      licenseEffectiveDate: tenant.license_effective_date,
      onboardingCompleted: tenant.onboarding_completed === 1,
      owner: {
        userId: owner.id,
        name: owner.name,
        phone: owner.phone,
        email: owner.email,
      },
      farmCount: this.repo.listFarmsByTenant(tenantId).length,
      memberCount: this.repo.countTenantMemberships(tenantId),
      createdAt: tenant.created_at,
    };
  }

  updateTenantProfile(
    auth: RequestAuthContext,
    patch: TenantProfileInput,
    _meta: ClientMetadata
  ): TenantProfileDto {
    const tenantId = this.requireTenantId(auth);
    const tenant = this.repo.findTenantById(tenantId);
    if (!tenant) {
      throw createNotFoundError('Organization not found.');
    }

    const now = new Date().toISOString();
    this.repo.withTransaction(() => {
      this.repo.updateTenantProfile(tenantId, patch, now);
      this.audit(auth, {
        tenantId,
        action: 'TENANT_PROFILE_UPDATED',
        entity: patch.name ?? tenant.name,
        summary: `Updated organization profile fields: ${Object.keys(patch).join(', ')}`,
        now,
      });
    });

    this.logger.info('Tenant profile updated', { tenantId });
    return this.getTenantProfile(auth);
  }

  listMembers(auth: RequestAuthContext): TenantMemberDto[] {
    const tenantId = this.requireTenantId(auth);
    return this.repo.listTenantMembers(tenantId).map(mapMember);
  }

  private validateAssignedFarmIds(tenantId: string, farmIds: string[]): void {
    const tenantFarms = new Set(this.repo.listFarmsByTenant(tenantId).map((f) => f.id));
    const invalid = farmIds.filter((id) => !tenantFarms.has(id));
    if (invalid.length > 0) {
      throw createBadRequestError(
        'Assigned farm references must belong to this organization.',
        'INVALID_FARM_ASSIGNMENT',
        { assignedFarmIds: 'One or more selected farms do not belong to this organization.' }
      );
    }
  }

  inviteMember(
    auth: RequestAuthContext,
    input: InviteMemberInput,
    _meta: ClientMetadata
  ): MemberInvitationResult {
    const tenantId = this.requireTenantId(auth);
    this.validateAssignedFarmIds(tenantId, input.assignedFarmIds);

    const existingEmailUser = input.email ? this.repo.findUserByEmail(input.email) : null;
    const existingPhoneUser = input.phone ? this.repo.findUserByPhone(input.phone) : null;

    if (existingEmailUser && existingPhoneUser && existingEmailUser.id !== existingPhoneUser.id) {
      throw createConflictError(
        'The provided email and mobile number belong to different accounts. Invite using only one identifier.',
        'IDENTIFIER_CONFLICT',
        { identifier: 'Email and mobile number do not match the same account.' }
      );
    }

    const existingUser = existingEmailUser ?? existingPhoneUser;

    if (existingUser) {
      const existingMembership = this.repo.findMembershipByUserAndTenant(
        existingUser.id,
        tenantId
      );
      if (existingMembership) {
        throw createConflictError(
          'This person is already a member of your farm organization.',
          'MEMBER_ALREADY_EXISTS',
          { identifier: 'This account already belongs to your organization.' }
        );
      }
    }

    const now = new Date().toISOString();
    const identifier = input.email ?? input.phone ?? '';

    return this.repo.withTransaction(() => {
      let userId: string;
      let temporaryPassword: string | undefined;

      try {
        if (existingUser) {
          userId = existingUser.id;
        } else {
          temporaryPassword = generateTemporaryPassword();
          const created = this.repo.createUser({
            id: generateEntityId('usr'),
            name: input.name,
            email: input.email,
            phone: input.phone,
            passwordHash: hashPassword(temporaryPassword),
            locale: 'en',
            now,
          });
          userId = created.id;
        }
      } catch (error) {
        if (
          error instanceof Error &&
          (error.message.includes('UNIQUE constraint failed') ||
            error.message.includes('SQLITE_CONSTRAINT_UNIQUE'))
        ) {
          throw createConflictError(
            'An account with this email or mobile number already exists.',
            'DUPLICATE_ACCOUNT'
          );
        }
        throw error;
      }

      this.repo.createMembership({
        id: generateEntityId('mem'),
        userId,
        tenantId,
        role: input.role,
        assignedFarmIds: input.assignedFarmIds,
        status: 'invited',
        invitedByUserId: auth.userId,
        statusReason: 'Invited via Users & Roles screen',
        now,
      });

      this.audit(auth, {
        tenantId,
        action: 'USER_INVITED',
        entity: input.name,
        summary: `Invited ${input.name} as ${input.role} (${
          existingUser ? 'linked existing account' : 'provisioned new account'
        })`,
        identifierMasked: maskIdentifier(identifier),
        now,
      });

      const member = this.repo
        .listTenantMembers(tenantId)
        .find((row) => row.user_id === userId)!;

      this.logger.info('Farm team member invited', {
        tenantId,
        userId,
        role: input.role,
      });

      return {
        member: mapMember(member),
        linkedExistingAccount: Boolean(existingUser),
        temporaryPassword,
      };
    });
  }

  updateMember(
    auth: RequestAuthContext,
    targetUserId: string,
    patch: UpdateMemberInput,
    _meta: ClientMetadata
  ): TenantMemberDto {
    const tenantId = this.requireTenantId(auth);

    if (targetUserId === auth.userId) {
      throw createForbiddenError(
        'You cannot change your own role, status, or farm assignments.',
        'SELF_MODIFICATION_NOT_ALLOWED'
      );
    }

    const membership = this.repo.findMembershipByUserAndTenant(targetUserId, tenantId);
    if (!membership) {
      throw createNotFoundError('Team member not found in this organization.');
    }

    if (patch.assignedFarmIds) {
      this.validateAssignedFarmIds(tenantId, patch.assignedFarmIds);
    }

    const demotingOwner =
      membership.role === 'tenant_owner' &&
      ((patch.role && patch.role !== 'tenant_owner') || patch.status === 'deactivated');
    if (demotingOwner) {
      const activeOwners = this.repo.countTenantMembershipsByRole(
        tenantId,
        'tenant_owner',
        'active'
      );
      if (activeOwners <= 1) {
        throw createConflictError(
          'At least one active owner must remain in the organization.',
          'LAST_OWNER_PROTECTED',
          { status: 'Promote another owner before changing this membership.' }
        );
      }
    }

    const now = new Date().toISOString();
    return this.repo.withTransaction(() => {
      this.repo.updateMembership(
        membership.id,
        {
          role: patch.role,
          status: patch.status,
          assignedFarmIds: patch.assignedFarmIds,
          statusReason: patch.reason ?? 'Membership updated by owner',
        },
        now
      );

      if (patch.status === 'deactivated') {
        this.repo.revokeSessionsForUserTenant(
          targetUserId,
          tenantId,
          'membership_deactivated',
          now
        );
      }

      const changed: string[] = [];
      if (patch.role) changed.push(`role -> ${patch.role}`);
      if (patch.status) changed.push(`status -> ${patch.status}`);
      if (patch.assignedFarmIds) changed.push('farm assignments');

      this.audit(auth, {
        tenantId,
        action: 'MEMBER_UPDATED',
        entity: membership.id,
        summary: `Updated membership (${changed.join('; ')}) for user ${targetUserId}`,
        reason: patch.reason ?? null,
        now,
      });

      const row = this.repo
        .listTenantMembers(tenantId)
        .find((member) => member.user_id === targetUserId)!;
      return mapMember(row);
    });
  }

  listTenantAuditEvents(
    auth: RequestAuthContext,
    limit: number
  ): OrganizationAuditEventDto[] {
    const tenantId = this.requireTenantId(auth);
    return this.repo.listDetailedAuditEvents(tenantId, limit).map(mapAuditEvent);
  }

  // ---------------------------------------------------------------------
  // Platform control plane (super administrator)
  // ---------------------------------------------------------------------

  listPlatformTenants(auth: RequestAuthContext): PlatformTenantDto[] {
    const rows = this.repo.listPlatformTenants();
    this.logger.info('Platform tenant registry listed', {
      actorUserId: auth.userId,
      tenants: rows.length,
    });
    return rows.map(mapPlatformTenant);
  }

  listPlatformFarms(auth: RequestAuthContext): PlatformFarmDto[] {
    const rows = this.repo.listPlatformFarms();
    this.logger.info('Platform farm registry listed (read-only)', {
      actorUserId: auth.userId,
      farms: rows.length,
    });
    return rows.map(mapPlatformFarm);
  }

  platformOverview(_auth: RequestAuthContext): PlatformOverviewDto {
    return this.repo.platformOverviewCounts();
  }

  private requireTenant(tenantId: string): TenantRecord {
    const tenant = this.repo.findTenantById(tenantId);
    if (!tenant) {
      throw createNotFoundError('Tenant organization not found.');
    }
    return tenant;
  }

  setTenantStatus(
    auth: RequestAuthContext,
    tenantId: string,
    input: TenantStatusInput,
    _meta: ClientMetadata
  ): PlatformTenantDto {
    const tenant = this.requireTenant(tenantId);
    if (tenant.status === input.status) {
      throw createBadRequestError(
        `Tenant is already ${input.status}.`,
        'TENANT_STATUS_UNCHANGED',
        { status: `Select the opposite status to transition this tenant.` }
      );
    }

    const now = new Date().toISOString();
    this.repo.withTransaction(() => {
      this.repo.updateTenantStatus(tenantId, input.status, now);
      if (input.status === 'suspended') {
        this.repo.revokeSessionsForTenant(tenantId, 'tenant_suspended', now);
      }
      this.audit(auth, {
        tenantId,
        action: input.status === 'suspended' ? 'TENANT_SUSPENDED' : 'TENANT_RESTORED',
        entity: tenant.name,
        summary: `Tenant status transitioned ${tenant.status} -> ${input.status}`,
        reason: input.reason,
        now,
      });
    });

    this.logger.info('Tenant status changed', {
      actorUserId: auth.userId,
      tenantId,
      status: input.status,
    });
    const updated = this.repo.listPlatformTenants().find((row) => row.id === tenantId)!;
    return mapPlatformTenant(updated);
  }

  updateTenantLicense(
    auth: RequestAuthContext,
    tenantId: string,
    input: TenantLicenseInput,
    _meta: ClientMetadata
  ): PlatformTenantDto {
    const tenant = this.requireTenant(tenantId);

    const now = new Date().toISOString();
    this.repo.withTransaction(() => {
      this.repo.updateTenantLicense(tenantId, input, now);
      this.audit(auth, {
        tenantId,
        action: 'LICENSE_UPDATED',
        entity: tenant.name,
        summary: `Updated entitlement to ${input.licenseType}${
          input.licenseStatus ? ` (${input.licenseStatus})` : ''
        }`,
        now,
      });
    });

    this.logger.info('Tenant license updated', { actorUserId: auth.userId, tenantId });
    const updated = this.repo.listPlatformTenants().find((row) => row.id === tenantId)!;
    return mapPlatformTenant(updated);
  }

  tenantDiagnostics(
    auth: RequestAuthContext,
    tenantId: string,
    reason: string,
    _meta: ClientMetadata
  ): TenantDiagnosticsDto {
    const tenant = this.requireTenant(tenantId);
    const owner = this.repo.findUserById(tenant.owner_user_id);
    if (!owner) {
      throw createNotFoundError('Organization owner account not found.');
    }

    const now = new Date().toISOString();
    this.repo.withTransaction(() => {
      this.audit(auth, {
        tenantId,
        action: 'SUPPORT_DIAGNOSTIC_ACCESS',
        entity: tenant.name,
        summary: `Authorized break-glass support metadata view for ${tenant.name}`,
        reason,
        identifierMasked: maskIdentifier(owner.email ?? owner.phone ?? ''),
        now,
      });
    });

    const registryRow = this.repo.listPlatformTenants().find((row) => row.id === tenantId)!;
    return {
      tenantId: tenant.id,
      name: tenant.name,
      district: tenant.district,
      status: tenant.status,
      licenseType: tenant.license_type,
      licenseStatus: tenant.license_status,
      licenseEffectiveDate: tenant.license_effective_date,
      farmCount: registryRow.farm_count,
      memberCount: registryRow.member_count,
      ownerName: owner.name,
      ownerPhone: owner.phone,
      ownerEmail: owner.email,
      createdAt: tenant.created_at,
    };
  }

  listPlatformAuditEvents(auth: RequestAuthContext, limit: number): OrganizationAuditEventDto[] {
    return this.repo.listDetailedAuditEvents(null, limit).map(mapAuditEvent);
  }
}

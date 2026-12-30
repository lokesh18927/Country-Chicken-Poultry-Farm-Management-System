import { Router } from 'express';
import { Logger } from '../../common/logger.js';
import { AppConfig } from '../../config/env.js';
import { DatabaseClient } from '../../database/client.js';
import { generateEntityId, hashPassword } from '../auth/auth.crypto.js';
import { AuthMiddlewareBundle } from '../auth/auth.middleware.js';
import { AuthRepository } from '../auth/auth.repository.js';
import { OrganizationController } from './organization.controller.js';
import { OrganizationService } from './organization.service.js';

export interface OrganizationRouterDependencies {
  config: AppConfig;
  dbClient: DatabaseClient;
  logger: Logger;
  authRepository: AuthRepository;
  authMiddleware: AuthMiddlewareBundle;
}

/**
 * Module 2 routes: farm profiles, tenant profile, team members & roles,
 * tenant-scoped audit trail, and the platform super-admin control plane.
 */
export function createOrganizationRouter(deps: OrganizationRouterDependencies): Router {
  const service = new OrganizationService(deps.authRepository, deps.config, deps.logger);
  const controller = new OrganizationController(service);
  const { authenticate, requireTenantContext, requirePermission, requireRole, requirePlatformSuperAdmin } =
    deps.authMiddleware;

  const router = Router();

  // ----- Farm units (tenant owner manages multi-farm configuration) -----
  router.get(
    '/farms',
    authenticate,
    requireTenantContext,
    requirePermission('farm_profile'),
    controller.listFarms
  );
  router.post(
    '/farms',
    authenticate,
    requireTenantContext,
    requirePermission('farm_profile'),
    requireRole('tenant_owner'),
    controller.createFarm
  );
  router.patch(
    '/farms/:farmId',
    authenticate,
    requireTenantContext,
    requirePermission('farm_profile'),
    requireRole('tenant_owner'),
    controller.updateFarm
  );

  // ----- Tenant (farm organization) profile -----
  router.get(
    '/tenants/me',
    authenticate,
    requireTenantContext,
    requirePermission('farm_profile'),
    controller.getTenantProfile
  );
  router.patch(
    '/tenants/me',
    authenticate,
    requireTenantContext,
    requirePermission('farm_profile'),
    requireRole('tenant_owner'),
    controller.updateTenantProfile
  );

  // ----- Team members & roles (invitations, activate/deactivate, farm scoping) -----
  router.get(
    '/users',
    authenticate,
    requireTenantContext,
    requirePermission('users_roles'),
    controller.listMembers
  );
  router.post(
    '/users/invitations',
    authenticate,
    requireTenantContext,
    requirePermission('users_roles'),
    requireRole('tenant_owner'),
    controller.inviteMember
  );
  router.patch(
    '/users/:userId',
    authenticate,
    requireTenantContext,
    requirePermission('users_roles'),
    requireRole('tenant_owner'),
    controller.updateMember
  );

  // ----- Tenant-scoped audit trail (append-only accountability log) -----
  router.get(
    '/audit',
    authenticate,
    requireTenantContext,
    requirePermission('notifications_audit'),
    controller.listTenantAuditEvents
  );

  // ----- Platform super-admin control plane (tenant registry & licensing) -----
  router.get(
    '/admin/overview',
    authenticate,
    requirePlatformSuperAdmin,
    controller.platformOverview
  );
  router.get(
    '/admin/tenants',
    authenticate,
    requirePlatformSuperAdmin,
    controller.listPlatformTenants
  );
  router.get(
    '/admin/farms',
    authenticate,
    requirePlatformSuperAdmin,
    controller.listPlatformFarms
  );
  router.patch(
    '/admin/tenants/:tenantId/status',
    authenticate,
    requirePlatformSuperAdmin,
    controller.setTenantStatus
  );
  router.patch(
    '/admin/tenants/:tenantId/license',
    authenticate,
    requirePlatformSuperAdmin,
    controller.updateTenantLicense
  );
  router.post(
    '/admin/tenants/:tenantId/diagnostics',
    authenticate,
    requirePlatformSuperAdmin,
    controller.tenantDiagnostics
  );
  router.get(
    '/admin/audit',
    authenticate,
    requirePlatformSuperAdmin,
    controller.listPlatformAuditEvents
  );

  return router;
}

/**
 * Ensures the optional platform super-administrator account and its control-plane
 * tenant exist when bootstrap credentials are configured via environment variables.
 */
export function ensureSuperAdminBootstrap(input: {
  config: AppConfig;
  authRepository: AuthRepository;
  logger: Logger;
}): void {
  const { config, authRepository: repo, logger } = input;
  const identifier = config.superAdminEmail ?? config.superAdminPhone;
  if (!identifier) return;

  const existingUser = config.superAdminEmail
    ? repo.findUserByEmail(config.superAdminEmail) ?? repo.findUserByPhone(config.superAdminPhone ?? '')
    : repo.findUserByPhone(config.superAdminPhone!);

  const existingTenant = repo
    .listPlatformTenants()
    .find((tenant) => tenant.name === config.platformTenantName);

  const now = new Date().toISOString();

  repo.withTransaction(() => {
    let userId: string;

    if (existingUser) {
      userId = existingUser.id;
    } else {
      if (!config.superAdminPassword) {
        logger.warn('Super admin bootstrap skipped: SUPER_ADMIN_PASSWORD is not configured', {});
        return;
      }
      const created = repo.createUser({
        id: generateEntityId('usr'),
        name: config.superAdminName,
        email: config.superAdminEmail ?? null,
        phone: config.superAdminPhone ?? null,
        passwordHash: hashPassword(config.superAdminPassword),
        locale: 'en',
        now,
      });
      userId = created.id;
    }

    const tenantId =
      existingTenant?.id ??
      repo.createTenant({
        id: generateEntityId('ten'),
        name: config.platformTenantName,
        ownerUserId: userId,
        district: 'Platform',
        onboardingCompleted: true,
        now,
      }).id;

    const membership = repo.findMembershipByUserAndTenant(userId, tenantId);
    if (!membership) {
      repo.createMembership({
        id: generateEntityId('mem'),
        userId,
        tenantId,
        role: 'super_admin',
        assignedFarmIds: [],
        status: 'active',
        statusReason: 'Platform bootstrap',
        now,
      });
    } else if (membership.role !== 'super_admin' || membership.status !== 'active') {
      repo.updateMembership(
        membership.id,
        { role: 'super_admin', status: 'active', statusReason: 'Platform bootstrap' },
        now
      );
    }

    logger.info('Platform super admin bootstrap verified', { tenantId });
  });
}

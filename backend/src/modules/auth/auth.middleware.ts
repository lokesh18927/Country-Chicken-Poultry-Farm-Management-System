import { NextFunction, Request, RequestHandler, Response } from 'express';
import {
  createForbiddenError,
  createTooManyRequestsError,
  createUnauthorizedError,
} from '../../common/errors.js';
import { AppConfig } from '../../config/env.js';
import { generateEntityId, verifyAccessToken } from './auth.crypto.js';
import { AuthRepository } from './auth.repository.js';
import {
  ClientMetadata,
  PermissionKey,
  ROLE_PERMISSIONS,
  RequestAuthContext,
  UserRole,
} from './auth.types.js';

export function extractClientMetadata(req: Request): ClientMetadata {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || null,
    userAgent: req.header('user-agent')?.slice(0, 255) ?? null,
    requestId: req.requestId ?? null,
  };
}

function parseAssignedFarmIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return null;
  }
  return parts[1];
}

export interface AuthMiddlewareBundle {
  authenticate: RequestHandler;
  requireTenantContext: RequestHandler;
  requirePermission: (permission: PermissionKey) => RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
  requirePlatformSuperAdmin: RequestHandler;
}

export function createAuthMiddleware(
  repo: AuthRepository,
  config: AppConfig
): AuthMiddlewareBundle {
  const authenticate: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) {
      next(createUnauthorizedError('Authentication required.', 'TOKEN_MISSING'));
      return;
    }

    const verified = verifyAccessToken(token, {
      secret: config.jwtSecret,
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
    });

    if (!verified.ok) {
      next(
        createUnauthorizedError(
          verified.reason === 'expired'
            ? 'Access token has expired.'
            : 'Invalid access token.',
          verified.reason === 'expired' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID'
        )
      );
      return;
    }

    const { claims } = verified;
    const user = repo.findUserById(claims.sub);
    if (!user || user.status !== 'active') {
      next(createUnauthorizedError('Account is no longer active.', 'ACCOUNT_DEACTIVATED'));
      return;
    }

    if (user.token_version !== claims.tv) {
      next(createUnauthorizedError('Session invalidated. Please sign in again.', 'TOKEN_REVOKED'));
      return;
    }

    const session = repo.findSessionById(claims.sid);
    if (
      !session ||
      session.user_id !== user.id ||
      session.revoked_at !== null ||
      new Date(session.expires_at).getTime() <= Date.now()
    ) {
      next(createUnauthorizedError('Session is expired or revoked.', 'SESSION_REVOKED'));
      return;
    }

    // Client X-Tenant-Id is strictly a selector — always re-validated against server membership!
    const requestedTenantId = req.header('x-tenant-id')?.trim() || claims.tid || session.active_tenant_id;

    const platformSuperAdmin = repo.findActiveSuperAdminMembership(user.id) !== null;

    let activeTenantId: string | null = null;
    let role: UserRole | null = null;
    let permissions: readonly PermissionKey[] = [];
    let assignedFarmIds: string[] = [];

    if (requestedTenantId) {
      const membership = repo.findMembershipByUserAndTenant(user.id, requestedTenantId);
      const tenant = repo.findTenantById(requestedTenantId);

      if (!membership || membership.status !== 'active' || !tenant) {
        const meta = extractClientMetadata(req);
        repo.appendAuditEvent({
          id: generateEntityId('aud'),
          tenantId: claims.tid,
          actorUserId: user.id,
          actorRole: null,
          action: 'ACCESS_DENIED',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          result: 'denied',
          metadata: { attemptedTenantId: requestedTenantId, reason: 'invalid_tenant_selector' },
          now: new Date().toISOString(),
        });
        next(
          createForbiddenError(
            'You do not have access to the requested organization.',
            'TENANT_ACCESS_DENIED'
          )
        );
        return;
      }

      if (tenant.status === 'suspended' && membership.role !== 'super_admin') {
        next(
          createForbiddenError(
            'This farm organization is currently suspended.',
            'TENANT_SUSPENDED'
          )
        );
        return;
      }

      activeTenantId = tenant.id;
      role = membership.role;
      permissions = ROLE_PERMISSIONS[membership.role] ?? [];
      assignedFarmIds = parseAssignedFarmIds(membership.assigned_farm_ids);
    }

    const authContext: RequestAuthContext = {
      userId: user.id,
      sessionId: session.id,
      tokenVersion: user.token_version,
      activeTenantId,
      role,
      permissions,
      assignedFarmIds,
      locale: user.locale,
      platformSuperAdmin,
    };

    req.auth = Object.freeze(authContext);
    next();
  };

  const requireTenantContext: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      next(createUnauthorizedError('Authentication required.', 'TOKEN_MISSING'));
      return;
    }
    if (!req.auth.activeTenantId || !req.auth.role) {
      next(
        createForbiddenError(
          'Complete farm onboarding or select an active organization first.',
          'TENANT_CONTEXT_REQUIRED'
        )
      );
      return;
    }
    next();
  };

  const recordDenied = (req: Request, required: string): void => {
    const meta = extractClientMetadata(req);
    repo.appendAuditEvent({
      id: generateEntityId('aud'),
      tenantId: req.auth?.activeTenantId ?? null,
      actorUserId: req.auth?.userId ?? null,
      actorRole: req.auth?.role ?? null,
      action: 'ACCESS_DENIED',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
      result: 'denied',
      metadata: { path: req.originalUrl, method: req.method, required },
      now: new Date().toISOString(),
    });
  };

  const requirePermission = (permission: PermissionKey): RequestHandler => {
    return (req: Request, _res: Response, next: NextFunction) => {
      if (!req.auth) {
        next(createUnauthorizedError('Authentication required.', 'TOKEN_MISSING'));
        return;
      }
      if (!req.auth.permissions.includes(permission)) {
        recordDenied(req, `permission:${permission}`);
        next(
          createForbiddenError(
            'You do not have permission to perform this action.',
            'FORBIDDEN'
          )
        );
        return;
      }
      next();
    };
  };

  const requireRole = (...roles: UserRole[]): RequestHandler => {
    const allowed = new Set<UserRole>(roles);
    return (req: Request, _res: Response, next: NextFunction) => {
      if (!req.auth) {
        next(createUnauthorizedError('Authentication required.', 'TOKEN_MISSING'));
        return;
      }
      if (!req.auth.role || !allowed.has(req.auth.role)) {
        recordDenied(req, `role:${roles.join('|')}`);
        next(
          createForbiddenError(
            'Your role is not authorized to perform this action.',
            'FORBIDDEN'
          )
        );
        return;
      }
      next();
    };
  };

  const requirePlatformSuperAdmin: RequestHandler = (
    req: Request,
    _res: Response,
    next: NextFunction
  ) => {
    if (!req.auth) {
      next(createUnauthorizedError('Authentication required.', 'TOKEN_MISSING'));
      return;
    }
    if (!req.auth.platformSuperAdmin) {
      recordDenied(req, 'platform_super_admin');
      next(
        createForbiddenError(
          'Platform super administrator access is required.',
          'FORBIDDEN'
        )
      );
      return;
    }
    next();
  };

  return {
    authenticate,
    requireTenantContext,
    requirePermission,
    requireRole,
    requirePlatformSuperAdmin,
  };
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createAuthRateLimiter(options: {
  windowMs: number;
  maxAttempts: number;
  keyPrefix: string;
}): RequestHandler {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    // Periodically prune expired buckets to keep memory bounded.
    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const bodyObj = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const identifier =
      typeof bodyObj.identifier === 'string'
        ? bodyObj.identifier.trim().toLowerCase()
        : typeof bodyObj.email === 'string'
          ? bodyObj.email.trim().toLowerCase()
          : typeof bodyObj.phone === 'string'
            ? bodyObj.phone.trim()
            : '';

    const key = `${options.keyPrefix}:${ip}:${identifier}`;
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    if (bucket.count > options.maxAttempts) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      next(
        createTooManyRequestsError(
          `Too many attempts. Please wait ${retryAfterSec} seconds before trying again.`,
          { retryAfterSeconds: retryAfterSec }
        )
      );
      return;
    }

    next();
  };
}

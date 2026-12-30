import { Router } from 'express';
import { Logger } from '../../common/logger.js';
import { AppConfig } from '../../config/env.js';
import { DatabaseClient } from '../../database/client.js';
import { AuthController } from './auth.controller.js';
import { createAuthMiddleware, createAuthRateLimiter } from './auth.middleware.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService } from './auth.service.js';

export interface AuthRouterDependencies {
  config: AppConfig;
  dbClient: DatabaseClient;
  logger: Logger;
}

export function createAuthRouter(deps: AuthRouterDependencies) {
  const repo = new AuthRepository(deps.dbClient);
  const service = new AuthService(repo, deps.config, deps.logger);
  const controller = new AuthController(service, deps.config);
  const authMiddleware = createAuthMiddleware(repo, deps.config);

  const loginRateLimiter = createAuthRateLimiter({
    windowMs: deps.config.authRateLimitWindowMs,
    maxAttempts: deps.config.authRateLimitMaxAttempts,
    keyPrefix: 'login',
  });
  const registerRateLimiter = createAuthRateLimiter({
    windowMs: deps.config.authRateLimitWindowMs,
    maxAttempts: deps.config.authRateLimitMaxAttempts,
    keyPrefix: 'register',
  });
  const passwordRateLimiter = createAuthRateLimiter({
    windowMs: deps.config.authRateLimitWindowMs,
    maxAttempts: deps.config.authRateLimitMaxAttempts,
    keyPrefix: 'password',
  });

  const router = Router();

  router.post('/register', registerRateLimiter, controller.register);
  router.post('/login', loginRateLimiter, controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);

  router.get('/me', authMiddleware.authenticate, controller.me);
  router.patch('/me/locale', authMiddleware.authenticate, controller.updateLocale);
  router.post(
    '/change-password',
    authMiddleware.authenticate,
    passwordRateLimiter,
    controller.changePassword
  );

  router.get('/sessions', authMiddleware.authenticate, controller.listSessions);
  router.delete('/sessions/:sessionId', authMiddleware.authenticate, controller.revokeSession);

  router.post('/onboarding', authMiddleware.authenticate, controller.completeOnboarding);
  router.post('/switch-tenant', authMiddleware.authenticate, controller.switchTenant);

  router.get(
    '/audit',
    authMiddleware.authenticate,
    authMiddleware.requireTenantContext,
    authMiddleware.requirePermission('notifications_audit'),
    controller.listAuditEvents
  );

  return { router, authMiddleware, repo, service };
}

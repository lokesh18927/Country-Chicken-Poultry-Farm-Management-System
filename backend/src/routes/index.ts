import { Router } from 'express';
import { Logger } from '../common/logger.js';
import { AppConfig } from '../config/env.js';
import { DatabaseClient } from '../database/client.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { createBatchesRouter } from '../modules/batches/batches.routes.js';
import { createOperationsRouter } from '../modules/operations/operations.routes.js';
import { createOrganizationRouter } from '../modules/organization/organization.routes.js';
import { createHealthRouter } from './health.routes.js';

export interface RouteDependencies {
  config: AppConfig;
  dbClient: DatabaseClient;
  logger: Logger;
}

/**
 * Registers versioned API routes under `config.apiPrefix` (default: `/api/v1`).
 * All four DeshiFlock modules share Module 1's auth & RBAC middleware.
 */
export function createApiRouter(deps: RouteDependencies): Router {
  const router = Router();

  router.use(createHealthRouter(deps.config, deps.dbClient));

  // Module 1: Identity, Auth, Sessions, Tenant Onboarding & RBAC
  const authModule = createAuthRouter({
    config: deps.config,
    dbClient: deps.dbClient,
    logger: deps.logger,
  });
  router.use('/auth', authModule.router);

  // Module 2: Farm Profiles, Members/Roles, Org Audit & Super Admin Control Plane
  const organizationRouter = createOrganizationRouter({
    config: deps.config,
    dbClient: deps.dbClient,
    logger: deps.logger,
    authRepository: authModule.repo,
    authMiddleware: authModule.authMiddleware,
  });
  router.use(organizationRouter);

  // Module 3: Flock Batches & Append-Only Bird Stock Ledger
  const batchesModule = createBatchesRouter({
    dbClient: deps.dbClient,
    logger: deps.logger,
    authMiddleware: authModule.authMiddleware,
  });
  router.use('/batches', batchesModule.router);

  // Module 4: Health, Reminders, Inventory, Hydroponics, Eggs, Contacts, Sales, Finance, Reports & Notifications
  const operationsRouter = createOperationsRouter({
    dbClient: deps.dbClient,
    logger: deps.logger,
    authMiddleware: authModule.authMiddleware,
  });
  router.use(operationsRouter);

  return router;
}

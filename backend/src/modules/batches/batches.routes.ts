import { Router } from 'express';
import { Logger } from '../../common/logger.js';
import { DatabaseClient } from '../../database/client.js';
import { AuthMiddlewareBundle } from '../auth/auth.middleware.js';
import { BatchesController } from './batches.controller.js';
import { BatchesRepository } from './batches.repository.js';
import { BatchesService } from './batches.service.js';

export interface BatchesRouterDependencies {
    dbClient: DatabaseClient;
    logger: Logger;
    authMiddleware: AuthMiddlewareBundle;
}

export function createBatchesRouter(deps: BatchesRouterDependencies) {
    const repo = new BatchesRepository(deps.dbClient);
    const service = new BatchesService(repo, deps.logger);
    const controller = new BatchesController(service);
    const { authenticate, requireTenantContext, requirePermission, requireRole } = deps.authMiddleware;

    const router = Router();

    // All Module 3 endpoints require authenticated session + active tenant + `batches` permission.
    router.use(authenticate, requireTenantContext, requirePermission('batches'));

    router.get('/', controller.list);
    router.get('/:batchId', controller.getById);
    router.get('/:batchId/ledger', controller.ledger);

    // Batch creation, transfer, reconciliation, status lifecycle, and audit are owner/manager actions.
    router.post('/', requireRole('tenant_owner', 'farm_manager'), controller.create);
    router.post('/:batchId/transfer', requireRole('tenant_owner', 'farm_manager'), controller.transfer);
    router.post('/:batchId/reconcile', requireRole('tenant_owner', 'farm_manager'), controller.reconcile);
    router.post('/:batchId/sex-split', requireRole('tenant_owner', 'farm_manager'), controller.setSexSplit);
    router.patch('/:batchId/status', requireRole('tenant_owner', 'farm_manager'), controller.updateStatus);
    router.get('/:batchId/audit', requireRole('tenant_owner', 'farm_manager'), controller.audit);

    // Operational flock events allowed for owner, manager, and assigned farm employees.
    router.post(
        '/:batchId/mortality',
        requireRole('tenant_owner', 'farm_manager', 'employee'),
        controller.recordMortality
    );
    router.post(
        '/:batchId/additions',
        requireRole('tenant_owner', 'farm_manager', 'employee'),
        controller.recordAddition
    );

    return { router, repo, service };
}


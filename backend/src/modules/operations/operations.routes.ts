import { Router } from 'express';
import { Logger } from '../../common/logger.js';
import { DatabaseClient } from '../../database/client.js';
import { AuthMiddlewareBundle } from '../auth/auth.middleware.js';
import { OperationsController } from './operations.controller.js';
import { OperationsService } from './operations.service.js';

export interface OperationsRouterDependencies {
  dbClient: DatabaseClient;
  logger: Logger;
  authMiddleware: AuthMiddlewareBundle;
}

export function createOperationsRouter(deps: OperationsRouterDependencies): Router {
  const service = new OperationsService(deps.dbClient, deps.logger);
  const controller = new OperationsController(service);
  const { authenticate, requireTenantContext, requirePermission, requireRole } = deps.authMiddleware;

  const router = Router();
  const baseAuth = [authenticate, requireTenantContext] as const;

  // Health & reminders
  router.get('/health-records', ...baseAuth, requirePermission('health'), controller.listHealth);
  router.post('/health-records', ...baseAuth, requirePermission('health'), controller.createHealthEvent);
  router.post('/reminders', ...baseAuth, requirePermission('health'), controller.createReminder);
  router.patch('/reminders/:reminderId/complete', ...baseAuth, requirePermission('health'), controller.completeReminder);
  router.patch('/reminders/:reminderId/reschedule', ...baseAuth, requirePermission('health'), controller.rescheduleReminder);

  // Inventory & Hydroponics
  router.get('/inventory', ...baseAuth, requirePermission('inventory'), controller.listInventory);
  router.post(
    '/inventory/items',
    ...baseAuth,
    requirePermission('inventory'),
    requireRole('tenant_owner', 'farm_manager', 'store_operator'),
    controller.createInventoryItem
  );
  router.post(
    '/inventory/items/:itemId/purchase',
    ...baseAuth,
    requirePermission('inventory'),
    requireRole('tenant_owner', 'farm_manager', 'store_operator'),
    controller.purchaseInventory
  );
  router.post('/inventory/items/:itemId/issue', ...baseAuth, requirePermission('inventory'), controller.issueInventory);
  router.post(
    '/inventory/items/:itemId/adjust',
    ...baseAuth,
    requirePermission('inventory'),
    requireRole('tenant_owner', 'farm_manager', 'store_operator'),
    controller.adjustInventory
  );
  router.post(
    '/hydroponics',
    ...baseAuth,
    requirePermission('inventory'),
    requireRole('tenant_owner', 'farm_manager', 'store_operator'),
    controller.startHydro
  );
  router.patch(
    '/hydroponics/:hydroId/complete',
    ...baseAuth,
    requirePermission('inventory'),
    requireRole('tenant_owner', 'farm_manager', 'store_operator'),
    controller.completeHydro
  );
  router.post('/hydroponics/:hydroId/issue', ...baseAuth, requirePermission('inventory'), controller.issueHydro);

  // Eggs
  router.get('/eggs', ...baseAuth, requirePermission('eggs'), controller.listEggs);
  router.post('/eggs/collections', ...baseAuth, requirePermission('eggs'), controller.collectEggs);
  router.post('/eggs/adjustments', ...baseAuth, requirePermission('eggs'), controller.adjustEggs);

  // Contacts
  router.get('/contacts', ...baseAuth, requirePermission('contacts'), controller.listContacts);
  router.post('/contacts', ...baseAuth, requirePermission('contacts'), controller.createContact);

  // Sales
  router.get('/sales', ...baseAuth, requirePermission('sales'), controller.listSales);
  router.post('/sales', ...baseAuth, requirePermission('sales'), controller.createSale);
  router.patch('/sales/:saleId/payment', ...baseAuth, requirePermission('sales'), controller.updateSalePayment);
  router.post(
    '/sales/:saleId/cancel',
    ...baseAuth,
    requirePermission('sales'),
    requireRole('tenant_owner', 'accounts_operator'),
    controller.cancelSale
  );

  // Manure Sales
  router.get('/manure-sales', ...baseAuth, requirePermission('sales'), controller.listManureSales);
  router.post('/manure-sales', ...baseAuth, requirePermission('sales'), controller.createManureSale);
  router.patch(
    '/manure-sales/:saleId/payment',
    ...baseAuth,
    requirePermission('sales'),
    controller.updateManureSalePayment
  );
  router.delete(
    '/manure-sales/:saleId',
    ...baseAuth,
    requirePermission('sales'),
    requireRole('tenant_owner', 'accounts_operator'),
    controller.deleteManureSale
  );

  // Finance
  router.get('/finance', ...baseAuth, requirePermission('finance'), controller.listFinance);
  router.post('/finance/entries', ...baseAuth, requirePermission('finance'), controller.createFinanceEntry);
  router.post(
    '/finance/entries/:entryId/reverse',
    ...baseAuth,
    requirePermission('finance'),
    requireRole('tenant_owner', 'accounts_operator'),
    controller.reverseFinanceEntry
  );

  // Notifications
  router.get(
    '/notifications',
    ...baseAuth,
    requirePermission('notifications_audit'),
    controller.listNotifications
  );
  router.patch(
    '/notifications/:id/read',
    ...baseAuth,
    requirePermission('notifications_audit'),
    controller.readNotification
  );
  router.patch(
    '/notifications/:id/dismiss',
    ...baseAuth,
    requirePermission('notifications_audit'),
    controller.dismissNotification
  );

  // Reports & Dashboard
  router.get('/reports/summary', ...baseAuth, requirePermission('reports'), controller.getReport);
  router.get('/dashboard', ...baseAuth, requirePermission('dashboard'), controller.getDashboard);

  return router;
}

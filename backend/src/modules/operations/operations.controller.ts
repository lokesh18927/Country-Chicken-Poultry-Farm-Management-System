import { NextFunction, Request, Response } from 'express';
import { createValidationError } from '../../common/errors.js';
import { sendSuccess } from '../../common/response.js';
import {
  parseCancelSaleInput,
  parseCompleteHydroInput,
  parseContactInput,
  parseCreateInventoryItemInput,
  parseCreateManureSaleInput,
  parseCreateSaleInput,
  parseEggAdjustmentInput,
  parseEggCollectionInput,
  parseFinancialEntryInput,
  parseHealthEventInput,
  parseInventoryAdjustInput,
  parseInventoryIssueInput,
  parseInventoryPurchaseInput,
  parseIssueHydroInput,
  parseReminderInput,
  parseRescheduleInput,
  parseReverseFinancialInput,
  parseStartHydroInput,
  parseUpdateManurePaymentInput,
  parseUpdateSalePaymentInput,
} from './operations.schemas.js';
import { OperationsService } from './operations.service.js';

function requireFarmIdQuery(req: Request): string {
  const farmId = typeof req.query.farmId === 'string' ? req.query.farmId.trim() : '';
  if (!farmId) {
    throw createValidationError('Query parameter farmId is required.', {
      farmId: 'Provide a valid farmId query parameter.',
    });
  }
  return farmId;
}

export class OperationsController {
  constructor(private readonly service: OperationsService) {}

  // Health & reminders
  listHealth = (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(req, res, this.service.listHealthAndReminders(req.auth!, requireFarmIdQuery(req)));
    } catch (e) {
      next(e);
    }
  };

  createHealthEvent = (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = parseHealthEventInput(req.body);
      sendSuccess(req, res, this.service.recordHealthEvent(req.auth!, input), 201);
    } catch (e) {
      next(e);
    }
  };

  createReminder = (req: Request, res: Response, next: NextFunction) => {
    try {
      const reminder = this.service.createReminder(req.auth!, parseReminderInput(req.body));
      sendSuccess(req, res, { reminder }, 201);
    } catch (e) {
      next(e);
    }
  };

  completeReminder = (req: Request, res: Response, next: NextFunction) => {
    try {
      const reminder = this.service.completeReminder(req.auth!, String(req.params.reminderId ?? ''));
      sendSuccess(req, res, { reminder });
    } catch (e) {
      next(e);
    }
  };

  rescheduleReminder = (req: Request, res: Response, next: NextFunction) => {
    try {
      const reminder = this.service.rescheduleReminder(
        req.auth!,
        String(req.params.reminderId ?? ''),
        parseRescheduleInput(req.body)
      );
      sendSuccess(req, res, { reminder });
    } catch (e) {
      next(e);
    }
  };

  // Inventory & Hydroponics
  listInventory = (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(req, res, this.service.listInventory(req.auth!, requireFarmIdQuery(req)));
    } catch (e) {
      next(e);
    }
  };

  createInventoryItem = (req: Request, res: Response, next: NextFunction) => {
    try {
      const item = this.service.createInventoryItem(
        req.auth!,
        parseCreateInventoryItemInput(req.body)
      );
      sendSuccess(req, res, { item }, 201);
    } catch (e) {
      next(e);
    }
  };

  purchaseInventory = (req: Request, res: Response, next: NextFunction) => {
    try {
      const item = this.service.recordInventoryPurchase(
        req.auth!,
        String(req.params.itemId ?? ''),
        parseInventoryPurchaseInput(req.body)
      );
      sendSuccess(req, res, { item }, 201);
    } catch (e) {
      next(e);
    }
  };

  issueInventory = (req: Request, res: Response, next: NextFunction) => {
    try {
      const item = this.service.issueInventoryStock(
        req.auth!,
        String(req.params.itemId ?? ''),
        parseInventoryIssueInput(req.body)
      );
      sendSuccess(req, res, { item }, 201);
    } catch (e) {
      next(e);
    }
  };

  adjustInventory = (req: Request, res: Response, next: NextFunction) => {
    try {
      const item = this.service.adjustInventoryStock(
        req.auth!,
        String(req.params.itemId ?? ''),
        parseInventoryAdjustInput(req.body)
      );
      sendSuccess(req, res, { item }, 201);
    } catch (e) {
      next(e);
    }
  };

  startHydro = (req: Request, res: Response, next: NextFunction) => {
    try {
      const batch = this.service.startHydroponicBatch(req.auth!, parseStartHydroInput(req.body));
      sendSuccess(req, res, { batch }, 201);
    } catch (e) {
      next(e);
    }
  };

  completeHydro = (req: Request, res: Response, next: NextFunction) => {
    try {
      const batch = this.service.completeHydroponicBatch(
        req.auth!,
        String(req.params.hydroId ?? ''),
        parseCompleteHydroInput(req.body)
      );
      sendSuccess(req, res, { batch });
    } catch (e) {
      next(e);
    }
  };

  issueHydro = (req: Request, res: Response, next: NextFunction) => {
    try {
      const batch = this.service.issueHydroponicFodder(
        req.auth!,
        String(req.params.hydroId ?? ''),
        parseIssueHydroInput(req.body)
      );
      sendSuccess(req, res, { batch });
    } catch (e) {
      next(e);
    }
  };

  // Eggs
  listEggs = (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(req, res, this.service.listEggs(req.auth!, requireFarmIdQuery(req)));
    } catch (e) {
      next(e);
    }
  };

  collectEggs = (req: Request, res: Response, next: NextFunction) => {
    try {
      const collection = this.service.recordEggCollection(
        req.auth!,
        parseEggCollectionInput(req.body)
      );
      sendSuccess(req, res, { collection }, 201);
    } catch (e) {
      next(e);
    }
  };

  adjustEggs = (req: Request, res: Response, next: NextFunction) => {
    try {
      const adjustment = this.service.recordEggAdjustment(
        req.auth!,
        parseEggAdjustmentInput(req.body)
      );
      sendSuccess(req, res, { adjustment }, 201);
    } catch (e) {
      next(e);
    }
  };

  // Contacts
  listContacts = (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawKind = typeof req.query.kind === 'string' ? req.query.kind.toLowerCase() : '';
      const kind = rawKind === 'customer' || rawKind === 'supplier' ? rawKind : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const contacts = this.service.listContacts(req.auth!, requireFarmIdQuery(req), { kind, search });
      sendSuccess(req, res, { contacts });
    } catch (e) {
      next(e);
    }
  };

  createContact = (req: Request, res: Response, next: NextFunction) => {
    try {
      const contact = this.service.createContact(req.auth!, parseContactInput(req.body));
      sendSuccess(req, res, { contact }, 201);
    } catch (e) {
      next(e);
    }
  };

  // Sales
  listSales = (req: Request, res: Response, next: NextFunction) => {
    try {
      const sales = this.service.listSales(req.auth!, requireFarmIdQuery(req));
      sendSuccess(req, res, { sales });
    } catch (e) {
      next(e);
    }
  };

  createSale = (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = this.service.createSale(req.auth!, parseCreateSaleInput(req.body));
      sendSuccess(req, res, result, result.duplicate ? 200 : 201);
    } catch (e) {
      next(e);
    }
  };

  updateSalePayment = (req: Request, res: Response, next: NextFunction) => {
    try {
      const invoice = this.service.updateSalePayment(
        req.auth!,
        String(req.params.saleId ?? ''),
        parseUpdateSalePaymentInput(req.body)
      );
      sendSuccess(req, res, { invoice });
    } catch (e) {
      next(e);
    }
  };

  cancelSale = (req: Request, res: Response, next: NextFunction) => {
    try {
      const { reason } = parseCancelSaleInput(req.body);
      const invoice = this.service.cancelSale(req.auth!, String(req.params.saleId ?? ''), reason);
      sendSuccess(req, res, { invoice });
    } catch (e) {
      next(e);
    }
  };

  // Finance
  listFinance = (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(req, res, this.service.listFinance(req.auth!, requireFarmIdQuery(req)));
    } catch (e) {
      next(e);
    }
  };

  createFinanceEntry = (req: Request, res: Response, next: NextFunction) => {
    try {
      const entry = this.service.recordFinancialEntry(
        req.auth!,
        parseFinancialEntryInput(req.body)
      );
      sendSuccess(req, res, { entry }, 201);
    } catch (e) {
      next(e);
    }
  };

  reverseFinanceEntry = (req: Request, res: Response, next: NextFunction) => {
    try {
      const { reason } = parseReverseFinancialInput(req.body);
      const entry = this.service.reverseFinancialEntry(
        req.auth!,
        String(req.params.entryId ?? ''),
        reason
      );
      sendSuccess(req, res, { entry }, 201);
    } catch (e) {
      next(e);
    }
  };

  // Manure Sales
  listManureSales = (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(req, res, this.service.listManureSales(req.auth!, requireFarmIdQuery(req)));
    } catch (e) {
      next(e);
    }
  };

  createManureSale = (req: Request, res: Response, next: NextFunction) => {
    try {
      const sale = this.service.createManureSale(req.auth!, parseCreateManureSaleInput(req.body));
      sendSuccess(req, res, { sale }, 201);
    } catch (e) {
      next(e);
    }
  };

  updateManureSalePayment = (req: Request, res: Response, next: NextFunction) => {
    try {
      const { paymentStatus } = parseUpdateManurePaymentInput(req.body);
      const sale = this.service.updateManureSalePayment(
        req.auth!,
        String(req.params.saleId ?? ''),
        paymentStatus
      );
      sendSuccess(req, res, { sale });
    } catch (e) {
      next(e);
    }
  };

  deleteManureSale = (req: Request, res: Response, next: NextFunction) => {
    try {
      this.service.deleteManureSale(req.auth!, String(req.params.saleId ?? ''));
      sendSuccess(req, res, { deleted: true });
    } catch (e) {
      next(e);
    }
  };

  // Notifications
  listNotifications = (req: Request, res: Response, next: NextFunction) => {
    try {
      const notifications = this.service.listNotifications(req.auth!, requireFarmIdQuery(req));
      sendSuccess(req, res, { notifications });
    } catch (e) {
      next(e);
    }
  };

  readNotification = (req: Request, res: Response, next: NextFunction) => {
    try {
      this.service.markNotificationRead(req.auth!, String(req.params.id ?? ''));
      sendSuccess(req, res, { read: true });
    } catch (e) {
      next(e);
    }
  };

  dismissNotification = (req: Request, res: Response, next: NextFunction) => {
    try {
      this.service.dismissNotification(req.auth!, String(req.params.id ?? ''));
      sendSuccess(req, res, { dismissed: true });
    } catch (e) {
      next(e);
    }
  };

  // Reports & Dashboard
  getReport = (req: Request, res: Response, next: NextFunction) => {
    try {
      const farmId = requireFarmIdQuery(req);
      const today = new Date().toISOString().slice(0, 10);
      const fromDate =
        typeof req.query.fromDate === 'string' && req.query.fromDate.trim()
          ? req.query.fromDate.trim()
          : `${today.slice(0, 7)}-01`;
      const toDate =
        typeof req.query.toDate === 'string' && req.query.toDate.trim()
          ? req.query.toDate.trim()
          : today;
      sendSuccess(req, res, this.service.getReportSummary(req.auth!, farmId, fromDate, toDate));
    } catch (e) {
      next(e);
    }
  };

  getDashboard = (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(req, res, this.service.getDashboard(req.auth!, requireFarmIdQuery(req)));
    } catch (e) {
      next(e);
    }
  };
}

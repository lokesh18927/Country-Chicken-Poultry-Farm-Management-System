import {
  createConflictError,
  createForbiddenError,
  createNotFoundError,
} from '../../common/errors.js';
import { Logger } from '../../common/logger.js';
import { DatabaseClient } from '../../database/client.js';
import { generateEntityId } from '../auth/auth.crypto.js';
import { RequestAuthContext } from '../auth/auth.types.js';
import {
  ContactDto,
  DashboardDto,
  EggAdjustmentDto,
  EggCollectionDto,
  EggGrade,
  EggStockByGradeDto,
  FinancialEntryDto,
  HealthEventDto,
  HydroponicBatchDto,
  InventoryCategory,
  InventoryItemDto,
  InventoryTransactionDto,
  ManureSaleDto,
  ManureSalesSummaryDto,
  NotificationDto,
  PaymentMode,
  PaymentStatus,
  ReminderDto,
  ReportSummaryDto,
  SaleInvoiceDto,
} from './operations.types.js';

const EGG_GRADES: EggGrade[] = ['standard', 'large', 'pullet', 'hatching'];
const INV_CATEGORIES: InventoryCategory[] = ['feed', 'hydroponic', 'vegetables', 'medicine'];

function todayInTz(timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function isUniqueError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.message.includes('UNIQUE constraint failed') ||
      err.message.includes('SQLITE_CONSTRAINT_UNIQUE'))
  );
}

export class OperationsService {
  constructor(
    private readonly dbClient: DatabaseClient,
    private readonly logger: Logger
  ) {}

  private withTx<T>(fn: () => T): T {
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

  private getActorName(userId: string): string {
    const row = this.dbClient
      .getConnection()
      .prepare('SELECT name FROM users WHERE id = ?')
      .get(userId) as { name: string } | undefined;
    return row?.name ?? 'Unknown User';
  }

  private assertFarm(auth: RequestAuthContext, farmId: string): {
    id: string;
    name: string;
    timezone: string;
    allow_negative_stock: number;
  } {
    const tenantId = auth.activeTenantId!;
    const unrestricted =
      auth.role === 'tenant_owner' || auth.role === 'super_admin' || auth.assignedFarmIds.length === 0;
    if (!unrestricted && !auth.assignedFarmIds.includes(farmId)) {
      throw createForbiddenError('You do not have access to this farm.', 'FARM_ACCESS_DENIED');
    }
    const farm = this.dbClient
      .getConnection()
      .prepare('SELECT id, name, timezone, allow_negative_stock FROM farms WHERE tenant_id = ? AND id = ?')
      .get(tenantId, farmId) as
      | { id: string; name: string; timezone: string; allow_negative_stock: number }
      | undefined;
    if (!farm) {
      throw createNotFoundError('Farm not found.');
    }
    return farm;
  }

  private getBatchInFarm(tenantId: string, farmId: string, batchId: string) {
    const row = this.dbClient
      .getConnection()
      .prepare(
        'SELECT id, batch_code, status FROM batches WHERE tenant_id = ? AND farm_id = ? AND id = ?'
      )
      .get(tenantId, farmId, batchId) as
      | { id: string; batch_code: string; status: 'active' | 'closed' }
      | undefined;
    if (!row) {
      throw createNotFoundError('Batch not found in selected farm.');
    }
    return row;
  }

  private getBatchBirdCount(tenantId: string, batchId: string): number {
    const row = this.dbClient
      .getConnection()
      .prepare(
        'SELECT COALESCE(SUM(signed_delta), 0) AS total FROM bird_stock_transactions WHERE tenant_id = ? AND batch_id = ?'
      )
      .get(tenantId, batchId) as { total: number };
    return Number(row.total ?? 0);
  }

  private getItemBalance(tenantId: string, itemId: string): number {
    const row = this.dbClient
      .getConnection()
      .prepare(
        'SELECT COALESCE(SUM(signed_delta), 0) AS total FROM inventory_transactions WHERE tenant_id = ? AND item_id = ?'
      )
      .get(tenantId, itemId) as { total: number };
    return round2(Number(row.total ?? 0));
  }

  private syncOverdueReminderNotifications(tenantId: string, farmId: string, today: string, now: string): void {
    const db = this.dbClient.getConnection();
    const overdue = db
      .prepare(
        `SELECT id, title, due_date FROM farm_reminders
         WHERE tenant_id = ? AND farm_id = ? AND status != 'completed' AND due_date < ?`
      )
      .all(tenantId, farmId, today) as Array<{ id: string; title: string; due_date: string }>;

    const activeOverdueKeys = new Set<string>();
    for (const rem of overdue) {
      const sourceKey = `rem_${rem.id}`;
      activeOverdueKeys.add(sourceKey);
      const existing = db
        .prepare(
          'SELECT id FROM notifications WHERE tenant_id = ? AND farm_id = ? AND source_key = ? AND dismissed = 0'
        )
        .get(tenantId, farmId, sourceKey);
      if (!existing) {
        db.prepare(
          `INSERT INTO notifications (id, tenant_id, farm_id, severity, category, title, message, is_read, dismissed, source_key, created_at)
           VALUES (?, ?, ?, 'warning', 'vaccination_due', ?, ?, 0, 0, ?, ?)`
        ).run(
          generateEntityId('not'),
          tenantId,
          farmId,
          `Overdue Reminder: ${rem.title}`,
          `Scheduled for ${rem.due_date} and still pending.`,
          sourceKey,
          now
        );
      }
    }

    const existingRemNotifs = db
      .prepare(
        `SELECT id, source_key FROM notifications
         WHERE tenant_id = ? AND farm_id = ? AND category = 'vaccination_due' AND source_key LIKE 'rem_%' AND dismissed = 0`
      )
      .all(tenantId, farmId) as Array<{ id: string; source_key: string }>;
    for (const notif of existingRemNotifs) {
      if (!activeOverdueKeys.has(notif.source_key)) {
        db.prepare('UPDATE notifications SET dismissed = 1, is_read = 1 WHERE id = ?').run(notif.id);
      }
    }
  }

  private syncExpiredMedicineNotifications(tenantId: string, farmId: string, today: string, now: string): void {
    const db = this.dbClient.getConnection();
    const expired = db
      .prepare(
        `SELECT id, name, expiry_date FROM inventory_items
         WHERE tenant_id = ? AND farm_id = ? AND category = 'medicine' AND expiry_date IS NOT NULL AND expiry_date < ?`
      )
      .all(tenantId, farmId, today) as Array<{ id: string; name: string; expiry_date: string }>;

    const activeExpiredKeys = new Set<string>();
    for (const item of expired) {
      const sourceKey = `exp_${item.id}`;
      activeExpiredKeys.add(sourceKey);
      const existing = db
        .prepare(
          'SELECT id FROM notifications WHERE tenant_id = ? AND farm_id = ? AND source_key = ? AND dismissed = 0'
        )
        .get(tenantId, farmId, sourceKey);
      if (!existing) {
        db.prepare(
          `INSERT INTO notifications (id, tenant_id, farm_id, severity, category, title, message, is_read, dismissed, source_key, created_at)
           VALUES (?, ?, ?, 'critical', 'expired_medicine', ?, ?, 0, 0, ?, ?)`
        ).run(
          generateEntityId('not'),
          tenantId,
          farmId,
          `Expired Medicine: ${item.name}`,
          `Expired on ${item.expiry_date}. Issuing is blocked without manager/owner override.`,
          sourceKey,
          now
        );
      }
    }

    const existingExpNotifs = db
      .prepare(
        `SELECT id, source_key FROM notifications
         WHERE tenant_id = ? AND farm_id = ? AND category = 'expired_medicine' AND source_key LIKE 'exp_%' AND dismissed = 0`
      )
      .all(tenantId, farmId) as Array<{ id: string; source_key: string }>;
    for (const notif of existingExpNotifs) {
      if (!activeExpiredKeys.has(notif.source_key)) {
        db.prepare('UPDATE notifications SET dismissed = 1, is_read = 1 WHERE id = ?').run(notif.id);
      }
    }
  }

  private syncLowStockNotification(tenantId: string, farmId: string, itemId: string, now: string): void {
    const db = this.dbClient.getConnection();
    const item = db
      .prepare('SELECT id, name, unit, reorder_level FROM inventory_items WHERE tenant_id = ? AND id = ?')
      .get(tenantId, itemId) as
      | { id: string; name: string; unit: string; reorder_level: number }
      | undefined;
    if (!item) return;

    const balance = this.getItemBalance(tenantId, itemId);
    const sourceKey = `low_${item.id}`;
    const existing = db
      .prepare(
        'SELECT id FROM notifications WHERE tenant_id = ? AND farm_id = ? AND source_key = ? AND dismissed = 0'
      )
      .get(tenantId, farmId, sourceKey) as { id: string } | undefined;

    if (balance <= item.reorder_level) {
      if (!existing) {
        db.prepare(
          `INSERT INTO notifications (id, tenant_id, farm_id, severity, category, title, message, is_read, dismissed, source_key, created_at)
           VALUES (?, ?, ?, 'warning', 'low_stock', ?, ?, 0, 0, ?, ?)`
        ).run(
          generateEntityId('not'),
          tenantId,
          farmId,
          `Low Stock: ${item.name}`,
          `Remaining balance is ${balance} ${item.unit} (reorder level: ${item.reorder_level} ${item.unit}).`,
          sourceKey,
          now
        );
      }
    } else if (existing) {
      db.prepare(
        'UPDATE notifications SET dismissed = 1, is_read = 1 WHERE tenant_id = ? AND source_key = ?'
      ).run(tenantId, sourceKey);
    }
  }

  private nextInvoiceNumber(tenantId: string, farmId: string): string {
    const db = this.dbClient.getConnection();
    db.prepare(
      'INSERT OR IGNORE INTO invoice_sequences (tenant_id, farm_id, next_seq) VALUES (?, ?, 1)'
    ).run(tenantId, farmId);
    const row = db
      .prepare('SELECT next_seq FROM invoice_sequences WHERE tenant_id = ? AND farm_id = ?')
      .get(tenantId, farmId) as { next_seq: number };
    const seq = row.next_seq;
    db.prepare(
      'UPDATE invoice_sequences SET next_seq = next_seq + 1 WHERE tenant_id = ? AND farm_id = ?'
    ).run(tenantId, farmId);
    const year = new Date().getFullYear();
    return `DF-${year}-${String(seq).padStart(4, '0')}`;
  }

  computeEggStockByGrade(tenantId: string, farmId: string, upToDate?: string): EggStockByGradeDto {
    const db = this.dbClient.getConnection();
    const dateFilterCol = upToDate ? 'AND collection_date <= ?' : '';
    const dateFilterSale = upToDate ? 'AND sale_date <= ?' : '';
    const dateFilterAdj = upToDate ? 'AND adjustment_date <= ?' : '';
    const tail = upToDate ? [upToDate] : [];

    const out = {} as EggStockByGradeDto;
    for (const grade of EGG_GRADES) {
      const col = db
        .prepare(
          `SELECT COALESCE(SUM(quantity), 0) AS total FROM egg_collections
           WHERE tenant_id = ? AND farm_id = ? AND grade = ? ${dateFilterCol}`
        )
        .get(tenantId, farmId, grade, ...tail) as { total: number };
      const sold = db
        .prepare(
          `SELECT COALESCE(SUM(quantity), 0) AS total FROM sales_invoices
           WHERE tenant_id = ? AND farm_id = ? AND sale_type = 'eggs' AND egg_grade = ? AND invoice_status = 'confirmed' ${dateFilterSale}`
        )
        .get(tenantId, farmId, grade, ...tail) as { total: number };
      const adj = db
        .prepare(
          `SELECT COALESCE(SUM(quantity), 0) AS total FROM egg_adjustments
           WHERE tenant_id = ? AND farm_id = ? AND grade = ? ${dateFilterAdj}`
        )
        .get(tenantId, farmId, grade, ...tail) as { total: number };

      const collected = Number(col.total ?? 0);
      const soldTotal = Number(sold.total ?? 0);
      const adjusted = Number(adj.total ?? 0);
      out[grade] = {
        collected,
        sold: soldTotal,
        adjusted,
        available: Math.max(0, collected - soldTotal - adjusted),
      };
    }
    return out;
  }

  // ======================= HEALTH & REMINDERS =======================

  listHealthAndReminders(auth: RequestAuthContext, farmId: string): {
    events: HealthEventDto[];
    reminders: ReminderDto[];
  } {
    const farm = this.assertFarm(auth, farmId);
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const today = todayInTz(farm.timezone);

    const events = (
      db
        .prepare(
          `SELECT * FROM health_events WHERE tenant_id = ? AND farm_id = ? ORDER BY event_date DESC, created_at DESC`
        )
        .all(tenantId, farmId) as Array<any>
    ).map((r) => ({
      id: r.id,
      farmId: r.farm_id,
      batchId: r.batch_id,
      date: r.event_date,
      category: r.category,
      title: r.title,
      notes: r.notes,
      actorName: r.actor_name,
      createdAt: r.created_at,
    }));

    const reminders = (
      db
        .prepare(
          `SELECT * FROM farm_reminders WHERE tenant_id = ? AND farm_id = ? ORDER BY CASE WHEN status = 'completed' THEN 1 ELSE 0 END, due_date ASC`
        )
        .all(tenantId, farmId) as Array<any>
    ).map((r) => ({
      id: r.id,
      farmId: r.farm_id,
      batchId: r.batch_id,
      title: r.title,
      category: r.category,
      dueDate: r.due_date,
      status: r.status,
      rescheduleReason: r.reschedule_reason,
      completedAt: r.completed_at,
      actorName: r.actor_name,
      isOverdue: r.status !== 'completed' && r.due_date < today,
    }));

    return { events, reminders };
  }

  recordHealthEvent(
    auth: RequestAuthContext,
    input: {
      farmId: string;
      batchId: string;
      date: string;
      category: HealthEventDto['category'];
      title: string;
      notes: string;
      nextReminderDate?: string;
      nextReminderTitle?: string;
    }
  ): { event: HealthEventDto; reminder: ReminderDto | null } {
    const farm = this.assertFarm(auth, input.farmId);
    const tenantId = auth.activeTenantId!;
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();
    const today = todayInTz(farm.timezone);

    return this.withTx(() => {
      this.getBatchInFarm(tenantId, input.farmId, input.batchId);
      const id = generateEntityId('hlth');
      this.dbClient
        .getConnection()
        .prepare(
          `INSERT INTO health_events (id, tenant_id, farm_id, batch_id, event_date, category, title, notes, actor_user_id, actor_name, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          tenantId,
          input.farmId,
          input.batchId,
          input.date,
          input.category,
          input.title,
          input.notes,
          auth.userId,
          actorName,
          now
        );

      let reminder: ReminderDto | null = null;
      if (input.nextReminderDate) {
        const remId = generateEntityId('rem');
        const remTitle = input.nextReminderTitle || `Follow-up: ${input.title}`;
        this.dbClient
          .getConnection()
          .prepare(
            `INSERT INTO farm_reminders (id, tenant_id, farm_id, batch_id, title, category, due_date, status, actor_user_id, actor_name, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'vaccination', ?, 'pending', ?, ?, ?, ?)`
          )
          .run(remId, tenantId, input.farmId, input.batchId, remTitle, input.nextReminderDate, auth.userId, actorName, now, now);
        reminder = {
          id: remId,
          farmId: input.farmId,
          batchId: input.batchId,
          title: remTitle,
          category: 'vaccination',
          dueDate: input.nextReminderDate,
          status: 'pending',
          rescheduleReason: null,
          completedAt: null,
          actorName,
          isOverdue: input.nextReminderDate < today,
        };
      }

      return {
        event: {
          id,
          farmId: input.farmId,
          batchId: input.batchId,
          date: input.date,
          category: input.category,
          title: input.title,
          notes: input.notes,
          actorName,
          createdAt: now,
        },
        reminder,
      };
    });
  }

  createReminder(
    auth: RequestAuthContext,
    input: {
      farmId: string;
      batchId?: string;
      title: string;
      category: ReminderDto['category'];
      dueDate: string;
    }
  ): ReminderDto {
    const farm = this.assertFarm(auth, input.farmId);
    const tenantId = auth.activeTenantId!;
    if (input.batchId) {
      this.getBatchInFarm(tenantId, input.farmId, input.batchId);
    }
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();
    const id = generateEntityId('rem');

    this.dbClient
      .getConnection()
      .prepare(
        `INSERT INTO farm_reminders (id, tenant_id, farm_id, batch_id, title, category, due_date, status, actor_user_id, actor_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
      )
      .run(id, tenantId, input.farmId, input.batchId ?? null, input.title, input.category, input.dueDate, auth.userId, actorName, now, now);

    const today = todayInTz(farm.timezone);
    if (input.dueDate < today) {
      this.syncOverdueReminderNotifications(tenantId, input.farmId, today, now);
    }

    return {
      id,
      farmId: input.farmId,
      batchId: input.batchId ?? null,
      title: input.title,
      category: input.category,
      dueDate: input.dueDate,
      status: 'pending',
      rescheduleReason: null,
      completedAt: null,
      actorName,
      isOverdue: input.dueDate < today,
    };
  }

  completeReminder(auth: RequestAuthContext, reminderId: string): ReminderDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const row = db
      .prepare('SELECT * FROM farm_reminders WHERE tenant_id = ? AND id = ?')
      .get(tenantId, reminderId) as any;
    if (!row) throw createNotFoundError('Reminder not found.');
    this.assertFarm(auth, row.farm_id);

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE farm_reminders SET status = 'completed', completed_at = ?, updated_at = ? WHERE tenant_id = ? AND id = ?`
    ).run(now, now, tenantId, reminderId);
    db.prepare(
      `UPDATE notifications SET dismissed = 1, is_read = 1 WHERE tenant_id = ? AND source_key = ?`
    ).run(tenantId, `rem_${reminderId}`);

    return {
      id: row.id,
      farmId: row.farm_id,
      batchId: row.batch_id,
      title: row.title,
      category: row.category,
      dueDate: row.due_date,
      status: 'completed',
      rescheduleReason: row.reschedule_reason,
      completedAt: now,
      actorName: row.actor_name,
      isOverdue: false,
    };
  }

  rescheduleReminder(
    auth: RequestAuthContext,
    reminderId: string,
    input: { dueDate: string; reason: string }
  ): ReminderDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const row = db
      .prepare('SELECT * FROM farm_reminders WHERE tenant_id = ? AND id = ?')
      .get(tenantId, reminderId) as any;
    if (!row) throw createNotFoundError('Reminder not found.');
    const farm = this.assertFarm(auth, row.farm_id);

    const now = new Date().toISOString();
    const today = todayInTz(farm.timezone);
    db.prepare(
      `UPDATE farm_reminders SET status = 'rescheduled', due_date = ?, reschedule_reason = ?, completed_at = NULL, updated_at = ? WHERE tenant_id = ? AND id = ?`
    ).run(input.dueDate, input.reason, now, tenantId, reminderId);
    this.syncOverdueReminderNotifications(tenantId, row.farm_id, today, now);

    return {
      id: row.id,
      farmId: row.farm_id,
      batchId: row.batch_id,
      title: row.title,
      category: row.category,
      dueDate: input.dueDate,
      status: 'rescheduled',
      rescheduleReason: input.reason,
      completedAt: null,
      actorName: row.actor_name,
      isOverdue: input.dueDate < today,
    };
  }

  // ======================= INVENTORY & HYDROPONICS =======================

  private mapInventoryItem(row: any, balance: number, today: string): InventoryItemDto {
    const isExpired = Boolean(row.expiry_date && row.expiry_date < today);
    return {
      id: row.id,
      farmId: row.farm_id,
      category: row.category,
      name: row.name,
      unit: row.unit,
      reorderLevel: Number(row.reorder_level),
      unitCost: Number(row.unit_cost),
      batchNumber: row.batch_number,
      expiryDate: row.expiry_date,
      balance,
      stockValue: round2(Math.max(0, balance) * Number(row.unit_cost)),
      isLowStock: balance <= Number(row.reorder_level),
      isExpired,
    };
  }

  listInventory(auth: RequestAuthContext, farmId: string): {
    items: InventoryItemDto[];
    transactions: InventoryTransactionDto[];
    hydroponicBatches: HydroponicBatchDto[];
    categoryValues: Record<InventoryCategory, number>;
    totalValue: number;
  } {
    const farm = this.assertFarm(auth, farmId);
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const today = todayInTz(farm.timezone);

    const rawItems = db
      .prepare('SELECT * FROM inventory_items WHERE tenant_id = ? AND farm_id = ? ORDER BY category, name')
      .all(tenantId, farmId) as Array<any>;

    const categoryValues: Record<InventoryCategory, number> = {
      feed: 0,
      hydroponic: 0,
      vegetables: 0,
      medicine: 0,
    };

    const items = rawItems.map((row) => {
      const dto = this.mapInventoryItem(row, this.getItemBalance(tenantId, row.id), today);
      categoryValues[dto.category] = round2(categoryValues[dto.category] + dto.stockValue);
      return dto;
    });

    const transactions = (
      db
        .prepare(
          'SELECT * FROM inventory_transactions WHERE tenant_id = ? AND farm_id = ? ORDER BY tx_date DESC, created_at DESC LIMIT 200'
        )
        .all(tenantId, farmId) as Array<any>
    ).map((r) => ({
      id: r.id,
      farmId: r.farm_id,
      itemId: r.item_id,
      category: r.category,
      type: r.type,
      quantity: Number(r.quantity),
      signedDelta: Number(r.signed_delta),
      unit: r.unit,
      rate: Number(r.rate),
      totalCost: Number(r.total_cost),
      date: r.tx_date,
      batchId: r.batch_id,
      supplierId: r.supplier_id,
      reason: r.reason,
      actorName: r.actor_name,
      createdAt: r.created_at,
    }));

    const hydroponicBatches = (
      db
        .prepare(
          'SELECT * FROM hydroponic_batches WHERE tenant_id = ? AND farm_id = ? ORDER BY start_date DESC, created_at DESC'
        )
        .all(tenantId, farmId) as Array<any>
    ).map((r) => {
      const actual = r.actual_yield_kg !== null ? Number(r.actual_yield_kg) : null;
      const issued = Number(r.issued_kg);
      return {
        id: r.id,
        farmId: r.farm_id,
        batchCode: r.batch_code,
        grainType: r.grain_type,
        rawInputKg: Number(r.raw_input_kg),
        expectedYieldKg: Number(r.expected_yield_kg),
        actualYieldKg: actual,
        issuedKg: issued,
        remainingKg: actual !== null ? round2(Math.max(0, actual - issued)) : 0,
        seedCost: Number(r.seed_cost),
        startDate: r.start_date,
        expectedReadyDate: r.expected_ready_date,
        readyDate: r.ready_date,
        status: r.status,
        linkedItemId: r.linked_item_id,
      };
    });

    const totalValue = round2(
      categoryValues.feed + categoryValues.hydroponic + categoryValues.vegetables + categoryValues.medicine
    );
    return { items, transactions, hydroponicBatches, categoryValues, totalValue };
  }

  createInventoryItem(
    auth: RequestAuthContext,
    input: {
      farmId: string;
      category: InventoryCategory;
      name: string;
      unit: string;
      reorderLevel: number;
      unitCost: number;
      batchNumber?: string;
      expiryDate?: string;
    }
  ): InventoryItemDto {
    const farm = this.assertFarm(auth, input.farmId);
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const existingDup = db
      .prepare(
        `SELECT id FROM inventory_items
         WHERE tenant_id = ? AND farm_id = ? AND category = ? AND LOWER(name) = LOWER(?)`
      )
      .get(tenantId, input.farmId, input.category, input.name);
    if (existingDup) {
      throw createConflictError(
        'An inventory item with this name already exists in this category.',
        'DUPLICATE_ITEM'
      );
    }

    const now = new Date().toISOString();
    const id = generateEntityId('itm');
    try {
      db
        .prepare(
          `INSERT INTO inventory_items (id, tenant_id, farm_id, category, name, unit, reorder_level, unit_cost, batch_number, expiry_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          tenantId,
          input.farmId,
          input.category,
          input.name,
          input.unit,
          input.reorderLevel,
          input.unitCost,
          input.batchNumber ?? null,
          input.expiryDate ?? null,
          now,
          now
        );
    } catch (error) {
      if (isUniqueError(error)) {
        throw createConflictError('An inventory item with this name already exists in this category.', 'DUPLICATE_ITEM');
      }
      throw error;
    }
    const today = todayInTz(farm.timezone);
    if (input.category === 'medicine' && input.expiryDate && input.expiryDate < today) {
      this.syncExpiredMedicineNotifications(tenantId, input.farmId, today, now);
    }
    const row = this.dbClient.getConnection().prepare('SELECT * FROM inventory_items WHERE id = ?').get(id);
    return this.mapInventoryItem(row, 0, today);
  }

  recordInventoryPurchase(
    auth: RequestAuthContext,
    itemId: string,
    input: {
      date: string;
      quantity: number;
      rate: number;
      supplierId?: string;
      paymentMode: PaymentMode;
      recordExpense: boolean;
      batchNumber?: string;
      expiryDate?: string;
    }
  ): InventoryItemDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      const item = db
        .prepare('SELECT * FROM inventory_items WHERE tenant_id = ? AND id = ?')
        .get(tenantId, itemId) as any;
      if (!item) throw createNotFoundError('Inventory item not found.');
      const farm = this.assertFarm(auth, item.farm_id);

      const totalCost = round2(input.quantity * input.rate);
      const txId = generateEntityId('itx');
      db.prepare(
        `INSERT INTO inventory_transactions (id, tenant_id, farm_id, item_id, category, type, quantity, signed_delta, unit, rate, total_cost, tx_date, supplier_id, reason, actor_user_id, actor_name, created_at)
         VALUES (?, ?, ?, ?, ?, 'purchase', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        txId,
        tenantId,
        item.farm_id,
        item.id,
        item.category,
        input.quantity,
        input.quantity,
        item.unit,
        input.rate,
        totalCost,
        input.date,
        input.supplierId ?? null,
        `Purchase of ${input.quantity} ${item.unit}`,
        auth.userId,
        actorName,
        now
      );

      db.prepare(
        `UPDATE inventory_items SET unit_cost = ?, batch_number = COALESCE(?, batch_number), expiry_date = COALESCE(?, expiry_date), updated_at = ? WHERE tenant_id = ? AND id = ?`
      ).run(input.rate, input.batchNumber ?? null, input.expiryDate ?? null, now, tenantId, item.id);

      if (input.recordExpense && totalCost > 0) {
        db.prepare(
          `INSERT INTO financial_entries (id, tenant_id, farm_id, kind, category, entry_date, amount, payment_mode, reference_id, description, is_reversed, actor_user_id, actor_name, created_at)
           VALUES (?, ?, ?, 'expense', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
        ).run(
          generateEntityId('fin'),
          tenantId,
          item.farm_id,
          item.category,
          input.date,
          totalCost,
          input.paymentMode,
          txId,
          `Purchased ${input.quantity} ${item.unit} of ${item.name}`,
          auth.userId,
          actorName,
          now
        );
      }

      const today = todayInTz(farm.timezone);
      this.syncLowStockNotification(tenantId, item.farm_id, item.id, now);
      if (item.category === 'medicine') {
        this.syncExpiredMedicineNotifications(tenantId, item.farm_id, today, now);
      }
      const updated = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(item.id);
      return this.mapInventoryItem(updated, this.getItemBalance(tenantId, item.id), today);
    });
  }

  issueInventoryStock(
    auth: RequestAuthContext,
    itemId: string,
    input: {
      date: string;
      quantity: number;
      batchId?: string;
      reason: string;
      allowExpiredOverride?: boolean;
    }
  ): InventoryItemDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      const item = db
        .prepare('SELECT * FROM inventory_items WHERE tenant_id = ? AND id = ?')
        .get(tenantId, itemId) as any;
      if (!item) throw createNotFoundError('Inventory item not found.');
      const farm = this.assertFarm(auth, item.farm_id);
      const today = todayInTz(farm.timezone);

      if (item.category === 'medicine' && item.expiry_date && item.expiry_date < today) {
        const canOverride =
          input.allowExpiredOverride &&
          (auth.role === 'tenant_owner' || auth.role === 'farm_manager');
        if (!canOverride) {
          throw createConflictError(
            `${item.name} expired on ${item.expiry_date} and cannot be issued without manager/owner override.`,
            'MEDICINE_EXPIRED'
          );
        }
      }

      if (input.batchId) {
        this.getBatchInFarm(tenantId, item.farm_id, input.batchId);
      }

      const balance = this.getItemBalance(tenantId, item.id);
      if (farm.allow_negative_stock !== 1 && input.quantity > balance) {
        throw createConflictError(
          `Insufficient stock for ${item.name}. Available: ${balance} ${item.unit}.`,
          'INSUFFICIENT_STOCK',
          { quantity: `Only ${balance} ${item.unit} available.` }
        );
      }

      const totalCost = round2(input.quantity * Number(item.unit_cost));
      db.prepare(
        `INSERT INTO inventory_transactions (id, tenant_id, farm_id, item_id, category, type, quantity, signed_delta, unit, rate, total_cost, tx_date, batch_id, reason, actor_user_id, actor_name, created_at)
         VALUES (?, ?, ?, ?, ?, 'issue', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        generateEntityId('itx'),
        tenantId,
        item.farm_id,
        item.id,
        item.category,
        input.quantity,
        -input.quantity,
        item.unit,
        Number(item.unit_cost),
        totalCost,
        input.date,
        input.batchId ?? null,
        input.reason,
        auth.userId,
        actorName,
        now
      );

      this.syncLowStockNotification(tenantId, item.farm_id, item.id, now);
      return this.mapInventoryItem(item, this.getItemBalance(tenantId, item.id), today);
    });
  }

  adjustInventoryStock(
    auth: RequestAuthContext,
    itemId: string,
    input: { date: string; signedDelta: number; reason: string }
  ): InventoryItemDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      const item = db
        .prepare('SELECT * FROM inventory_items WHERE tenant_id = ? AND id = ?')
        .get(tenantId, itemId) as any;
      if (!item) throw createNotFoundError('Inventory item not found.');
      const farm = this.assertFarm(auth, item.farm_id);

      const balance = this.getItemBalance(tenantId, item.id);
      if (farm.allow_negative_stock !== 1 && balance + input.signedDelta < 0) {
        throw createConflictError(
          `Adjustment would make stock negative (current: ${balance} ${item.unit}).`,
          'INSUFFICIENT_STOCK'
        );
      }

      db.prepare(
        `INSERT INTO inventory_transactions (id, tenant_id, farm_id, item_id, category, type, quantity, signed_delta, unit, rate, total_cost, tx_date, reason, actor_user_id, actor_name, created_at)
         VALUES (?, ?, ?, ?, ?, 'adjustment', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        generateEntityId('itx'),
        tenantId,
        item.farm_id,
        item.id,
        item.category,
        Math.abs(input.signedDelta),
        input.signedDelta,
        item.unit,
        Number(item.unit_cost),
        round2(Math.abs(input.signedDelta) * Number(item.unit_cost)),
        input.date,
        input.reason,
        auth.userId,
        actorName,
        now
      );

      this.syncLowStockNotification(tenantId, item.farm_id, item.id, now);
      return this.mapInventoryItem(item, this.getItemBalance(tenantId, item.id), todayInTz(farm.timezone));
    });
  }

  startHydroponicBatch(
    auth: RequestAuthContext,
    input: {
      farmId: string;
      batchCode: string;
      grainType: string;
      rawInputKg: number;
      expectedYieldKg: number;
      seedCost: number;
      startDate: string;
      expectedReadyDate: string;
      linkedItemId: string;
    }
  ): HydroponicBatchDto {
    this.assertFarm(auth, input.farmId);
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const item = db
      .prepare('SELECT id FROM inventory_items WHERE tenant_id = ? AND farm_id = ? AND id = ?')
      .get(tenantId, input.farmId, input.linkedItemId);
    if (!item) throw createNotFoundError('Linked hydroponic inventory item not found.');

    const now = new Date().toISOString();
    const id = generateEntityId('hyd');
    try {
      db.prepare(
        `INSERT INTO hydroponic_batches (id, tenant_id, farm_id, batch_code, grain_type, raw_input_kg, expected_yield_kg, issued_kg, seed_cost, start_date, expected_ready_date, status, linked_item_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'growing', ?, ?, ?)`
      ).run(
        id,
        tenantId,
        input.farmId,
        input.batchCode,
        input.grainType,
        input.rawInputKg,
        input.expectedYieldKg,
        input.seedCost,
        input.startDate,
        input.expectedReadyDate,
        input.linkedItemId,
        now,
        now
      );
    } catch (error) {
      if (isUniqueError(error)) {
        throw createConflictError(`Hydroponic batch ${input.batchCode} already exists.`, 'DUPLICATE_BATCH_CODE');
      }
      throw error;
    }

    return {
      id,
      farmId: input.farmId,
      batchCode: input.batchCode,
      grainType: input.grainType,
      rawInputKg: input.rawInputKg,
      expectedYieldKg: input.expectedYieldKg,
      actualYieldKg: null,
      issuedKg: 0,
      remainingKg: 0,
      seedCost: input.seedCost,
      startDate: input.startDate,
      expectedReadyDate: input.expectedReadyDate,
      readyDate: null,
      status: 'growing',
      linkedItemId: input.linkedItemId,
    };
  }

  completeHydroponicBatch(
    auth: RequestAuthContext,
    hydroBatchId: string,
    input: { readyDate: string; actualYieldKg: number }
  ): HydroponicBatchDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      const row = db
        .prepare('SELECT * FROM hydroponic_batches WHERE tenant_id = ? AND id = ?')
        .get(tenantId, hydroBatchId) as any;
      if (!row) throw createNotFoundError('Hydroponic batch not found.');
      this.assertFarm(auth, row.farm_id);
      if (row.status !== 'growing') {
        throw createConflictError('Only growing hydroponic batches can be marked ready.', 'INVALID_STATUS');
      }
      if (input.readyDate < row.start_date) {
        throw createConflictError('Ready date cannot precede batch start date.', 'INVALID_DATE');
      }

      db.prepare(
        `UPDATE hydroponic_batches SET actual_yield_kg = ?, ready_date = ?, status = 'ready', updated_at = ? WHERE tenant_id = ? AND id = ?`
      ).run(input.actualYieldKg, input.readyDate, now, tenantId, hydroBatchId);

      if (input.actualYieldKg > 0) {
        const item = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(row.linked_item_id) as any;
        const unitRate =
          input.actualYieldKg > 0 ? round2(Number(row.seed_cost) / input.actualYieldKg) : 0;
        db.prepare(
          `INSERT INTO inventory_transactions (id, tenant_id, farm_id, item_id, category, type, quantity, signed_delta, unit, rate, total_cost, tx_date, reason, actor_user_id, actor_name, created_at)
           VALUES (?, ?, ?, ?, ?, 'production_output', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          generateEntityId('itx'),
          tenantId,
          row.farm_id,
          item.id,
          item.category,
          input.actualYieldKg,
          input.actualYieldKg,
          item.unit,
          unitRate,
          Number(row.seed_cost),
          input.readyDate,
          `Hydroponic harvest ${row.batch_code} (${row.grain_type})`,
          auth.userId,
          actorName,
          now
        );
        this.syncLowStockNotification(tenantId, row.farm_id, item.id, now);
      }

      return {
        id: row.id,
        farmId: row.farm_id,
        batchCode: row.batch_code,
        grainType: row.grain_type,
        rawInputKg: Number(row.raw_input_kg),
        expectedYieldKg: Number(row.expected_yield_kg),
        actualYieldKg: input.actualYieldKg,
        issuedKg: Number(row.issued_kg),
        remainingKg: round2(Math.max(0, input.actualYieldKg - Number(row.issued_kg))),
        seedCost: Number(row.seed_cost),
        startDate: row.start_date,
        expectedReadyDate: row.expected_ready_date,
        readyDate: input.readyDate,
        status: 'ready',
        linkedItemId: row.linked_item_id,
      };
    });
  }

  issueHydroponicFodder(
    auth: RequestAuthContext,
    hydroBatchId: string,
    input: { date: string; quantityKg: number; batchId?: string; reason: string }
  ): HydroponicBatchDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      const row = db
        .prepare('SELECT * FROM hydroponic_batches WHERE tenant_id = ? AND id = ?')
        .get(tenantId, hydroBatchId) as any;
      if (!row) throw createNotFoundError('Hydroponic batch not found.');
      this.assertFarm(auth, row.farm_id);
      if (row.status !== 'ready') {
        throw createConflictError('Fodder can only be issued from a ready batch.', 'INVALID_STATUS');
      }
      if (input.batchId) this.getBatchInFarm(tenantId, row.farm_id, input.batchId);

      const remaining = round2(Number(row.actual_yield_kg ?? 0) - Number(row.issued_kg));
      if (input.quantityKg > remaining) {
        throw createConflictError(
          `Cannot issue ${input.quantityKg} kg; only ${remaining} kg remaining.`,
          'INSUFFICIENT_STOCK'
        );
      }

      const nextIssued = round2(Number(row.issued_kg) + input.quantityKg);
      const nextRemaining = round2(Math.max(0, Number(row.actual_yield_kg ?? 0) - nextIssued));
      const nextStatus = nextRemaining <= 0 ? 'depleted' : 'ready';

      db.prepare(
        `UPDATE hydroponic_batches SET issued_kg = ?, status = ?, updated_at = ? WHERE tenant_id = ? AND id = ?`
      ).run(nextIssued, nextStatus, now, tenantId, hydroBatchId);

      const item = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(row.linked_item_id) as any;
      db.prepare(
        `INSERT INTO inventory_transactions (id, tenant_id, farm_id, item_id, category, type, quantity, signed_delta, unit, rate, total_cost, tx_date, batch_id, reason, actor_user_id, actor_name, created_at)
         VALUES (?, ?, ?, ?, ?, 'issue', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        generateEntityId('itx'),
        tenantId,
        row.farm_id,
        item.id,
        item.category,
        input.quantityKg,
        -input.quantityKg,
        item.unit,
        Number(item.unit_cost),
        round2(input.quantityKg * Number(item.unit_cost)),
        input.date,
        input.batchId ?? null,
        `Hydroponic issue (${row.batch_code}): ${input.reason}`,
        auth.userId,
        actorName,
        now
      );
      this.syncLowStockNotification(tenantId, row.farm_id, item.id, now);

      return {
        id: row.id,
        farmId: row.farm_id,
        batchCode: row.batch_code,
        grainType: row.grain_type,
        rawInputKg: Number(row.raw_input_kg),
        expectedYieldKg: Number(row.expected_yield_kg),
        actualYieldKg: Number(row.actual_yield_kg ?? 0),
        issuedKg: nextIssued,
        remainingKg: nextRemaining,
        seedCost: Number(row.seed_cost),
        startDate: row.start_date,
        expectedReadyDate: row.expected_ready_date,
        readyDate: row.ready_date,
        status: nextStatus,
        linkedItemId: row.linked_item_id,
      };
    });
  }

  // ======================= EGGS =======================

  listEggs(auth: RequestAuthContext, farmId: string): {
    stockByGrade: EggStockByGradeDto;
    collections: EggCollectionDto[];
    adjustments: EggAdjustmentDto[];
  } {
    this.assertFarm(auth, farmId);
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();

    const collections = (
      db
        .prepare(
          'SELECT * FROM egg_collections WHERE tenant_id = ? AND farm_id = ? ORDER BY collection_date DESC, created_at DESC LIMIT 200'
        )
        .all(tenantId, farmId) as Array<any>
    ).map((r) => ({
      id: r.id,
      farmId: r.farm_id,
      batchId: r.batch_id,
      date: r.collection_date,
      grade: r.grade,
      quantity: Number(r.quantity),
      actorName: r.actor_name,
      createdAt: r.created_at,
    }));

    const adjustments = (
      db
        .prepare(
          'SELECT * FROM egg_adjustments WHERE tenant_id = ? AND farm_id = ? ORDER BY adjustment_date DESC, created_at DESC LIMIT 200'
        )
        .all(tenantId, farmId) as Array<any>
    ).map((r) => ({
      id: r.id,
      farmId: r.farm_id,
      date: r.adjustment_date,
      grade: r.grade,
      quantity: Number(r.quantity),
      reason: r.reason,
      notes: r.notes,
      actorName: r.actor_name,
      createdAt: r.created_at,
    }));

    return {
      stockByGrade: this.computeEggStockByGrade(tenantId, farmId),
      collections,
      adjustments,
    };
  }

  recordEggCollection(
    auth: RequestAuthContext,
    input: { farmId: string; batchId: string; date: string; grade: EggGrade; quantity: number }
  ): EggCollectionDto {
    this.assertFarm(auth, input.farmId);
    const tenantId = auth.activeTenantId!;
    const batch = this.getBatchInFarm(tenantId, input.farmId, input.batchId);
    if (batch.status === 'closed') {
      throw createConflictError('Cannot record egg collection on a closed batch.', 'BATCH_CLOSED');
    }

    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();
    const id = generateEntityId('egg');
    this.dbClient
      .getConnection()
      .prepare(
        `INSERT INTO egg_collections (id, tenant_id, farm_id, batch_id, collection_date, grade, quantity, actor_user_id, actor_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, tenantId, input.farmId, input.batchId, input.date, input.grade, input.quantity, auth.userId, actorName, now);

    return {
      id,
      farmId: input.farmId,
      batchId: input.batchId,
      date: input.date,
      grade: input.grade,
      quantity: input.quantity,
      actorName,
      createdAt: now,
    };
  }

  recordEggAdjustment(
    auth: RequestAuthContext,
    input: {
      farmId: string;
      date: string;
      grade: EggGrade;
      quantity: number;
      reason: EggAdjustmentDto['reason'];
      notes: string;
    }
  ): EggAdjustmentDto {
    this.assertFarm(auth, input.farmId);
    const tenantId = auth.activeTenantId!;
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      const stock = this.computeEggStockByGrade(tenantId, input.farmId);
      const available = stock[input.grade].available;
      if (input.quantity > available) {
        throw createConflictError(
          `Adjustment (${input.quantity}) exceeds available ${input.grade} eggs (${available}).`,
          'INSUFFICIENT_STOCK',
          { quantity: `Only ${available} ${input.grade} eggs available.` }
        );
      }

      const id = generateEntityId('eadj');
      this.dbClient
        .getConnection()
        .prepare(
          `INSERT INTO egg_adjustments (id, tenant_id, farm_id, adjustment_date, grade, quantity, reason, notes, actor_user_id, actor_name, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, tenantId, input.farmId, input.date, input.grade, input.quantity, input.reason, input.notes, auth.userId, actorName, now);

      return {
        id,
        farmId: input.farmId,
        date: input.date,
        grade: input.grade,
        quantity: input.quantity,
        reason: input.reason,
        notes: input.notes,
        actorName,
        createdAt: now,
      };
    });
  }

  // ======================= CONTACTS =======================

  listContacts(
    auth: RequestAuthContext,
    farmId: string,
    filters: { kind?: 'customer' | 'supplier'; search?: string } = {}
  ): ContactDto[] {
    this.assertFarm(auth, farmId);
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const clauses = ['c.tenant_id = ?', 'c.farm_id = ?'];
    const params: any[] = [tenantId, farmId];
    if (filters.kind) {
      clauses.push('c.kind = ?');
      params.push(filters.kind);
    }
    if (filters.search?.trim()) {
      const like = `%${filters.search.trim()}%`;
      clauses.push("(c.name LIKE ? OR c.phone LIKE ? OR COALESCE(c.address, '') LIKE ?)");
      params.push(like, like, like);
    }

    return (
      db
        .prepare(
          `SELECT c.*,
             COALESCE((
               SELECT SUM(s.total_amount) FROM sales_invoices s
               WHERE s.tenant_id = c.tenant_id AND s.customer_id = c.id AND s.invoice_status = 'confirmed'
             ), 0) AS total_sales_amount
           FROM contacts c
           WHERE ${clauses.join(' AND ')}
           ORDER BY c.name ASC`
        )
        .all(...params) as Array<any>
    ).map((r) => ({
      id: r.id,
      farmId: r.farm_id,
      kind: r.kind,
      name: r.name,
      phone: r.phone,
      address: r.address,
      gstOrNote: r.gst_or_note,
      status: r.status,
      totalSalesAmount: round2(Number(r.total_sales_amount ?? 0)),
    }));
  }

  createContact(
    auth: RequestAuthContext,
    input: {
      farmId: string;
      kind: 'customer' | 'supplier';
      name: string;
      phone: string;
      address?: string;
      gstOrNote?: string;
    }
  ): ContactDto {
    this.assertFarm(auth, input.farmId);
    const tenantId = auth.activeTenantId!;
    const now = new Date().toISOString();
    const id = generateEntityId('cnt');
    this.dbClient
      .getConnection()
      .prepare(
        `INSERT INTO contacts (id, tenant_id, farm_id, kind, name, phone, address, gst_or_note, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
      )
      .run(id, tenantId, input.farmId, input.kind, input.name, input.phone, input.address ?? null, input.gstOrNote ?? null, now, now);

    return {
      id,
      farmId: input.farmId,
      kind: input.kind,
      name: input.name,
      phone: input.phone,
      address: input.address ?? null,
      gstOrNote: input.gstOrNote ?? null,
      status: 'active',
      totalSalesAmount: 0,
    };
  }

  // ======================= SALES & INVOICING =======================

  private mapSale(r: any): SaleInvoiceDto {
    return {
      id: r.id,
      farmId: r.farm_id,
      invoiceNumber: r.invoice_number,
      idempotencyKey: r.idempotency_key,
      saleType: r.sale_type,
      date: r.sale_date,
      customerId: r.customer_id,
      customerName: r.customer_name,
      eggGrade: r.egg_grade,
      batchId: r.batch_id,
      batchCode: r.batch_code,
      birdSaleMethod: r.bird_sale_method,
      birdSexCategory: r.bird_sex_category ?? null,
      weightKg: r.weight_kg !== null ? Number(r.weight_kg) : null,
      quantity: Number(r.quantity),
      unitLabel: r.unit_label,
      rate: Number(r.rate),
      discount: Number(r.discount),
      totalAmount: Number(r.total_amount),
      paymentMode: r.payment_mode,
      paymentStatus: r.payment_status,
      paymentReference: r.payment_reference,
      invoiceStatus: r.invoice_status,
      cancellationReason: r.cancellation_reason,
      actorName: r.actor_name,
      createdAt: r.created_at,
    };
  }

  listSales(auth: RequestAuthContext, farmId: string): SaleInvoiceDto[] {
    this.assertFarm(auth, farmId);
    const tenantId = auth.activeTenantId!;
    return (
      this.dbClient
        .getConnection()
        .prepare(
          'SELECT * FROM sales_invoices WHERE tenant_id = ? AND farm_id = ? ORDER BY sale_date DESC, created_at DESC LIMIT 200'
        )
        .all(tenantId, farmId) as Array<any>
    ).map((r) => this.mapSale(r));
  }

  createSale(
    auth: RequestAuthContext,
    input: {
      farmId: string;
      idempotencyKey: string;
      saleType: 'eggs' | 'birds';
      date: string;
      customerId?: string;
      customerName?: string;
      customerPhone?: string;
      eggGrade?: EggGrade;
      batchId?: string;
      birdSaleMethod?: 'count' | 'weight';
      birdSexCategory?: 'mixed' | 'female' | 'male' | 'chick';
      weightKg?: number;
      quantity: number;
      rate: number;
      discount: number;
      paymentMode: PaymentMode;
      paymentStatus: PaymentStatus;
      paymentReference?: string;
    }
  ): { invoice: SaleInvoiceDto; duplicate: boolean } {
    this.assertFarm(auth, input.farmId);
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      // Idempotency check (FR-SALES-07): return original invoice on retry.
      const existing = db
        .prepare('SELECT * FROM sales_invoices WHERE tenant_id = ? AND idempotency_key = ?')
        .get(tenantId, input.idempotencyKey) as any;
      if (existing) {
        return { invoice: this.mapSale(existing), duplicate: true };
      }

      let customer: { id: string; name: string } | undefined;
      if (input.customerId) {
        customer = db
          .prepare('SELECT id, name FROM contacts WHERE tenant_id = ? AND farm_id = ? AND id = ?')
          .get(tenantId, input.farmId, input.customerId) as { id: string; name: string } | undefined;
        if (!customer) {
          throw createNotFoundError('Customer not found in selected farm.');
        }
      } else if (input.customerName?.trim()) {
        const cleanName = input.customerName.trim();
        const cleanPhone = input.customerPhone?.trim() || 'Walk-in';
        customer = db
          .prepare(
            `SELECT id, name FROM contacts
             WHERE tenant_id = ? AND farm_id = ? AND kind = 'customer' AND LOWER(name) = LOWER(?)
             LIMIT 1`
          )
          .get(tenantId, input.farmId, cleanName) as { id: string; name: string } | undefined;
        if (!customer) {
          const newId = generateEntityId('cnt');
          db.prepare(
            `INSERT INTO contacts (id, tenant_id, farm_id, kind, name, phone, address, gst_or_note, status, created_at, updated_at)
             VALUES (?, ?, ?, 'customer', ?, ?, NULL, 'Added from sale invoice', 'active', ?, ?)`
          ).run(newId, tenantId, input.farmId, cleanName, cleanPhone, now, now);
          customer = { id: newId, name: cleanName };
        }
      }

      if (!customer) {
        throw createNotFoundError('Please select a customer or enter a customer name.');
      }

      let batchCode: string | null = null;
      let unitLabel = 'eggs';
      let gross = input.quantity * input.rate;

      if (input.saleType === 'eggs') {
        const grade = input.eggGrade!;
        const stock = this.computeEggStockByGrade(tenantId, input.farmId);
        if (input.quantity > stock[grade].available) {
          throw createConflictError(
            `Insufficient ${grade} eggs. Available: ${stock[grade].available}.`,
            'INSUFFICIENT_STOCK',
            { quantity: `Only ${stock[grade].available} ${grade} eggs available.` }
          );
        }
        unitLabel = 'eggs';
      } else {
        const batch = this.getBatchInFarm(tenantId, input.farmId, input.batchId!);
        if (batch.status === 'closed') {
          throw createConflictError('Cannot sell birds from a closed batch.', 'BATCH_CLOSED');
        }
        const availableBirds = this.getBatchBirdCount(tenantId, batch.id);
        if (input.quantity > availableBirds) {
          throw createConflictError(
            `Sale quantity (${input.quantity}) exceeds available birds (${availableBirds}) in ${batch.batch_code}.`,
            'INSUFFICIENT_BIRDS',
            { quantity: `Only ${availableBirds} birds available in ${batch.batch_code}.` }
          );
        }
        batchCode = batch.batch_code;
        if (input.birdSaleMethod === 'weight' && input.weightKg) {
          gross = input.weightKg * input.rate;
          unitLabel = `birds (${input.weightKg} kg)`;
        } else {
          unitLabel = 'birds';
        }
      }

      const totalAmount = round2(Math.max(0, gross - input.discount));
      const invoiceId = generateEntityId('inv');
      const invoiceNumber = this.nextInvoiceNumber(tenantId, input.farmId);

      db.prepare(
        `INSERT INTO sales_invoices (
           id, tenant_id, farm_id, invoice_number, idempotency_key, sale_type, sale_date,
           customer_id, customer_name, egg_grade, batch_id, batch_code, bird_sale_method,
           bird_sex_category, weight_kg, quantity, unit_label, rate, discount, total_amount,
           payment_mode, payment_status, payment_reference, invoice_status,
           actor_user_id, actor_name, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?)`
      ).run(
        invoiceId,
        tenantId,
        input.farmId,
        invoiceNumber,
        input.idempotencyKey,
        input.saleType,
        input.date,
        customer.id,
        customer.name,
        input.saleType === 'eggs' ? input.eggGrade! : null,
        input.saleType === 'birds' ? input.batchId! : null,
        batchCode,
        input.saleType === 'birds' ? input.birdSaleMethod ?? 'count' : null,
        input.saleType === 'birds' ? input.birdSexCategory ?? 'mixed' : null,
        input.saleType === 'birds' && input.birdSaleMethod === 'weight' ? input.weightKg ?? null : null,
        input.quantity,
        unitLabel,
        input.rate,
        input.discount,
        totalAmount,
        input.paymentMode,
        input.paymentStatus,
        input.paymentReference ?? null,
        auth.userId,
        actorName,
        now,
        now
      );

      // Cross-module link with Module 3: deduct live birds from append-only bird_stock_transactions.
      if (input.saleType === 'birds') {
        const saleSex = input.birdSexCategory ?? 'mixed';
        db.prepare(
          `INSERT INTO bird_stock_transactions (
             id, tenant_id, farm_id, batch_id, type, quantity, signed_delta, tx_date,
             sex_category, source_or_destination, reason, actor_user_id, actor_name, created_at
           ) VALUES (?, ?, ?, ?, 'sale', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          generateEntityId('btx'),
          tenantId,
          input.farmId,
          input.batchId!,
          input.quantity,
          -input.quantity,
          input.date,
          saleSex,
          customer.name,
          `Bird sale invoice ${invoiceNumber} (${saleSex})`,
          auth.userId,
          actorName,
          now
        );
      }

      // Paid sales post income to financial ledger; pending creates notification.
      if (input.paymentStatus === 'paid' && totalAmount > 0) {
        db.prepare(
          `INSERT INTO financial_entries (
             id, tenant_id, farm_id, kind, category, entry_date, amount, payment_mode,
             batch_id, reference_id, description, is_reversed, actor_user_id, actor_name, created_at
           ) VALUES (?, ?, ?, 'income', ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
        ).run(
          generateEntityId('fin'),
          tenantId,
          input.farmId,
          input.saleType === 'eggs' ? 'egg_sales' : 'bird_sales',
          input.date,
          totalAmount,
          input.paymentMode,
          input.saleType === 'birds' ? input.batchId! : null,
          invoiceId,
          `Invoice ${invoiceNumber} — ${customer.name}`,
          auth.userId,
          actorName,
          now
        );
      } else if (input.paymentStatus === 'pending') {
        db.prepare(
          `INSERT INTO notifications (id, tenant_id, farm_id, severity, category, title, message, is_read, dismissed, source_key, created_at)
           VALUES (?, ?, ?, 'warning', 'payment_pending', ?, ?, 0, 0, ?, ?)`
        ).run(
          generateEntityId('not'),
          tenantId,
          input.farmId,
          `Pending Payment: ${invoiceNumber}`,
          `Invoice ${invoiceNumber} for ${customer.name} (INR ${totalAmount}) is pending payment.`,
          `pay_${invoiceId}`,
          now
        );
      }

      const created = db.prepare('SELECT * FROM sales_invoices WHERE id = ?').get(invoiceId);
      return { invoice: this.mapSale(created), duplicate: false };
    });
  }

  updateSalePayment(
    auth: RequestAuthContext,
    saleId: string,
    input: { paymentStatus: PaymentStatus; paymentReference?: string }
  ): SaleInvoiceDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      const row = db
        .prepare('SELECT * FROM sales_invoices WHERE tenant_id = ? AND id = ?')
        .get(tenantId, saleId) as any;
      if (!row) throw createNotFoundError('Invoice not found.');
      this.assertFarm(auth, row.farm_id);
      if (row.invoice_status === 'cancelled') {
        throw createConflictError('Cannot update payment on a cancelled invoice.', 'INVOICE_CANCELLED');
      }

      db.prepare(
        `UPDATE sales_invoices SET payment_status = ?, payment_reference = COALESCE(?, payment_reference), updated_at = ? WHERE tenant_id = ? AND id = ?`
      ).run(input.paymentStatus, input.paymentReference ?? null, now, tenantId, saleId);

      if (input.paymentStatus === 'paid') {
        const existingIncome = db
          .prepare(
            `SELECT id FROM financial_entries WHERE tenant_id = ? AND reference_id = ? AND kind = 'income' AND is_reversed = 0`
          )
          .get(tenantId, saleId);
        if (!existingIncome && Number(row.total_amount) > 0) {
          db.prepare(
            `INSERT INTO financial_entries (
               id, tenant_id, farm_id, kind, category, entry_date, amount, payment_mode,
               batch_id, reference_id, description, is_reversed, actor_user_id, actor_name, created_at
             ) VALUES (?, ?, ?, 'income', ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
          ).run(
            generateEntityId('fin'),
            tenantId,
            row.farm_id,
            row.sale_type === 'eggs' ? 'egg_sales' : 'bird_sales',
            row.sale_date,
            Number(row.total_amount),
            row.payment_mode,
            row.batch_id,
            saleId,
            `Payment received for ${row.invoice_number} — ${row.customer_name}`,
            auth.userId,
            actorName,
            now
          );
        }
        db.prepare(
          'UPDATE notifications SET dismissed = 1, is_read = 1 WHERE tenant_id = ? AND source_key = ?'
        ).run(tenantId, `pay_${saleId}`);
      }

      const updated = db.prepare('SELECT * FROM sales_invoices WHERE id = ?').get(saleId);
      return this.mapSale(updated);
    });
  }

  cancelSale(auth: RequestAuthContext, saleId: string, reason: string): SaleInvoiceDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      const row = db
        .prepare('SELECT * FROM sales_invoices WHERE tenant_id = ? AND id = ?')
        .get(tenantId, saleId) as any;
      if (!row) throw createNotFoundError('Invoice not found.');
      const farm = this.assertFarm(auth, row.farm_id);
      if (row.invoice_status === 'cancelled') {
        throw createConflictError('Invoice is already cancelled.', 'INVOICE_CANCELLED');
      }

      db.prepare(
        `UPDATE sales_invoices SET invoice_status = 'cancelled', cancellation_reason = ?, updated_at = ? WHERE tenant_id = ? AND id = ?`
      ).run(reason, now, tenantId, saleId);

      // Reverse bird stock deduction in Module 3 ledger when cancelling a bird sale.
      if (row.sale_type === 'birds' && row.batch_id) {
        db.prepare(
          `INSERT INTO bird_stock_transactions (
             id, tenant_id, farm_id, batch_id, type, quantity, signed_delta, tx_date,
             sex_category, source_or_destination, reason, actor_user_id, actor_name, created_at
           ) VALUES (?, ?, ?, ?, 'adjustment', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          generateEntityId('btx'),
          tenantId,
          row.farm_id,
          row.batch_id,
          Number(row.quantity),
          Number(row.quantity),
          todayInTz(farm.timezone),
          row.bird_sex_category ?? 'mixed',
          row.customer_name,
          `Cancelled invoice ${row.invoice_number}: ${reason}`,
          auth.userId,
          actorName,
          now
        );
      }

      // Reverse posted financial income entries linked to this invoice.
      const postedEntries = db
        .prepare(
          `SELECT * FROM financial_entries WHERE tenant_id = ? AND reference_id = ? AND kind = 'income' AND is_reversed = 0`
        )
        .all(tenantId, saleId) as Array<any>;
      for (const entry of postedEntries) {
        db.prepare('UPDATE financial_entries SET is_reversed = 1 WHERE id = ?').run(entry.id);
        db.prepare(
          `INSERT INTO financial_entries (
             id, tenant_id, farm_id, kind, category, entry_date, amount, payment_mode,
             batch_id, reference_id, description, reason, reversed_entry_id, is_reversed, actor_user_id, actor_name, created_at
           ) VALUES (?, ?, ?, 'reversal', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
        ).run(
          generateEntityId('fin'),
          tenantId,
          entry.farm_id,
          entry.category,
          todayInTz(farm.timezone),
          -Number(entry.amount),
          entry.payment_mode,
          entry.batch_id,
          saleId,
          `Reversal for cancelled invoice ${row.invoice_number}`,
          reason,
          entry.id,
          auth.userId,
          actorName,
          now
        );
      }

      db.prepare(
        'UPDATE notifications SET dismissed = 1, is_read = 1 WHERE tenant_id = ? AND source_key = ?'
      ).run(tenantId, `pay_${saleId}`);

      const updated = db.prepare('SELECT * FROM sales_invoices WHERE id = ?').get(saleId);
      return this.mapSale(updated);
    });
  }

  // ======================= MANURE SALES =======================

  private mapManureSale(r: any): ManureSaleDto {
    return {
      id: r.id,
      farmId: r.farm_id,
      customerName: r.customer_name,
      totalBags: Number(r.total_bags),
      pricePerBag: Number(r.price_per_bag),
      totalAmount: Number(r.total_amount),
      saleDate: r.sale_date,
      paymentStatus: r.payment_status,
      actorName: r.actor_name,
      createdAt: r.created_at,
    };
  }

  listManureSales(
    auth: RequestAuthContext,
    farmId: string
  ): { sales: ManureSaleDto[]; summary: ManureSalesSummaryDto } {
    this.assertFarm(auth, farmId);
    const tenantId = auth.activeTenantId!;
    const rows = this.dbClient
      .getConnection()
      .prepare(
        `SELECT * FROM manure_sales
         WHERE tenant_id = ? AND farm_id = ?
         ORDER BY sale_date DESC, created_at DESC`
      )
      .all(tenantId, farmId) as Array<any>;

    const sales = rows.map((r) => this.mapManureSale(r));
    let totalBags = 0;
    let totalAmount = 0;
    let paidAmount = 0;
    let pendingAmount = 0;
    for (const s of sales) {
      totalBags += s.totalBags;
      totalAmount += s.totalAmount;
      if (s.paymentStatus === 'paid') paidAmount += s.totalAmount;
      else pendingAmount += s.totalAmount;
    }

    return {
      sales,
      summary: {
        totalBags,
        totalAmount: round2(totalAmount),
        paidAmount: round2(paidAmount),
        pendingAmount: round2(pendingAmount),
      },
    };
  }

  createManureSale(
    auth: RequestAuthContext,
    input: {
      farmId: string;
      customerName: string;
      totalBags: number;
      pricePerBag: number;
      saleDate: string;
      paymentStatus: 'paid' | 'pending';
    }
  ): ManureSaleDto {
    this.assertFarm(auth, input.farmId);
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();
    const id = generateEntityId('mnr');
    const totalAmount = round2(input.totalBags * input.pricePerBag);

    return this.withTx(() => {
      db.prepare(
        `INSERT INTO manure_sales (
           id, tenant_id, farm_id, customer_name, total_bags, price_per_bag,
           total_amount, sale_date, payment_status, actor_user_id, actor_name, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        tenantId,
        input.farmId,
        input.customerName,
        input.totalBags,
        round2(input.pricePerBag),
        totalAmount,
        input.saleDate,
        input.paymentStatus,
        auth.userId,
        actorName,
        now,
        now
      );

      if (input.paymentStatus === 'paid' && totalAmount > 0) {
        db.prepare(
          `INSERT INTO financial_entries (
             id, tenant_id, farm_id, kind, category, entry_date, amount, payment_mode,
             reference_id, description, is_reversed, actor_user_id, actor_name, created_at
           ) VALUES (?, ?, ?, 'income', 'manure_sales', ?, ?, 'cash', ?, ?, 0, ?, ?, ?)`
        ).run(
          generateEntityId('fin'),
          tenantId,
          input.farmId,
          input.saleDate,
          totalAmount,
          id,
          `Manure Sales — ${input.customerName} (${input.totalBags} bags)`,
          auth.userId,
          actorName,
          now
        );
      }

      const row = db.prepare('SELECT * FROM manure_sales WHERE id = ?').get(id);
      return this.mapManureSale(row);
    });
  }

  updateManureSalePayment(
    auth: RequestAuthContext,
    saleId: string,
    paymentStatus: 'paid' | 'pending'
  ): ManureSaleDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      const row = db
        .prepare('SELECT * FROM manure_sales WHERE tenant_id = ? AND id = ?')
        .get(tenantId, saleId) as any;
      if (!row) throw createNotFoundError('Manure sale record not found.');
      const farm = this.assertFarm(auth, row.farm_id);

      db.prepare(
        'UPDATE manure_sales SET payment_status = ?, updated_at = ? WHERE tenant_id = ? AND id = ?'
      ).run(paymentStatus, now, tenantId, saleId);

      if (paymentStatus === 'paid' && Number(row.total_amount) > 0) {
        const existingIncome = db
          .prepare(
            `SELECT id FROM financial_entries
             WHERE tenant_id = ? AND reference_id = ? AND category = 'manure_sales' AND kind = 'income' AND is_reversed = 0`
          )
          .get(tenantId, saleId);
        if (!existingIncome) {
          db.prepare(
            `INSERT INTO financial_entries (
               id, tenant_id, farm_id, kind, category, entry_date, amount, payment_mode,
               reference_id, description, is_reversed, actor_user_id, actor_name, created_at
             ) VALUES (?, ?, ?, 'income', 'manure_sales', ?, ?, 'cash', ?, ?, 0, ?, ?, ?)`
          ).run(
            generateEntityId('fin'),
            tenantId,
            row.farm_id,
            row.sale_date,
            Number(row.total_amount),
            saleId,
            `Manure Sales — ${row.customer_name} (${row.total_bags} bags)`,
            auth.userId,
            actorName,
            now
          );
        }
      } else if (paymentStatus === 'pending') {
        const activeIncomes = db
          .prepare(
            `SELECT * FROM financial_entries
             WHERE tenant_id = ? AND reference_id = ? AND category = 'manure_sales' AND kind = 'income' AND is_reversed = 0`
          )
          .all(tenantId, saleId) as Array<any>;
        for (const entry of activeIncomes) {
          db.prepare('UPDATE financial_entries SET is_reversed = 1 WHERE id = ?').run(entry.id);
          db.prepare(
            `INSERT INTO financial_entries (
               id, tenant_id, farm_id, kind, category, entry_date, amount, payment_mode,
               reference_id, description, reason, reversed_entry_id, is_reversed, actor_user_id, actor_name, created_at
             ) VALUES (?, ?, ?, 'reversal', 'manure_sales', ?, ?, 'cash', ?, ?, ?, ?, 0, ?, ?, ?)`
          ).run(
            generateEntityId('fin'),
            tenantId,
            entry.farm_id,
            todayInTz(farm.timezone),
            -Number(entry.amount),
            saleId,
            `Reversal: ${entry.description}`,
            'Manure sale payment changed to pending',
            entry.id,
            auth.userId,
            actorName,
            now
          );
        }
      }

      const updated = db.prepare('SELECT * FROM manure_sales WHERE id = ?').get(saleId);
      return this.mapManureSale(updated);
    });
  }

  deleteManureSale(auth: RequestAuthContext, saleId: string): void {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    this.withTx(() => {
      const row = db
        .prepare('SELECT * FROM manure_sales WHERE tenant_id = ? AND id = ?')
        .get(tenantId, saleId) as any;
      if (!row) throw createNotFoundError('Manure sale record not found.');
      const farm = this.assertFarm(auth, row.farm_id);

      const activeIncomes = db
        .prepare(
          `SELECT * FROM financial_entries
           WHERE tenant_id = ? AND reference_id = ? AND category = 'manure_sales' AND kind = 'income' AND is_reversed = 0`
        )
        .all(tenantId, saleId) as Array<any>;
      for (const entry of activeIncomes) {
        db.prepare('UPDATE financial_entries SET is_reversed = 1 WHERE id = ?').run(entry.id);
        db.prepare(
          `INSERT INTO financial_entries (
             id, tenant_id, farm_id, kind, category, entry_date, amount, payment_mode,
             reference_id, description, reason, reversed_entry_id, is_reversed, actor_user_id, actor_name, created_at
           ) VALUES (?, ?, ?, 'reversal', 'manure_sales', ?, ?, 'cash', ?, ?, ?, ?, 0, ?, ?, ?)`
        ).run(
          generateEntityId('fin'),
          tenantId,
          entry.farm_id,
          todayInTz(farm.timezone),
          -Number(entry.amount),
          saleId,
          `Reversal: ${entry.description}`,
          'Manure sale entry deleted',
          entry.id,
          auth.userId,
          actorName,
          now
        );
      }

      db.prepare('DELETE FROM manure_sales WHERE tenant_id = ? AND id = ?').run(tenantId, saleId);
    });
  }

  // ======================= FINANCE =======================

  private mapFinancial(r: any): FinancialEntryDto {
    return {
      id: r.id,
      farmId: r.farm_id,
      kind: r.kind,
      category: r.category,
      date: r.entry_date,
      amount: Number(r.amount),
      paymentMode: r.payment_mode,
      batchId: r.batch_id,
      referenceId: r.reference_id,
      description: r.description,
      reason: r.reason,
      reversedEntryId: r.reversed_entry_id,
      isReversed: r.is_reversed === 1,
      actorName: r.actor_name,
      createdAt: r.created_at,
    };
  }

  listFinance(auth: RequestAuthContext, farmId: string): {
    entries: FinancialEntryDto[];
    income: number;
    expense: number;
    operatingResult: number;
  } {
    this.assertFarm(auth, farmId);
    const tenantId = auth.activeTenantId!;
    const rows = this.dbClient
      .getConnection()
      .prepare(
        'SELECT * FROM financial_entries WHERE tenant_id = ? AND farm_id = ? ORDER BY entry_date DESC, created_at DESC LIMIT 300'
      )
      .all(tenantId, farmId) as Array<any>;

    let income = 0;
    let expense = 0;
    const entries = rows.map((r) => {
      if (r.kind === 'income' && r.is_reversed === 0) income += Number(r.amount);
      if (r.kind === 'expense' && r.is_reversed === 0) expense += Number(r.amount);
      return this.mapFinancial(r);
    });
    return {
      entries,
      income: round2(income),
      expense: round2(expense),
      operatingResult: round2(income - expense),
    };
  }

  recordFinancialEntry(
    auth: RequestAuthContext,
    input: {
      farmId: string;
      kind: 'expense' | 'income';
      category: string;
      date: string;
      amount: number;
      paymentMode: PaymentMode;
      batchId?: string;
      description: string;
    }
  ): FinancialEntryDto {
    this.assertFarm(auth, input.farmId);
    const tenantId = auth.activeTenantId!;
    if (input.batchId) this.getBatchInFarm(tenantId, input.farmId, input.batchId);
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();
    const id = generateEntityId('fin');

    this.dbClient
      .getConnection()
      .prepare(
        `INSERT INTO financial_entries (id, tenant_id, farm_id, kind, category, entry_date, amount, payment_mode, batch_id, description, is_reversed, actor_user_id, actor_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
      )
      .run(
        id,
        tenantId,
        input.farmId,
        input.kind,
        input.category,
        input.date,
        round2(input.amount),
        input.paymentMode,
        input.batchId ?? null,
        input.description,
        auth.userId,
        actorName,
        now
      );

    const row = this.dbClient.getConnection().prepare('SELECT * FROM financial_entries WHERE id = ?').get(id);
    return this.mapFinancial(row);
  }

  reverseFinancialEntry(auth: RequestAuthContext, entryId: string, reason: string): FinancialEntryDto {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const actorName = this.getActorName(auth.userId);
    const now = new Date().toISOString();

    return this.withTx(() => {
      const entry = db
        .prepare('SELECT * FROM financial_entries WHERE tenant_id = ? AND id = ?')
        .get(tenantId, entryId) as any;
      if (!entry) throw createNotFoundError('Financial entry not found.');
      const farm = this.assertFarm(auth, entry.farm_id);
      if (entry.kind === 'reversal') {
        throw createConflictError('A reversal entry cannot itself be reversed.', 'INVALID_REVERSAL');
      }
      if (entry.is_reversed === 1) {
        throw createConflictError('This entry has already been reversed.', 'ALREADY_REVERSED');
      }

      db.prepare('UPDATE financial_entries SET is_reversed = 1 WHERE tenant_id = ? AND id = ?').run(
        tenantId,
        entryId
      );

      const revId = generateEntityId('fin');
      db.prepare(
        `INSERT INTO financial_entries (
           id, tenant_id, farm_id, kind, category, entry_date, amount, payment_mode,
           batch_id, reference_id, description, reason, reversed_entry_id, is_reversed, actor_user_id, actor_name, created_at
         ) VALUES (?, ?, ?, 'reversal', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
      ).run(
        revId,
        tenantId,
        entry.farm_id,
        entry.category,
        todayInTz(farm.timezone),
        -Number(entry.amount),
        entry.payment_mode,
        entry.batch_id,
        entry.reference_id,
        `Reversal: ${entry.description}`,
        reason,
        entry.id,
        auth.userId,
        actorName,
        now
      );

      const rev = db.prepare('SELECT * FROM financial_entries WHERE id = ?').get(revId);
      return this.mapFinancial(rev);
    });
  }

  // ======================= NOTIFICATIONS =======================

  listNotifications(auth: RequestAuthContext, farmId: string): NotificationDto[] {
    const farm = this.assertFarm(auth, farmId);
    const tenantId = auth.activeTenantId!;
    const today = todayInTz(farm.timezone);
    const now = new Date().toISOString();
    this.syncOverdueReminderNotifications(tenantId, farmId, today, now);
    this.syncExpiredMedicineNotifications(tenantId, farmId, today, now);
    return (
      this.dbClient
        .getConnection()
        .prepare(
          'SELECT * FROM notifications WHERE tenant_id = ? AND farm_id = ? AND dismissed = 0 ORDER BY created_at DESC LIMIT 100'
        )
        .all(tenantId, farmId) as Array<any>
    ).map((r) => ({
      id: r.id,
      farmId: r.farm_id,
      severity: r.severity,
      category: r.category,
      title: r.title,
      message: r.message,
      read: r.is_read === 1,
      dismissed: r.dismissed === 1,
      sourceKey: r.source_key,
      createdAt: r.created_at,
    }));
  }

  markNotificationRead(auth: RequestAuthContext, id: string): void {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const row = db
      .prepare('SELECT farm_id FROM notifications WHERE tenant_id = ? AND id = ?')
      .get(tenantId, id) as { farm_id: string } | undefined;
    if (!row) throw createNotFoundError('Notification not found.');
    this.assertFarm(auth, row.farm_id);
    db.prepare('UPDATE notifications SET is_read = 1 WHERE tenant_id = ? AND id = ?').run(tenantId, id);
  }

  dismissNotification(auth: RequestAuthContext, id: string): void {
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const row = db
      .prepare('SELECT farm_id FROM notifications WHERE tenant_id = ? AND id = ?')
      .get(tenantId, id) as { farm_id: string } | undefined;
    if (!row) throw createNotFoundError('Notification not found.');
    this.assertFarm(auth, row.farm_id);
    db.prepare('UPDATE notifications SET dismissed = 1, is_read = 1 WHERE tenant_id = ? AND id = ?').run(
      tenantId,
      id
    );
  }

  // ======================= REPORTS & DASHBOARD =======================

  getReportSummary(
    auth: RequestAuthContext,
    farmId: string,
    fromDate: string,
    toDate: string
  ): ReportSummaryDto {
    const farm = this.assertFarm(auth, farmId);
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const today = todayInTz(farm.timezone);

    const finRows = db
      .prepare(
        `SELECT kind, category, SUM(amount) AS total
         FROM financial_entries
         WHERE tenant_id = ? AND farm_id = ? AND entry_date BETWEEN ? AND ?
           AND kind IN ('income', 'expense') AND is_reversed = 0
         GROUP BY kind, category`
      )
      .all(tenantId, farmId, fromDate, toDate) as Array<{
      kind: 'income' | 'expense';
      category: string;
      total: number;
    }>;

    let income = 0;
    let expense = 0;
    const byCategory = finRows.map((r) => {
      const total = round2(Number(r.total));
      if (r.kind === 'income') income += total;
      else expense += total;
      return { category: r.category, kind: r.kind, total };
    });

    const salesAgg = db
      .prepare(
        `SELECT
           COUNT(*) AS invoice_count,
           COALESCE(SUM(CASE WHEN sale_type = 'eggs' THEN total_amount ELSE 0 END), 0) AS egg_amt,
           COALESCE(SUM(CASE WHEN sale_type = 'birds' THEN total_amount ELSE 0 END), 0) AS bird_amt,
           COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) AS paid_amt,
           COALESCE(SUM(CASE WHEN payment_status = 'pending' THEN total_amount ELSE 0 END), 0) AS pending_amt
         FROM sales_invoices
         WHERE tenant_id = ? AND farm_id = ? AND sale_date BETWEEN ? AND ? AND invoice_status = 'confirmed'`
      )
      .get(tenantId, farmId, fromDate, toDate) as any;

    const eggCol = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total FROM egg_collections WHERE tenant_id = ? AND farm_id = ? AND collection_date BETWEEN ? AND ?`
      )
      .get(tenantId, farmId, fromDate, toDate) as { total: number };
    const eggSold = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total FROM sales_invoices WHERE tenant_id = ? AND farm_id = ? AND sale_type = 'eggs' AND invoice_status = 'confirmed' AND sale_date BETWEEN ? AND ?`
      )
      .get(tenantId, farmId, fromDate, toDate) as { total: number };
    const eggAdj = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total FROM egg_adjustments WHERE tenant_id = ? AND farm_id = ? AND adjustment_date BETWEEN ? AND ?`
      )
      .get(tenantId, farmId, fromDate, toDate) as { total: number };

    const priorCol = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total FROM egg_collections WHERE tenant_id = ? AND farm_id = ? AND collection_date < ?`
      )
      .get(tenantId, farmId, fromDate) as { total: number };
    const priorSold = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total FROM sales_invoices WHERE tenant_id = ? AND farm_id = ? AND sale_type = 'eggs' AND invoice_status = 'confirmed' AND sale_date < ?`
      )
      .get(tenantId, farmId, fromDate) as { total: number };
    const priorAdj = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total FROM egg_adjustments WHERE tenant_id = ? AND farm_id = ? AND adjustment_date < ?`
      )
      .get(tenantId, farmId, fromDate) as { total: number };

    const openingEggs = Math.max(0, Number(priorCol.total) - Number(priorSold.total) - Number(priorAdj.total));
    const collectedEggs = Number(eggCol.total);
    const soldEggs = Number(eggSold.total);
    const adjEggs = Number(eggAdj.total);

    const inv = this.listInventory(auth, farmId);
    const activeBatchCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM batches WHERE tenant_id = ? AND farm_id = ? AND status = 'active'`
        )
        .get(tenantId, farmId) as { cnt: number }
    ).cnt;
    const liveBirds = (
      db
        .prepare(
          `SELECT COALESCE(SUM(t.signed_delta), 0) AS total
           FROM bird_stock_transactions t
           INNER JOIN batches b ON b.id = t.batch_id
           WHERE t.tenant_id = ? AND t.farm_id = ? AND b.status = 'active'`
        )
        .get(tenantId, farmId) as { total: number }
    ).total;
    const periodMortality = (
      db
        .prepare(
          `SELECT COALESCE(SUM(quantity), 0) AS total
           FROM bird_stock_transactions
           WHERE tenant_id = ? AND farm_id = ? AND type = 'mortality' AND tx_date BETWEEN ? AND ?`
        )
        .get(tenantId, farmId, fromDate, toDate) as { total: number }
    ).total;

    return {
      farmId,
      fromDate,
      toDate,
      generatedAt: new Date().toISOString(),
      timezone: farm.timezone,
      finance: {
        income: round2(income),
        expense: round2(expense),
        operatingResult: round2(income - expense),
        byCategory,
      },
      sales: {
        invoiceCount: Number(salesAgg.invoice_count ?? 0),
        eggSalesAmount: round2(Number(salesAgg.egg_amt ?? 0)),
        birdSalesAmount: round2(Number(salesAgg.bird_amt ?? 0)),
        paidAmount: round2(Number(salesAgg.paid_amt ?? 0)),
        pendingAmount: round2(Number(salesAgg.pending_amt ?? 0)),
      },
      eggs: {
        opening: openingEggs,
        collected: collectedEggs,
        sold: soldEggs,
        adjusted: adjEggs,
        closing: Math.max(0, openingEggs + collectedEggs - soldEggs - adjEggs),
        byGrade: this.computeEggStockByGrade(tenantId, farmId, toDate),
      },
      inventory: {
        byCategory: inv.categoryValues,
        totalValue: inv.totalValue,
        lowStockCount: inv.items.filter((i) => i.isLowStock).length,
        expiredMedicineCount: inv.items.filter((i) => i.isExpired).length,
      },
      flock: {
        activeBatches: Number(activeBatchCount),
        liveBirds: Number(liveBirds),
        periodMortality: Number(periodMortality),
      },
    };
  }

  getDashboard(auth: RequestAuthContext, farmId: string): DashboardDto {
    const farm = this.assertFarm(auth, farmId);
    const tenantId = auth.activeTenantId!;
    const db = this.dbClient.getConnection();
    const today = todayInTz(farm.timezone);
    const monthStart = `${today.slice(0, 7)}-01`;

    const report = this.getReportSummary(auth, farmId, monthStart, today);
    const todayEggs = (
      db
        .prepare(
          'SELECT COALESCE(SUM(quantity), 0) AS total FROM egg_collections WHERE tenant_id = ? AND farm_id = ? AND collection_date = ?'
        )
        .get(tenantId, farmId, today) as { total: number }
    ).total;

    const eggStock = this.computeEggStockByGrade(tenantId, farmId);
    const eggTotals = EGG_GRADES.reduce(
      (acc, g) => ({
        collected: acc.collected + eggStock[g].collected,
        sold: acc.sold + eggStock[g].sold,
        adjusted: acc.adjusted + eggStock[g].adjusted,
        closing: acc.closing + eggStock[g].available,
      }),
      { collected: 0, sold: 0, adjusted: 0, closing: 0 }
    );

    const { reminders } = this.listHealthAndReminders(auth, farmId);
    const notifications = this.listNotifications(auth, farmId);
    const recentSales = this.listSales(auth, farmId).slice(0, 6);

    // Daily, monthly, and all-time flock totals
    const flockTotals = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN type IN ('placement', 'purchase') THEN quantity ELSE 0 END), 0) AS placed,
           COALESCE(SUM(CASE WHEN type = 'sale' THEN quantity ELSE 0 END), 0) AS sold,
           COALESCE(SUM(CASE WHEN type = 'mortality' THEN quantity ELSE 0 END), 0) AS mortality_total,
           COALESCE(SUM(CASE WHEN type = 'mortality' AND tx_date BETWEEN ? AND ? THEN quantity ELSE 0 END), 0) AS mortality_month,
           COALESCE(SUM(CASE WHEN type = 'mortality' AND tx_date = ? THEN quantity ELSE 0 END), 0) AS mortality_today
         FROM bird_stock_transactions
         WHERE tenant_id = ? AND farm_id = ?`
      )
      .get(monthStart, today, today, tenantId, farmId) as {
      placed: number;
      sold: number;
      mortality_total: number;
      mortality_month: number;
      mortality_today: number;
    };

    // Male / Female / Mixed / Chick breakdown across live active batches, placed, sold, and mortality
    const emptySex = () => ({ male: 0, female: 0, mixed: 0, chick: 0 });
    const birdSexBreakdown = {
      live: emptySex(),
      placed: emptySex(),
      sold: emptySex(),
      mortality: emptySex(),
      todayMortality: emptySex(),
      monthMortality: emptySex(),
    };
    const sexRows = db
      .prepare(
        `SELECT
           COALESCE(t.sex_category, 'mixed') AS sex_cat,
           COALESCE(SUM(CASE WHEN b.status = 'active' THEN t.signed_delta ELSE 0 END), 0) AS live_net,
           COALESCE(SUM(CASE WHEN t.type IN ('placement', 'purchase') THEN t.quantity ELSE 0 END), 0) AS placed_qty,
           COALESCE(SUM(CASE WHEN t.type = 'sale' THEN t.quantity ELSE 0 END), 0) AS sold_qty,
           COALESCE(SUM(CASE WHEN t.type = 'mortality' THEN t.quantity ELSE 0 END), 0) AS mort_qty,
           COALESCE(SUM(CASE WHEN t.type = 'mortality' AND t.tx_date = ? THEN t.quantity ELSE 0 END), 0) AS mort_today,
           COALESCE(SUM(CASE WHEN t.type = 'mortality' AND t.tx_date BETWEEN ? AND ? THEN t.quantity ELSE 0 END), 0) AS mort_month
         FROM bird_stock_transactions t
         INNER JOIN batches b ON b.id = t.batch_id
         WHERE t.tenant_id = ? AND t.farm_id = ?
         GROUP BY COALESCE(t.sex_category, 'mixed')`
      )
      .all(today, monthStart, today, tenantId, farmId) as Array<{
      sex_cat: 'male' | 'female' | 'mixed' | 'chick';
      live_net: number;
      placed_qty: number;
      sold_qty: number;
      mort_qty: number;
      mort_today: number;
      mort_month: number;
    }>;
    for (const r of sexRows) {
      const k = r.sex_cat === 'male' || r.sex_cat === 'female' || r.sex_cat === 'chick' ? r.sex_cat : 'mixed';
      birdSexBreakdown.live[k] += Math.max(0, Number(r.live_net ?? 0));
      birdSexBreakdown.placed[k] += Number(r.placed_qty ?? 0);
      birdSexBreakdown.sold[k] += Number(r.sold_qty ?? 0);
      birdSexBreakdown.mortality[k] += Number(r.mort_qty ?? 0);
      birdSexBreakdown.todayMortality[k] += Number(r.mort_today ?? 0);
      birdSexBreakdown.monthMortality[k] += Number(r.mort_month ?? 0);
    }

    // Daily & all-time confirmed sales totals
    const salesTotals = db
      .prepare(
        `SELECT
           COALESCE(SUM(total_amount), 0) AS total_sales,
           COALESCE(SUM(CASE WHEN sale_date = ? THEN total_amount ELSE 0 END), 0) AS today_sales
         FROM sales_invoices
         WHERE tenant_id = ? AND farm_id = ? AND invoice_status = 'confirmed'`
      )
      .get(today, tenantId, farmId) as { total_sales: number; today_sales: number };

    // Daily, monthly, and all-time finance totals (non-reversed entries only)
    const finTotals = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN kind = 'income' THEN amount ELSE 0 END), 0) AS total_income,
           COALESCE(SUM(CASE WHEN kind = 'income' AND entry_date = ? THEN amount ELSE 0 END), 0) AS today_income,
           COALESCE(SUM(CASE WHEN kind = 'expense' THEN amount ELSE 0 END), 0) AS total_expense,
           COALESCE(SUM(CASE WHEN kind = 'expense' AND entry_date = ? THEN amount ELSE 0 END), 0) AS today_expense
         FROM financial_entries
         WHERE tenant_id = ? AND farm_id = ? AND is_reversed = 0`
      )
      .get(today, today, tenantId, farmId) as {
      total_income: number;
      today_income: number;
      total_expense: number;
      today_expense: number;
    };

    // Full expense breakdown by category across today / this month / all time
    const expenseByCategory = (
      db
        .prepare(
          `SELECT
             category,
             COALESCE(SUM(CASE WHEN entry_date = ? THEN amount ELSE 0 END), 0) AS today_total,
             COALESCE(SUM(CASE WHEN entry_date BETWEEN ? AND ? THEN amount ELSE 0 END), 0) AS month_total,
             COALESCE(SUM(amount), 0) AS all_total
           FROM financial_entries
           WHERE tenant_id = ? AND farm_id = ? AND kind = 'expense' AND is_reversed = 0
           GROUP BY category
           ORDER BY all_total DESC`
        )
        .all(today, monthStart, today, tenantId, farmId) as Array<{
        category: string;
        today_total: number;
        month_total: number;
        all_total: number;
      }>
    ).map((r) => ({
      category: r.category,
      today: round2(Number(r.today_total ?? 0)),
      month: round2(Number(r.month_total ?? 0)),
      total: round2(Number(r.all_total ?? 0)),
    }));

    const recentExpenses = (
      db
        .prepare(
          `SELECT * FROM financial_entries
           WHERE tenant_id = ? AND farm_id = ? AND kind = 'expense' AND is_reversed = 0
           ORDER BY entry_date DESC, created_at DESC
           LIMIT 10`
        )
        .all(tenantId, farmId) as Array<any>
    ).map((r) => this.mapFinancial(r));

    // Per-section daily & monthly purchase vs actual consumption given to chickens
    const invSnapshot = this.listInventory(auth, farmId);
    const sectionUsage = INV_CATEGORIES.map((cat) => {
      const txAgg = db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN type = 'purchase' AND tx_date = ? THEN quantity ELSE 0 END), 0) AS pur_today_qty,
             COALESCE(SUM(CASE WHEN type = 'purchase' AND tx_date = ? THEN total_cost ELSE 0 END), 0) AS pur_today_cost,
             COALESCE(SUM(CASE WHEN type = 'issue' AND tx_date = ? THEN quantity ELSE 0 END), 0) AS used_today_qty,
             COALESCE(SUM(CASE WHEN type = 'issue' AND tx_date = ? THEN total_cost ELSE 0 END), 0) AS used_today_val,
             COALESCE(SUM(CASE WHEN type = 'issue' AND tx_date BETWEEN ? AND ? THEN quantity ELSE 0 END), 0) AS used_month_qty,
             COALESCE(SUM(CASE WHEN type = 'issue' AND tx_date BETWEEN ? AND ? THEN total_cost ELSE 0 END), 0) AS used_month_val
           FROM inventory_transactions
           WHERE tenant_id = ? AND farm_id = ? AND category = ?`
        )
        .get(today, today, today, today, monthStart, today, monthStart, today, tenantId, farmId, cat) as {
        pur_today_qty: number;
        pur_today_cost: number;
        used_today_qty: number;
        used_today_val: number;
        used_month_qty: number;
        used_month_val: number;
      };
      const catItems = invSnapshot.items.filter((i) => i.category === cat);
      const rawUnit = catItems[0]?.unit ?? (cat === 'medicine' ? 'ml' : 'kg');
      const unit = /^\d+(\.\d+)?$/.test(rawUnit) ? (cat === 'medicine' ? 'ml' : 'kg') : rawUnit;
      const stockQty = round2(catItems.reduce((s, i) => s + Math.max(0, i.balance), 0));
      const expRow = expenseByCategory.find((e) => e.category === cat);

      return {
        category: cat,
        unit,
        purchasedTodayQty: round2(Number(txAgg.pur_today_qty ?? 0)),
        purchasedTodayCost: round2(Number(txAgg.pur_today_cost ?? 0)),
        usedTodayQty: round2(Number(txAgg.used_today_qty ?? 0)),
        usedTodayValue: round2(Number(txAgg.used_today_val ?? 0)),
        usedMonthQty: round2(Number(txAgg.used_month_qty ?? 0)),
        usedMonthValue: round2(Number(txAgg.used_month_val ?? 0)),
        stockQty,
        stockValue: round2(Number(invSnapshot.categoryValues[cat] ?? 0)),
        expenseToday: expRow?.today ?? 0,
        expenseMonth: expRow?.month ?? 0,
        expenseTotal: expRow?.total ?? 0,
      };
    });

    const todayIncome = round2(Number(finTotals.today_income ?? 0));
    const todayExpense = round2(Number(finTotals.today_expense ?? 0));
    const totalIncome = round2(Number(finTotals.total_income ?? 0));
    const totalExpense = round2(Number(finTotals.total_expense ?? 0));

    this.logger.debug('Dashboard aggregated', { tenantId, farmId, today });

    return {
      farmId,
      today,
      liveBirds: report.flock.liveBirds,
      activeBatches: report.flock.activeBatches,
      totalBirdsPlaced: Number(flockTotals.placed ?? 0),
      totalBirdsSold: Number(flockTotals.sold ?? 0),
      totalMortality: Number(flockTotals.mortality_total ?? 0),
      monthMortality: Number(flockTotals.mortality_month ?? 0),
      todayMortality: Number(flockTotals.mortality_today ?? 0),
      birdSexBreakdown,
      totalEggsCollected: eggTotals.collected,
      availableEggs: eggTotals.closing,
      todayCollectedEggs: Number(todayEggs),
      todaySales: round2(Number(salesTotals.today_sales ?? 0)),
      monthSales: round2(report.sales.eggSalesAmount + report.sales.birdSalesAmount),
      totalSales: round2(Number(salesTotals.total_sales ?? 0)),
      todayIncome,
      monthIncome: report.finance.income,
      totalIncome,
      todayExpense,
      monthExpense: report.finance.expense,
      totalExpense,
      todayResult: round2(todayIncome - todayExpense),
      operatingResult: report.finance.operatingResult,
      totalResult: round2(totalIncome - totalExpense),
      inventoryValue: report.inventory.totalValue,
      inventoryByCategory: report.inventory.byCategory,
      sectionUsage,
      expenseByCategory,
      recentExpenses,
      eggReconciliation: { ...eggTotals, byGrade: eggStock },
      unreadNotifications: notifications.filter((n) => !n.read).length,
      overdueReminders: reminders.filter((r) => r.isOverdue).length,
      recentReminders: reminders.filter((r) => r.status !== 'completed').slice(0, 5),
      recentSales,
      notifications: notifications.slice(0, 5),
    };
  }
}

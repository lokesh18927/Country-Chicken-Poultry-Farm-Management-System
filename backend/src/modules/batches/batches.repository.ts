import { DatabaseClient } from '../../database/client.js';
import {
    BatchAuditAction,
    BatchAuditRecord,
    BatchRecord,
    BatchStatus,
    BirdTransactionRecord,
    BirdTransactionType,
    SexCategory,
} from './batches.types.js';

export interface BatchAggRow {
    batch_id: string;
    current_count: number;
    purchased_count: number;
    mortality_count: number;
    sold_count: number;
    transferred_in_count: number;
    transferred_out_count: number;
    adjusted_count: number;
  male_net: number;
  female_net: number;
  mixed_net: number;
  chick_net: number;
}

export class BatchesRepository {
    constructor(private readonly dbClient: DatabaseClient) { }

    withTransaction<T>(fn: () => T): T {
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

    findFarmInTenant(tenantId: string, farmId: string): { id: string; timezone: string } | null {
        const db = this.dbClient.getConnection();
        const row = db
            .prepare('SELECT id, timezone FROM farms WHERE tenant_id = ? AND id = ?')
            .get(tenantId, farmId) as { id: string; timezone: string } | undefined;
        return row ?? null;
    }

    findActorName(userId: string): string {
        const db = this.dbClient.getConnection();
        const row = db.prepare('SELECT name FROM users WHERE id = ?').get(userId) as
            | { name: string }
            | undefined;
        return row?.name ?? 'Unknown User';
    }

    createBatch(input: {
        id: string;
        tenantId: string;
        farmId: string;
        batchCode: string;
        breed: string;
        placementDate: string;
        openingQuantity: number;
        notes: string | null;
        createdByUserId: string;
        now: string;
    }): BatchRecord {
        const db = this.dbClient.getConnection();
        db.prepare(
            `INSERT INTO batches (
         id, tenant_id, farm_id, batch_code, breed, placement_date,
         opening_quantity, status, closed_date, notes, created_by_user_id, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NULL, ?, ?, ?, ?)`
        ).run(
            input.id,
            input.tenantId,
            input.farmId,
            input.batchCode,
            input.breed,
            input.placementDate,
            input.openingQuantity,
            input.notes,
            input.createdByUserId,
            input.now,
            input.now
        );
        return this.findBatchById(input.tenantId, input.id)!;
    }

    findBatchById(tenantId: string, batchId: string): BatchRecord | null {
        const db = this.dbClient.getConnection();
        const row = db
            .prepare('SELECT * FROM batches WHERE tenant_id = ? AND id = ?')
            .get(tenantId, batchId) as BatchRecord | undefined;
        return row ?? null;
    }

    findBatchByCode(tenantId: string, batchCode: string): BatchRecord | null {
        const db = this.dbClient.getConnection();
        const row = db
            .prepare('SELECT * FROM batches WHERE tenant_id = ? AND UPPER(batch_code) = UPPER(?)')
            .get(tenantId, batchCode) as BatchRecord | undefined;
        return row ?? null;
    }

    listBatches(
        tenantId: string,
        filters: {
            farmId?: string;
            allowedFarmIds?: readonly string[];
            status?: BatchStatus;
            search?: string;
        }
    ): BatchRecord[] {
        const db = this.dbClient.getConnection();
        const clauses: string[] = ['tenant_id = ?'];
        const params: (string | number)[] = [tenantId];

        if (filters.farmId) {
            clauses.push('farm_id = ?');
            params.push(filters.farmId);
        } else if (filters.allowedFarmIds && filters.allowedFarmIds.length > 0) {
            const placeholders = filters.allowedFarmIds.map(() => '?').join(', ');
            clauses.push(`farm_id IN (${placeholders})`);
            params.push(...filters.allowedFarmIds);
        }

        if (filters.status) {
            clauses.push('status = ?');
            params.push(filters.status);
        }

        if (filters.search) {
            const like = `%${filters.search}%`;
            clauses.push("(batch_code LIKE ? OR breed LIKE ? OR COALESCE(notes, '') LIKE ?)");
            params.push(like, like, like);
        }

        return db
            .prepare(
                `SELECT * FROM batches
         WHERE ${clauses.join(' AND ')}
         ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, placement_date DESC, created_at DESC`
            )
            .all(...params) as unknown as BatchRecord[];
    }

    updateBatchStatus(
        tenantId: string,
        batchId: string,
        status: BatchStatus,
        closedDate: string | null,
        now: string
    ): BatchRecord {
        const db = this.dbClient.getConnection();
        db.prepare(
            'UPDATE batches SET status = ?, closed_date = ?, updated_at = ? WHERE tenant_id = ? AND id = ?'
        ).run(status, closedDate, now, tenantId, batchId);
        return this.findBatchById(tenantId, batchId)!;
    }

    appendTransaction(input: {
        id: string;
        tenantId: string;
        farmId: string;
        batchId: string;
        type: BirdTransactionType;
        quantity: number;
        signedDelta: number;
        txDate: string;
        sexCategory?: SexCategory | null;
        sourceOrDestination?: string | null;
        transferGroupId?: string | null;
        reason: string;
        actorUserId: string;
        actorName: string;
        now: string;
    }): BirdTransactionRecord {
        const db = this.dbClient.getConnection();
        db.prepare(
            `INSERT INTO bird_stock_transactions (
         id, tenant_id, farm_id, batch_id, type, quantity, signed_delta, tx_date,
         sex_category, source_or_destination, transfer_group_id, reason, actor_user_id, actor_name, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
            input.id,
            input.tenantId,
            input.farmId,
            input.batchId,
            input.type,
            input.quantity,
            input.signedDelta,
            input.txDate,
            input.sexCategory ?? null,
            input.sourceOrDestination ?? null,
            input.transferGroupId ?? null,
            input.reason,
            input.actorUserId,
            input.actorName,
            input.now
        );
        return db
            .prepare('SELECT * FROM bird_stock_transactions WHERE tenant_id = ? AND id = ?')
            .get(input.tenantId, input.id) as unknown as BirdTransactionRecord;
    }

    getBatchCurrentCount(tenantId: string, batchId: string): number {
        const db = this.dbClient.getConnection();
        const row = db
            .prepare(
                'SELECT COALESCE(SUM(signed_delta), 0) AS total FROM bird_stock_transactions WHERE tenant_id = ? AND batch_id = ?'
            )
            .get(tenantId, batchId) as { total: number };
        return Number(row.total ?? 0);
    }

  getBatchSexCounts(
    tenantId: string,
    batchId: string
  ): { male: number; female: number; mixed: number; chick: number } {
    const db = this.dbClient.getConnection();
    const row = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN sex_category = 'male' THEN signed_delta ELSE 0 END), 0) AS male_net,
           COALESCE(SUM(CASE WHEN sex_category = 'female' THEN signed_delta ELSE 0 END), 0) AS female_net,
           COALESCE(SUM(CASE WHEN sex_category = 'mixed' OR sex_category IS NULL THEN signed_delta ELSE 0 END), 0) AS mixed_net,
           COALESCE(SUM(CASE WHEN sex_category = 'chick' THEN signed_delta ELSE 0 END), 0) AS chick_net
         FROM bird_stock_transactions
         WHERE tenant_id = ? AND batch_id = ?`
      )
      .get(tenantId, batchId) as {
      male_net: number;
      female_net: number;
      mixed_net: number;
      chick_net: number;
    };
    return {
      male: Number(row.male_net ?? 0),
      female: Number(row.female_net ?? 0),
      mixed: Number(row.mixed_net ?? 0),
      chick: Number(row.chick_net ?? 0),
    };
  }

    getBatchAggregates(tenantId: string, batchIds: string[]): Map<string, BatchAggRow> {
        const result = new Map<string, BatchAggRow>();
        if (batchIds.length === 0) return result;

        const db = this.dbClient.getConnection();
        const placeholders = batchIds.map(() => '?').join(', ');
        const rows = db
            .prepare(
                `SELECT
           batch_id,
           COALESCE(SUM(signed_delta), 0) AS current_count,
           COALESCE(SUM(CASE WHEN type = 'purchase' THEN quantity ELSE 0 END), 0) AS purchased_count,
           COALESCE(SUM(CASE WHEN type = 'mortality' THEN quantity ELSE 0 END), 0) AS mortality_count,
           COALESCE(SUM(CASE WHEN type = 'sale' THEN quantity ELSE 0 END), 0) AS sold_count,
           COALESCE(SUM(CASE WHEN type = 'transfer_in' THEN quantity ELSE 0 END), 0) AS transferred_in_count,
           COALESCE(SUM(CASE WHEN type = 'transfer_out' THEN quantity ELSE 0 END), 0) AS transferred_out_count,
           COALESCE(SUM(CASE WHEN type = 'adjustment' THEN signed_delta ELSE 0 END), 0) AS adjusted_count,
           COALESCE(SUM(CASE WHEN sex_category = 'male' THEN signed_delta ELSE 0 END), 0) AS male_net,
           COALESCE(SUM(CASE WHEN sex_category = 'female' THEN signed_delta ELSE 0 END), 0) AS female_net,
           COALESCE(SUM(CASE WHEN sex_category = 'mixed' OR sex_category IS NULL THEN signed_delta ELSE 0 END), 0) AS mixed_net,
           COALESCE(SUM(CASE WHEN sex_category = 'chick' THEN signed_delta ELSE 0 END), 0) AS chick_net
         FROM bird_stock_transactions
         WHERE tenant_id = ? AND batch_id IN (${placeholders})
         GROUP BY batch_id`
            )
            .all(tenantId, ...batchIds) as unknown as BatchAggRow[];

        for (const row of rows) {
            result.set(row.batch_id, row);
        }
        return result;
    }

    listTransactionsByBatch(tenantId: string, batchId: string): BirdTransactionRecord[] {
        const db = this.dbClient.getConnection();
        return db
            .prepare(
                `SELECT * FROM bird_stock_transactions
         WHERE tenant_id = ? AND batch_id = ?
         ORDER BY tx_date ASC, created_at ASC, id ASC`
            )
            .all(tenantId, batchId) as unknown as BirdTransactionRecord[];
    }

    appendAuditEvent(input: {
        id: string;
        tenantId: string;
        farmId: string;
        batchId: string | null;
        actorUserId: string;
        actorRole: string | null;
        action: BatchAuditAction;
        summary: string;
        reason?: string | null;
        beforeCount?: number | null;
        afterCount?: number | null;
        requestId?: string | null;
        now: string;
    }): void {
        const db = this.dbClient.getConnection();
        db.prepare(
            `INSERT INTO batch_audit_events (
         id, tenant_id, farm_id, batch_id, actor_user_id, actor_role,
         action, summary, reason, before_count, after_count, request_id, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
            input.id,
            input.tenantId,
            input.farmId,
            input.batchId,
            input.actorUserId,
            input.actorRole,
            input.action,
            input.summary,
            input.reason ?? null,
            input.beforeCount ?? null,
            input.afterCount ?? null,
            input.requestId ?? null,
            input.now
        );
    }

    listAuditByBatch(tenantId: string, batchId: string, limit = 100): BatchAuditRecord[] {
        const db = this.dbClient.getConnection();
        const clamped = Math.min(Math.max(1, limit), 200);
        return db
            .prepare(
                `SELECT * FROM batch_audit_events
         WHERE tenant_id = ? AND batch_id = ?
         ORDER BY created_at DESC
         LIMIT ?`
            )
            .all(tenantId, batchId, clamped) as unknown as BatchAuditRecord[];
    }
}


import {
    createConflictError,
    createForbiddenError,
    createNotFoundError,
} from '../../common/errors.js';
import { Logger } from '../../common/logger.js';
import { generateEntityId } from '../auth/auth.crypto.js';
import { RequestAuthContext } from '../auth/auth.types.js';
import { BatchAggRow, BatchesRepository } from './batches.repository.js';
import {
    CreateBatchInput,
    ReconcileBatchInput,
    RecordAdditionInput,
    RecordMortalityInput,
    SetSexSplitInput,
    TransferBirdsInput,
    UpdateBatchStatusInput,
} from './batches.schemas.js';
import {
    BatchAuditEventDto,
    BatchAuditRecord,
    BatchDto,
    BatchRecord,
    BatchStatsDto,
    BatchStatus,
    BirdTransactionDto,
} from './batches.types.js';

function mapStats(openingQuantity: number, agg: BatchAggRow | undefined): BatchStatsDto {
    const current = Number(agg?.current_count ?? 0);
    const purchased = Number(agg?.purchased_count ?? 0);
    const mortality = Number(agg?.mortality_count ?? 0);
    const sold = Number(agg?.sold_count ?? 0);
    const transferredIn = Number(agg?.transferred_in_count ?? 0);
    const transferredOut = Number(agg?.transferred_out_count ?? 0);
    const adjusted = Number(agg?.adjusted_count ?? 0);
    const totalBase = openingQuantity + purchased;
    const mortalityRate = totalBase > 0 ? Number(((mortality / totalBase) * 100).toFixed(1)) : 0;

    return {
        current,
        purchased,
        mortality,
        sold,
        transferredIn,
        transferredOut,
        adjusted,
        mortalityRate,
        sexCounts: {
            male: Math.max(0, Number(agg?.male_net ?? 0)),
            female: Math.max(0, Number(agg?.female_net ?? 0)),
            mixed: Math.max(0, Number(agg?.mixed_net ?? 0)),
            chick: Math.max(0, Number(agg?.chick_net ?? 0)),
        },
    };
}

function mapBatch(record: BatchRecord, agg: BatchAggRow | undefined): BatchDto {
    return {
        id: record.id,
        tenantId: record.tenant_id,
        farmId: record.farm_id,
        batchCode: record.batch_code,
        breed: record.breed,
        placementDate: record.placement_date,
        openingQuantity: record.opening_quantity,
        status: record.status,
        closedDate: record.closed_date,
        notes: record.notes,
        stats: mapStats(record.opening_quantity, agg),
        createdAt: record.created_at,
        updatedAt: record.updated_at,
    };
}

function mapAudit(record: BatchAuditRecord): BatchAuditEventDto {
    return {
        id: record.id,
        tenantId: record.tenant_id,
        farmId: record.farm_id,
        batchId: record.batch_id,
        actorUserId: record.actor_user_id,
        actorRole: record.actor_role,
        action: record.action,
        summary: record.summary,
        reason: record.reason,
        beforeCount: record.before_count,
        afterCount: record.after_count,
        requestId: record.request_id,
        createdAt: record.created_at,
    };
}

function isUniqueConstraintError(error: unknown): boolean {
    return (
        error instanceof Error &&
        (error.message.includes('UNIQUE constraint failed') ||
            error.message.includes('SQLITE_CONSTRAINT_UNIQUE'))
    );
}

function dateInTimezone(timezone: string): string {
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

export class BatchesService {
    constructor(
        private readonly repo: BatchesRepository,
        private readonly logger: Logger
    ) { }

    private assertFarmAccess(auth: RequestAuthContext, farmId: string): void {
        const isUnrestricted =
            auth.role === 'tenant_owner' || auth.role === 'super_admin' || auth.assignedFarmIds.length === 0;
        if (!isUnrestricted && !auth.assignedFarmIds.includes(farmId)) {
            throw createForbiddenError(
                'You do not have access to this farm.',
                'FARM_ACCESS_DENIED'
            );
        }
    }

    private requireBatchInScope(auth: RequestAuthContext, batchId: string): BatchRecord {
        const tenantId = auth.activeTenantId!;
        const batch = this.repo.findBatchById(tenantId, batchId);
        if (!batch) {
            throw createNotFoundError('Batch not found.');
        }
        this.assertFarmAccess(auth, batch.farm_id);
        return batch;
    }

    private buildBatchDto(tenantId: string, batch: BatchRecord): BatchDto {
        const aggs = this.repo.getBatchAggregates(tenantId, [batch.id]);
        return mapBatch(batch, aggs.get(batch.id));
    }

    listBatches(
        auth: RequestAuthContext,
        filters: { farmId?: string; status?: BatchStatus; search?: string }
    ): BatchDto[] {
        const tenantId = auth.activeTenantId!;
        if (filters.farmId) {
            this.assertFarmAccess(auth, filters.farmId);
            const farm = this.repo.findFarmInTenant(tenantId, filters.farmId);
            if (!farm) {
                throw createNotFoundError('Farm not found.');
            }
        }

        const unrestricted =
            auth.role === 'tenant_owner' || auth.role === 'super_admin' || auth.assignedFarmIds.length === 0;

        const batches = this.repo.listBatches(tenantId, {
            farmId: filters.farmId,
            allowedFarmIds: unrestricted ? undefined : auth.assignedFarmIds,
            status: filters.status,
            search: filters.search?.trim() || undefined,
        });

        const aggs = this.repo.getBatchAggregates(
            tenantId,
            batches.map((b) => b.id)
        );
        return batches.map((batch) => mapBatch(batch, aggs.get(batch.id)));
    }

    getBatch(auth: RequestAuthContext, batchId: string): BatchDto {
        const batch = this.requireBatchInScope(auth, batchId);
        return this.buildBatchDto(auth.activeTenantId!, batch);
    }

    createBatch(
        auth: RequestAuthContext,
        input: CreateBatchInput,
        requestId: string | null
    ): BatchDto {
        const tenantId = auth.activeTenantId!;
        this.assertFarmAccess(auth, input.farmId);

        const farm = this.repo.findFarmInTenant(tenantId, input.farmId);
        if (!farm) {
            throw createNotFoundError('Farm not found.');
        }

        if (this.repo.findBatchByCode(tenantId, input.batchCode)) {
            throw createConflictError(
                `Batch code ${input.batchCode} already exists in this organization.`,
                'DUPLICATE_BATCH_CODE',
                { batchCode: `Batch code ${input.batchCode} is already in use.` }
            );
        }

        const now = new Date().toISOString();
        const actorName = this.repo.findActorName(auth.userId);

        try {
            const created = this.repo.withTransaction(() => {
                const batch = this.repo.createBatch({
                    id: generateEntityId('bat'),
                    tenantId,
                    farmId: input.farmId,
                    batchCode: input.batchCode,
                    breed: input.breed,
                    placementDate: input.placementDate,
                    openingQuantity: input.openingQuantity,
                    notes: input.notes,
                    createdByUserId: auth.userId,
                    now,
                });

                const splitTotal = (input.maleCount ?? 0) + (input.femaleCount ?? 0);
                if (splitTotal > 0 && splitTotal === input.openingQuantity) {
                    if ((input.maleCount ?? 0) > 0) {
                        this.repo.appendTransaction({
                            id: generateEntityId('btx'),
                            tenantId,
                            farmId: input.farmId,
                            batchId: batch.id,
                            type: 'placement',
                            quantity: input.maleCount!,
                            signedDelta: input.maleCount!,
                            txDate: input.placementDate,
                            sexCategory: 'male',
                            reason: 'Opening batch placement (Male)',
                            actorUserId: auth.userId,
                            actorName,
                            now,
                        });
                    }
                    if ((input.femaleCount ?? 0) > 0) {
                        this.repo.appendTransaction({
                            id: generateEntityId('btx'),
                            tenantId,
                            farmId: input.farmId,
                            batchId: batch.id,
                            type: 'placement',
                            quantity: input.femaleCount!,
                            signedDelta: input.femaleCount!,
                            txDate: input.placementDate,
                            sexCategory: 'female',
                            reason: 'Opening batch placement (Female)',
                            actorUserId: auth.userId,
                            actorName,
                            now,
                        });
                    }
                } else {
                    this.repo.appendTransaction({
                        id: generateEntityId('btx'),
                        tenantId,
                        farmId: input.farmId,
                        batchId: batch.id,
                        type: 'placement',
                        quantity: input.openingQuantity,
                        signedDelta: input.openingQuantity,
                        txDate: input.placementDate,
                        sexCategory: 'mixed',
                        reason: 'Opening batch placement',
                        actorUserId: auth.userId,
                        actorName,
                        now,
                    });
                }

                this.repo.appendAuditEvent({
                    id: generateEntityId('baud'),
                    tenantId,
                    farmId: input.farmId,
                    batchId: batch.id,
                    actorUserId: auth.userId,
                    actorRole: auth.role,
                    action: 'BATCH_CREATED',
                    summary: `Created batch ${batch.batch_code} (${batch.breed}) with ${batch.opening_quantity} birds`,
                    beforeCount: 0,
                    afterCount: input.openingQuantity,
                    requestId,
                    now,
                });

                return batch;
            });

            this.logger.info('Batch created', {
                tenantId,
                farmId: created.farm_id,
                batchId: created.id,
                batchCode: created.batch_code,
                requestId,
            });

            return this.buildBatchDto(tenantId, created);
        } catch (error) {
            if (isUniqueConstraintError(error)) {
                throw createConflictError(
                    `Batch code ${input.batchCode} already exists in this organization.`,
                    'DUPLICATE_BATCH_CODE',
                    { batchCode: `Batch code ${input.batchCode} is already in use.` }
                );
            }
            throw error;
        }
    }

    recordMortality(
        auth: RequestAuthContext,
        batchId: string,
        input: RecordMortalityInput,
        requestId: string | null
    ): BatchDto {
        const tenantId = auth.activeTenantId!;
        const now = new Date().toISOString();
        const actorName = this.repo.findActorName(auth.userId);

        const updatedBatch = this.repo.withTransaction(() => {
            const batch = this.requireBatchInScope(auth, batchId);
            if (batch.status === 'closed') {
                throw createConflictError(
                    'Closed batch cannot accept mortality entries without being reopened.',
                    'BATCH_CLOSED'
                );
            }

            const available = this.repo.getBatchCurrentCount(tenantId, batch.id);
            if (input.quantity > available) {
                throw createConflictError(
                    `Mortality (${input.quantity}) cannot exceed available birds (${available}).`,
                    'INSUFFICIENT_BIRDS',
                    { quantity: `Only ${available} birds available in ${batch.batch_code}.` }
                );
            }

            const afterCount = available - input.quantity;
            this.repo.appendTransaction({
                id: generateEntityId('btx'),
                tenantId,
                farmId: batch.farm_id,
                batchId: batch.id,
                type: 'mortality',
                quantity: input.quantity,
                signedDelta: -input.quantity,
                txDate: input.date,
                sexCategory: input.sexCategory,
                reason: input.reason,
                actorUserId: auth.userId,
                actorName,
                now,
            });

            this.repo.appendAuditEvent({
                id: generateEntityId('baud'),
                tenantId,
                farmId: batch.farm_id,
                batchId: batch.id,
                actorUserId: auth.userId,
                actorRole: auth.role,
                action: 'BIRD_MORTALITY',
                summary: `Recorded mortality of ${input.quantity} birds (${input.sexCategory}) in ${batch.batch_code}`,
                reason: input.reason,
                beforeCount: available,
                afterCount,
                requestId,
                now,
            });

            return batch;
        });

        return this.buildBatchDto(tenantId, updatedBatch);
    }

    recordAddition(
        auth: RequestAuthContext,
        batchId: string,
        input: RecordAdditionInput,
        requestId: string | null
    ): BatchDto {
        const tenantId = auth.activeTenantId!;
        const now = new Date().toISOString();
        const actorName = this.repo.findActorName(auth.userId);

        const updatedBatch = this.repo.withTransaction(() => {
            const batch = this.requireBatchInScope(auth, batchId);
            if (batch.status === 'closed') {
                throw createConflictError(
                    'Closed batch cannot accept bird additions without being reopened.',
                    'BATCH_CLOSED'
                );
            }

            const beforeCount = this.repo.getBatchCurrentCount(tenantId, batch.id);
            const afterCount = beforeCount + input.quantity;

            this.repo.appendTransaction({
                id: generateEntityId('btx'),
                tenantId,
                farmId: batch.farm_id,
                batchId: batch.id,
                type: 'purchase',
                quantity: input.quantity,
                signedDelta: input.quantity,
                txDate: input.date,
                sexCategory: input.sexCategory,
                sourceOrDestination: input.sourceOrDestination,
                reason: input.reason,
                actorUserId: auth.userId,
                actorName,
                now,
            });

            this.repo.appendAuditEvent({
                id: generateEntityId('baud'),
                tenantId,
                farmId: batch.farm_id,
                batchId: batch.id,
                actorUserId: auth.userId,
                actorRole: auth.role,
                action: 'BIRD_PURCHASE',
                summary: `Added ${input.quantity} birds (${input.sexCategory}) to ${batch.batch_code}`,
                reason: input.reason,
                beforeCount,
                afterCount,
                requestId,
                now,
            });

            return batch;
        });

        return this.buildBatchDto(tenantId, updatedBatch);
    }

    transferBirds(
        auth: RequestAuthContext,
        sourceBatchId: string,
        input: TransferBirdsInput,
        requestId: string | null
    ): { sourceBatch: BatchDto; targetBatch: BatchDto; transferGroupId: string } {
        if (sourceBatchId === input.targetBatchId) {
            throw createConflictError(
                'Source and destination batches must be different.',
                'INVALID_TRANSFER',
                { targetBatchId: 'Select a different destination batch.' }
            );
        }

        const tenantId = auth.activeTenantId!;
        const now = new Date().toISOString();
        const actorName = this.repo.findActorName(auth.userId);
        const transferGroupId = generateEntityId('trf');

        const { source, target } = this.repo.withTransaction(() => {
            const src = this.requireBatchInScope(auth, sourceBatchId);
            const dst = this.requireBatchInScope(auth, input.targetBatchId);

            if (src.status === 'closed' || dst.status === 'closed') {
                throw createConflictError(
                    'Both source and destination batches must be active for transfer.',
                    'BATCH_CLOSED'
                );
            }

            const srcBefore = this.repo.getBatchCurrentCount(tenantId, src.id);
            if (input.quantity > srcBefore) {
                throw createConflictError(
                    `Transfer (${input.quantity}) exceeds available birds (${srcBefore}) in ${src.batch_code}.`,
                    'INSUFFICIENT_BIRDS',
                    { quantity: `Only ${srcBefore} birds available in ${src.batch_code}.` }
                );
            }

            const dstBefore = this.repo.getBatchCurrentCount(tenantId, dst.id);

            this.repo.appendTransaction({
                id: generateEntityId('btx'),
                tenantId,
                farmId: src.farm_id,
                batchId: src.id,
                type: 'transfer_out',
                quantity: input.quantity,
                signedDelta: -input.quantity,
                txDate: input.date,
                sourceOrDestination: dst.batch_code,
                transferGroupId,
                reason: input.reason,
                actorUserId: auth.userId,
                actorName,
                now,
            });

            this.repo.appendTransaction({
                id: generateEntityId('btx'),
                tenantId,
                farmId: dst.farm_id,
                batchId: dst.id,
                type: 'transfer_in',
                quantity: input.quantity,
                signedDelta: input.quantity,
                txDate: input.date,
                sourceOrDestination: src.batch_code,
                transferGroupId,
                reason: input.reason,
                actorUserId: auth.userId,
                actorName,
                now,
            });

            this.repo.appendAuditEvent({
                id: generateEntityId('baud'),
                tenantId,
                farmId: src.farm_id,
                batchId: src.id,
                actorUserId: auth.userId,
                actorRole: auth.role,
                action: 'BIRD_TRANSFER',
                summary: `Transferred ${input.quantity} birds from ${src.batch_code} to ${dst.batch_code}`,
                reason: input.reason,
                beforeCount: srcBefore,
                afterCount: srcBefore - input.quantity,
                requestId,
                now,
            });

            this.repo.appendAuditEvent({
                id: generateEntityId('baud'),
                tenantId,
                farmId: dst.farm_id,
                batchId: dst.id,
                actorUserId: auth.userId,
                actorRole: auth.role,
                action: 'BIRD_TRANSFER',
                summary: `Received ${input.quantity} birds into ${dst.batch_code} from ${src.batch_code}`,
                reason: input.reason,
                beforeCount: dstBefore,
                afterCount: dstBefore + input.quantity,
                requestId,
                now,
            });

            return { source: src, target: dst };
        });

        return {
            sourceBatch: this.buildBatchDto(tenantId, source),
            targetBatch: this.buildBatchDto(tenantId, target),
            transferGroupId,
        };
    }

    reconcileBatch(
        auth: RequestAuthContext,
        batchId: string,
        input: ReconcileBatchInput,
        requestId: string | null
    ): { batch: BatchDto; variance: number; adjusted: boolean } {
        const tenantId = auth.activeTenantId!;
        const now = new Date().toISOString();
        const actorName = this.repo.findActorName(auth.userId);

        const outcome = this.repo.withTransaction(() => {
            const batch = this.requireBatchInScope(auth, batchId);
            if (batch.status === 'closed') {
                throw createConflictError(
                    'Reopen the batch before performing a physical stock reconciliation.',
                    'BATCH_CLOSED'
                );
            }

            const systemCount = this.repo.getBatchCurrentCount(tenantId, batch.id);
            const variance = input.countedQuantity - systemCount;

            if (variance === 0) {
                return { batch, variance: 0, adjusted: false };
            }

            this.repo.appendTransaction({
                id: generateEntityId('btx'),
                tenantId,
                farmId: batch.farm_id,
                batchId: batch.id,
                type: 'adjustment',
                quantity: Math.abs(variance),
                signedDelta: variance,
                txDate: input.date,
                reason: `Physical reconciliation (${systemCount} -> ${input.countedQuantity}): ${input.reason}`,
                actorUserId: auth.userId,
                actorName,
                now,
            });

            this.repo.appendAuditEvent({
                id: generateEntityId('baud'),
                tenantId,
                farmId: batch.farm_id,
                batchId: batch.id,
                actorUserId: auth.userId,
                actorRole: auth.role,
                action: 'BIRD_STOCK_ADJUSTMENT',
                summary: `Reconciled ${batch.batch_code} from ${systemCount} to ${input.countedQuantity} (variance ${variance > 0 ? '+' : ''}${variance})`,
                reason: input.reason,
                beforeCount: systemCount,
                afterCount: input.countedQuantity,
                requestId,
                now,
            });

            return { batch, variance, adjusted: true };
        });

        return {
            batch: this.buildBatchDto(tenantId, outcome.batch),
            variance: outcome.variance,
            adjusted: outcome.adjusted,
        };
    }

    setSexSplit(
        auth: RequestAuthContext,
        batchId: string,
        input: SetSexSplitInput,
        requestId: string | null
    ): BatchDto {
        const tenantId = auth.activeTenantId!;
        const now = new Date().toISOString();
        const actorName = this.repo.findActorName(auth.userId);
        const groupId = generateEntityId('splt');

        const updatedBatch = this.repo.withTransaction(() => {
            const batch = this.requireBatchInScope(auth, batchId);
            if (batch.status === 'closed') {
                throw createConflictError(
                    'Reopen the batch before updating Male / Female counts.',
                    'BATCH_CLOSED'
                );
            }

            const totalLive = this.repo.getBatchCurrentCount(tenantId, batch.id);
            if (input.maleCount + input.femaleCount !== totalLive) {
                throw createConflictError(
                    `Male (${input.maleCount}) + Female (${input.femaleCount}) must equal current live birds (${totalLive}).`,
                    'SEX_SPLIT_MISMATCH',
                    {
                        maleCount: `Total must equal ${totalLive} live birds (currently ${input.maleCount + input.femaleCount}).`,
                    }
                );
            }

            // Use raw signed net per category so prior mortality/sale deductions are respected cleanly.
            const raw = this.repo.getBatchSexCounts(tenantId, batch.id);
            const deltas: Array<{ sex: 'male' | 'female' | 'mixed' | 'chick'; delta: number }> = [
                { sex: 'male', delta: input.maleCount - raw.male },
                { sex: 'female', delta: input.femaleCount - raw.female },
                { sex: 'mixed', delta: -raw.mixed },
                { sex: 'chick', delta: -raw.chick },
            ];

            for (const entry of deltas) {
                if (entry.delta === 0) continue;
                this.repo.appendTransaction({
                    id: generateEntityId('btx'),
                    tenantId,
                    farmId: batch.farm_id,
                    batchId: batch.id,
                    type: 'adjustment',
                    quantity: Math.abs(entry.delta),
                    signedDelta: entry.delta,
                    txDate: input.date,
                    sexCategory: entry.sex,
                    transferGroupId: groupId,
                    reason: `M/F classification (M: ${input.maleCount}, F: ${input.femaleCount}) — ${input.reason}`,
                    actorUserId: auth.userId,
                    actorName,
                    now,
                });
            }

            this.repo.appendAuditEvent({
                id: generateEntityId('baud'),
                tenantId,
                farmId: batch.farm_id,
                batchId: batch.id,
                actorUserId: auth.userId,
                actorRole: auth.role,
                action: 'BIRD_STOCK_ADJUSTMENT',
                summary: `Set Male/Female split on ${batch.batch_code}: Male ${input.maleCount}, Female ${input.femaleCount} (Total ${totalLive})`,
                reason: input.reason,
                beforeCount: totalLive,
                afterCount: totalLive,
                requestId,
                now,
            });

            return batch;
        });

        return this.buildBatchDto(tenantId, updatedBatch);
    }

    updateBatchStatus(
        auth: RequestAuthContext,
        batchId: string,
        input: UpdateBatchStatusInput,
        requestId: string | null
    ): BatchDto {
        const tenantId = auth.activeTenantId!;
        const now = new Date().toISOString();

        const updated = this.repo.withTransaction(() => {
            const batch = this.requireBatchInScope(auth, batchId);
            if (batch.status === input.status) {
                return batch;
            }

            const farm = this.repo.findFarmInTenant(tenantId, batch.farm_id);
            const closedDate =
                input.status === 'closed' ? dateInTimezone(farm?.timezone ?? 'Asia/Kolkata') : null;
            const saved = this.repo.updateBatchStatus(tenantId, batch.id, input.status, closedDate, now);
            const currentCount = this.repo.getBatchCurrentCount(tenantId, batch.id);

            this.repo.appendAuditEvent({
                id: generateEntityId('baud'),
                tenantId,
                farmId: batch.farm_id,
                batchId: batch.id,
                actorUserId: auth.userId,
                actorRole: auth.role,
                action: input.status === 'closed' ? 'BATCH_CLOSED' : 'BATCH_REOPENED',
                summary: `Changed batch ${batch.batch_code} status from ${batch.status} to ${input.status}`,
                reason: input.reason,
                beforeCount: currentCount,
                afterCount: currentCount,
                requestId,
                now,
            });

            return saved;
        });

        return this.buildBatchDto(tenantId, updated);
    }

    getBatchLedger(auth: RequestAuthContext, batchId: string): {
        batch: BatchDto;
        transactions: BirdTransactionDto[];
    } {
        const tenantId = auth.activeTenantId!;
        const batch = this.requireBatchInScope(auth, batchId);
        const rows = this.repo.listTransactionsByBatch(tenantId, batch.id);

        let running = 0;
        const transactions: BirdTransactionDto[] = rows.map((tx) => {
            running += tx.signed_delta;
            return {
                id: tx.id,
                tenantId: tx.tenant_id,
                farmId: tx.farm_id,
                batchId: tx.batch_id,
                type: tx.type,
                quantity: tx.quantity,
                signedDelta: tx.signed_delta,
                balanceAfter: running,
                date: tx.tx_date,
                sexCategory: tx.sex_category,
                sourceOrDestination: tx.source_or_destination,
                transferGroupId: tx.transfer_group_id,
                reason: tx.reason,
                actorName: tx.actor_name,
                createdAt: tx.created_at,
            };
        });

        transactions.reverse();

        return {
            batch: this.buildBatchDto(tenantId, batch),
            transactions,
        };
    }

    getBatchAudit(auth: RequestAuthContext, batchId: string, limit = 100): BatchAuditEventDto[] {
        const batch = this.requireBatchInScope(auth, batchId);
        return this.repo.listAuditByBatch(auth.activeTenantId!, batch.id, limit).map(mapAudit);
    }
}


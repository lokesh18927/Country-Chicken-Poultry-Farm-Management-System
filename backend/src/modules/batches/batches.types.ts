export type BatchStatus = 'active' | 'closed';

export type BirdTransactionType =
    | 'placement'
    | 'purchase'
    | 'mortality'
    | 'sale'
    | 'transfer_out'
    | 'transfer_in'
    | 'adjustment';

export type SexCategory = 'mixed' | 'female' | 'male' | 'chick';

export type BatchAuditAction =
    | 'BATCH_CREATED'
    | 'BIRD_PURCHASE'
    | 'BIRD_MORTALITY'
    | 'BIRD_TRANSFER'
    | 'BIRD_STOCK_ADJUSTMENT'
    | 'BATCH_CLOSED'
    | 'BATCH_REOPENED';

export interface BatchRecord {
    id: string;
    tenant_id: string;
    farm_id: string;
    batch_code: string;
    breed: string;
    placement_date: string;
    opening_quantity: number;
    status: BatchStatus;
    closed_date: string | null;
    notes: string | null;
    created_by_user_id: string | null;
    created_at: string;
    updated_at: string;
}

export interface BirdTransactionRecord {
    id: string;
    tenant_id: string;
    farm_id: string;
    batch_id: string;
    type: BirdTransactionType;
    quantity: number;
    signed_delta: number;
    tx_date: string;
    sex_category: SexCategory | null;
    source_or_destination: string | null;
    transfer_group_id: string | null;
    reason: string;
    actor_user_id: string | null;
    actor_name: string;
    created_at: string;
}

export interface BatchAuditRecord {
    id: string;
    tenant_id: string;
    farm_id: string;
    batch_id: string | null;
    actor_user_id: string | null;
    actor_role: string | null;
    action: BatchAuditAction;
    summary: string;
    reason: string | null;
    before_count: number | null;
    after_count: number | null;
    request_id: string | null;
    created_at: string;
}

export interface BatchSexCountsDto {
    male: number;
    female: number;
    mixed: number;
    chick: number;
}

export interface BatchStatsDto {
    current: number;
    purchased: number;
    mortality: number;
    sold: number;
    transferredIn: number;
    transferredOut: number;
    adjusted: number;
    mortalityRate: number;
    sexCounts: BatchSexCountsDto;
}

export interface BatchDto {
    id: string;
    tenantId: string;
    farmId: string;
    batchCode: string;
    breed: string;
    placementDate: string;
    openingQuantity: number;
    status: BatchStatus;
    closedDate: string | null;
    notes: string | null;
    stats: BatchStatsDto;
    createdAt: string;
    updatedAt: string;
}

export interface BirdTransactionDto {
    id: string;
    tenantId: string;
    farmId: string;
    batchId: string;
    type: BirdTransactionType;
    quantity: number;
    signedDelta: number;
    balanceAfter: number;
    date: string;
    sexCategory: SexCategory | null;
    sourceOrDestination: string | null;
    transferGroupId: string | null;
    reason: string;
    actorName: string;
    createdAt: string;
}

export interface BatchAuditEventDto {
    id: string;
    tenantId: string;
    farmId: string;
    batchId: string | null;
    actorUserId: string | null;
    actorRole: string | null;
    action: BatchAuditAction;
    summary: string;
    reason: string | null;
    beforeCount: number | null;
    afterCount: number | null;
    requestId: string | null;
    createdAt: string;
}


import { apiRequest } from './apiClient';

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
  sexCounts?: BatchSexCountsDto;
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
  action: string;
  summary: string;
  reason: string | null;
  beforeCount: number | null;
  afterCount: number | null;
  requestId: string | null;
  createdAt: string;
}

export const batchesApi = {
  list: (params: { farmId?: string; status?: BatchStatus; search?: string } = {}) => {
    const query = new URLSearchParams();
    if (params.farmId) query.set('farmId', params.farmId);
    if (params.status) query.set('status', params.status);
    if (params.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString();
    return apiRequest<{ batches: BatchDto[] }>(`/batches${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },

  getById: (batchId: string) =>
    apiRequest<{ batch: BatchDto }>(`/batches/${encodeURIComponent(batchId)}`, { method: 'GET' }),

  create: (payload: {
    farmId: string;
    batchCode: string;
    breed: string;
    placementDate: string;
    openingQuantity: number;
    maleCount?: number;
    femaleCount?: number;
    notes?: string;
  }) => apiRequest<{ batch: BatchDto }>('/batches', { method: 'POST', body: payload }),

  recordMortality: (
    batchId: string,
    payload: {
      date: string;
      quantity: number;
      sexCategory: SexCategory;
      reason: string;
    }
  ) =>
    apiRequest<{ batch: BatchDto }>(`/batches/${encodeURIComponent(batchId)}/mortality`, {
      method: 'POST',
      body: payload,
    }),

  recordAddition: (
    batchId: string,
    payload: {
      date: string;
      quantity: number;
      sexCategory: SexCategory;
      sourceOrDestination?: string;
      reason: string;
    }
  ) =>
    apiRequest<{ batch: BatchDto }>(`/batches/${encodeURIComponent(batchId)}/additions`, {
      method: 'POST',
      body: payload,
    }),

  transfer: (
    sourceBatchId: string,
    payload: {
      targetBatchId: string;
      date: string;
      quantity: number;
      reason: string;
    }
  ) =>
    apiRequest<{ sourceBatch: BatchDto; targetBatch: BatchDto; transferGroupId: string }>(
      `/batches/${encodeURIComponent(sourceBatchId)}/transfer`,
      { method: 'POST', body: payload }
    ),

  reconcile: (
    batchId: string,
    payload: {
      date: string;
      countedQuantity: number;
      reason: string;
    }
  ) =>
    apiRequest<{ batch: BatchDto; variance: number; adjusted: boolean }>(
      `/batches/${encodeURIComponent(batchId)}/reconcile`,
      { method: 'POST', body: payload }
    ),

  setSexSplit: (
    batchId: string,
    payload: {
      date: string;
      maleCount: number;
      femaleCount: number;
      reason?: string;
    }
  ) =>
    apiRequest<{ batch: BatchDto }>(
      `/batches/${encodeURIComponent(batchId)}/sex-split`,
      { method: 'POST', body: payload }
    ),

  updateStatus: (batchId: string, payload: { status: BatchStatus; reason: string }) =>
    apiRequest<{ batch: BatchDto }>(`/batches/${encodeURIComponent(batchId)}/status`, {
      method: 'PATCH',
      body: payload,
    }),

  ledger: (batchId: string) =>
    apiRequest<{ batch: BatchDto; transactions: BirdTransactionDto[] }>(
      `/batches/${encodeURIComponent(batchId)}/ledger`,
      { method: 'GET' }
    ),

  audit: (batchId: string, limit = 100) =>
    apiRequest<{ events: BatchAuditEventDto[] }>(
      `/batches/${encodeURIComponent(batchId)}/audit?limit=${encodeURIComponent(limit)}`,
      { method: 'GET' }
    ),
};

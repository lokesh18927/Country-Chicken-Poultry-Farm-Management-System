import { apiRequest } from './apiClient';
import type {
  EggGrade,
  InventoryCategory,
  PaymentMode,
  PaymentStatus,
} from '../types/poultry';

export interface HealthEventDto {
  id: string;
  farmId: string;
  batchId: string;
  date: string;
  category: 'vaccination' | 'deworming' | 'supplement' | 'observation';
  title: string;
  notes: string;
  actorName: string;
  createdAt: string;
}

export interface ReminderDto {
  id: string;
  farmId: string;
  batchId: string | null;
  title: string;
  category: 'vaccination' | 'fodder_harvest' | 'stock_check' | 'general';
  dueDate: string;
  status: 'pending' | 'completed' | 'rescheduled';
  rescheduleReason: string | null;
  completedAt: string | null;
  actorName: string;
  isOverdue: boolean;
}

export interface InventoryItemDto {
  id: string;
  farmId: string;
  category: InventoryCategory;
  name: string;
  unit: string;
  reorderLevel: number;
  unitCost: number;
  batchNumber: string | null;
  expiryDate: string | null;
  balance: number;
  stockValue: number;
  isLowStock: boolean;
  isExpired: boolean;
}

export interface InventoryTransactionDto {
  id: string;
  farmId: string;
  itemId: string;
  category: InventoryCategory;
  type: 'purchase' | 'issue' | 'adjustment' | 'production_output';
  quantity: number;
  signedDelta: number;
  unit: string;
  rate: number;
  totalCost: number;
  date: string;
  batchId: string | null;
  supplierId: string | null;
  reason: string | null;
  actorName: string;
  createdAt: string;
}

export interface HydroponicBatchDto {
  id: string;
  farmId: string;
  batchCode: string;
  grainType: string;
  rawInputKg: number;
  expectedYieldKg: number;
  actualYieldKg: number | null;
  issuedKg: number;
  remainingKg: number;
  seedCost: number;
  startDate: string;
  expectedReadyDate: string;
  readyDate: string | null;
  status: 'growing' | 'ready' | 'depleted';
  linkedItemId: string;
}

export interface EggStockByGradeDto {
  standard: { collected: number; sold: number; adjusted: number; available: number };
  large: { collected: number; sold: number; adjusted: number; available: number };
  pullet: { collected: number; sold: number; adjusted: number; available: number };
  hatching: { collected: number; sold: number; adjusted: number; available: number };
}

export interface EggCollectionDto {
  id: string;
  farmId: string;
  batchId: string;
  date: string;
  grade: EggGrade;
  quantity: number;
  actorName: string;
  createdAt: string;
}

export interface EggAdjustmentDto {
  id: string;
  farmId: string;
  date: string;
  grade: EggGrade;
  quantity: number;
  reason: 'broken' | 'damaged' | 'self_consumed' | 'reconciliation';
  notes: string;
  actorName: string;
  createdAt: string;
}

export interface ContactDto {
  id: string;
  farmId: string;
  kind: 'customer' | 'supplier';
  name: string;
  phone: string;
  address: string | null;
  gstOrNote: string | null;
  status: 'active' | 'inactive';
  totalSalesAmount: number;
}

export interface SaleInvoiceDto {
  id: string;
  farmId: string;
  invoiceNumber: string;
  idempotencyKey: string;
  saleType: 'eggs' | 'birds';
  date: string;
  customerId: string;
  customerName: string;
  eggGrade: EggGrade | null;
  batchId: string | null;
  batchCode: string | null;
  birdSaleMethod: 'count' | 'weight' | null;
  birdSexCategory: 'mixed' | 'female' | 'male' | 'chick' | null;
  weightKg: number | null;
  quantity: number;
  unitLabel: string;
  rate: number;
  discount: number;
  totalAmount: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  paymentReference: string | null;
  invoiceStatus: 'confirmed' | 'cancelled';
  cancellationReason: string | null;
  actorName: string;
  createdAt: string;
}

export interface ManureSaleDto {
  id: string;
  farmId: string;
  customerName: string;
  totalBags: number;
  pricePerBag: number;
  totalAmount: number;
  saleDate: string;
  paymentStatus: 'paid' | 'pending';
  actorName: string;
  createdAt: string;
}

export interface ManureSalesSummaryDto {
  totalBags: number;
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
}

export interface FinancialEntryDto {
  id: string;
  farmId: string;
  kind: 'expense' | 'income' | 'reversal';
  category: string;
  date: string;
  amount: number;
  paymentMode: PaymentMode;
  batchId: string | null;
  referenceId: string | null;
  description: string;
  reason: string | null;
  reversedEntryId: string | null;
  isReversed: boolean;
  actorName: string;
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  farmId: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'low_stock' | 'expired_medicine' | 'vaccination_due' | 'payment_pending' | 'system';
  title: string;
  message: string;
  read: boolean;
  dismissed: boolean;
  sourceKey: string | null;
  createdAt: string;
}

export interface ReportSummaryDto {
  farmId: string;
  fromDate: string;
  toDate: string;
  generatedAt: string;
  timezone: string;
  finance: {
    income: number;
    expense: number;
    operatingResult: number;
    byCategory: Array<{ category: string; kind: 'income' | 'expense'; total: number }>;
  };
  sales: {
    invoiceCount: number;
    eggSalesAmount: number;
    birdSalesAmount: number;
    paidAmount: number;
    pendingAmount: number;
  };
  eggs: {
    opening: number;
    collected: number;
    sold: number;
    adjusted: number;
    closing: number;
    byGrade: EggStockByGradeDto;
  };
  inventory: {
    byCategory: Record<InventoryCategory, number>;
    totalValue: number;
    lowStockCount: number;
    expiredMedicineCount: number;
  };
  flock: {
    activeBatches: number;
    liveBirds: number;
    periodMortality: number;
  };
}

export interface ExpenseCategorySummaryDto {
  category: string;
  today: number;
  month: number;
  total: number;
}

export interface SectionUsageSummaryDto {
  category: InventoryCategory;
  unit: string;
  purchasedTodayQty: number;
  purchasedTodayCost: number;
  usedTodayQty: number;
  usedTodayValue: number;
  usedMonthQty: number;
  usedMonthValue: number;
  stockQty: number;
  stockValue: number;
  expenseToday: number;
  expenseMonth: number;
  expenseTotal: number;
}

export interface BirdSexCountsDto {
  male: number;
  female: number;
  mixed: number;
  chick: number;
}

export interface BirdSexBreakdownDto {
  live: BirdSexCountsDto;
  placed: BirdSexCountsDto;
  sold: BirdSexCountsDto;
  mortality: BirdSexCountsDto;
  todayMortality: BirdSexCountsDto;
  monthMortality: BirdSexCountsDto;
}

export interface DashboardDto {
  farmId: string;
  today: string;
  liveBirds: number;
  activeBatches: number;
  totalBirdsPlaced: number;
  totalBirdsSold: number;
  totalMortality: number;
  monthMortality: number;
  todayMortality: number;
  birdSexBreakdown: BirdSexBreakdownDto;
  totalEggsCollected: number;
  availableEggs: number;
  todayCollectedEggs: number;
  todaySales: number;
  monthSales: number;
  totalSales: number;
  todayIncome: number;
  monthIncome: number;
  totalIncome: number;
  todayExpense: number;
  monthExpense: number;
  totalExpense: number;
  todayResult: number;
  operatingResult: number;
  totalResult: number;
  inventoryValue: number;
  inventoryByCategory: Record<InventoryCategory, number>;
  sectionUsage: SectionUsageSummaryDto[];
  expenseByCategory: ExpenseCategorySummaryDto[];
  recentExpenses: FinancialEntryDto[];
  eggReconciliation: {
    collected: number;
    sold: number;
    adjusted: number;
    closing: number;
    byGrade: EggStockByGradeDto;
  };
  unreadNotifications: number;
  overdueReminders: number;
  recentReminders: ReminderDto[];
  recentSales: SaleInvoiceDto[];
  notifications: NotificationDto[];
}

export const operationsApi = {
  // Health & Reminders
  listHealth: (farmId: string) =>
    apiRequest<{ events: HealthEventDto[]; reminders: ReminderDto[] }>(
      `/health-records?farmId=${encodeURIComponent(farmId)}`
    ),
  createHealthEvent: (payload: {
    farmId: string;
    batchId: string;
    date: string;
    category: HealthEventDto['category'];
    title: string;
    notes: string;
    nextReminderDate?: string;
    nextReminderTitle?: string;
  }) =>
    apiRequest<{ event: HealthEventDto; reminder: ReminderDto | null }>('/health-records', {
      method: 'POST',
      body: payload,
    }),
  createReminder: (payload: {
    farmId: string;
    batchId?: string;
    title: string;
    category: ReminderDto['category'];
    dueDate: string;
  }) => apiRequest<{ reminder: ReminderDto }>('/reminders', { method: 'POST', body: payload }),
  completeReminder: (id: string) =>
    apiRequest<{ reminder: ReminderDto }>(`/reminders/${encodeURIComponent(id)}/complete`, {
      method: 'PATCH',
    }),
  rescheduleReminder: (id: string, dueDate: string, reason: string) =>
    apiRequest<{ reminder: ReminderDto }>(`/reminders/${encodeURIComponent(id)}/reschedule`, {
      method: 'PATCH',
      body: { dueDate, reason },
    }),

  // Inventory & Hydroponics
  listInventory: (farmId: string) =>
    apiRequest<{
      items: InventoryItemDto[];
      transactions: InventoryTransactionDto[];
      hydroponicBatches: HydroponicBatchDto[];
      categoryValues: Record<InventoryCategory, number>;
      totalValue: number;
    }>(`/inventory?farmId=${encodeURIComponent(farmId)}`),
  createInventoryItem: (payload: {
    farmId: string;
    category: InventoryCategory;
    name: string;
    unit: string;
    reorderLevel: number;
    unitCost: number;
    batchNumber?: string;
    expiryDate?: string;
  }) =>
    apiRequest<{ item: InventoryItemDto }>('/inventory/items', { method: 'POST', body: payload }),
  purchaseInventory: (
    itemId: string,
    payload: {
      date: string;
      quantity: number;
      rate: number;
      supplierId?: string;
      paymentMode: PaymentMode;
      recordExpense: boolean;
      batchNumber?: string;
      expiryDate?: string;
    }
  ) =>
    apiRequest<{ item: InventoryItemDto }>(
      `/inventory/items/${encodeURIComponent(itemId)}/purchase`,
      { method: 'POST', body: payload }
    ),
  issueInventory: (
    itemId: string,
    payload: {
      date: string;
      quantity: number;
      batchId?: string;
      reason: string;
      allowExpiredOverride?: boolean;
    }
  ) =>
    apiRequest<{ item: InventoryItemDto }>(
      `/inventory/items/${encodeURIComponent(itemId)}/issue`,
      { method: 'POST', body: payload }
    ),
  adjustInventory: (
    itemId: string,
    payload: { date: string; signedDelta: number; reason: string }
  ) =>
    apiRequest<{ item: InventoryItemDto }>(
      `/inventory/items/${encodeURIComponent(itemId)}/adjust`,
      { method: 'POST', body: payload }
    ),
  startHydro: (payload: {
    farmId: string;
    batchCode: string;
    grainType: string;
    rawInputKg: number;
    expectedYieldKg: number;
    seedCost: number;
    startDate: string;
    expectedReadyDate: string;
    linkedItemId: string;
  }) =>
    apiRequest<{ batch: HydroponicBatchDto }>('/hydroponics', { method: 'POST', body: payload }),
  completeHydro: (hydroId: string, readyDate: string, actualYieldKg: number) =>
    apiRequest<{ batch: HydroponicBatchDto }>(
      `/hydroponics/${encodeURIComponent(hydroId)}/complete`,
      { method: 'PATCH', body: { readyDate, actualYieldKg } }
    ),
  issueHydro: (
    hydroId: string,
    payload: { date: string; quantityKg: number; batchId?: string; reason: string }
  ) =>
    apiRequest<{ batch: HydroponicBatchDto }>(`/hydroponics/${encodeURIComponent(hydroId)}/issue`, {
      method: 'POST',
      body: payload,
    }),

  // Eggs
  listEggs: (farmId: string) =>
    apiRequest<{
      stockByGrade: EggStockByGradeDto;
      collections: EggCollectionDto[];
      adjustments: EggAdjustmentDto[];
    }>(`/eggs?farmId=${encodeURIComponent(farmId)}`),
  collectEggs: (payload: {
    farmId: string;
    batchId: string;
    date: string;
    grade: EggGrade;
    quantity: number;
  }) =>
    apiRequest<{ collection: EggCollectionDto }>('/eggs/collections', {
      method: 'POST',
      body: payload,
    }),
  adjustEggs: (payload: {
    farmId: string;
    date: string;
    grade: EggGrade;
    quantity: number;
    reason: EggAdjustmentDto['reason'];
    notes: string;
  }) =>
    apiRequest<{ adjustment: EggAdjustmentDto }>('/eggs/adjustments', {
      method: 'POST',
      body: payload,
    }),

  // Contacts
  listContacts: (farmId: string, kind?: 'customer' | 'supplier', search?: string) => {
    const q = new URLSearchParams({ farmId });
    if (kind) q.set('kind', kind);
    if (search?.trim()) q.set('search', search.trim());
    return apiRequest<{ contacts: ContactDto[] }>(`/contacts?${q.toString()}`);
  },
  createContact: (payload: {
    farmId: string;
    kind: 'customer' | 'supplier';
    name: string;
    phone: string;
    address?: string;
    gstOrNote?: string;
  }) => apiRequest<{ contact: ContactDto }>('/contacts', { method: 'POST', body: payload }),

  // Sales
  listSales: (farmId: string) =>
    apiRequest<{ sales: SaleInvoiceDto[] }>(`/sales?farmId=${encodeURIComponent(farmId)}`),
  createSale: (payload: {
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
  }) =>
    apiRequest<{ invoice: SaleInvoiceDto; duplicate: boolean }>('/sales', {
      method: 'POST',
      body: payload,
    }),
  updateSalePayment: (saleId: string, paymentStatus: PaymentStatus, paymentReference?: string) =>
    apiRequest<{ invoice: SaleInvoiceDto }>(`/sales/${encodeURIComponent(saleId)}/payment`, {
      method: 'PATCH',
      body: { paymentStatus, paymentReference },
    }),
  cancelSale: (saleId: string, reason: string) =>
    apiRequest<{ invoice: SaleInvoiceDto }>(`/sales/${encodeURIComponent(saleId)}/cancel`, {
      method: 'POST',
      body: { reason },
    }),

  // Manure Sales
  listManureSales: (farmId: string) =>
    apiRequest<{ sales: ManureSaleDto[]; summary: ManureSalesSummaryDto }>(
      `/manure-sales?farmId=${encodeURIComponent(farmId)}`
    ),
  createManureSale: (payload: {
    farmId: string;
    customerName: string;
    totalBags: number;
    pricePerBag: number;
    saleDate: string;
    paymentStatus: 'paid' | 'pending';
  }) =>
    apiRequest<{ sale: ManureSaleDto }>('/manure-sales', {
      method: 'POST',
      body: payload,
    }),
  updateManureSalePayment: (saleId: string, paymentStatus: 'paid' | 'pending') =>
    apiRequest<{ sale: ManureSaleDto }>(`/manure-sales/${encodeURIComponent(saleId)}/payment`, {
      method: 'PATCH',
      body: { paymentStatus },
    }),
  deleteManureSale: (saleId: string) =>
    apiRequest<{ deleted: boolean }>(`/manure-sales/${encodeURIComponent(saleId)}`, {
      method: 'DELETE',
    }),

  // Finance
  listFinance: (farmId: string) =>
    apiRequest<{
      entries: FinancialEntryDto[];
      income: number;
      expense: number;
      operatingResult: number;
    }>(`/finance?farmId=${encodeURIComponent(farmId)}`),
  createFinanceEntry: (payload: {
    farmId: string;
    kind: 'expense' | 'income';
    category: string;
    date: string;
    amount: number;
    paymentMode: PaymentMode;
    batchId?: string;
    description: string;
  }) =>
    apiRequest<{ entry: FinancialEntryDto }>('/finance/entries', {
      method: 'POST',
      body: payload,
    }),
  reverseFinanceEntry: (entryId: string, reason: string) =>
    apiRequest<{ entry: FinancialEntryDto }>(
      `/finance/entries/${encodeURIComponent(entryId)}/reverse`,
      { method: 'POST', body: { reason } }
    ),

  // Notifications
  listNotifications: (farmId: string) =>
    apiRequest<{ notifications: NotificationDto[] }>(
      `/notifications?farmId=${encodeURIComponent(farmId)}`
    ),
  readNotification: (id: string) =>
    apiRequest<{ read: boolean }>(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),
  dismissNotification: (id: string) =>
    apiRequest<{ dismissed: boolean }>(`/notifications/${encodeURIComponent(id)}/dismiss`, {
      method: 'PATCH',
    }),

  // Reports & Dashboard
  getReportSummary: (farmId: string, fromDate: string, toDate: string) =>
    apiRequest<ReportSummaryDto>(
      `/reports/summary?farmId=${encodeURIComponent(farmId)}&fromDate=${encodeURIComponent(fromDate)}&toDate=${encodeURIComponent(toDate)}`
    ),
  getDashboard: (farmId: string) =>
    apiRequest<DashboardDto>(`/dashboard?farmId=${encodeURIComponent(farmId)}`),
};

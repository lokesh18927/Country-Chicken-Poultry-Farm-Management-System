export type HealthCategory = 'vaccination' | 'deworming' | 'supplement' | 'observation';
export type ReminderCategory = 'vaccination' | 'fodder_harvest' | 'stock_check' | 'general';
export type ReminderStatus = 'pending' | 'completed' | 'rescheduled';
export type InventoryCategory = 'feed' | 'hydroponic' | 'vegetables' | 'medicine';
export type InventoryTxType = 'purchase' | 'issue' | 'adjustment' | 'production_output';
export type HydroStatus = 'growing' | 'ready' | 'depleted';
export type EggGrade = 'standard' | 'large' | 'pullet' | 'hatching';
export type EggAdjReason = 'broken' | 'damaged' | 'self_consumed' | 'reconciliation';
export type ContactKind = 'customer' | 'supplier';
export type SaleType = 'eggs' | 'birds';
export type BirdSaleMethod = 'count' | 'weight';
export type PaymentMode = 'cash' | 'upi' | 'bank_transfer' | 'credit';
export type PaymentStatus = 'paid' | 'pending' | 'failed';
export type InvoiceStatus = 'confirmed' | 'cancelled';
export type FinancialKind = 'expense' | 'income' | 'reversal';
export type NotificationSeverity = 'info' | 'warning' | 'critical';
export type NotificationCategory =
  | 'low_stock'
  | 'expired_medicine'
  | 'vaccination_due'
  | 'payment_pending'
  | 'system';

export interface HealthEventDto {
  id: string;
  farmId: string;
  batchId: string;
  date: string;
  category: HealthCategory;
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
  category: ReminderCategory;
  dueDate: string;
  status: ReminderStatus;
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
  type: InventoryTxType;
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
  status: HydroStatus;
  linkedItemId: string;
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
  reason: EggAdjReason;
  notes: string;
  actorName: string;
  createdAt: string;
}

export interface EggGradeBalanceDto {
  collected: number;
  sold: number;
  adjusted: number;
  available: number;
}

export type EggStockByGradeDto = Record<EggGrade, EggGradeBalanceDto>;

export interface ContactDto {
  id: string;
  farmId: string;
  kind: ContactKind;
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
  saleType: SaleType;
  date: string;
  customerId: string;
  customerName: string;
  eggGrade: EggGrade | null;
  batchId: string | null;
  batchCode: string | null;
  birdSaleMethod: BirdSaleMethod | null;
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
  invoiceStatus: InvoiceStatus;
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
  kind: FinancialKind;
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
  severity: NotificationSeverity;
  category: NotificationCategory;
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

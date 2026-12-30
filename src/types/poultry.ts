export type Language = 'en' | 'mr';

export type UserRole =
  | 'tenant_owner'
  | 'farm_manager'
  | 'store_operator'
  | 'sales_operator'
  | 'accounts_operator'
  | 'employee'
  | 'super_admin';

export type ScreenId =
  | 'dashboard'
  | 'farm_profile'
  | 'users_roles'
  | 'batches'
  | 'health'
  | 'inventory'
  | 'eggs'
  | 'sales'
  | 'manure_sales'
  | 'contacts'
  | 'finance'
  | 'reports'
  | 'notifications_audit'
  | 'super_admin';

export type InventoryCategory = 'feed' | 'hydroponic' | 'vegetables' | 'medicine';

export type EggGrade = 'standard' | 'large' | 'pullet' | 'hatching';

export type PaymentMode = 'cash' | 'upi' | 'bank_transfer' | 'credit';

export type PaymentStatus = 'paid' | 'pending' | 'failed';

export type TenantStatus = 'active' | 'suspended';

export interface TenantAccount {
  id: string;
  name: string;
  ownerName: string;
  phone: string;
  district: string;
  status: TenantStatus;
  licenseType: 'one_time_lifetime' | 'one_time_annual_support' | 'trial';
  licenseStatus: 'active' | 'expired' | 'pending_review';
  licenseEffectiveDate: string;
  farmCount: number;
  createdAt: string;
}

export interface Farm {
  id: string;
  tenantId: string;
  name: string;
  location: string;
  district: string;
  timezone: string;
  currency: 'INR';
  allowNegativeStock: boolean;
  defaultEggUnit: 'piece' | 'tray_30';
  lowStockAlertEnabled: boolean;
  eggGrades: EggGrade[];
  createdAt: string;
}

export interface FarmUser {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  email: string;
  role: UserRole;
  assignedFarmIds: string[];
  status: 'active' | 'invited' | 'deactivated';
  locale: Language;
  lastActiveAt: string;
}

export interface Batch {
  id: string;
  tenantId: string;
  farmId: string;
  batchCode: string;
  breed: string;
  placementDate: string;
  openingQuantity: number;
  status: 'active' | 'closed';
  closedDate?: string;
  notes?: string;
}

export type BirdTransactionType = 'placement' | 'purchase' | 'mortality' | 'sale' | 'transfer_out' | 'transfer_in' | 'adjustment';

export interface BirdStockTransaction {
  id: string;
  tenantId: string;
  farmId: string;
  batchId: string;
  type: BirdTransactionType;
  quantity: number; // positive magnitude; direction derived from type (adjustment can be signed)
  signedDelta: number;
  date: string;
  sexCategory?: 'mixed' | 'female' | 'male' | 'chick';
  sourceOrDestination?: string;
  reason: string;
  actorName: string;
  createdAt: string;
}

export interface InventoryItem {
  id: string;
  tenantId: string;
  farmId: string;
  category: InventoryCategory;
  name: string;
  unit: string;
  reorderLevel: number;
  unitCost: number;
  batchNumber?: string;
  expiryDate?: string;
}

export type InventoryTxType = 'purchase' | 'issue' | 'adjustment' | 'production_output';

export interface InventoryTransaction {
  id: string;
  tenantId: string;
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
  batchId?: string;
  supplierId?: string;
  reason?: string;
  actorName: string;
  createdAt: string;
}

export interface HydroponicBatch {
  id: string;
  tenantId: string;
  farmId: string;
  batchCode: string;
  grainType: string;
  rawInputKg: number;
  expectedYieldKg: number;
  actualYieldKg?: number;
  issuedKg: number;
  seedCost: number;
  startDate: string;
  expectedReadyDate: string;
  readyDate?: string;
  status: 'growing' | 'ready' | 'depleted';
  linkedItemId: string;
}

export interface EggCollectionRecord {
  id: string;
  tenantId: string;
  farmId: string;
  batchId: string;
  date: string;
  grade: EggGrade;
  quantity: number;
  actorName: string;
  createdAt: string;
}

export interface EggAdjustmentRecord {
  id: string;
  tenantId: string;
  farmId: string;
  date: string;
  grade: EggGrade;
  quantity: number;
  reason: 'broken' | 'damaged' | 'self_consumed' | 'reconciliation';
  notes: string;
  actorName: string;
  createdAt: string;
}

export interface CustomerSupplier {
  id: string;
  tenantId: string;
  farmId: string;
  kind: 'customer' | 'supplier';
  name: string;
  phone: string;
  address?: string;
  gstOrNote?: string;
  status: 'active' | 'inactive';
}

export interface SaleInvoice {
  id: string;
  tenantId: string;
  farmId: string;
  invoiceNumber: string;
  idempotencyKey: string;
  saleType: 'eggs' | 'birds';
  date: string;
  customerId: string;
  customerName: string;
  // Egg sale details
  eggGrade?: EggGrade;
  // Bird sale details
  batchId?: string;
  batchCode?: string;
  birdSaleMethod?: 'count' | 'weight';
  birdSexCategory?: 'mixed' | 'female' | 'male' | 'chick';
  weightKg?: number;
  quantity: number;
  unitLabel: string;
  rate: number;
  discount: number;
  totalAmount: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  paymentReference?: string;
  invoiceStatus: 'confirmed' | 'cancelled';
  cancellationReason?: string;
  actorName: string;
  createdAt: string;
}

export interface FinancialEntry {
  id: string;
  tenantId: string;
  farmId: string;
  kind: 'expense' | 'income' | 'reversal';
  category: string;
  date: string;
  amount: number;
  paymentMode: PaymentMode;
  batchId?: string;
  referenceId?: string;
  description: string;
  reason?: string;
  reversedEntryId?: string;
  isReversed?: boolean;
  actorName: string;
  createdAt: string;
}

export interface HealthEvent {
  id: string;
  tenantId: string;
  farmId: string;
  batchId: string;
  date: string;
  category: 'vaccination' | 'deworming' | 'supplement' | 'observation';
  title: string;
  notes: string;
  actorName: string;
  createdAt: string;
}

export interface FarmReminder {
  id: string;
  tenantId: string;
  farmId: string;
  batchId?: string;
  title: string;
  category: 'vaccination' | 'fodder_harvest' | 'stock_check' | 'general';
  dueDate: string;
  status: 'pending' | 'completed' | 'rescheduled';
  rescheduleReason?: string;
  completedAt?: string;
  actorName: string;
}

export interface NotificationItem {
  id: string;
  tenantId: string;
  farmId: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'low_stock' | 'expired_medicine' | 'vaccination_due' | 'payment_pending' | 'system';
  title: string;
  message: string;
  read: boolean;
  dismissed: boolean;
  sourceKey?: string;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  tenantId: string;
  farmId?: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entity: string;
  summary: string;
  reason?: string;
  timestamp: string;
}

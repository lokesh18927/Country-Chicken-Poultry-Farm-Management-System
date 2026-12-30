import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AppState, INITIAL_SEED_STATE } from '../data/seedData';
import { ROLE_PERMISSIONS, TRANSLATIONS } from '../i18n/translations';
import {
  AuditEvent,
  Batch,
  CustomerSupplier,
  EggAdjustmentRecord,
  EggGrade,
  Farm,
  FarmUser,
  FinancialEntry,
  HydroponicBatch,
  InventoryCategory,
  InventoryItem,
  Language,
  PaymentMode,
  PaymentStatus,
  SaleInvoice,
  ScreenId,
  TenantAccount,
  UserRole,
} from '../types/poultry';
import { generateId, todayISO } from '../utils/formatters';

const STORAGE_KEY = 'deshiflock_poultry_state_v1';
const LANG_KEY = 'deshiflock_lang_v1';

export interface ActionResult {
  ok: boolean;
  message: string;
  id?: string;
}

interface FarmContextValue {
  state: AppState;
  lang: Language;
  setLang: (lang: Language) => void;
  t: (typeof TRANSLATIONS)['en'];
  activeScreen: ScreenId;
  setActiveScreen: (screen: ScreenId) => void;
  activeTenant: TenantAccount;
  activeFarm: Farm;
  activeUser: FarmUser;
  tenantFarms: Farm[];
  canAccess: (screen: ScreenId) => boolean;
  switchFarm: (farmId: string) => void;
  switchUser: (userId: string) => void;
  resetDemoData: () => void;

  // Derived balances
  getBatchCurrentCount: (batchId: string) => number;
  getBatchStats: (batchId: string) => {
    current: number;
    mortality: number;
    sold: number;
    transferredIn: number;
    transferredOut: number;
    adjusted: number;
  };
  getItemBalance: (itemId: string) => number;
  isItemExpired: (item: InventoryItem) => boolean;
  getEggStockByGrade: (farmId?: string) => Record<
    EggGrade,
    { collected: number; sold: number; adjusted: number; available: number }
  >;

  // Operations
  createBatch: (input: {
    batchCode: string;
    breed: string;
    placementDate: string;
    openingQuantity: number;
    notes?: string;
  }) => ActionResult;
  recordMortality: (input: {
    batchId: string;
    date: string;
    quantity: number;
    sexCategory: 'mixed' | 'female' | 'male' | 'chick';
    reason: string;
  }) => ActionResult;
  transferBirds: (input: {
    sourceBatchId: string;
    targetBatchId: string;
    date: string;
    quantity: number;
    reason: string;
  }) => ActionResult;
  reconcileBatchStock: (input: {
    batchId: string;
    date: string;
    countedQuantity: number;
    reason: string;
  }) => ActionResult;
  toggleBatchStatus: (batchId: string, reason: string) => ActionResult;

  // Inventory & Hydroponics
  createInventoryItem: (input: {
    category: InventoryCategory;
    name: string;
    unit: string;
    reorderLevel: number;
    unitCost: number;
    batchNumber?: string;
    expiryDate?: string;
  }) => ActionResult;
  recordInventoryPurchase: (input: {
    itemId: string;
    date: string;
    quantity: number;
    rate: number;
    supplierId?: string;
    paymentMode: PaymentMode;
    recordExpense: boolean;
    batchNumber?: string;
    expiryDate?: string;
  }) => ActionResult;
  issueInventoryStock: (input: {
    itemId: string;
    date: string;
    quantity: number;
    batchId?: string;
    reason: string;
  }) => ActionResult;
  adjustInventoryStock: (input: {
    itemId: string;
    date: string;
    signedDelta: number;
    reason: string;
  }) => ActionResult;
  startHydroponicBatch: (input: {
    batchCode: string;
    grainType: string;
    rawInputKg: number;
    expectedYieldKg: number;
    seedCost: number;
    startDate: string;
    expectedReadyDate: string;
    linkedItemId: string;
  }) => ActionResult;
  completeHydroponicBatch: (input: {
    hydroBatchId: string;
    readyDate: string;
    actualYieldKg: number;
  }) => ActionResult;
  issueHydroponicFodder: (input: {
    hydroBatchId: string;
    date: string;
    quantityKg: number;
    batchId?: string;
    reason: string;
  }) => ActionResult;

  // Eggs
  recordEggCollection: (input: {
    batchId: string;
    date: string;
    grade: EggGrade;
    quantity: number;
  }) => ActionResult;
  recordEggAdjustment: (input: {
    date: string;
    grade: EggGrade;
    quantity: number;
    reason: EggAdjustmentRecord['reason'];
    notes: string;
  }) => ActionResult;

  // Sales & Contacts
  createContact: (input: {
    kind: 'customer' | 'supplier';
    name: string;
    phone: string;
    address?: string;
    gstOrNote?: string;
  }) => ActionResult;
  createSaleInvoice: (input: {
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
  }) => ActionResult;
  updateSalePaymentStatus: (
    saleId: string,
    newStatus: PaymentStatus,
    reference?: string
  ) => ActionResult;
  cancelSaleInvoice: (saleId: string, reason: string) => ActionResult;

  // Finance
  recordFinancialEntry: (input: {
    kind: 'expense' | 'income';
    category: string;
    date: string;
    amount: number;
    paymentMode: PaymentMode;
    batchId?: string;
    description: string;
  }) => ActionResult;
  reverseFinancialEntry: (entryId: string, reason: string) => ActionResult;

  // Health & Reminders
  recordHealthEvent: (input: {
    batchId: string;
    date: string;
    category: 'vaccination' | 'deworming' | 'supplement' | 'observation';
    title: string;
    notes: string;
    nextReminderDate?: string;
    nextReminderTitle?: string;
  }) => ActionResult;
  createReminder: (input: {
    title: string;
    category: 'vaccination' | 'fodder_harvest' | 'stock_check' | 'general';
    dueDate: string;
    batchId?: string;
  }) => ActionResult;
  completeReminder: (reminderId: string) => ActionResult;
  rescheduleReminder: (reminderId: string, newDate: string, reason: string) => ActionResult;

  // Farm, Users, Notifications & Super Admin
  updateFarmProfile: (farmId: string, patch: Partial<Farm>) => ActionResult;
  createFarm: (input: { name: string; location: string; district: string }) => ActionResult;
  inviteUser: (input: {
    name: string;
    phone: string;
    email: string;
    role: UserRole;
    assignedFarmIds: string[];
  }) => ActionResult;
  updateUserRoleOrStatus: (
    userId: string,
    patch: { role?: UserRole; status?: FarmUser['status'] },
    reason: string
  ) => ActionResult;
  markNotificationRead: (id: string) => void;
  dismissNotification: (id: string) => void;
  toggleTenantStatus: (tenantId: string, reason: string) => ActionResult;
  updateTenantLicense: (
    tenantId: string,
    licenseType: TenantAccount['licenseType'],
    licenseStatus: TenantAccount['licenseStatus']
  ) => ActionResult;
  logSupportInspection: (tenantId: string, reason: string) => void;
  completeOnboarding: (input: {
    ownerName: string;
    phone: string;
    farmName: string;
    location: string;
    district: string;
    batchCode: string;
    breed: string;
    openingQuantity: number;
    language: Language;
  }) => ActionResult;
}

const FarmContext = createContext<FarmContextValue | null>(null);

function loadInitialState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.farms) && Array.isArray(parsed.batches)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to seed state
  }
  return INITIAL_SEED_STATE;
}

export const FarmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(loadInitialState);
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'mr' ? 'mr' : 'en';
  });
  const [activeScreen, setActiveScreen] = useState<ScreenId>('dashboard');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const setLang = (next: Language) => {
    setLangState(next);
    localStorage.setItem(LANG_KEY, next);
  };

  const t = TRANSLATIONS[lang];

  const activeTenant = useMemo(
    () => state.tenants.find((x) => x.id === state.activeTenantId) || state.tenants[0],
    [state.tenants, state.activeTenantId]
  );

  const tenantFarms = useMemo(
    () => state.farms.filter((f) => f.tenantId === state.activeTenantId),
    [state.farms, state.activeTenantId]
  );

  const activeFarm = useMemo(
    () => tenantFarms.find((f) => f.id === state.activeFarmId) || tenantFarms[0] || state.farms[0],
    [tenantFarms, state.activeFarmId, state.farms]
  );

  const activeUser = useMemo(
    () => state.users.find((u) => u.id === state.activeUserId) || state.users[0],
    [state.users, state.activeUserId]
  );

  const canAccess = (screen: ScreenId): boolean => {
    if (!activeUser) return false;
    return ROLE_PERMISSIONS[activeUser.role]?.includes(screen) ?? false;
  };

  const appendAudit = (
    prev: AppState,
    action: string,
    entity: string,
    summary: string,
    reason?: string,
    overrideTenantId?: string
  ): AuditEvent => ({
    id: generateId('aud'),
    tenantId: overrideTenantId || prev.activeTenantId,
    farmId: prev.activeFarmId,
    actorName: activeUser.name,
    actorRole: activeUser.role,
    action,
    entity,
    summary,
    reason,
    timestamp: new Date().toISOString(),
  });

  const getBatchCurrentCount = (batchId: string): number => {
    return state.birdTransactions
      .filter((tx) => tx.batchId === batchId)
      .reduce((acc, tx) => acc + tx.signedDelta, 0);
  };

  const getBatchStats = (batchId: string) => {
    const txs = state.birdTransactions.filter((tx) => tx.batchId === batchId);
    let current = 0;
    let mortality = 0;
    let sold = 0;
    let transferredIn = 0;
    let transferredOut = 0;
    let adjusted = 0;
    for (const tx of txs) {
      current += tx.signedDelta;
      if (tx.type === 'mortality') mortality += tx.quantity;
      if (tx.type === 'sale') sold += tx.quantity;
      if (tx.type === 'transfer_in') transferredIn += tx.quantity;
      if (tx.type === 'transfer_out') transferredOut += tx.quantity;
      if (tx.type === 'adjustment') adjusted += tx.signedDelta;
    }
    return { current, mortality, sold, transferredIn, transferredOut, adjusted };
  };

  const getItemBalanceFromState = (s: AppState, itemId: string): number => {
    return s.inventoryTransactions
      .filter((tx) => tx.itemId === itemId)
      .reduce((acc, tx) => acc + tx.signedDelta, 0);
  };

  const getItemBalance = (itemId: string): number => getItemBalanceFromState(state, itemId);

  const isItemExpired = (item: InventoryItem): boolean => {
    if (!item.expiryDate) return false;
    return item.expiryDate < todayISO();
  };

  const getEggStockByGrade = (farmId = activeFarm?.id) => {
    const grades: EggGrade[] = ['standard', 'large', 'pullet', 'hatching'];
    const result = {} as Record<
      EggGrade,
      { collected: number; sold: number; adjusted: number; available: number }
    >;

    for (const g of grades) {
      const collected = state.eggCollections
        .filter((e) => e.farmId === farmId && e.grade === g)
        .reduce((sum, e) => sum + e.quantity, 0);
      const sold = state.sales
        .filter(
          (s) =>
            s.farmId === farmId &&
            s.saleType === 'eggs' &&
            s.eggGrade === g &&
            s.invoiceStatus === 'confirmed'
        )
        .reduce((sum, s) => sum + s.quantity, 0);
      const adjusted = state.eggAdjustments
        .filter((a) => a.farmId === farmId && a.grade === g)
        .reduce((sum, a) => sum + a.quantity, 0);
      result[g] = {
        collected,
        sold,
        adjusted,
        available: Math.max(0, collected - sold - adjusted),
      };
    }
    return result;
  };

  const switchFarm = (farmId: string) => {
    setState((prev) => ({ ...prev, activeFarmId: farmId }));
  };

  const switchUser = (userId: string) => {
    const target = state.users.find((u) => u.id === userId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      activeUserId: userId,
      activeFarmId:
        target.assignedFarmIds.length > 0 && !target.assignedFarmIds.includes(prev.activeFarmId)
          ? target.assignedFarmIds[0]
          : prev.activeFarmId,
    }));
    const allowed = ROLE_PERMISSIONS[target.role];
    if (!allowed.includes(activeScreen)) {
      setActiveScreen(allowed[0] || 'dashboard');
    }
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_SEED_STATE);
    setActiveScreen('dashboard');
  };

  const syncLowStockAlerts = (s: AppState, item: InventoryItem): AppState['notifications'] => {
    const balance = getItemBalanceFromState(s, item.id);
    const sourceKey = `low_${item.id}`;
    const existingActive = s.notifications.find((n) => n.sourceKey === sourceKey && !n.dismissed);

    if (balance <= item.reorderLevel) {
      if (existingActive) return s.notifications;
      return [
        {
          id: generateId('not'),
          tenantId: s.activeTenantId,
          farmId: item.farmId,
          severity: 'warning',
          category: 'low_stock',
          title: `Low Stock: ${item.name}`,
          message: `Remaining balance is ${balance} ${item.unit} (reorder threshold: ${item.reorderLevel} ${item.unit}).`,
          read: false,
          dismissed: false,
          sourceKey,
          createdAt: new Date().toISOString(),
        },
        ...s.notifications,
      ];
    } else {
      // Auto-resolve alert when stock recovers (FR-INV-07)
      return s.notifications.map((n) =>
        n.sourceKey === sourceKey ? { ...n, dismissed: true, read: true } : n
      );
    }
  };

  const createBatch: FarmContextValue['createBatch'] = ({
    batchCode,
    breed,
    placementDate,
    openingQuantity,
    notes,
  }) => {
    const cleanCode = batchCode.trim().toUpperCase();
    if (!cleanCode || !breed.trim()) {
      return { ok: false, message: 'Batch code and breed are required.' };
    }
    if (!Number.isFinite(openingQuantity) || openingQuantity <= 0) {
      return { ok: false, message: 'Opening bird quantity must be positive.' };
    }
    const duplicate = state.batches.some(
      (b) => b.tenantId === state.activeTenantId && b.batchCode.toUpperCase() === cleanCode
    );
    if (duplicate) {
      return { ok: false, message: `Batch code ${cleanCode} already exists in this tenant.` };
    }

    const batchId = generateId('bat');
    const newBatch: Batch = {
      id: batchId,
      tenantId: state.activeTenantId,
      farmId: activeFarm.id,
      batchCode: cleanCode,
      breed: breed.trim(),
      placementDate,
      openingQuantity,
      status: 'active',
      notes: notes?.trim(),
    };

    setState((prev) => ({
      ...prev,
      batches: [newBatch, ...prev.batches],
      birdTransactions: [
        {
          id: generateId('btx'),
          tenantId: prev.activeTenantId,
          farmId: activeFarm.id,
          batchId,
          type: 'placement',
          quantity: openingQuantity,
          signedDelta: openingQuantity,
          date: placementDate,
          sexCategory: 'mixed',
          reason: 'Opening batch placement',
          actorName: activeUser.name,
          createdAt: new Date().toISOString(),
        },
        ...prev.birdTransactions,
      ],
      auditEvents: [
        appendAudit(
          prev,
          'BATCH_CREATED',
          cleanCode,
          `Created batch ${cleanCode} (${breed}) with ${openingQuantity} birds`
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Batch ${cleanCode} created.`, id: batchId };
  };

  const recordMortality: FarmContextValue['recordMortality'] = ({
    batchId,
    date,
    quantity,
    sexCategory,
    reason,
  }) => {
    const batch = state.batches.find((b) => b.id === batchId);
    if (!batch) return { ok: false, message: 'Batch not found.' };
    if (batch.status === 'closed') {
      return { ok: false, message: 'Closed batch cannot accept transactions without reopening.' };
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, message: 'Mortality quantity must be greater than zero.' };
    }
    const available = getBatchCurrentCount(batchId);
    if (quantity > available) {
      return {
        ok: false,
        message: `Mortality (${quantity}) cannot exceed available birds (${available}).`,
      };
    }

    setState((prev) => ({
      ...prev,
      birdTransactions: [
        {
          id: generateId('btx'),
          tenantId: prev.activeTenantId,
          farmId: batch.farmId,
          batchId,
          type: 'mortality',
          quantity,
          signedDelta: -quantity,
          date,
          sexCategory,
          reason: reason.trim() || 'Mortality recorded',
          actorName: activeUser.name,
          createdAt: new Date().toISOString(),
        },
        ...prev.birdTransactions,
      ],
      auditEvents: [
        appendAudit(
          prev,
          'BIRD_MORTALITY',
          batch.batchCode,
          `Recorded mortality of ${quantity} birds (${sexCategory}); remaining ${available - quantity}`,
          reason
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Recorded ${quantity} mortality in ${batch.batchCode}.` };
  };

  const transferBirds: FarmContextValue['transferBirds'] = ({
    sourceBatchId,
    targetBatchId,
    date,
    quantity,
    reason,
  }) => {
    if (sourceBatchId === targetBatchId) {
      return { ok: false, message: 'Source and destination batches must be different.' };
    }
    const src = state.batches.find((b) => b.id === sourceBatchId);
    const dst = state.batches.find((b) => b.id === targetBatchId);
    if (!src || !dst) return { ok: false, message: 'Batch not found.' };
    if (src.status === 'closed' || dst.status === 'closed') {
      return { ok: false, message: 'Both batches must be active for transfer.' };
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, message: 'Transfer quantity must be positive.' };
    }
    const available = getBatchCurrentCount(sourceBatchId);
    if (quantity > available) {
      return {
        ok: false,
        message: `Transfer (${quantity}) exceeds available birds (${available}) in ${src.batchCode}.`,
      };
    }

    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      birdTransactions: [
        {
          id: generateId('btx'),
          tenantId: prev.activeTenantId,
          farmId: dst.farmId,
          batchId: dst.id,
          type: 'transfer_in',
          quantity,
          signedDelta: quantity,
          date,
          sourceOrDestination: src.batchCode,
          reason: reason.trim() || `Transferred from ${src.batchCode}`,
          actorName: activeUser.name,
          createdAt: now,
        },
        {
          id: generateId('btx'),
          tenantId: prev.activeTenantId,
          farmId: src.farmId,
          batchId: src.id,
          type: 'transfer_out',
          quantity,
          signedDelta: -quantity,
          date,
          sourceOrDestination: dst.batchCode,
          reason: reason.trim() || `Transferred to ${dst.batchCode}`,
          actorName: activeUser.name,
          createdAt: now,
        },
        ...prev.birdTransactions,
      ],
      auditEvents: [
        appendAudit(
          prev,
          'BIRD_TRANSFER',
          `${src.batchCode} -> ${dst.batchCode}`,
          `Transferred ${quantity} birds from ${src.batchCode} to ${dst.batchCode}`,
          reason
        ),
        ...prev.auditEvents,
      ],
    }));
    return {
      ok: true,
      message: `Transferred ${quantity} birds from ${src.batchCode} to ${dst.batchCode}.`,
    };
  };

  const reconcileBatchStock: FarmContextValue['reconcileBatchStock'] = ({
    batchId,
    date,
    countedQuantity,
    reason,
  }) => {
    const batch = state.batches.find((b) => b.id === batchId);
    if (!batch) return { ok: false, message: 'Batch not found.' };
    if (!Number.isFinite(countedQuantity) || countedQuantity < 0) {
      return { ok: false, message: 'Counted quantity cannot be negative.' };
    }
    if (!reason.trim()) {
      return { ok: false, message: 'Reason is required for physical stock reconciliation.' };
    }
    const systemCount = getBatchCurrentCount(batchId);
    const variance = countedQuantity - systemCount;
    if (variance === 0) {
      return { ok: true, message: 'Physical count matches system ledger (0 variance).' };
    }

    setState((prev) => ({
      ...prev,
      birdTransactions: [
        {
          id: generateId('btx'),
          tenantId: prev.activeTenantId,
          farmId: batch.farmId,
          batchId,
          type: 'adjustment',
          quantity: Math.abs(variance),
          signedDelta: variance,
          date,
          reason: `Physical reconciliation (${systemCount} -> ${countedQuantity}): ${reason.trim()}`,
          actorName: activeUser.name,
          createdAt: new Date().toISOString(),
        },
        ...prev.birdTransactions,
      ],
      auditEvents: [
        appendAudit(
          prev,
          'BIRD_STOCK_ADJUSTMENT',
          batch.batchCode,
          `Reconciled bird count from ${systemCount} to ${countedQuantity} (variance ${variance > 0 ? '+' : ''}${variance})`,
          reason
        ),
        ...prev.auditEvents,
      ],
    }));
    return {
      ok: true,
      message: `Reconciled ${batch.batchCode}: ${systemCount} -> ${countedQuantity}.`,
    };
  };

  const toggleBatchStatus: FarmContextValue['toggleBatchStatus'] = (batchId, reason) => {
    const batch = state.batches.find((b) => b.id === batchId);
    if (!batch) return { ok: false, message: 'Batch not found.' };
    const nextStatus = batch.status === 'active' ? 'closed' : 'active';
    setState((prev) => ({
      ...prev,
      batches: prev.batches.map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: nextStatus,
              closedDate: nextStatus === 'closed' ? todayISO() : undefined,
            }
          : b
      ),
      auditEvents: [
        appendAudit(
          prev,
          nextStatus === 'closed' ? 'BATCH_CLOSED' : 'BATCH_REOPENED',
          batch.batchCode,
          `Changed batch status from ${batch.status} to ${nextStatus}`,
          reason
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Batch ${batch.batchCode} marked ${nextStatus}.` };
  };

  const createInventoryItem: FarmContextValue['createInventoryItem'] = (input) => {
    if (!input.name.trim() || !input.unit.trim()) {
      return { ok: false, message: 'Item name and unit are required.' };
    }
    const item: InventoryItem = {
      id: generateId('itm'),
      tenantId: state.activeTenantId,
      farmId: activeFarm.id,
      category: input.category,
      name: input.name.trim(),
      unit: input.unit.trim(),
      reorderLevel: Math.max(0, input.reorderLevel),
      unitCost: Math.max(0, input.unitCost),
      batchNumber: input.batchNumber?.trim() || undefined,
      expiryDate: input.expiryDate || undefined,
    };
    setState((prev) => ({
      ...prev,
      inventoryItems: [item, ...prev.inventoryItems],
    }));
    return { ok: true, message: `Added ${item.name}.`, id: item.id };
  };

  const recordInventoryPurchase: FarmContextValue['recordInventoryPurchase'] = ({
    itemId,
    date,
    quantity,
    rate,
    supplierId,
    paymentMode,
    recordExpense,
    batchNumber,
    expiryDate,
  }) => {
    const item = state.inventoryItems.find((i) => i.id === itemId);
    if (!item) return { ok: false, message: 'Inventory item not found.' };
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(rate) || rate < 0) {
      return { ok: false, message: 'Quantity must be positive and rate cannot be negative.' };
    }
    const totalCost = Math.round(quantity * rate * 100) / 100;
    const txId = generateId('itx');

    setState((prev) => {
      const updatedItems = prev.inventoryItems.map((i) =>
        i.id === itemId
          ? {
              ...i,
              unitCost: rate > 0 ? rate : i.unitCost,
              batchNumber: batchNumber?.trim() || i.batchNumber,
              expiryDate: expiryDate || i.expiryDate,
            }
          : i
      );
      const nextState: AppState = {
        ...prev,
        inventoryItems: updatedItems,
        inventoryTransactions: [
          {
            id: txId,
            tenantId: prev.activeTenantId,
            farmId: item.farmId,
            itemId,
            category: item.category,
            type: 'purchase',
            quantity,
            signedDelta: quantity,
            unit: item.unit,
            rate,
            totalCost,
            date,
            supplierId,
            actorName: activeUser.name,
            createdAt: new Date().toISOString(),
          },
          ...prev.inventoryTransactions,
        ],
        financialEntries: recordExpense
          ? [
              {
                id: generateId('fin'),
                tenantId: prev.activeTenantId,
                farmId: item.farmId,
                kind: 'expense',
                category: `${item.category.charAt(0).toUpperCase() + item.category.slice(1)} Purchase`,
                date,
                amount: totalCost,
                paymentMode,
                referenceId: txId,
                description: `${quantity} ${item.unit} ${item.name} @ ₹${rate}`,
                actorName: activeUser.name,
                createdAt: new Date().toISOString(),
              },
              ...prev.financialEntries,
            ]
          : prev.financialEntries,
      };
      const refreshedItem = updatedItems.find((x) => x.id === itemId)!;
      nextState.notifications = syncLowStockAlerts(nextState, refreshedItem);
      nextState.auditEvents = [
        appendAudit(
          prev,
          'INVENTORY_PURCHASE',
          item.name,
          `Purchased ${quantity} ${item.unit} @ ₹${rate} (Total ₹${totalCost})`
        ),
        ...prev.auditEvents,
      ];
      return nextState;
    });

    return { ok: true, message: `Recorded purchase of ${quantity} ${item.unit} ${item.name}.` };
  };

  const issueInventoryStock: FarmContextValue['issueInventoryStock'] = ({
    itemId,
    date,
    quantity,
    batchId,
    reason,
  }) => {
    const item = state.inventoryItems.find((i) => i.id === itemId);
    if (!item) return { ok: false, message: 'Inventory item not found.' };
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, message: 'Issue quantity must be positive.' };
    }
    if (item.category === 'medicine' && isItemExpired(item)) {
      return {
        ok: false,
        message: `Blocked: ${item.name} expired on ${item.expiryDate}. Dispose or adjust stock instead.`,
      };
    }
    const available = getItemBalance(itemId);
    if (!activeFarm.allowNegativeStock && quantity > available) {
      return {
        ok: false,
        message: `Insufficient stock: ${available} ${item.unit} available (requested ${quantity} ${item.unit}).`,
      };
    }

    const totalCost = Math.round(quantity * item.unitCost * 100) / 100;
    setState((prev) => {
      const nextState: AppState = {
        ...prev,
        inventoryTransactions: [
          {
            id: generateId('itx'),
            tenantId: prev.activeTenantId,
            farmId: item.farmId,
            itemId,
            category: item.category,
            type: 'issue',
            quantity,
            signedDelta: -quantity,
            unit: item.unit,
            rate: item.unitCost,
            totalCost,
            date,
            batchId,
            reason: reason.trim() || 'Daily issue',
            actorName: activeUser.name,
            createdAt: new Date().toISOString(),
          },
          ...prev.inventoryTransactions,
        ],
      };
      nextState.notifications = syncLowStockAlerts(nextState, item);
      nextState.auditEvents = [
        appendAudit(
          prev,
          'INVENTORY_ISSUE',
          item.name,
          `Issued ${quantity} ${item.unit} ${batchId ? 'to batch' : 'to farm'}`,
          reason
        ),
        ...prev.auditEvents,
      ];
      return nextState;
    });
    return { ok: true, message: `Issued ${quantity} ${item.unit} of ${item.name}.` };
  };

  const adjustInventoryStock: FarmContextValue['adjustInventoryStock'] = ({
    itemId,
    date,
    signedDelta,
    reason,
  }) => {
    const item = state.inventoryItems.find((i) => i.id === itemId);
    if (!item) return { ok: false, message: 'Item not found.' };
    if (!Number.isFinite(signedDelta) || signedDelta === 0) {
      return { ok: false, message: 'Adjustment delta cannot be zero.' };
    }
    if (!reason.trim()) {
      return { ok: false, message: 'Reason is required for stock adjustments.' };
    }
    const available = getItemBalance(itemId);
    if (available + signedDelta < 0 && !activeFarm.allowNegativeStock) {
      return {
        ok: false,
        message: `Adjustment would result in negative stock (${available + signedDelta} ${item.unit}).`,
      };
    }

    setState((prev) => {
      const nextState: AppState = {
        ...prev,
        inventoryTransactions: [
          {
            id: generateId('itx'),
            tenantId: prev.activeTenantId,
            farmId: item.farmId,
            itemId,
            category: item.category,
            type: 'adjustment',
            quantity: Math.abs(signedDelta),
            signedDelta,
            unit: item.unit,
            rate: item.unitCost,
            totalCost: Math.abs(signedDelta) * item.unitCost,
            date,
            reason: reason.trim(),
            actorName: activeUser.name,
            createdAt: new Date().toISOString(),
          },
          ...prev.inventoryTransactions,
        ],
      };
      nextState.notifications = syncLowStockAlerts(nextState, item);
      nextState.auditEvents = [
        appendAudit(
          prev,
          'INVENTORY_ADJUSTMENT',
          item.name,
          `Adjusted ${item.name} from ${available} to ${available + signedDelta} ${item.unit}`,
          reason
        ),
        ...prev.auditEvents,
      ];
      return nextState;
    });
    return { ok: true, message: `Stock adjusted for ${item.name}.` };
  };

  const startHydroponicBatch: FarmContextValue['startHydroponicBatch'] = (input) => {
    if (!input.batchCode.trim() || input.rawInputKg <= 0) {
      return { ok: false, message: 'Batch code and positive raw grain input are required.' };
    }
    if (input.expectedReadyDate < input.startDate) {
      return { ok: false, message: 'Expected ready date cannot precede start date.' };
    }
    const hb: HydroponicBatch = {
      id: generateId('hyd'),
      tenantId: state.activeTenantId,
      farmId: activeFarm.id,
      batchCode: input.batchCode.trim().toUpperCase(),
      grainType: input.grainType.trim(),
      rawInputKg: input.rawInputKg,
      expectedYieldKg: input.expectedYieldKg,
      issuedKg: 0,
      seedCost: input.seedCost,
      startDate: input.startDate,
      expectedReadyDate: input.expectedReadyDate,
      status: 'growing',
      linkedItemId: input.linkedItemId,
    };
    setState((prev) => ({
      ...prev,
      hydroponicBatches: [hb, ...prev.hydroponicBatches],
      auditEvents: [
        appendAudit(
          prev,
          'HYDROPONIC_STARTED',
          hb.batchCode,
          `Started hydroponic batch ${hb.batchCode} (${hb.rawInputKg} kg ${hb.grainType})`
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Started hydroponic batch ${hb.batchCode}.` };
  };

  const completeHydroponicBatch: FarmContextValue['completeHydroponicBatch'] = ({
    hydroBatchId,
    readyDate,
    actualYieldKg,
  }) => {
    const hb = state.hydroponicBatches.find((h) => h.id === hydroBatchId);
    if (!hb) return { ok: false, message: 'Hydroponic batch not found.' };
    if (readyDate < hb.startDate) {
      return { ok: false, message: 'Ready date cannot precede start date.' };
    }
    if (!Number.isFinite(actualYieldKg) || actualYieldKg <= 0) {
      return { ok: false, message: 'Actual yield must be positive.' };
    }
    const item = state.inventoryItems.find((i) => i.id === hb.linkedItemId);
    const ratePerKg = actualYieldKg > 0 ? Math.round((hb.seedCost / actualYieldKg) * 100) / 100 : 0;

    setState((prev) => {
      const nextState: AppState = {
        ...prev,
        hydroponicBatches: prev.hydroponicBatches.map((h) =>
          h.id === hydroBatchId
            ? { ...h, readyDate, actualYieldKg, status: 'ready' }
            : h
        ),
        inventoryTransactions: item
          ? [
              {
                id: generateId('itx'),
                tenantId: prev.activeTenantId,
                farmId: hb.farmId,
                itemId: item.id,
                category: 'hydroponic',
                type: 'production_output',
                quantity: actualYieldKg,
                signedDelta: actualYieldKg,
                unit: 'kg',
                rate: ratePerKg,
                totalCost: hb.seedCost,
                date: readyDate,
                reason: `Hydroponic Batch ${hb.batchCode} harvested`,
                actorName: activeUser.name,
                createdAt: new Date().toISOString(),
              },
              ...prev.inventoryTransactions,
            ]
          : prev.inventoryTransactions,
        auditEvents: [
          appendAudit(
            prev,
            'HYDROPONIC_HARVEST',
            hb.batchCode,
            `Harvested ${actualYieldKg} kg ready fodder (expected ${hb.expectedYieldKg} kg)`
          ),
          ...prev.auditEvents,
        ],
      };
      if (item) {
        nextState.notifications = syncLowStockAlerts(nextState, item);
      }
      return nextState;
    });
    return { ok: true, message: `Marked ${hb.batchCode} ready with ${actualYieldKg} kg yield.` };
  };

  const issueHydroponicFodder: FarmContextValue['issueHydroponicFodder'] = ({
    hydroBatchId,
    date,
    quantityKg,
    batchId,
    reason,
  }) => {
    const hb = state.hydroponicBatches.find((h) => h.id === hydroBatchId);
    if (!hb || hb.status === 'growing') {
      return { ok: false, message: 'Batch must be marked ready before issuing fodder.' };
    }
    const remaining = (hb.actualYieldKg || 0) - hb.issuedKg;
    if (quantityKg <= 0 || quantityKg > remaining) {
      return {
        ok: false,
        message: `Issue quantity (${quantityKg} kg) cannot exceed available yield (${remaining} kg).`,
      };
    }

    const item = state.inventoryItems.find((i) => i.id === hb.linkedItemId);
    const rate = hb.actualYieldKg ? hb.seedCost / hb.actualYieldKg : 0;

    setState((prev) => {
      const nextIssued = hb.issuedKg + quantityKg;
      const nextStatus = nextIssued >= (hb.actualYieldKg || 0) ? 'depleted' : 'ready';
      const nextState: AppState = {
        ...prev,
        hydroponicBatches: prev.hydroponicBatches.map((h) =>
          h.id === hydroBatchId ? { ...h, issuedKg: nextIssued, status: nextStatus } : h
        ),
        inventoryTransactions: item
          ? [
              {
                id: generateId('itx'),
                tenantId: prev.activeTenantId,
                farmId: hb.farmId,
                itemId: item.id,
                category: 'hydroponic',
                type: 'issue',
                quantity: quantityKg,
                signedDelta: -quantityKg,
                unit: 'kg',
                rate: Math.round(rate * 100) / 100,
                totalCost: Math.round(quantityKg * rate * 100) / 100,
                date,
                batchId,
                reason: reason.trim() || `Fodder from ${hb.batchCode}`,
                actorName: activeUser.name,
                createdAt: new Date().toISOString(),
              },
              ...prev.inventoryTransactions,
            ]
          : prev.inventoryTransactions,
      };
      if (item) {
        nextState.notifications = syncLowStockAlerts(nextState, item);
      }
      return nextState;
    });
    return { ok: true, message: `Issued ${quantityKg} kg fodder from ${hb.batchCode}.` };
  };

  const recordEggCollection: FarmContextValue['recordEggCollection'] = ({
    batchId,
    date,
    grade,
    quantity,
  }) => {
    const batch = state.batches.find((b) => b.id === batchId);
    if (!batch || batch.status !== 'active') {
      return { ok: false, message: 'Egg collection requires an active batch.' };
    }
    if (!Number.isFinite(quantity) || quantity < 0) {
      return { ok: false, message: 'Quantity must be zero or positive.' };
    }
    setState((prev) => ({
      ...prev,
      eggCollections: [
        {
          id: generateId('egg'),
          tenantId: prev.activeTenantId,
          farmId: batch.farmId,
          batchId,
          date,
          grade,
          quantity,
          actorName: activeUser.name,
          createdAt: new Date().toISOString(),
        },
        ...prev.eggCollections,
      ],
    }));
    return { ok: true, message: `Recorded ${quantity} ${grade} eggs from ${batch.batchCode}.` };
  };

  const recordEggAdjustment: FarmContextValue['recordEggAdjustment'] = ({
    date,
    grade,
    quantity,
    reason,
    notes,
  }) => {
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, message: 'Adjustment quantity must be positive.' };
    }
    const stock = getEggStockByGrade(activeFarm.id)[grade].available;
    if (quantity > stock) {
      return {
        ok: false,
        message: `Adjustment (${quantity}) exceeds available ${grade} egg stock (${stock}). Reconcile prior transactions first.`,
      };
    }
    setState((prev) => ({
      ...prev,
      eggAdjustments: [
        {
          id: generateId('eadj'),
          tenantId: prev.activeTenantId,
          farmId: activeFarm.id,
          date,
          grade,
          quantity,
          reason,
          notes: notes.trim() || reason,
          actorName: activeUser.name,
          createdAt: new Date().toISOString(),
        },
        ...prev.eggAdjustments,
      ],
      auditEvents: [
        appendAudit(
          prev,
          'EGG_ADJUSTMENT',
          grade,
          `Adjusted -${quantity} ${grade} eggs (${reason})`,
          notes
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Recorded egg adjustment (-${quantity} ${grade}).` };
  };

  const createContact: FarmContextValue['createContact'] = (input) => {
    if (!input.name.trim() || !input.phone.trim()) {
      return { ok: false, message: 'Name and phone number are required.' };
    }
    const cleanPhone = input.phone.replace(/\s+/g, '');
    const duplicate = state.contacts.some(
      (c) =>
        c.farmId === activeFarm.id &&
        c.kind === input.kind &&
        c.phone.replace(/\s+/g, '') === cleanPhone
    );
    const contact: CustomerSupplier = {
      id: generateId('con'),
      tenantId: state.activeTenantId,
      farmId: activeFarm.id,
      kind: input.kind,
      name: input.name.trim(),
      phone: input.phone.trim(),
      address: input.address?.trim(),
      gstOrNote: input.gstOrNote?.trim(),
      status: 'active',
    };
    setState((prev) => ({
      ...prev,
      contacts: [contact, ...prev.contacts],
    }));
    return {
      ok: true,
      message: duplicate
        ? `Saved ${contact.name} (Warning: matching phone number already existed).`
        : `Saved ${contact.name}.`,
      id: contact.id,
    };
  };

  const createSaleInvoice: FarmContextValue['createSaleInvoice'] = (input) => {
    // Idempotency guard (FR-SALES-07)
    const existing = state.sales.find((s) => s.idempotencyKey === input.idempotencyKey);
    if (existing) {
      return {
        ok: true,
        message: `Idempotent match: Invoice ${existing.invoiceNumber} was already created.`,
        id: existing.id,
      };
    }

    let createdCustomer: CustomerSupplier | null = null;
    let customer = input.customerId
      ? state.contacts.find((c) => c.id === input.customerId)
      : undefined;

    if (!customer && input.customerName?.trim()) {
      const cleanName = input.customerName.trim();
      customer = state.contacts.find(
        (c) =>
          c.farmId === activeFarm.id &&
          c.kind === 'customer' &&
          c.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (!customer) {
        createdCustomer = {
          id: generateId('cnt'),
          tenantId: state.activeTenantId,
          farmId: activeFarm.id,
          kind: 'customer',
          name: cleanName,
          phone: input.customerPhone?.trim() || 'Walk-in',
          gstOrNote: 'Added from sale invoice',
          status: 'active',
        };
        customer = createdCustomer;
      }
    }

    if (!customer) {
      return { ok: false, message: 'Please select a customer or enter a customer name.' };
    }
    if (!Number.isFinite(input.quantity) || input.quantity <= 0 || input.rate < 0) {
      return { ok: false, message: 'Quantity must be positive and rate cannot be negative.' };
    }

    if (input.saleType === 'eggs') {
      const grade = input.eggGrade || 'standard';
      const availableEggs = getEggStockByGrade(activeFarm.id)[grade].available;
      if (!activeFarm.allowNegativeStock && input.quantity > availableEggs) {
        return {
          ok: false,
          message: `Insufficient ${grade} eggs: ${availableEggs} available (requested ${input.quantity}).`,
        };
      }
    } else {
      if (!input.batchId) return { ok: false, message: 'Please select a flock batch.' };
      const batch = state.batches.find((b) => b.id === input.batchId);
      if (!batch || batch.status !== 'active') {
        return { ok: false, message: 'Bird sale requires an active batch.' };
      }
      const availableBirds = getBatchCurrentCount(input.batchId);
      if (input.quantity > availableBirds) {
        return {
          ok: false,
          message: `Sold birds (${input.quantity}) cannot exceed available birds (${availableBirds}).`,
        };
      }
    }

    const billQty =
      input.saleType === 'birds' && input.birdSaleMethod === 'weight' && input.weightKg
        ? input.weightKg
        : input.quantity;
    const subtotal = billQty * input.rate;
    const totalAmount = Math.max(0, Math.round((subtotal - (input.discount || 0)) * 100) / 100);
    const seqStr = String(state.invoiceSeq).padStart(4, '0');
    const invoiceNumber = `INV-2026-${seqStr}`;
    const saleId = generateId('sal');
    const batchObj = input.batchId ? state.batches.find((b) => b.id === input.batchId) : undefined;

    const newInvoice: SaleInvoice = {
      id: saleId,
      tenantId: state.activeTenantId,
      farmId: activeFarm.id,
      invoiceNumber,
      idempotencyKey: input.idempotencyKey,
      saleType: input.saleType,
      date: input.date,
      customerId: customer.id,
      customerName: customer.name,
      eggGrade: input.eggGrade,
      batchId: input.batchId,
      batchCode: batchObj?.batchCode,
      birdSaleMethod: input.birdSaleMethod,
      birdSexCategory: input.saleType === 'birds' ? input.birdSexCategory ?? 'mixed' : undefined,
      weightKg: input.weightKg,
      quantity: input.quantity,
      unitLabel:
        input.saleType === 'eggs'
          ? 'eggs'
          : input.birdSaleMethod === 'weight'
          ? `birds (${input.weightKg} kg)`
          : 'birds',
      rate: input.rate,
      discount: input.discount || 0,
      totalAmount,
      paymentMode: input.paymentMode,
      paymentStatus: input.paymentStatus,
      paymentReference: input.paymentReference?.trim(),
      invoiceStatus: 'confirmed',
      actorName: activeUser.name,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      invoiceSeq: prev.invoiceSeq + 1,
      contacts: createdCustomer ? [createdCustomer, ...prev.contacts] : prev.contacts,
      sales: [newInvoice, ...prev.sales],
      birdTransactions:
        input.saleType === 'birds' && input.batchId
          ? [
              {
                id: generateId('btx'),
                tenantId: prev.activeTenantId,
                farmId: activeFarm.id,
                batchId: input.batchId,
                type: 'sale',
                quantity: input.quantity,
                signedDelta: -input.quantity,
                date: input.date,
                sexCategory: input.birdSexCategory ?? 'mixed',
                sourceOrDestination: `Invoice ${invoiceNumber}`,
                reason: `Live bird sale to ${customer.name}`,
                actorName: activeUser.name,
                createdAt: new Date().toISOString(),
              },
              ...prev.birdTransactions,
            ]
          : prev.birdTransactions,
      auditEvents: [
        appendAudit(
          prev,
          'SALE_CREATED',
          invoiceNumber,
          `Created ${input.saleType} sale ₹${totalAmount} for ${customer.name} (${input.paymentStatus})`
        ),
        ...prev.auditEvents,
      ],
    }));

    return { ok: true, message: `Invoice ${invoiceNumber} created.`, id: saleId };
  };

  const updateSalePaymentStatus: FarmContextValue['updateSalePaymentStatus'] = (
    saleId,
    newStatus,
    reference
  ) => {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale) return { ok: false, message: 'Invoice not found.' };
    setState((prev) => ({
      ...prev,
      sales: prev.sales.map((s) =>
        s.id === saleId
          ? {
              ...s,
              paymentStatus: newStatus,
              paymentReference: reference?.trim() || s.paymentReference,
            }
          : s
      ),
      auditEvents: [
        appendAudit(
          prev,
          'PAYMENT_STATUS_UPDATED',
          sale.invoiceNumber,
          `Payment updated from ${sale.paymentStatus} to ${newStatus}`,
          reference
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Updated payment status for ${sale.invoiceNumber} to ${newStatus}.` };
  };

  const cancelSaleInvoice: FarmContextValue['cancelSaleInvoice'] = (saleId, reason) => {
    if (!reason.trim()) {
      return { ok: false, message: 'Cancellation reason is mandatory.' };
    }
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale || sale.invoiceStatus === 'cancelled') {
      return { ok: false, message: 'Invoice cannot be cancelled.' };
    }

    setState((prev) => ({
      ...prev,
      sales: prev.sales.map((s) =>
        s.id === saleId
          ? { ...s, invoiceStatus: 'cancelled', cancellationReason: reason.trim() }
          : s
      ),
      birdTransactions:
        sale.saleType === 'birds' && sale.batchId
          ? [
              {
                id: generateId('btx'),
                tenantId: prev.activeTenantId,
                farmId: sale.farmId,
                batchId: sale.batchId,
                type: 'adjustment',
                quantity: sale.quantity,
                signedDelta: sale.quantity,
                date: todayISO(),
                sourceOrDestination: `Reversal ${sale.invoiceNumber}`,
                reason: `Invoice cancelled: ${reason.trim()}`,
                actorName: activeUser.name,
                createdAt: new Date().toISOString(),
              },
              ...prev.birdTransactions,
            ]
          : prev.birdTransactions,
      auditEvents: [
        appendAudit(
          prev,
          'INVOICE_CANCELLED',
          sale.invoiceNumber,
          `Cancelled ${sale.invoiceNumber} (₹${sale.totalAmount}); stock restored`,
          reason
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Invoice ${sale.invoiceNumber} cancelled and stock reversed.` };
  };

  const recordFinancialEntry: FarmContextValue['recordFinancialEntry'] = (input) => {
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      return { ok: false, message: 'Amount must be positive.' };
    }
    if (!input.category.trim() || !input.description.trim()) {
      return { ok: false, message: 'Category and description are required.' };
    }
    const entry: FinancialEntry = {
      id: generateId('fin'),
      tenantId: state.activeTenantId,
      farmId: activeFarm.id,
      kind: input.kind,
      category: input.category.trim(),
      date: input.date,
      amount: Math.round(input.amount * 100) / 100,
      paymentMode: input.paymentMode,
      batchId: input.batchId || undefined,
      description: input.description.trim(),
      actorName: activeUser.name,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      financialEntries: [entry, ...prev.financialEntries],
      auditEvents: [
        appendAudit(
          prev,
          input.kind === 'expense' ? 'EXPENSE_RECORDED' : 'INCOME_RECORDED',
          entry.category,
          `Recorded ${input.kind} of ₹${entry.amount}: ${entry.description}`
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Saved ${input.kind} of ₹${entry.amount}.` };
  };

  const reverseFinancialEntry: FarmContextValue['reverseFinancialEntry'] = (entryId, reason) => {
    if (!reason.trim()) return { ok: false, message: 'Reason is required for reversal.' };
    const orig = state.financialEntries.find((e) => e.id === entryId);
    if (!orig || orig.isReversed || orig.kind === 'reversal') {
      return { ok: false, message: 'Entry already reversed or invalid.' };
    }
    const reversal: FinancialEntry = {
      id: generateId('fin'),
      tenantId: orig.tenantId,
      farmId: orig.farmId,
      kind: 'reversal',
      category: orig.category,
      date: todayISO(),
      amount: orig.kind === 'expense' ? -orig.amount : -orig.amount,
      paymentMode: orig.paymentMode,
      batchId: orig.batchId,
      description: `Reversal of ${orig.description}`,
      reason: reason.trim(),
      reversedEntryId: orig.id,
      actorName: activeUser.name,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      financialEntries: [
        reversal,
        ...prev.financialEntries.map((e) => (e.id === entryId ? { ...e, isReversed: true } : e)),
      ],
      auditEvents: [
        appendAudit(
          prev,
          'FINANCIAL_REVERSAL',
          orig.category,
          `Reversed ${orig.kind} entry of ₹${orig.amount}`,
          reason
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: 'Correction/reversal posted while preserving original record.' };
  };

  const recordHealthEvent: FarmContextValue['recordHealthEvent'] = (input) => {
    if (!input.batchId || !input.title.trim()) {
      return { ok: false, message: 'Batch and event title are required.' };
    }
    setState((prev) => ({
      ...prev,
      healthEvents: [
        {
          id: generateId('hlt'),
          tenantId: prev.activeTenantId,
          farmId: activeFarm.id,
          batchId: input.batchId,
          date: input.date,
          category: input.category,
          title: input.title.trim(),
          notes: input.notes.trim(),
          actorName: activeUser.name,
          createdAt: new Date().toISOString(),
        },
        ...prev.healthEvents,
      ],
      reminders:
        input.nextReminderDate && input.nextReminderTitle?.trim()
          ? [
              {
                id: generateId('rem'),
                tenantId: prev.activeTenantId,
                farmId: activeFarm.id,
                batchId: input.batchId,
                title: input.nextReminderTitle.trim(),
                category: 'vaccination',
                dueDate: input.nextReminderDate,
                status: 'pending',
                actorName: activeUser.name,
              },
              ...prev.reminders,
            ]
          : prev.reminders,
    }));
    return { ok: true, message: 'Health event saved.' };
  };

  const createReminder: FarmContextValue['createReminder'] = (input) => {
    if (!input.title.trim() || !input.dueDate) {
      return { ok: false, message: 'Title and due date are required.' };
    }
    setState((prev) => ({
      ...prev,
      reminders: [
        {
          id: generateId('rem'),
          tenantId: prev.activeTenantId,
          farmId: activeFarm.id,
          batchId: input.batchId || undefined,
          title: input.title.trim(),
          category: input.category,
          dueDate: input.dueDate,
          status: 'pending',
          actorName: activeUser.name,
        },
        ...prev.reminders,
      ],
    }));
    return { ok: true, message: 'Reminder scheduled.' };
  };

  const completeReminder: FarmContextValue['completeReminder'] = (reminderId) => {
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === reminderId ? { ...r, status: 'completed', completedAt: new Date().toISOString() } : r
      ),
    }));
    return { ok: true, message: 'Reminder marked completed.' };
  };

  const rescheduleReminder: FarmContextValue['rescheduleReminder'] = (
    reminderId,
    newDate,
    reason
  ) => {
    if (!reason.trim()) return { ok: false, message: 'Reason is required to reschedule.' };
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === reminderId
          ? { ...r, dueDate: newDate, status: 'pending', rescheduleReason: reason.trim() }
          : r
      ),
    }));
    return { ok: true, message: `Rescheduled to ${newDate}.` };
  };

  const updateFarmProfile: FarmContextValue['updateFarmProfile'] = (farmId, patch) => {
    setState((prev) => ({
      ...prev,
      farms: prev.farms.map((f) => (f.id === farmId ? { ...f, ...patch } : f)),
      auditEvents: [
        appendAudit(prev, 'FARM_UPDATED', farmId, `Updated farm profile settings`),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: 'Farm profile updated.' };
  };

  const createFarm: FarmContextValue['createFarm'] = ({ name, location, district }) => {
    if (!name.trim() || !location.trim()) {
      return { ok: false, message: 'Farm name and location are required.' };
    }
    const duplicate = state.farms.some(
      (f) => f.tenantId === state.activeTenantId && f.name.toLowerCase() === name.trim().toLowerCase()
    );
    if (duplicate) return { ok: false, message: 'A farm with this name already exists.' };

    const farmId = generateId('farm');
    const newFarm: Farm = {
      id: farmId,
      tenantId: state.activeTenantId,
      name: name.trim(),
      location: location.trim(),
      district: district.trim() || 'Maharashtra',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      allowNegativeStock: false,
      defaultEggUnit: 'piece',
      lowStockAlertEnabled: true,
      eggGrades: ['standard', 'large', 'pullet'],
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      farms: [...prev.farms, newFarm],
      activeFarmId: farmId,
      users: prev.users.map((u) =>
        u.role === 'tenant_owner'
          ? { ...u, assignedFarmIds: [...u.assignedFarmIds, farmId] }
          : u
      ),
    }));
    return { ok: true, message: `Farm "${newFarm.name}" created.`, id: farmId };
  };

  const inviteUser: FarmContextValue['inviteUser'] = (input) => {
    if (!input.name.trim() || !input.phone.trim()) {
      return { ok: false, message: 'Name and mobile number are required.' };
    }
    const newUser: FarmUser = {
      id: generateId('usr'),
      tenantId: state.activeTenantId,
      name: input.name.trim(),
      phone: input.phone.trim(),
      email: input.email.trim() || `${input.name.toLowerCase().replace(/\s+/g, '.')}@farm.in`,
      role: input.role,
      assignedFarmIds: input.assignedFarmIds.length ? input.assignedFarmIds : [activeFarm.id],
      status: 'active',
      locale: lang,
      lastActiveAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      auditEvents: [
        appendAudit(
          prev,
          'USER_INVITED',
          newUser.name,
          `Invited ${newUser.name} as ${newUser.role}`
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Added ${newUser.name} (${newUser.role}).` };
  };

  const updateUserRoleOrStatus: FarmContextValue['updateUserRoleOrStatus'] = (
    userId,
    patch,
    reason
  ) => {
    const target = state.users.find((u) => u.id === userId);
    if (!target) return { ok: false, message: 'User not found.' };
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, ...patch } : u)),
      auditEvents: [
        appendAudit(
          prev,
          'USER_ACCESS_CHANGED',
          target.name,
          `Updated role/status for ${target.name} (${patch.role || target.role} · ${patch.status || target.status})`,
          reason
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Updated access for ${target.name}.` };
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const dismissNotification = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, dismissed: true, read: true } : n
      ),
    }));
  };

  const toggleTenantStatus: FarmContextValue['toggleTenantStatus'] = (tenantId, reason) => {
    if (!reason.trim()) return { ok: false, message: 'Reason is required for tenant status change.' };
    const ten = state.tenants.find((x) => x.id === tenantId);
    if (!ten) return { ok: false, message: 'Tenant not found.' };
    const nextStatus = ten.status === 'active' ? 'suspended' : 'active';
    setState((prev) => ({
      ...prev,
      tenants: prev.tenants.map((x) => (x.id === tenantId ? { ...x, status: nextStatus } : x)),
      auditEvents: [
        appendAudit(
          prev,
          nextStatus === 'suspended' ? 'TENANT_SUSPENDED' : 'TENANT_RESTORED',
          ten.name,
          `Tenant status transitioned ${ten.status} -> ${nextStatus}`,
          reason,
          tenantId
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `Tenant ${ten.name} is now ${nextStatus}.` };
  };

  const updateTenantLicense: FarmContextValue['updateTenantLicense'] = (
    tenantId,
    licenseType,
    licenseStatus
  ) => {
    const ten = state.tenants.find((x) => x.id === tenantId);
    if (!ten) return { ok: false, message: 'Tenant not found.' };
    setState((prev) => ({
      ...prev,
      tenants: prev.tenants.map((x) =>
        x.id === tenantId ? { ...x, licenseType, licenseStatus } : x
      ),
      auditEvents: [
        appendAudit(
          prev,
          'LICENSE_UPDATED',
          ten.name,
          `Updated entitlement to ${licenseType} (${licenseStatus})`,
          undefined,
          tenantId
        ),
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, message: `License updated for ${ten.name}.` };
  };

  const logSupportInspection = (tenantId: string, reason: string) => {
    const ten = state.tenants.find((x) => x.id === tenantId);
    if (!ten) return;
    setState((prev) => ({
      ...prev,
      auditEvents: [
        appendAudit(
          prev,
          'SUPPORT_DIAGNOSTIC_ACCESS',
          ten.name,
          `Authorized break-glass support metadata view for ${ten.name}`,
          reason,
          tenantId
        ),
        ...prev.auditEvents,
      ],
    }));
  };

  const completeOnboarding: FarmContextValue['completeOnboarding'] = (input) => {
    const tenantId = generateId('ten');
    const farmId = generateId('farm');
    const userId = generateId('usr');
    const batchId = generateId('bat');
    const cleanCode = input.batchCode.trim().toUpperCase();

    const newTenant: TenantAccount = {
      id: tenantId,
      name: input.farmName.trim(),
      ownerName: input.ownerName.trim(),
      phone: input.phone.trim(),
      district: input.district.trim(),
      status: 'active',
      licenseType: 'one_time_lifetime',
      licenseStatus: 'active',
      licenseEffectiveDate: todayISO(),
      farmCount: 1,
      createdAt: new Date().toISOString(),
    };
    const newFarm: Farm = {
      id: farmId,
      tenantId,
      name: input.farmName.trim(),
      location: input.location.trim(),
      district: input.district.trim(),
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      allowNegativeStock: false,
      defaultEggUnit: 'piece',
      lowStockAlertEnabled: true,
      eggGrades: ['standard', 'large', 'pullet'],
      createdAt: new Date().toISOString(),
    };
    const newOwner: FarmUser = {
      id: userId,
      tenantId,
      name: input.ownerName.trim(),
      phone: input.phone.trim(),
      email: 'owner@farm.in',
      role: 'tenant_owner',
      assignedFarmIds: [farmId],
      status: 'active',
      locale: input.language,
      lastActiveAt: new Date().toISOString(),
    };
    const newBatch: Batch = {
      id: batchId,
      tenantId,
      farmId,
      batchCode: cleanCode,
      breed: input.breed.trim(),
      placementDate: todayISO(),
      openingQuantity: input.openingQuantity,
      status: 'active',
    };

    setLang(input.language);
    setState((prev) => ({
      ...prev,
      tenants: [newTenant, ...prev.tenants],
      farms: [newFarm, ...prev.farms],
      users: [newOwner, ...prev.users],
      batches: [newBatch, ...prev.batches],
      birdTransactions: [
        {
          id: generateId('btx'),
          tenantId,
          farmId,
          batchId,
          type: 'placement',
          quantity: input.openingQuantity,
          signedDelta: input.openingQuantity,
          date: todayISO(),
          sexCategory: 'mixed',
          reason: 'Initial onboarding placement',
          actorName: input.ownerName.trim(),
          createdAt: new Date().toISOString(),
        },
        ...prev.birdTransactions,
      ],
      activeTenantId: tenantId,
      activeFarmId: farmId,
      activeUserId: userId,
      auditEvents: [
        {
          id: generateId('aud'),
          tenantId,
          farmId,
          actorName: input.ownerName.trim(),
          actorRole: 'tenant_owner',
          action: 'TENANT_ONBOARDED',
          entity: newFarm.name,
          summary: `Completed onboarding with batch ${cleanCode} (${input.openingQuantity} birds)`,
          timestamp: new Date().toISOString(),
        },
        ...prev.auditEvents,
      ],
    }));
    setActiveScreen('dashboard');
    return { ok: true, message: `Welcome to ${newFarm.name}! Setup complete.` };
  };

  return (
    <FarmContext.Provider
      value={{
        state,
        lang,
        setLang,
        t,
        activeScreen,
        setActiveScreen,
        activeTenant,
        activeFarm,
        activeUser,
        tenantFarms,
        canAccess,
        switchFarm,
        switchUser,
        resetDemoData,
        getBatchCurrentCount,
        getBatchStats,
        getItemBalance,
        isItemExpired,
        getEggStockByGrade,
        createBatch,
        recordMortality,
        transferBirds,
        reconcileBatchStock,
        toggleBatchStatus,
        createInventoryItem,
        recordInventoryPurchase,
        issueInventoryStock,
        adjustInventoryStock,
        startHydroponicBatch,
        completeHydroponicBatch,
        issueHydroponicFodder,
        recordEggCollection,
        recordEggAdjustment,
        createContact,
        createSaleInvoice,
        updateSalePaymentStatus,
        cancelSaleInvoice,
        recordFinancialEntry,
        reverseFinancialEntry,
        recordHealthEvent,
        createReminder,
        completeReminder,
        rescheduleReminder,
        updateFarmProfile,
        createFarm,
        inviteUser,
        updateUserRoleOrStatus,
        markNotificationRead,
        dismissNotification,
        toggleTenantStatus,
        updateTenantLicense,
        logSupportInspection,
        completeOnboarding,
      }}
    >
      {children}
    </FarmContext.Provider>
  );
};

export function useFarm(): FarmContextValue {
  const ctx = useContext(FarmContext);
  if (!ctx) throw new Error('useFarm must be used inside FarmProvider');
  return ctx;
}

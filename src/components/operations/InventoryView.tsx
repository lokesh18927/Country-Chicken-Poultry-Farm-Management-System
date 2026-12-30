import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarClock,
  History,
  Plus,
  ReceiptIndianRupee,
  RefreshCw,
  SlidersHorizontal,
  Sprout,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';
import { BatchDto, batchesApi } from '../../services/batchesApi';
import {
  ContactDto,
  FinancialEntryDto,
  HydroponicBatchDto,
  InventoryItemDto,
  InventoryTransactionDto,
  operationsApi,
} from '../../services/operationsApi';
import { InventoryCategory, PaymentMode } from '../../types/poultry';
import { formatDateIN, formatINR, formatNumberIN, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

type SectionTab = InventoryCategory | 'unexpected';

function addDaysISO(baseDate: string, days: number): string {
  const dt = new Date(`${baseDate}T00:00:00`);
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

function diffDaysFromToday(targetDate: string, today: string): number {
  const a = new Date(`${today}T00:00:00`).getTime();
  const b = new Date(`${targetDate}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

const VEG_PRESETS = [
  { label: 'कोबी (Cabbage)', name: 'Cabbage (कोबी)', unit: 'kg', rate: '20' },
  { label: 'भोपळा (Pumpkin)', name: 'Pumpkin (भोपळा)', unit: 'kg', rate: '22' },
  { label: 'पालेभाज्या (Greens)', name: 'Leafy Greens (पालेभाज्या)', unit: 'kg', rate: '18' },
];

const UNEXPECTED_PRESETS = [
  { key: 'repair', en: 'Repair / Maintenance', mr: 'दुरुस्ती / देखभाल' },
  { key: 'vet', en: 'Emergency Vet / Med', mr: 'तातडीचे डॉक्टर / औषध' },
  { key: 'electricity', en: 'Electricity / Water', mr: 'वीज / पाणी' },
  { key: 'transport', en: 'Transport / Fuel', mr: 'वाहतूक / इंधन' },
  { key: 'labour', en: 'Extra Labour', mr: 'अतिरिक्त मजुरी' },
  { key: 'other', en: 'Other Unexpected', mr: 'इतर अचानक खर्च' },
];

export const InventoryView: React.FC = () => {
  const {
    state,
    lang,
    t,
    activeFarm,
    getItemBalance,
    isItemExpired,
    createInventoryItem,
    recordInventoryPurchase,
    issueInventoryStock,
    adjustInventoryStock,
    startHydroponicBatch,
    completeHydroponicBatch,
    issueHydroponicFodder,
    recordFinancialEntry,
  } = useFarm();
  const { isAuthenticated, farms, activeFarmId, activeRole } = useAuth();
  const isLive = isAuthenticated;
  const liveFarmId = activeFarmId ?? farms[0]?.id ?? '';
  const liveFarmName = farms.find((f) => f.id === liveFarmId)?.name ?? activeFarm.name;
  const canManage =
    !isLive ||
    activeRole === 'tenant_owner' ||
    activeRole === 'farm_manager' ||
    activeRole === 'store_operator';
  const canOverrideExpired =
    !isLive || activeRole === 'tenant_owner' || activeRole === 'farm_manager';
  const canRecordExpense =
    !isLive ||
    activeRole === 'tenant_owner' ||
    activeRole === 'farm_manager' ||
    activeRole === 'accounts_operator';

  const [category, setCategory] = useState<SectionTab>(() => {
    try {
      const saved = sessionStorage.getItem('deshiflock_inventory_tab');
      sessionStorage.removeItem('deshiflock_inventory_tab');
      if (
        saved === 'feed' ||
        saved === 'hydroponic' ||
        saved === 'vegetables' ||
        saved === 'medicine' ||
        saved === 'unexpected'
      ) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'feed';
  });
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Live API state
  const [liveItems, setLiveItems] = useState<InventoryItemDto[]>([]);
  const [liveTxs, setLiveTxs] = useState<InventoryTransactionDto[]>([]);
  const [liveHydro, setLiveHydro] = useState<HydroponicBatchDto[]>([]);
  const [liveBatches, setLiveBatches] = useState<BatchDto[]>([]);
  const [liveSuppliers, setLiveSuppliers] = useState<ContactDto[]>([]);
  const [liveFinance, setLiveFinance] = useState<FinancialEntryDto[]>([]);

  // Modals
  const [showAddItem, setShowAddItem] = useState(false);
  const [purchaseItemId, setPurchaseItemId] = useState<string | null>(null);
  const [issueItemId, setIssueItemId] = useState<string | null>(null);
  const [adjustItemId, setAdjustItemId] = useState<string | null>(null);
  const [ledgerItemId, setLedgerItemId] = useState<string | null>(null);
  const [showUnexpectedModal, setShowUnexpectedModal] = useState(false);

  // Hydroponic Modals
  const [showStartHydro, setShowStartHydro] = useState(false);
  const [completeHydroId, setCompleteHydroId] = useState<string | null>(null);
  const [issueHydroId, setIssueHydroId] = useState<string | null>(null);

  // Add Item Form
  const [itemName, setItemName] = useState('');
  const [itemUnit, setItemUnit] = useState('kg');
  const [reorderLevel, setReorderLevel] = useState('50');
  const [unitCost, setUnitCost] = useState('30');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [openingQty, setOpeningQty] = useState('');
  const [openingRecordExp, setOpeningRecordExp] = useState(true);

  // Purchase Form
  const [purDate, setPurDate] = useState(todayISO());
  const [purQty, setPurQty] = useState('100');
  const [purRate, setPurRate] = useState('34');
  const [purSupplier, setPurSupplier] = useState('');
  const [purPayMode, setPurPayMode] = useState<PaymentMode>('upi');
  const [purRecordExp, setPurRecordExp] = useState(true);
  const [purBatchNo, setPurBatchNo] = useState('');
  const [purExpiry, setPurExpiry] = useState('');

  // Issue Form
  const [issDate, setIssDate] = useState(todayISO());
  const [issQty, setIssQty] = useState('10');
  const [issBatchId, setIssBatchId] = useState('');
  const [issReason, setIssReason] = useState('');
  const [issOverrideExpired, setIssOverrideExpired] = useState(false);

  // Adjust Form
  const [adjDate, setAdjDate] = useState(todayISO());
  const [adjDelta, setAdjDelta] = useState('0');
  const [adjReason, setAdjReason] = useState('');

  // Hydroponic Forms (Maize / Wheat, 8-10 days cycle)
  const [hydCode, setHydCode] = useState(() => `HYD-${todayISO().replace(/-/g, '').slice(4)}-M`);
  const [hydGrain, setHydGrain] = useState('Maize (मका)');
  const [hydDays, setHydDays] = useState(9);
  const [hydRawKg, setHydRawKg] = useState('10');
  const [hydExpKg, setHydExpKg] = useState('50');
  const [hydCost, setHydCost] = useState('320');
  const [hydStartDate, setHydStartDate] = useState(todayISO());
  const [hydReadyDate, setHydReadyDate] = useState(() => addDaysISO(todayISO(), 9));
  const [hydActualKg, setHydActualKg] = useState('50');
  const [hydCompleteDate, setHydCompleteDate] = useState(todayISO());

  // Sudden / Unexpected Expense Form
  const [unexpDate, setUnexpDate] = useState(todayISO());
  const [unexpTag, setUnexpTag] = useState('repair');
  const [unexpAmount, setUnexpAmount] = useState('');
  const [unexpPayMode, setUnexpPayMode] = useState<PaymentMode>('cash');
  const [unexpBatchId, setUnexpBatchId] = useState('');
  const [unexpDesc, setUnexpDesc] = useState('');

  const loadInventory = useCallback(async () => {
    if (!isLive || !liveFarmId) return;
    setLoading(true);
    try {
      const invRes = await operationsApi.listInventory(liveFarmId);
      setLiveItems(invRes.items);
      setLiveTxs(invRes.transactions);
      setLiveHydro(invRes.hydroponicBatches);
      try {
        const bRes = await batchesApi.list({ farmId: liveFarmId, status: 'active' });
        setLiveBatches(bRes.batches);
      } catch {
        setLiveBatches([]);
      }
      try {
        const sRes = await operationsApi.listContacts(liveFarmId, 'supplier');
        setLiveSuppliers(sRes.contacts);
      } catch {
        setLiveSuppliers([]);
      }
      try {
        const fRes = await operationsApi.listFinance(liveFarmId);
        setLiveFinance(fRes.entries);
      } catch {
        setLiveFinance([]);
      }
    } catch (e) {
      setFeedback({
        ok: false,
        message: e instanceof ApiError ? e.message : 'Failed to load inventory.',
      });
    } finally {
      setLoading(false);
    }
  }, [isLive, liveFarmId]);

  useEffect(() => {
    if (isLive) void loadInventory();
  }, [isLive, loadInventory]);

  const allItems: InventoryItemDto[] = isLive
    ? liveItems
    : state.inventoryItems
        .filter((i) => i.farmId === activeFarm.id)
        .map((i) => {
          const bal = getItemBalance(i.id);
          return {
            id: i.id,
            farmId: i.farmId,
            category: i.category,
            name: i.name,
            unit: i.unit,
            reorderLevel: i.reorderLevel,
            unitCost: i.unitCost,
            batchNumber: i.batchNumber ?? null,
            expiryDate: i.expiryDate ?? null,
            balance: bal,
            stockValue: Math.max(0, bal) * i.unitCost,
            isLowStock: bal <= i.reorderLevel,
            isExpired: isItemExpired(i),
          };
        });

  const farmItems = category === 'unexpected' ? [] : allItems.filter((i) => i.category === category);
  const allTxs: InventoryTransactionDto[] = isLive
    ? liveTxs
    : state.inventoryTransactions
        .filter((tx) => tx.farmId === activeFarm.id)
        .map((tx) => ({
          id: tx.id,
          farmId: tx.farmId,
          itemId: tx.itemId,
          category: tx.category,
          type: tx.type,
          quantity: tx.quantity,
          signedDelta: tx.signedDelta,
          unit: tx.unit,
          rate: tx.rate,
          totalCost: tx.totalCost,
          date: tx.date,
          batchId: tx.batchId ?? null,
          supplierId: tx.supplierId ?? null,
          reason: tx.reason ?? null,
          actorName: tx.actorName,
          createdAt: tx.createdAt,
        }));
  const categoryTxs =
    category === 'unexpected' ? [] : allTxs.filter((tx) => tx.category === category);
  const today = todayISO();
  const monthPrefix = today.slice(0, 7);
  const purchasedTodayQty = categoryTxs
    .filter((tx) => tx.type === 'purchase' && tx.date === today)
    .reduce((sum, tx) => sum + tx.quantity, 0);
  const purchasedTodayCost = categoryTxs
    .filter((tx) => tx.type === 'purchase' && tx.date === today)
    .reduce((sum, tx) => sum + tx.totalCost, 0);
  const issuedTodayQty = categoryTxs
    .filter((tx) => tx.type === 'issue' && tx.date === today)
    .reduce((sum, tx) => sum + tx.quantity, 0);
  const issuedTodayCost = categoryTxs
    .filter((tx) => tx.type === 'issue' && tx.date === today)
    .reduce((sum, tx) => sum + tx.totalCost, 0);
  const totalCategoryStock = farmItems.reduce((sum, item) => sum + Math.max(0, item.balance), 0);
  const rawPrimaryUnit = farmItems[0]?.unit ?? (category === 'medicine' ? 'ml' : 'kg');
  const primaryUnit = /^\d+(\.\d+)?$/.test(rawPrimaryUnit)
    ? category === 'medicine'
      ? 'ml'
      : 'kg'
    : rawPrimaryUnit;
  const dailyLogRows = categoryTxs
    .filter((tx) => tx.type === 'issue' || tx.type === 'purchase' || tx.type === 'production_output')
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20);

  const unexpectedExpenses: FinancialEntryDto[] = (
    isLive
      ? liveFinance
      : state.financialEntries
          .filter((e) => e.farmId === activeFarm.id)
          .map((e) => ({
            id: e.id,
            farmId: e.farmId,
            kind: e.kind,
            category: e.category,
            date: e.date,
            amount: e.amount,
            paymentMode: e.paymentMode,
            batchId: e.batchId ?? null,
            referenceId: e.referenceId ?? null,
            description: e.description,
            reason: e.reason ?? null,
            reversedEntryId: e.reversedEntryId ?? null,
            isReversed: Boolean(e.isReversed),
            actorName: e.actorName,
            createdAt: e.createdAt,
          }))
  ).filter((e) => e.kind === 'expense' && !e.isReversed && e.category === 'unexpected');
  const unexpectedToday = unexpectedExpenses
    .filter((e) => e.date === today)
    .reduce((sum, e) => sum + e.amount, 0);
  const unexpectedMonth = unexpectedExpenses
    .filter((e) => e.date.startsWith(monthPrefix))
    .reduce((sum, e) => sum + e.amount, 0);
  const unexpectedTotal = unexpectedExpenses.reduce((sum, e) => sum + e.amount, 0);

  const activeBatches = isLive
    ? liveBatches.map((b) => ({ id: b.id, batchCode: b.batchCode, breed: b.breed }))
    : state.batches
        .filter((b) => b.farmId === activeFarm.id && b.status === 'active')
        .map((b) => ({ id: b.id, batchCode: b.batchCode, breed: b.breed }));
  const suppliers = isLive
    ? liveSuppliers.map((c) => ({ id: c.id, name: c.name }))
    : state.contacts
        .filter((c) => c.farmId === activeFarm.id && c.kind === 'supplier')
        .map((c) => ({ id: c.id, name: c.name }));
  const hydroBatches: HydroponicBatchDto[] = isLive
    ? liveHydro
    : state.hydroponicBatches
        .filter((h) => h.farmId === activeFarm.id)
        .map((h) => ({
          id: h.id,
          farmId: h.farmId,
          batchCode: h.batchCode,
          grainType: h.grainType,
          rawInputKg: h.rawInputKg,
          expectedYieldKg: h.expectedYieldKg,
          actualYieldKg: h.actualYieldKg ?? null,
          issuedKg: h.issuedKg,
          remainingKg:
            h.actualYieldKg !== undefined ? Math.max(0, h.actualYieldKg - h.issuedKg) : 0,
          seedCost: h.seedCost,
          startDate: h.startDate,
          expectedReadyDate: h.expectedReadyDate,
          readyDate: h.readyDate ?? null,
          status: h.status,
          linkedItemId: h.linkedItemId,
        }));

  const maizeTodayKg = hydroBatches
    .filter((h) => h.startDate === today && /maize|मका/i.test(h.grainType))
    .reduce((sum, h) => sum + h.rawInputKg, 0);
  const wheatTodayKg = hydroBatches
    .filter((h) => h.startDate === today && /wheat|गहू/i.test(h.grainType))
    .reduce((sum, h) => sum + h.rawInputKg, 0);
  const readyHydroCount = hydroBatches.filter(
    (h) => h.status === 'ready' && h.remainingKg > 0
  ).length;

  const categoryTabs: { id: SectionTab; label: string }[] = [
    { id: 'feed', label: t.inventory.feed },
    { id: 'hydroponic', label: t.inventory.hydroponic },
    { id: 'vegetables', label: lang === 'mr' ? 'भाजीपाला (कोबी/भोपळा)' : 'Vegetables' },
    { id: 'medicine', label: t.inventory.medicine },
    { id: 'unexpected', label: lang === 'mr' ? 'अचानक खर्च' : 'Unexpected Exp.' },
  ];

  const handleQuickAddVegetable = async (preset: (typeof VEG_PRESETS)[number]) => {
    const existing = allItems.find(
      (i) => i.category === 'vegetables' && i.name.toLowerCase() === preset.name.toLowerCase()
    );
    if (existing) {
      setPurRate(String(existing.unitCost));
      setPurDate(today);
      setPurchaseItemId(existing.id);
      setFeedback({
        ok: true,
        message:
          lang === 'mr'
            ? `${preset.label} आधीच उपलब्ध आहे — आता खरेदी प्रमाण नोंदवा.`
            : `${preset.label} already exists — enter purchase stock quantity.`,
      });
      return;
    }
    if (isLive) {
      if (!liveFarmId) return;
      setSubmitting(true);
      try {
        const created = await operationsApi.createInventoryItem({
          farmId: liveFarmId,
          category: 'vegetables',
          name: preset.name,
          unit: preset.unit,
          reorderLevel: 10,
          unitCost: Number(preset.rate),
        });
        setFeedback({
          ok: true,
          message:
            lang === 'mr'
              ? `${preset.label} जोडले! आता किती खरेदी केले ते नोंदवा.`
              : `Added ${preset.label}! Now record purchase quantity before issuing.`,
        });
        await loadInventory();
        setPurRate(String(created.item.unitCost));
        setPurDate(today);
        setPurchaseItemId(created.item.id);
      } catch (err) {
        setFeedback({
          ok: false,
          message: err instanceof ApiError ? err.message : 'Failed to add vegetable item.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }
    const res = createInventoryItem({
      category: 'vegetables',
      name: preset.name,
      unit: preset.unit,
      reorderLevel: 10,
      unitCost: Number(preset.rate),
    });
    setFeedback(res);
  };

  const handleUnexpectedExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const tagObj = UNEXPECTED_PRESETS.find((p) => p.key === unexpTag);
    const prefix = tagObj ? (lang === 'mr' ? tagObj.mr : tagObj.en) : 'Unexpected';
    const fullDescription = `${prefix}: ${unexpDesc.trim()}`;
    if (isLive) {
      if (!liveFarmId) return;
      setSubmitting(true);
      try {
        await operationsApi.createFinanceEntry({
          farmId: liveFarmId,
          kind: 'expense',
          category: 'unexpected',
          date: unexpDate,
          amount: Number(unexpAmount),
          paymentMode: unexpPayMode,
          batchId: unexpBatchId || undefined,
          description: fullDescription,
        });
        setFeedback({
          ok: true,
          message:
            lang === 'mr'
              ? `अचानक खर्च नोंदवला (${formatINR(Number(unexpAmount))}). डॅशबोर्डवर अपडेट झाला.`
              : `Sudden expense recorded (${formatINR(Number(unexpAmount))}) and posted to Dashboard.`,
        });
        setShowUnexpectedModal(false);
        setUnexpAmount('');
        setUnexpDesc('');
        await loadInventory();
      } catch (err) {
        setFeedback({
          ok: false,
          message: err instanceof ApiError ? err.message : 'Failed to record unexpected expense.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }
    const res = recordFinancialEntry({
      kind: 'expense',
      category: 'unexpected',
      date: unexpDate,
      amount: Number(unexpAmount),
      paymentMode: unexpPayMode,
      batchId: unexpBatchId || undefined,
      description: fullDescription,
    });
    setFeedback(res);
    if (res.ok) {
      setShowUnexpectedModal(false);
      setUnexpAmount('');
      setUnexpDesc('');
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (category === 'unexpected') return;
    const initQty = Number(openingQty || 0);
    if (isLive) {
      if (!liveFarmId) return;
      setSubmitting(true);
      try {
        const created = await operationsApi.createInventoryItem({
          farmId: liveFarmId,
          category,
          name: itemName.trim(),
          unit: itemUnit.trim(),
          reorderLevel: Number(reorderLevel),
          unitCost: Number(unitCost),
          batchNumber: batchNumber.trim() || undefined,
          expiryDate: expiryDate || undefined,
        });
        if (initQty > 0) {
          await operationsApi.purchaseInventory(created.item.id, {
            date: today,
            quantity: initQty,
            rate: Number(unitCost),
            paymentMode: purPayMode,
            recordExpense: openingRecordExp,
            batchNumber: batchNumber.trim() || undefined,
            expiryDate: expiryDate || undefined,
          });
        }
        setFeedback({
          ok: true,
          message:
            initQty > 0
              ? lang === 'mr'
                ? `"${itemName.trim()}" जोडले आणि ${initQty} ${itemUnit} स्टॉक जमा केला!`
                : `Added "${itemName.trim()}" with opening stock of ${initQty} ${itemUnit}.`
              : `Added "${itemName.trim()}" to ${category} ledger.`,
        });
        setShowAddItem(false);
        setItemName('');
        setBatchNumber('');
        setExpiryDate('');
        setOpeningQty('');
        await loadInventory();
      } catch (err) {
        setFeedback({
          ok: false,
          message: err instanceof ApiError ? err.message : 'Failed to create inventory item.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const res = createInventoryItem({
      category,
      name: itemName,
      unit: itemUnit,
      reorderLevel: Number(reorderLevel),
      unitCost: Number(unitCost),
      batchNumber: batchNumber || undefined,
      expiryDate: expiryDate || undefined,
    });
    setFeedback(res);
    if (res.ok) {
      setShowAddItem(false);
      setItemName('');
      setBatchNumber('');
      setExpiryDate('');
      setOpeningQty('');
    }
  };

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purchaseItemId) return;
    if (isLive) {
      setSubmitting(true);
      try {
        await operationsApi.purchaseInventory(purchaseItemId, {
          date: purDate,
          quantity: Number(purQty),
          rate: Number(purRate),
          supplierId: purSupplier || undefined,
          paymentMode: purPayMode,
          recordExpense: purRecordExp,
          batchNumber: purBatchNo.trim() || undefined,
          expiryDate: purExpiry || undefined,
        });
        setFeedback({ ok: true, message: 'Purchase recorded in stock ledger.' });
        setPurchaseItemId(null);
        setPurBatchNo('');
        setPurExpiry('');
        await loadInventory();
      } catch (err) {
        setFeedback({
          ok: false,
          message: err instanceof ApiError ? err.message : 'Failed to record purchase.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const res = recordInventoryPurchase({
      itemId: purchaseItemId,
      date: purDate,
      quantity: Number(purQty),
      rate: Number(purRate),
      supplierId: purSupplier || undefined,
      paymentMode: purPayMode,
      recordExpense: purRecordExp,
    });
    setFeedback(res);
    if (res.ok) setPurchaseItemId(null);
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueItemId) return;
    if (isLive) {
      setSubmitting(true);
      try {
        await operationsApi.issueInventory(issueItemId, {
          date: issDate,
          quantity: Number(issQty),
          batchId: issBatchId || undefined,
          reason: issReason.trim() || 'Stock issued',
          allowExpiredOverride: issOverrideExpired || undefined,
        });
        setFeedback({ ok: true, message: 'Stock issued from inventory.' });
        setIssueItemId(null);
        setIssReason('');
        setIssOverrideExpired(false);
        await loadInventory();
      } catch (err) {
        setFeedback({
          ok: false,
          message: err instanceof ApiError ? err.message : 'Failed to issue stock.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const res = issueInventoryStock({
      itemId: issueItemId,
      date: issDate,
      quantity: Number(issQty),
      batchId: issBatchId || undefined,
      reason: issReason,
    });
    setFeedback(res);
    if (res.ok) {
      setIssueItemId(null);
      setIssReason('');
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItemId) return;
    if (isLive) {
      setSubmitting(true);
      try {
        await operationsApi.adjustInventory(adjustItemId, {
          date: adjDate,
          signedDelta: Number(adjDelta),
          reason: adjReason.trim(),
        });
        setFeedback({ ok: true, message: 'Stock adjustment recorded.' });
        setAdjustItemId(null);
        setAdjReason('');
        await loadInventory();
      } catch (err) {
        setFeedback({
          ok: false,
          message: err instanceof ApiError ? err.message : 'Failed to adjust stock.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const res = adjustInventoryStock({
      itemId: adjustItemId,
      date: adjDate,
      signedDelta: Number(adjDelta),
      reason: adjReason,
    });
    setFeedback(res);
    if (res.ok) {
      setAdjustItemId(null);
      setAdjReason('');
    }
  };

  const handleStartHydro = async (e: React.FormEvent) => {
    e.preventDefault();
    const linked =
      allItems.find((i) => i.category === 'hydroponic')?.id || '';
    if (isLive) {
      if (!liveFarmId) return;
      if (!linked) {
        setFeedback({
          ok: false,
          message: 'Please create a Hydroponic fodder item first to link harvested yield.',
        });
        return;
      }
      setSubmitting(true);
      try {
        await operationsApi.startHydro({
          farmId: liveFarmId,
          batchCode: hydCode.trim(),
          grainType: hydGrain.trim(),
          rawInputKg: Number(hydRawKg),
          expectedYieldKg: Number(hydExpKg),
          seedCost: Number(hydCost),
          startDate: hydStartDate,
          expectedReadyDate: hydReadyDate,
          linkedItemId: linked,
        });
        setFeedback({ ok: true, message: `Hydroponic cycle ${hydCode.trim()} started.` });
        setShowStartHydro(false);
        await loadInventory();
      } catch (err) {
        setFeedback({
          ok: false,
          message: err instanceof ApiError ? err.message : 'Failed to start hydroponic batch.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const res = startHydroponicBatch({
      batchCode: hydCode,
      grainType: hydGrain,
      rawInputKg: Number(hydRawKg),
      expectedYieldKg: Number(hydExpKg),
      seedCost: Number(hydCost),
      startDate: hydStartDate,
      expectedReadyDate: hydReadyDate,
      linkedItemId: linked,
    });
    setFeedback(res);
    if (res.ok) setShowStartHydro(false);
  };

  const handleCompleteHydro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeHydroId) return;
    if (isLive) {
      setSubmitting(true);
      try {
        await operationsApi.completeHydro(completeHydroId, hydCompleteDate, Number(hydActualKg));
        setFeedback({ ok: true, message: 'Hydroponic yield harvested into stock.' });
        setCompleteHydroId(null);
        await loadInventory();
      } catch (err) {
        setFeedback({
          ok: false,
          message: err instanceof ApiError ? err.message : 'Failed to record yield.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const res = completeHydroponicBatch({
      hydroBatchId: completeHydroId,
      readyDate: hydCompleteDate,
      actualYieldKg: Number(hydActualKg),
    });
    setFeedback(res);
    if (res.ok) setCompleteHydroId(null);
  };

  const handleIssueHydro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueHydroId) return;
    if (isLive) {
      setSubmitting(true);
      try {
        await operationsApi.issueHydro(issueHydroId, {
          date: issDate,
          quantityKg: Number(issQty),
          batchId: issBatchId || undefined,
          reason: issReason.trim() || 'Hydroponic fodder feeding',
        });
        setFeedback({ ok: true, message: 'Hydroponic fodder issued.' });
        setIssueHydroId(null);
        setIssReason('');
        await loadInventory();
      } catch (err) {
        setFeedback({
          ok: false,
          message: err instanceof ApiError ? err.message : 'Failed to issue fodder.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const res = issueHydroponicFodder({
      hydroBatchId: issueHydroId,
      date: issDate,
      quantityKg: Number(issQty),
      batchId: issBatchId || undefined,
      reason: issReason,
    });
    setFeedback(res);
    if (res.ok) {
      setIssueHydroId(null);
      setIssReason('');
    }
  };

  const ledgerItem = allItems.find((i) => i.id === ledgerItemId);
  const purchaseTarget = allItems.find((i) => i.id === purchaseItemId);
  const issueTarget = allItems.find((i) => i.id === issueItemId);
  const ledgerTxs = isLive
    ? liveTxs.filter((tx) => tx.itemId === ledgerItemId)
    : state.inventoryTransactions.filter((tx) => tx.itemId === ledgerItemId);

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Header & Category Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.inventory.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isLive ? liveFarmName : activeFarm.name} · Separate category ledgers
            {isLive ? ' · Live API' : ' · Demo Workspace'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isLive && (
            <button
              type="button"
              onClick={() => void loadInventory()}
              disabled={loading}
              title="Refresh"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg min-h-[40px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}

          <div className="flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg overflow-x-auto">
            {categoryTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  category === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {category === 'hydroponic' && canManage && (
            <button
              type="button"
              onClick={() => {
                setHydStartDate(today);
                setHydReadyDate(addDaysISO(today, hydDays));
                setHydCode(`HYD-${today.replace(/-/g, '').slice(4)}-${/wheat|गहू/i.test(hydGrain) ? 'W' : 'M'}`);
                setShowStartHydro(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap min-h-[40px]"
            >
              <Sprout className="w-4 h-4" />
              <span>{lang === 'mr' ? 'मका / गहू ठेवा (8-10 दिवस)' : 'Set Maize / Wheat'}</span>
            </button>
          )}

          {category === 'unexpected' && canRecordExpense && (
            <button
              type="button"
              onClick={() => setShowUnexpectedModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg whitespace-nowrap min-h-[40px]"
            >
              <ReceiptIndianRupee className="w-4 h-4" />
              <span>{lang === 'mr' ? '+ अचानक खर्च नोंदवा' : '+ Add Sudden Expense'}</span>
            </button>
          )}

          {category !== 'unexpected' && farmItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setIssDate(today);
                setIssQty('10');
                setIssOverrideExpired(false);
                setIssReason(
                  lang === 'mr' ? 'आज कोंबड्यांना दिले' : 'Fed to birds today'
                );
                setIssueItemId(farmItems[0].id);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg whitespace-nowrap min-h-[40px]"
            >
              <ArrowUpFromLine className="w-4 h-4" />
              <span>{lang === 'mr' ? 'आज कोंबड्यांना दिले' : "Log Today's Use"}</span>
            </button>
          )}

          {category !== 'unexpected' && canManage && (
            <button
              type="button"
              onClick={() => {
                setItemUnit(category === 'medicine' ? 'ml' : 'kg');
                setShowAddItem(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap min-h-[40px] ${
                category === 'hydroponic'
                  ? 'text-slate-700 bg-white border border-slate-200 hover:bg-slate-50'
                  : 'text-white bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>{t.inventory.addItem}</span>
            </button>
          )}
        </div>
      </div>

      {/* Sudden / Unexpected Expenses Section */}
      {category === 'unexpected' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-rose-200/80 rounded-xl p-4">
              <div className="text-xs font-medium text-rose-700">
                {lang === 'mr' ? 'आजचे अचानक खर्च' : "Today's Sudden Expenses"}
              </div>
              <div className="text-2xl font-bold font-mono text-rose-900 mt-1 tabular-nums">
                {formatINR(unexpectedToday)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-600">
                {lang === 'mr' ? 'या महिन्याचे अचानक खर्च' : 'This Month Sudden Expenses'}
              </div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
                {formatINR(unexpectedMonth)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-600">
                {lang === 'mr' ? 'एकूण अचानक खर्च' : 'Total Sudden Expenses'}
              </div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
                {formatINR(unexpectedTotal)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {lang === 'mr'
                    ? 'अचानक / आपत्कालीन खर्चाच्या नोंदी'
                    : 'Sudden / Unexpected Expense Log'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'mr'
                    ? 'येथील सर्व खर्च आपोआप डॅशबोर्ड आणि आर्थिक खात्यात (Expenses) दिसतात.'
                    : 'All entries automatically reflect in the Dashboard & Finance Ledger.'}
                </p>
              </div>
              {canRecordExpense && (
                <button
                  type="button"
                  onClick={() => setShowUnexpectedModal(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg"
                >
                  {lang === 'mr' ? '+ नवीन नोंद' : '+ New Entry'}
                </button>
              )}
            </div>

            {unexpectedExpenses.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                {lang === 'mr'
                  ? 'अद्याप कोणताही अचानक खर्च नोंदवलेला नाही.'
                  : 'No unexpected expenses recorded yet.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">{t.common.date}</th>
                      <th className="py-3 px-4">{lang === 'mr' ? 'खर्चाचा तपशील' : 'Description'}</th>
                      <th className="py-3 px-4">{lang === 'mr' ? 'पेमेंट प्रकार' : 'Mode'}</th>
                      <th className="py-3 px-4 text-right">{lang === 'mr' ? 'रक्कम' : 'Amount'}</th>
                      <th className="py-3 px-4">{t.common.actor}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {unexpectedExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {formatDateIN(exp.date, lang)}
                        </td>
                        <td className="py-3 px-4 text-slate-800 font-medium">{exp.description}</td>
                        <td className="py-3 px-4 text-xs uppercase text-slate-600">
                          {exp.paymentMode.replace('_', ' ')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-rose-800 whitespace-nowrap">
                          {formatINR(exp.amount)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">{exp.actorName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5 Section Cards — Click any section to open Purchase / Fed Today options */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {categoryTabs.map((tab) => {
          const active = category === tab.id;
          const isUnexp = tab.id === 'unexpected';
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
                active
                  ? isUnexp
                    ? 'bg-rose-700 text-white border-rose-700 shadow-xs'
                    : 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                  : isUnexp
                    ? 'bg-rose-50/50 text-rose-900 border-rose-200 hover:bg-rose-50'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40'
              }`}
            >
              <div className="text-xs font-bold leading-snug">{tab.label}</div>
              <div
                className={`text-[10px] mt-0.5 ${
                  active ? 'text-white/80' : isUnexp ? 'text-rose-700/80' : 'text-slate-500'
                }`}
              >
                {isUnexp
                  ? lang === 'mr'
                    ? 'आपत्कालीन खर्च नोंद'
                    : 'Sudden expenses'
                  : lang === 'mr'
                    ? 'खरेदी · आज दिलेले'
                    : 'Buy · Fed today'}
              </div>
            </button>
          );
        })}
      </div>

      {/* 2 Big Clear Action Options inside each of the 4 Inventory Sections */}
      {category !== 'unexpected' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={!canManage}
            onClick={() => {
              if (farmItems.length > 0) {
                setPurRate(String(farmItems[0].unitCost));
                setPurDate(today);
                setPurchaseItemId(farmItems[0].id);
              } else {
                setItemUnit(category === 'medicine' ? 'ml' : 'kg');
                setShowAddItem(true);
              }
            }}
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50/70 hover:bg-emerald-100/70 p-4 text-left transition-colors disabled:opacity-60 cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                <ArrowDownToLine className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-emerald-950">
                  {lang === 'mr' ? '१. खरेदी / स्टॉक जमा' : '1. Buy / Add Stock'}
                </div>
                <div className="text-xs text-emerald-800/85 mt-0.5">
                  {lang === 'mr'
                    ? 'उदा. एकदाच 1000 kg घेतले — स्टॉक व खर्च जमा होईल'
                    : 'Bulk purchase (e.g. 1000 kg) logs stock & expense'}
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (farmItems.length > 0) {
                setIssDate(today);
                setIssQty('10');
                setIssOverrideExpired(false);
                setIssReason(lang === 'mr' ? 'आज कोंबड्यांना दिले' : 'Fed to birds today');
                setIssueItemId(farmItems[0].id);
              } else {
                setItemUnit(category === 'medicine' ? 'ml' : 'kg');
                setShowAddItem(true);
                setFeedback({
                  ok: false,
                  message:
                    lang === 'mr'
                      ? 'कोंबड्यांना देण्याआधी प्रथम या विभागात साहित्य व स्टॉक जोडा.'
                      : 'Add an item with purchase stock before issuing to birds.',
                });
              }
            }}
            className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/80 hover:bg-amber-100/80 p-4 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                <ArrowUpFromLine className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-amber-950">
                  {lang === 'mr' ? '२. आज कोंबड्यांना दिले' : '2. Feed Given to Birds Today'}
                </div>
                <div className="text-xs text-amber-900/80 mt-0.5">
                  {lang === 'mr'
                    ? 'शिल्लक स्टॉकमधून आज किती दिले ते नोंदवा (डॅशबोर्डवर दिसेल)'
                    : 'Deducts today’s usage from stock & shows on Dashboard'}
                </div>
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Daily Summary Strip: Purchased, Given to Birds, Remaining Stock, Today's Expense (ALL 4 sections) */}
      {category !== 'unexpected' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-600">
              {lang === 'mr' ? 'आज खरेदी केलेले' : 'Purchased Today'}
            </div>
            <div className="text-xl font-bold font-mono text-emerald-800 mt-1 tabular-nums">
              {formatNumberIN(purchasedTodayQty)} {primaryUnit}
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
              {formatINR(purchasedTodayCost)}
            </div>
          </div>
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-amber-900">
              {lang === 'mr' ? 'आज कोंबड्यांना दिलेले' : 'Given to Chickens Today'}
            </div>
            <div className="text-xl font-bold font-mono text-amber-900 mt-1 tabular-nums">
              {formatNumberIN(issuedTodayQty)} {primaryUnit}
            </div>
            <div className="text-[11px] font-mono text-amber-800/80 mt-0.5">
              {lang === 'mr' ? 'वापर मूल्य: ' : 'Value: '}
              {formatINR(issuedTodayCost)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-600">
              {lang === 'mr' ? 'आज शिल्लक स्टॉक' : 'Remaining Stock'}
            </div>
            <div className="text-xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
              {formatNumberIN(totalCategoryStock)} {primaryUnit}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'mr' ? 'सध्या उपलब्ध' : 'Currently available'}
            </div>
          </div>
          <div className="bg-rose-50/60 border border-rose-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-rose-900">
              {lang === 'mr'
                ? category === 'feed'
                  ? 'आजचा खाद्य खर्च'
                  : category === 'vegetables'
                    ? 'आजचा भाजीपाला खर्च'
                    : category === 'medicine'
                      ? 'आजचा औषध खर्च'
                      : 'आजचा हायड्रोपोनिक खर्च'
                : "Today's Expense"}
            </div>
            <div className="text-xl font-bold font-mono text-rose-900 mt-1 tabular-nums">
              {formatINR(purchasedTodayCost)}
            </div>
            <div className="text-[11px] text-rose-800/80 mt-0.5">
              {lang === 'mr' ? 'आजची खरेदी रक्कम' : 'Purchase spend today'}
            </div>
          </div>
        </div>
      )}

      {/* Vegetables Quick Add Presets (Cabbage / Pumpkin) */}
      {category === 'vegetables' && canManage && (
        <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-emerald-900 font-medium">
            {lang === 'mr'
              ? 'भाजीपाला द्रुत नोंद (कोबी / भोपळा):'
              : 'Quick add poultry greens / vegetables:'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {VEG_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                disabled={submitting}
                onClick={() => void handleQuickAddVegetable(preset)}
                className="px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors"
              >
                + {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Hydroponic Production Cycles Panel (Maize / Wheat · 8-10 Days Ready) */}
      {category === 'hydroponic' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-emerald-900">
                {lang === 'mr' ? 'आज ठेवलेला मका (Maize)' : 'Maize Set Today'}
              </div>
              <div className="text-xl font-bold font-mono text-emerald-950 mt-1 tabular-nums">
                {formatNumberIN(maizeTodayKg)} kg
              </div>
            </div>
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-emerald-900">
                {lang === 'mr' ? 'आज ठेवलेला गहू (Wheat)' : 'Wheat Set Today'}
              </div>
              <div className="text-xl font-bold font-mono text-emerald-950 mt-1 tabular-nums">
                {formatNumberIN(wheatTodayKg)} kg
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-emerald-700" />
                <span>{lang === 'mr' ? 'खाद्य देण्यास तयार बॅचेस (8-10 दिवस)' : 'Ready Fodder Batches'}</span>
              </div>
              <div className="text-xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
                {readyHydroCount}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {lang === 'mr'
                ? 'हायड्रोपोनिक चारा बॅचेस (मका / गहू — 8 ते 10 दिवसांत तयार)'
                : 'Hydroponic Fodder Cycles (Maize / Wheat — 8 to 10 Days Ready)'}
            </h3>
          </div>
          {hydroBatches.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">{t.common.noData}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Cycle #</th>
                    <th className="py-2.5 px-4">{t.inventory.grainType}</th>
                    <th className="py-2.5 px-4 text-right">{t.inventory.rawInputKg}</th>
                    <th className="py-2.5 px-4 text-right">Expected / Actual</th>
                    <th className="py-2.5 px-4 text-right">Remaining Fodder</th>
                    <th className="py-2.5 px-4">Dates</th>
                    <th className="py-2.5 px-4">{t.common.status}</th>
                    <th className="py-2.5 px-4 text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {hydroBatches.map((hb) => {
                    const remaining = hb.remainingKg;
                    const variance =
                      hb.actualYieldKg !== null ? hb.actualYieldKg - hb.expectedYieldKg : null;
                    const daysLeft = diffDaysFromToday(hb.expectedReadyDate, today);
                    return (
                      <tr key={hb.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                          {hb.batchCode}
                        </td>
                        <td className="py-3 px-4 text-slate-800">
                          {hb.grainType}
                          <div className="text-xs text-slate-500 font-mono">
                            Seed cost {formatINR(hb.seedCost)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {hb.rawInputKg} kg
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <span>{hb.expectedYieldKg} kg</span>
                          {hb.actualYieldKg !== null && (
                            <div className="text-xs font-semibold text-emerald-700">
                              Actual: {hb.actualYieldKg} kg ({variance! >= 0 ? '+' : ''}
                              {variance} kg)
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {hb.status === 'growing' ? '—' : `${remaining} kg`}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                          <div>
                            {formatDateIN(hb.startDate, lang)} →{' '}
                            {formatDateIN(hb.readyDate || hb.expectedReadyDate, lang)}
                          </div>
                          {hb.status === 'growing' && (
                            <div
                              className={`text-[11px] font-sans font-semibold mt-0.5 ${
                                daysLeft <= 0 ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {daysLeft > 0
                                ? lang === 'mr'
                                  ? `${daysLeft} दिवस बाकी`
                                  : `${daysLeft} day(s) left`
                                : lang === 'mr'
                                  ? 'तयार! उत्पादन नोंदवा'
                                  : 'Ready! Record yield'}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium capitalize">
                          <span
                            className={
                              hb.status === 'ready'
                                ? 'text-emerald-700'
                                : hb.status === 'growing'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                            }
                          >
                            {hb.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {hb.status === 'growing' && canManage && (
                            <button
                              type="button"
                              onClick={() => {
                                setHydActualKg(String(hb.expectedYieldKg));
                                setCompleteHydroId(hb.id);
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md"
                            >
                              {t.inventory.recordYield}
                            </button>
                          )}
                          {hb.status === 'ready' && remaining > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setIssQty(String(Math.min(20, remaining)));
                                setIssueHydroId(hb.id);
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                            >
                              {t.inventory.issueFodder}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </div>
      )}

      {/* Category Inventory Items Ledger Table */}
      {category !== 'unexpected' && (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {farmItems.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">{loading ? 'Loading inventory...' : t.common.noData}</p>
            {canManage && !loading && (
              <button
                type="button"
                onClick={() => setShowAddItem(true)}
                className="mt-3 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg"
              >
                {t.inventory.addItem}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4 text-right">Available Stock</th>
                  <th className="py-3 px-4 text-right">Reorder Level</th>
                  <th className="py-3 px-4 text-right">Unit Rate</th>
                  <th className="py-3 px-4 text-right">Stock Value</th>
                  <th className="py-3 px-4">{t.common.status}</th>
                  <th className="py-3 px-4 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {farmItems.map((item) => {
                  const balance = item.balance;
                  const expired = item.isExpired;
                  const lowStock = item.isLowStock;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{item.name}</div>
                        {(item.batchNumber || item.expiryDate) && (
                          <div className="text-xs text-slate-500 font-mono mt-0.5">
                            {item.batchNumber ? `Lot ${item.batchNumber}` : ''}
                            {item.batchNumber && item.expiryDate ? ' · ' : ''}
                            {item.expiryDate ? `Exp ${formatDateIN(item.expiryDate, lang)}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumberIN(balance)} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                        {formatNumberIN(item.reorderLevel)} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(item.unitCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {formatINR(item.stockValue)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {expired ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>{t.inventory.expiredFlag}</span>
                          </span>
                        ) : lowStock ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>{t.inventory.lowStockFlag}</span>
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-emerald-700">Nominal</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => {
                                setPurRate(String(item.unitCost));
                                setPurBatchNo(item.batchNumber ?? '');
                                setPurExpiry(item.expiryDate ?? '');
                                setPurchaseItemId(item.id);
                              }}
                              title={t.inventory.recordPurchase}
                              className="px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 rounded-md inline-flex items-center gap-1"
                            >
                              <ArrowDownToLine className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Purchase</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setIssQty('10');
                              setIssOverrideExpired(false);
                              setIssueItemId(item.id);
                            }}
                            title={t.inventory.issueStock}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md inline-flex items-center gap-1"
                          >
                            <ArrowUpFromLine className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">Issue</span>
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => setAdjustItemId(item.id)}
                              title={t.inventory.adjustStock}
                              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setLedgerItemId(item.id)}
                            title="Ledger history"
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Daily Usage / Purchase Log for ALL 4 Inventory Sections */}
      {category !== 'unexpected' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {lang === 'mr'
                  ? 'दैनंदिन खरेदी व कोंबड्यांना दिलेली नोंद'
                  : 'Daily Purchase & Usage Log (Given to Chickens)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'mr'
                  ? 'आज आणि अलीकडील खरेदी, कोंबड्यांना दिलेले खाद्य व उत्पादन नोंदी'
                  : 'Recent purchases, feeding/issues to flock batches, and harvest outputs'}
              </p>
            </div>
          </div>
          {dailyLogRows.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">
              {lang === 'mr' ? 'अद्याप कोणतीही नोंद नाही.' : 'No entries recorded yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{t.common.date}</th>
                    <th className="py-2.5 px-4">{lang === 'mr' ? 'प्रकार' : 'Type'}</th>
                    <th className="py-2.5 px-4">{lang === 'mr' ? 'साहित्य' : 'Item'}</th>
                    <th className="py-2.5 px-4 text-right">{t.common.quantity}</th>
                    <th className="py-2.5 px-4 text-right">{lang === 'mr' ? 'खर्च / मूल्य' : 'Amount'}</th>
                    <th className="py-2.5 px-4">{lang === 'mr' ? 'बॅच / तपशील' : 'Batch / Notes'}</th>
                    <th className="py-2.5 px-4">{t.common.actor}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dailyLogRows.map((tx) => {
                    const item = allItems.find((i) => i.id === tx.itemId);
                    const batch = activeBatches.find((b) => b.id === tx.batchId);
                    const isIssue = tx.type === 'issue';
                    return (
                      <tr key={tx.id} className={tx.date === today ? 'bg-amber-50/30' : ''}>
                        <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                          {formatDateIN(tx.date, lang)}
                          {tx.date === today && (
                            <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-sans font-semibold bg-emerald-100 text-emerald-800 rounded">
                              {lang === 'mr' ? 'आज' : 'Today'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              isIssue
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-100 text-emerald-900'
                            }`}
                          >
                            {isIssue
                              ? lang === 'mr'
                                ? 'कोंबड्यांना दिले'
                                : 'Given to Birds'
                              : tx.type === 'purchase'
                                ? lang === 'mr'
                                  ? 'खरेदी'
                                  : 'Purchase'
                                : lang === 'mr'
                                  ? 'उत्पादन'
                                  : 'Harvest'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {item?.name ?? tx.itemId}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-bold whitespace-nowrap ${
                            isIssue ? 'text-amber-800' : 'text-emerald-800'
                          }`}
                        >
                          {tx.signedDelta > 0 ? `+${tx.signedDelta}` : tx.signedDelta} {tx.unit}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-700 whitespace-nowrap">
                          {tx.totalCost > 0 ? formatINR(tx.totalCost) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {batch ? `${batch.batchCode} · ` : ''}
                          {tx.reason || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-slate-500">{tx.actorName}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Item Modal */}
      <Modal open={showAddItem} onClose={() => setShowAddItem(false)} title={t.inventory.addItem}>
        <form onSubmit={handleAddItem} className="space-y-4">
          {category === 'vegetables' && (
            <div className="flex flex-wrap gap-2">
              {VEG_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    setItemName(p.name);
                    setItemUnit(p.unit);
                    setUnitCost(p.rate);
                  }}
                  className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md"
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Item Name *</label>
            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. Finisher Pellets / B-Complex Syrup"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'एकक (Unit) *' : `${t.common.unit} *`}
              </label>
              <select
                value={itemUnit}
                onChange={(e) => setItemUnit(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                <option value="kg">kg (किलो)</option>
                <option value="bag">bag (पोते)</option>
                <option value="gm">gm (ग्रॅम)</option>
                <option value="litre">litre (लिटर)</option>
                <option value="ml">ml (मिली)</option>
                <option value="pcs">pcs (नग)</option>
                <option value="tray">tray (ट्रे)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'किमान स्टॉक (Reorder)' : 'Reorder Level'}
              </label>
              <input
                type="number"
                min={0}
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'दर (₹ / एकक)' : 'Default Rate (₹)'}
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          {isLive && (
            <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 p-3 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-medium text-emerald-950 mb-1">
                    {lang === 'mr'
                      ? `आज खरेदी केलेले प्रमाण (${itemUnit}) — ऐच्छिक`
                      : `Opening / Purchased Today (${itemUnit}) — Optional`}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={openingQty}
                    onChange={(e) => setOpeningQty(e.target.value)}
                    placeholder="e.g. 100"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-emerald-300 rounded-lg"
                  />
                </div>
                <div className="pt-1 sm:pt-4 space-y-1">
                  <label className="flex items-center gap-2 text-xs font-medium text-emerald-900">
                    <input
                      type="checkbox"
                      checked={openingRecordExp}
                      onChange={(e) => setOpeningRecordExp(e.target.checked)}
                      className="rounded border-emerald-400 accent-emerald-700"
                    />
                    <span>
                      {lang === 'mr'
                        ? 'आजचा खर्च म्हणून नोंदवा'
                        : 'Also log as expense today'}
                    </span>
                  </label>
                  {Number(openingQty || 0) > 0 && (
                    <div className="text-[11px] font-mono font-semibold text-emerald-800">
                      {lang === 'mr' ? 'खर्च: ' : 'Total: '}
                      {formatINR(Number(openingQty || 0) * Number(unitCost || 0))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          {category === 'medicine' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Medicine Batch #
                </label>
                <input
                  type="text"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Expiry Date
                </label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAddItem(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Saving...' : t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Purchase Modal */}
      <Modal
        open={Boolean(purchaseItemId)}
        onClose={() => setPurchaseItemId(null)}
        title={lang === 'mr' ? 'खरेदी / स्टॉक जमा' : t.inventory.recordPurchase}
      >
        <form onSubmit={handlePurchase} className="space-y-4">
          {farmItems.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'साहित्य निवडा *' : 'Select Item *'}
              </label>
              <select
                value={purchaseItemId ?? ''}
                onChange={(e) => {
                  const next = farmItems.find((it) => it.id === e.target.value);
                  setPurchaseItemId(e.target.value);
                  if (next) setPurRate(String(next.unitCost));
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                {farmItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({formatNumberIN(it.balance)} {it.unit} {lang === 'mr' ? 'उपलब्ध' : 'avail'})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={purDate}
                onChange={(e) => setPurDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
              <select
                value={purSupplier}
                onChange={(e) => setPurSupplier(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="">Direct / Cash Market</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.quantity} *
              </label>
              <input
                type="number"
                min={0.1}
                step="0.1"
                required
                value={purQty}
                onChange={(e) => setPurQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.rate} *
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={purRate}
                onChange={(e) => setPurRate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm">
            <span className="text-slate-600">Total Cost</span>
            <span className="font-mono font-semibold text-slate-900">
              {formatINR(Number(purQty || 0) * Number(purRate || 0))}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode</label>
              <select
                value={purPayMode}
                onChange={(e) => setPurPayMode(e.target.value as PaymentMode)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI / Online</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="credit">Credit</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-5">
              <input
                type="checkbox"
                checked={purRecordExp}
                onChange={(e) => setPurRecordExp(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              <span>Also log in Expenses ledger</span>
            </label>
          </div>
          {purchaseTarget?.category === 'medicine' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Lot / Batch #
                </label>
                <input
                  type="text"
                  value={purBatchNo}
                  onChange={(e) => setPurBatchNo(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Expiry Date
                </label>
                <input
                  type="date"
                  value={purExpiry}
                  onChange={(e) => setPurExpiry(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setPurchaseItemId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Saving...' : t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Issue Stock Modal */}
      <Modal
        open={Boolean(issueItemId)}
        onClose={() => setIssueItemId(null)}
        title={lang === 'mr' ? 'कोंबड्यांना दिले / वापर नोंद' : t.inventory.issueStock}
      >
        <form onSubmit={handleIssue} className="space-y-4">
          {farmItems.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'साहित्य निवडा *' : 'Select Item *'}
              </label>
              <select
                value={issueItemId ?? ''}
                onChange={(e) => {
                  setIssOverrideExpired(false);
                  setIssueItemId(e.target.value);
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                {farmItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({formatNumberIN(it.balance)} {it.unit} {lang === 'mr' ? 'उपलब्ध' : 'avail'})
                  </option>
                ))}
              </select>
            </div>
          )}
          {issueTarget && (issueTarget.balance <= 0 || Number(issQty || 0) > issueTarget.balance) && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="font-semibold">
                  {lang === 'mr'
                    ? `${issueTarget.name} चा उपलब्ध स्टॉक अपुरा आहे (${formatNumberIN(issueTarget.balance)} ${issueTarget.unit}).`
                    : `Insufficient stock for ${issueTarget.name} (Available: ${formatNumberIN(issueTarget.balance)} ${issueTarget.unit}).`}
                </div>
                <div className="text-[11px] text-amber-800 mt-0.5">
                  {lang === 'mr'
                    ? 'कोंबड्यांना देण्याआधी कृपया खरेदी स्टॉक जमा करा.'
                    : 'Record a purchase first before issuing to chickens.'}
                </div>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    const target = issueTarget;
                    setIssueItemId(null);
                    setPurRate(String(target.unitCost));
                    setPurDate(today);
                    setPurchaseItemId(target.id);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0"
                >
                  {lang === 'mr' ? '+ आधी खरेदी नोंदवा' : '+ Add Purchase'}
                </button>
              )}
            </div>
          )}
          {issueTarget?.isExpired && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-2">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>
                  {issueTarget.name} expired on {issueTarget.expiryDate}.
                </span>
              </div>
              {canOverrideExpired ? (
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={issOverrideExpired}
                    onChange={(e) => setIssOverrideExpired(e.target.checked)}
                    className="rounded border-red-300 text-red-700"
                  />
                  <span>Manager/Owner override (veterinary guidance)</span>
                </label>
              ) : (
                <p>Issuing expired medicine requires a farm manager or owner override.</p>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={issDate}
                onChange={(e) => setIssDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.quantity} *
              </label>
              <input
                type="number"
                min={0.1}
                step="0.1"
                required
                value={issQty}
                onChange={(e) => setIssQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Target Batch (Optional)
            </label>
            <select
              value={issBatchId}
              onChange={(e) => setIssBatchId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="">General Farm Consumption</option>
              {activeBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode} · {b.breed}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.common.notes}</label>
            <input
              type="text"
              value={issReason}
              onChange={(e) => setIssReason(e.target.value)}
              placeholder="e.g. Morning feeding ration"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIssueItemId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Saving...' : t.common.confirm}
            </button>
          </div>
        </form>
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustItemId)}
        onClose={() => setAdjustItemId(null)}
        title={t.inventory.adjustStock}
        subtitle="Enter positive (+) or negative (-) variance with audit reason."
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={adjDate}
                onChange={(e) => setAdjDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Variance Delta (+/-) *
              </label>
              <input
                type="number"
                step="0.1"
                required
                value={adjDelta}
                onChange={(e) => setAdjDelta(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.common.reason} *
            </label>
            <input
              type="text"
              required
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="e.g. Expired medicine disposal / moisture loss"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setAdjustItemId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Saving...' : t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Start Hydroponic Modal (Maize / Wheat · 8-10 Days) */}
      <Modal
        open={showStartHydro}
        onClose={() => setShowStartHydro(false)}
        title={lang === 'mr' ? 'आज हायड्रोपोनिक मका / गहू ठेवा' : 'Start Hydroponic Maize / Wheat'}
      >
        <form onSubmit={handleStartHydro} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              {lang === 'mr' ? 'धान्य निवडा (मका / गहू) *' : 'Select Grain (Maize / Wheat) *'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Maize (मका)', codeSuffix: 'M' },
                { label: 'Wheat (गहू)', codeSuffix: 'W' },
              ].map((g) => (
                <button
                  key={g.label}
                  type="button"
                  onClick={() => {
                    setHydGrain(g.label);
                    setHydCode(`HYD-${hydStartDate.replace(/-/g, '').slice(4)}-${g.codeSuffix}`);
                  }}
                  className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                    hydGrain === g.label
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cycle Code *</label>
              <input
                type="text"
                required
                value={hydCode}
                onChange={(e) => setHydCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'तयार होण्याचे दिवस (8-10)' : 'Ready In (Days)'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[8, 9, 10].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setHydDays(d);
                      setHydReadyDate(addDaysISO(hydStartDate, d));
                    }}
                    className={`py-2 text-xs font-semibold rounded-lg border ${
                      hydDays === d
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-400'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {d} {lang === 'mr' ? 'दिवस' : 'd'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'आज ठेवलेले (kg) *' : 'Raw Grain (kg) *'}
              </label>
              <input
                type="number"
                min={1}
                step="0.5"
                required
                value={hydRawKg}
                onChange={(e) => {
                  const raw = e.target.value;
                  setHydRawKg(raw);
                  const n = Number(raw);
                  if (Number.isFinite(n) && n > 0) setHydExpKg(String(Number((n * 5).toFixed(1))));
                }}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'अपेक्षित चारा (kg)' : 'Expected Yield (kg)'}
              </label>
              <input
                type="number"
                min={1}
                step="0.5"
                required
                value={hydExpKg}
                onChange={(e) => setHydExpKg(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'धान्य खर्च (₹)' : 'Grain Cost (₹)'}
              </label>
              <input
                type="number"
                min={0}
                required
                value={hydCost}
                onChange={(e) => setHydCost(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'ठेवलेली तारीख *' : `${t.inventory.startDate} *`}
              </label>
              <input
                type="date"
                required
                value={hydStartDate}
                onChange={(e) => {
                  setHydStartDate(e.target.value);
                  setHydReadyDate(addDaysISO(e.target.value, hydDays));
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'खाद्यास तयार तारीख *' : `Expected ${t.inventory.readyDate} *`}
              </label>
              <input
                type="date"
                required
                value={hydReadyDate}
                onChange={(e) => setHydReadyDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowStartHydro(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Saving...' : t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Unexpected / Sudden Expense Modal */}
      <Modal
        open={showUnexpectedModal}
        onClose={() => setShowUnexpectedModal(false)}
        title={lang === 'mr' ? 'अचानक खर्च नोंदवा' : 'Record Sudden / Unexpected Expense'}
      >
        <form onSubmit={(e) => void handleUnexpectedExpense(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {lang === 'mr' ? 'खर्चाचा प्रकार' : 'Expense Type'}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {UNEXPECTED_PRESETS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setUnexpTag(p.key)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    unexpTag === p.key
                      ? 'bg-rose-700 text-white border-rose-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {lang === 'mr' ? p.mr : p.en}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={unexpDate}
                onChange={(e) => setUnexpDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'रक्कम (₹) *' : 'Amount (₹) *'}
              </label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={unexpAmount}
                onChange={(e) => setUnexpAmount(e.target.value)}
                placeholder="e.g. 500"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'पेमेंट प्रकार' : 'Payment Mode'}
              </label>
              <select
                value={unexpPayMode}
                onChange={(e) => setUnexpPayMode(e.target.value as PaymentMode)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="credit">Credit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === 'mr' ? 'बॅच (ऐच्छिक)' : 'Batch (Optional)'}
              </label>
              <select
                value={unexpBatchId}
                onChange={(e) => setUnexpBatchId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                <option value="">General Farm</option>
                {activeBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode} · {b.breed}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {lang === 'mr' ? 'खर्चाचे कारण / तपशील *' : 'Description / Reason *'}
            </label>
            <input
              type="text"
              required
              value={unexpDesc}
              onChange={(e) => setUnexpDesc(e.target.value)}
              placeholder={
                lang === 'mr'
                  ? 'उदा. पाण्याची मोटर दुरुस्ती / अचानक लाईट बिल'
                  : 'e.g. Water pump repair / emergency bulb replacement'
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowUnexpectedModal(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Saving...' : lang === 'mr' ? 'खर्च जतन करा' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Complete Hydroponic Modal */}
      <Modal
        open={Boolean(completeHydroId)}
        onClose={() => setCompleteHydroId(null)}
        title={t.inventory.recordYield}
      >
        <form onSubmit={handleCompleteHydro} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.inventory.readyDate} *
              </label>
              <input
                type="date"
                required
                value={hydCompleteDate}
                onChange={(e) => setHydCompleteDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.inventory.actualYieldKg} *
              </label>
              <input
                type="number"
                min={1}
                step="0.5"
                required
                value={hydActualKg}
                onChange={(e) => setHydActualKg(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setCompleteHydroId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Saving...' : t.common.confirm}
            </button>
          </div>
        </form>
      </Modal>

      {/* Issue Hydroponic Fodder Modal */}
      <Modal
        open={Boolean(issueHydroId)}
        onClose={() => setIssueHydroId(null)}
        title={t.inventory.issueFodder}
      >
        <form onSubmit={handleIssueHydro} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={issDate}
                onChange={(e) => setIssDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quantity (kg) *
              </label>
              <input
                type="number"
                min={0.5}
                step="0.5"
                required
                value={issQty}
                onChange={(e) => setIssQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Target Flock Batch
            </label>
            <select
              value={issBatchId}
              onChange={(e) => setIssBatchId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="">All active sheds</option>
              {activeBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode} · {b.breed}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.common.notes}</label>
            <input
              type="text"
              value={issReason}
              onChange={(e) => setIssReason(e.target.value)}
              placeholder="e.g. Morning green fodder ration"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIssueHydroId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {submitting ? 'Saving...' : t.common.confirm}
            </button>
          </div>
        </form>
      </Modal>

      {/* Item Ledger Modal */}
      <Modal
        open={Boolean(ledgerItemId)}
        onClose={() => setLedgerItemId(null)}
        title={`Item Ledger — ${ledgerItem?.name || ''}`}
        maxWidth="2xl"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                <th className="py-2.5 px-3">{t.common.date}</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">Delta</th>
                <th className="py-2.5 px-3 text-right">Cost</th>
                <th className="py-2.5 px-3">{t.common.notes}</th>
                <th className="py-2.5 px-3">{t.common.actor}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ledgerTxs.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                    {formatDateIN(tx.date, lang)}
                  </td>
                  <td className="py-2.5 px-3 capitalize font-medium text-slate-800">
                    {tx.type.replace('_', ' ')}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                      tx.signedDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {tx.signedDelta > 0 ? `+${tx.signedDelta}` : tx.signedDelta} {tx.unit}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                    {formatINR(tx.totalCost)}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{tx.reason || '—'}</td>
                  <td className="py-2.5 px-3 text-slate-500">{tx.actorName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
};

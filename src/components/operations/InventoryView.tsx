import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  History,
  Plus,
  SlidersHorizontal,
  Sprout,
} from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { InventoryCategory, PaymentMode } from '../../types/poultry';
import { formatDateIN, formatINR, formatNumberIN, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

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
  } = useFarm();

  const [category, setCategory] = useState<InventoryCategory>('feed');
  const [feedback, setFeedback] = useState<ActionResult | null>(null);

  // Modals
  const [showAddItem, setShowAddItem] = useState(false);
  const [purchaseItemId, setPurchaseItemId] = useState<string | null>(null);
  const [issueItemId, setIssueItemId] = useState<string | null>(null);
  const [adjustItemId, setAdjustItemId] = useState<string | null>(null);
  const [ledgerItemId, setLedgerItemId] = useState<string | null>(null);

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

  // Purchase Form
  const [purDate, setPurDate] = useState(todayISO());
  const [purQty, setPurQty] = useState('100');
  const [purRate, setPurRate] = useState('34');
  const [purSupplier, setPurSupplier] = useState('');
  const [purPayMode, setPurPayMode] = useState<PaymentMode>('upi');
  const [purRecordExp, setPurRecordExp] = useState(true);

  // Issue Form
  const [issDate, setIssDate] = useState(todayISO());
  const [issQty, setIssQty] = useState('10');
  const [issBatchId, setIssBatchId] = useState('');
  const [issReason, setIssReason] = useState('');

  // Adjust Form
  const [adjDate, setAdjDate] = useState(todayISO());
  const [adjDelta, setAdjDelta] = useState('0');
  const [adjReason, setAdjReason] = useState('');

  // Hydroponic Forms
  const [hydCode, setHydCode] = useState('HYD-11');
  const [hydGrain, setHydGrain] = useState('Yellow Maize Seed');
  const [hydRawKg, setHydRawKg] = useState('20');
  const [hydExpKg, setHydExpKg] = useState('110');
  const [hydCost, setHydCost] = useState('720');
  const [hydStartDate, setHydStartDate] = useState(todayISO());
  const [hydReadyDate, setHydReadyDate] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 7);
    return dt.toISOString().slice(0, 10);
  });
  const [hydActualKg, setHydActualKg] = useState('108');
  const [hydCompleteDate, setHydCompleteDate] = useState(todayISO());

  const farmItems = state.inventoryItems.filter(
    (i) => i.farmId === activeFarm.id && i.category === category
  );
  const activeBatches = state.batches.filter(
    (b) => b.farmId === activeFarm.id && b.status === 'active'
  );
  const suppliers = state.contacts.filter(
    (c) => c.farmId === activeFarm.id && c.kind === 'supplier'
  );
  const hydroBatches = state.hydroponicBatches.filter((h) => h.farmId === activeFarm.id);

  const categoryTabs: { id: InventoryCategory; label: string }[] = [
    { id: 'feed', label: t.inventory.feed },
    { id: 'hydroponic', label: t.inventory.hydroponic },
    { id: 'vegetables', label: t.inventory.vegetables },
    { id: 'medicine', label: t.inventory.medicine },
  ];

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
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
    }
  };

  const handlePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!purchaseItemId) return;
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

  const handleIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueItemId) return;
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

  const handleAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItemId) return;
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

  const handleStartHydro = (e: React.FormEvent) => {
    e.preventDefault();
    const linked =
      state.inventoryItems.find(
        (i) => i.farmId === activeFarm.id && i.category === 'hydroponic'
      )?.id || '';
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

  const handleCompleteHydro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeHydroId) return;
    const res = completeHydroponicBatch({
      hydroBatchId: completeHydroId,
      readyDate: hydCompleteDate,
      actualYieldKg: Number(hydActualKg),
    });
    setFeedback(res);
    if (res.ok) setCompleteHydroId(null);
  };

  const handleIssueHydro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueHydroId) return;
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

  const ledgerItem = state.inventoryItems.find((i) => i.id === ledgerItemId);
  const ledgerTxs = state.inventoryTransactions.filter((tx) => tx.itemId === ledgerItemId);

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Header & Category Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.inventory.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeFarm.name} · Separate category ledgers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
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

          {category === 'hydroponic' && (
            <button
              type="button"
              onClick={() => setShowStartHydro(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap min-h-[40px]"
            >
              <Sprout className="w-4 h-4" />
              <span>{t.inventory.startHydroponic}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddItem(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap min-h-[40px] ${
              category === 'hydroponic'
                ? 'text-slate-700 bg-white border border-slate-200 hover:bg-slate-50'
                : 'text-white bg-emerald-700 hover:bg-emerald-800'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>{t.inventory.addItem}</span>
          </button>
        </div>
      </div>

      {/* Hydroponic Production Cycles Panel (FR-INV-04 / FR-INV-05) */}
      {category === 'hydroponic' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Hydroponic Fodder Production Batches (Raw Grain to Ready Yield)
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
                    const remaining =
                      hb.actualYieldKg !== undefined ? Math.max(0, hb.actualYieldKg - hb.issuedKg) : 0;
                    const variance =
                      hb.actualYieldKg !== undefined ? hb.actualYieldKg - hb.expectedYieldKg : null;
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
                          {hb.actualYieldKg !== undefined && (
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
                          {formatDateIN(hb.startDate, lang)} →{' '}
                          {formatDateIN(hb.readyDate || hb.expectedReadyDate, lang)}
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
                          {hb.status === 'growing' && (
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
                                setIssQty('20');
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
      )}

      {/* Category Inventory Items Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {farmItems.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">{t.common.noData}</p>
            <button
              type="button"
              onClick={() => setShowAddItem(true)}
              className="mt-3 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg"
            >
              {t.inventory.addItem}
            </button>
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
                  const balance = getItemBalance(item.id);
                  const expired = isItemExpired(item);
                  const lowStock = balance <= item.reorderLevel;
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
                        {formatINR(Math.max(0, balance) * item.unitCost)}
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
                          <button
                            type="button"
                            onClick={() => {
                              setPurRate(String(item.unitCost));
                              setPurchaseItemId(item.id);
                            }}
                            title={t.inventory.recordPurchase}
                            className="px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 rounded-md inline-flex items-center gap-1"
                          >
                            <ArrowDownToLine className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">Purchase</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIssQty('10');
                              setIssueItemId(item.id);
                            }}
                            title={t.inventory.issueStock}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md inline-flex items-center gap-1"
                          >
                            <ArrowUpFromLine className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">Issue</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdjustItemId(item.id)}
                            title={t.inventory.adjustStock}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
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

      {/* Add Item Modal */}
      <Modal open={showAddItem} onClose={() => setShowAddItem(false)} title={t.inventory.addItem}>
        <form onSubmit={handleAddItem} className="space-y-4">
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
                {t.common.unit} *
              </label>
              <input
                type="text"
                required
                value={itemUnit}
                onChange={(e) => setItemUnit(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reorder Level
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
                Default Rate (₹)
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
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Purchase Modal */}
      <Modal
        open={Boolean(purchaseItemId)}
        onClose={() => setPurchaseItemId(null)}
        title={t.inventory.recordPurchase}
      >
        <form onSubmit={handlePurchase} className="space-y-4">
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
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Issue Stock Modal */}
      <Modal
        open={Boolean(issueItemId)}
        onClose={() => setIssueItemId(null)}
        title={t.inventory.issueStock}
      >
        <form onSubmit={handleIssue} className="space-y-4">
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
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              {t.common.confirm}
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
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Start Hydroponic Modal */}
      <Modal
        open={showStartHydro}
        onClose={() => setShowStartHydro(false)}
        title={t.inventory.startHydroponic}
      >
        <form onSubmit={handleStartHydro} className="space-y-4">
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
                {t.inventory.grainType} *
              </label>
              <input
                type="text"
                required
                value={hydGrain}
                onChange={(e) => setHydGrain(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.inventory.rawInputKg} *
              </label>
              <input
                type="number"
                min={1}
                required
                value={hydRawKg}
                onChange={(e) => setHydRawKg(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.inventory.expectedYieldKg}
              </label>
              <input
                type="number"
                min={1}
                required
                value={hydExpKg}
                onChange={(e) => setHydExpKg(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Grain Cost (₹)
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
                {t.inventory.startDate} *
              </label>
              <input
                type="date"
                required
                value={hydStartDate}
                onChange={(e) => setHydStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Expected {t.inventory.readyDate} *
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
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              {t.common.save}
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
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              {t.common.confirm}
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
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              {t.common.confirm}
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

import React, { useState } from 'react';
import { ArrowLeftRight, ClipboardCheck, History, Lock, Plus, Skull, Unlock } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { formatDateIN, formatNumberIN, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

export const BatchesView: React.FC = () => {
  const {
    state,
    lang,
    t,
    activeFarm,
    getBatchStats,
    createBatch,
    recordMortality,
    transferBirds,
    reconcileBatchStock,
    toggleBatchStatus,
  } = useFarm();

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'closed'>('all');
  const [feedback, setFeedback] = useState<ActionResult | null>(null);

  // Modals
  const [showCreate, setShowCreate] = useState(false);
  const [mortalityBatchId, setMortalityBatchId] = useState<string | null>(null);
  const [transferBatchId, setTransferBatchId] = useState<string | null>(null);
  const [reconcileBatchId, setReconcileBatchId] = useState<string | null>(null);
  const [ledgerBatchId, setLedgerBatchId] = useState<string | null>(null);

  // Create form
  const [batchCode, setBatchCode] = useState('');
  const [breed, setBreed] = useState('Deshi Gavran');
  const [placementDate, setPlacementDate] = useState(todayISO());
  const [openingQuantity, setOpeningQuantity] = useState('250');
  const [notes, setNotes] = useState('');

  // Mortality form
  const [mortDate, setMortDate] = useState(todayISO());
  const [mortQty, setMortQty] = useState('1');
  const [mortSex, setMortSex] = useState<'mixed' | 'female' | 'male' | 'chick'>('mixed');
  const [mortReason, setMortReason] = useState('');

  // Transfer form
  const [targetBatchId, setTargetBatchId] = useState('');
  const [transferDate, setTransferDate] = useState(todayISO());
  const [transferQty, setTransferQty] = useState('10');
  const [transferReason, setTransferReason] = useState('');

  // Reconcile form
  const [recDate, setRecDate] = useState(todayISO());
  const [countedQty, setCountedQty] = useState('');
  const [recReason, setRecReason] = useState('');

  const farmBatches = state.batches.filter((b) => {
    if (b.farmId !== activeFarm.id) return false;
    if (statusFilter === 'all') return true;
    return b.status === statusFilter;
  });

  const activeFarmBatches = state.batches.filter(
    (b) => b.farmId === activeFarm.id && b.status === 'active'
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createBatch({
      batchCode,
      breed,
      placementDate,
      openingQuantity: Number(openingQuantity),
      notes,
    });
    setFeedback(res);
    if (res.ok) {
      setShowCreate(false);
      setBatchCode('');
      setNotes('');
    }
  };

  const handleMortality = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mortalityBatchId) return;
    const res = recordMortality({
      batchId: mortalityBatchId,
      date: mortDate,
      quantity: Number(mortQty),
      sexCategory: mortSex,
      reason: mortReason,
    });
    setFeedback(res);
    if (res.ok) {
      setMortalityBatchId(null);
      setMortQty('1');
      setMortReason('');
    }
  };

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferBatchId) return;
    const res = transferBirds({
      sourceBatchId: transferBatchId,
      targetBatchId,
      date: transferDate,
      quantity: Number(transferQty),
      reason: transferReason,
    });
    setFeedback(res);
    if (res.ok) {
      setTransferBatchId(null);
      setTransferReason('');
    }
  };

  const handleReconcile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcileBatchId) return;
    const res = reconcileBatchStock({
      batchId: reconcileBatchId,
      date: recDate,
      countedQuantity: Number(countedQty),
      reason: recReason,
    });
    setFeedback(res);
    if (res.ok) {
      setReconcileBatchId(null);
      setCountedQty('');
      setRecReason('');
    }
  };

  const ledgerBatch = state.batches.find((b) => b.id === ledgerBatchId);
  const ledgerRows = state.birdTransactions.filter((tx) => tx.batchId === ledgerBatchId);

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Header & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.batches.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeFarm.name} · Append-only bird stock ledger
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg">
            {(['all', 'active', 'closed'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === s
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s === 'all' ? t.common.all : s === 'active' ? t.common.active : t.common.closed}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>{t.batches.newBatch}</span>
          </button>
        </div>
      </div>

      {/* Batches Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {farmBatches.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">{t.common.noData}</p>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="mt-3 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg"
            >
              {t.batches.newBatch}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">{t.batches.batchCode}</th>
                  <th className="py-3 px-4">{t.batches.breed}</th>
                  <th className="py-3 px-4">{t.batches.placementDate}</th>
                  <th className="py-3 px-4 text-right">{t.batches.openingCount}</th>
                  <th className="py-3 px-4 text-right">{t.batches.mortalityTotal}</th>
                  <th className="py-3 px-4 text-right">{t.batches.soldTotal}</th>
                  <th className="py-3 px-4 text-right">{t.batches.currentCount}</th>
                  <th className="py-3 px-4">{t.common.status}</th>
                  <th className="py-3 px-4 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {farmBatches.map((batch) => {
                  const stats = getBatchStats(batch.id);
                  const mortalityRate =
                    batch.openingQuantity > 0
                      ? ((stats.mortality / batch.openingQuantity) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <tr key={batch.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {batch.batchCode}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{batch.breed}</div>
                        {batch.notes && (
                          <div className="text-xs text-slate-500 truncate max-w-[200px]">
                            {batch.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
                        {formatDateIN(batch.placementDate, lang)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatNumberIN(batch.openingQuantity)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                        {formatNumberIN(stats.mortality)}{' '}
                        <span className="text-[11px] text-slate-400">({mortalityRate}%)</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatNumberIN(stats.sold)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumberIN(stats.current)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            batch.status === 'active' ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {batch.status === 'active' ? t.common.active : t.common.closed}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {batch.status === 'active' && (
                            <>
                              <button
                                type="button"
                                onClick={() => setMortalityBatchId(batch.id)}
                                title={t.batches.recordMortality}
                                className="px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md inline-flex items-center gap-1"
                              >
                                <Skull className="w-3.5 h-3.5" />
                                <span className="hidden xl:inline">{t.batches.recordMortality}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const other = activeFarmBatches.find((o) => o.id !== batch.id);
                                  setTargetBatchId(other?.id || '');
                                  setTransferBatchId(batch.id);
                                }}
                                title={t.batches.transferBirds}
                                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md inline-flex items-center gap-1"
                              >
                                <ArrowLeftRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCountedQty(String(stats.current));
                                  setReconcileBatchId(batch.id);
                                }}
                                title={t.batches.reconcileStock}
                                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md inline-flex items-center gap-1"
                              >
                                <ClipboardCheck className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setLedgerBatchId(batch.id)}
                            title={t.batches.viewLedger}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md inline-flex items-center gap-1"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = toggleBatchStatus(
                                batch.id,
                                batch.status === 'active'
                                  ? 'Cycle completed'
                                  : 'Reopened by authorized user'
                              );
                              setFeedback(res);
                            }}
                            title={
                              batch.status === 'active'
                                ? t.batches.closeBatch
                                : t.batches.reopenBatch
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md inline-flex items-center gap-1"
                          >
                            {batch.status === 'active' ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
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

      {/* Create Batch Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title={t.batches.newBatch}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.batchCode} *
              </label>
              <input
                type="text"
                required
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value)}
                placeholder="GAV-2026-04"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.placementDate} *
              </label>
              <input
                type="date"
                required
                value={placementDate}
                onChange={(e) => setPlacementDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.breed} *
              </label>
              <input
                type="text"
                required
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.openingCount} *
              </label>
              <input
                type="number"
                min={1}
                required
                value={openingQuantity}
                onChange={(e) => setOpeningQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.common.notes}</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Shed or source hatchery notes"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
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

      {/* Mortality Modal */}
      <Modal
        open={Boolean(mortalityBatchId)}
        onClose={() => setMortalityBatchId(null)}
        title={t.batches.recordMortality}
        subtitle={
          mortalityBatchId
            ? `Available birds: ${getBatchStats(mortalityBatchId).current}`
            : undefined
        }
      >
        <form onSubmit={handleMortality} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={mortDate}
                onChange={(e) => setMortDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.quantity} *
              </label>
              <input
                type="number"
                min={1}
                required
                value={mortQty}
                onChange={(e) => setMortQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.batches.sexCategory}
            </label>
            <select
              value={mortSex}
              onChange={(e) => setMortSex(e.target.value as typeof mortSex)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="mixed">Mixed</option>
              <option value="female">Female (Hen)</option>
              <option value="male">Male (Rooster)</option>
              <option value="chick">Chick</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.common.reason} *
            </label>
            <input
              type="text"
              required
              value={mortReason}
              onChange={(e) => setMortReason(e.target.value)}
              placeholder="e.g. Heat stress, predator, sudden weakness"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setMortalityBatchId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
            >
              {t.common.confirm}
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal
        open={Boolean(transferBatchId)}
        onClose={() => setTransferBatchId(null)}
        title={t.batches.transferBirds}
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.batches.targetBatch} *
            </label>
            <select
              required
              value={targetBatchId}
              onChange={(e) => setTargetBatchId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="">Select destination batch</option>
              {state.batches
                .filter((b) => b.status === 'active' && b.id !== transferBatchId)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode} · {b.breed}
                  </option>
                ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.quantity} *
              </label>
              <input
                type="number"
                min={1}
                required
                value={transferQty}
                onChange={(e) => setTransferQty(e.target.value)}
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
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              placeholder="e.g. Moving growers to layer shed"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setTransferBatchId(null)}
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

      {/* Physical Stock Reconciliation Modal */}
      <Modal
        open={Boolean(reconcileBatchId)}
        onClose={() => setReconcileBatchId(null)}
        title={t.batches.reconcileStock}
        subtitle="Records variance as an auditable adjustment without modifying prior ledger rows."
      >
        <form onSubmit={handleReconcile} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={recDate}
                onChange={(e) => setRecDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.countedQty} *
              </label>
              <input
                type="number"
                min={0}
                required
                value={countedQty}
                onChange={(e) => setCountedQty(e.target.value)}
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
              value={recReason}
              onChange={(e) => setRecReason(e.target.value)}
              placeholder="e.g. Monthly physical headcount audit"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setReconcileBatchId(null)}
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

      {/* Bird Stock Ledger Modal */}
      <Modal
        open={Boolean(ledgerBatchId)}
        onClose={() => setLedgerBatchId(null)}
        title={`${t.batches.viewLedger} — ${ledgerBatch?.batchCode || ''}`}
        subtitle={ledgerBatch?.breed}
        maxWidth="2xl"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                <th className="py-2.5 px-3">{t.common.date}</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">Delta</th>
                <th className="py-2.5 px-3">{t.common.reason}</th>
                <th className="py-2.5 px-3">{t.common.actor}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ledgerRows.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                    {formatDateIN(tx.date, lang)}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-800 capitalize">
                    {tx.type.replace('_', ' ')}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                      tx.signedDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {tx.signedDelta > 0 ? `+${tx.signedDelta}` : tx.signedDelta}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {tx.reason}
                    {tx.sourceOrDestination ? ` · ${tx.sourceOrDestination}` : ''}
                  </td>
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

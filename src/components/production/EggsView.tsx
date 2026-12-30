import React, { useCallback, useEffect, useState } from 'react';
import { MinusCircle, Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';
import { BatchDto, batchesApi } from '../../services/batchesApi';
import {
  EggAdjustmentDto,
  EggCollectionDto,
  EggStockByGradeDto,
  operationsApi,
} from '../../services/operationsApi';
import { EggGrade } from '../../types/poultry';
import { formatDateIN, formatNumberIN, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

const GRADES: EggGrade[] = ['standard', 'large', 'pullet', 'hatching'];

export const EggsView: React.FC = () => {
  const {
    state,
    lang,
    t,
    activeFarm,
    getEggStockByGrade,
    recordEggCollection,
    recordEggAdjustment,
  } = useFarm();
  const { isAuthenticated, farms, activeFarmId } = useAuth();
  const isLive = isAuthenticated;
  const liveFarmId = activeFarmId ?? farms[0]?.id ?? '';

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [showCollect, setShowCollect] = useState(false);
  const [showAdjust, setShowAdjust] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [liveStock, setLiveStock] = useState<EggStockByGradeDto>({
    standard: { collected: 0, sold: 0, adjusted: 0, available: 0 },
    large: { collected: 0, sold: 0, adjusted: 0, available: 0 },
    pullet: { collected: 0, sold: 0, adjusted: 0, available: 0 },
    hatching: { collected: 0, sold: 0, adjusted: 0, available: 0 },
  });
  const [liveCollections, setLiveCollections] = useState<EggCollectionDto[]>([]);
  const [liveAdjustments, setLiveAdjustments] = useState<EggAdjustmentDto[]>([]);
  const [liveBatches, setLiveBatches] = useState<BatchDto[]>([]);

  const [batchId, setBatchId] = useState('');
  const [colDate, setColDate] = useState(todayISO());
  const [colGrade, setColGrade] = useState<EggGrade>('standard');
  const [colQty, setColQty] = useState('120');

  const [adjDate, setAdjDate] = useState(todayISO());
  const [adjGrade, setAdjGrade] = useState<EggGrade>('standard');
  const [adjQty, setAdjQty] = useState('5');
  const [adjReason, setAdjReason] = useState<EggAdjustmentDto['reason']>('broken');
  const [adjNotes, setAdjNotes] = useState('');

  const loadEggs = useCallback(async () => {
    if (!isLive || !liveFarmId) return;
    setLoading(true);
    try {
      const [eRes, bRes] = await Promise.all([
        operationsApi.listEggs(liveFarmId),
        batchesApi.list({ farmId: liveFarmId, status: 'active' }),
      ]);
      setLiveStock(eRes.stockByGrade);
      setLiveCollections(eRes.collections);
      setLiveAdjustments(eRes.adjustments);
      setLiveBatches(bRes.batches);
    } catch (e) {
      setFeedback({ ok: false, message: e instanceof ApiError ? e.message : 'Failed to load egg ledger.' });
    } finally {
      setLoading(false);
    }
  }, [isLive, liveFarmId]);

  useEffect(() => {
    if (isLive) void loadEggs();
  }, [isLive, loadEggs]);

  const activeBatches = isLive
    ? liveBatches
    : state.batches.filter((b) => b.farmId === activeFarm.id && b.status === 'active');

  const stockByGrade = isLive ? liveStock : getEggStockByGrade(activeFarm.id);
  const totals = GRADES.reduce(
    (acc, g) => ({
      collected: acc.collected + stockByGrade[g].collected,
      sold: acc.sold + stockByGrade[g].sold,
      adjusted: acc.adjusted + stockByGrade[g].adjusted,
      available: acc.available + stockByGrade[g].available,
    }),
    { collected: 0, sold: 0, adjusted: 0, available: 0 }
  );

  const collections = isLive
    ? liveCollections
    : state.eggCollections.filter((e) => e.farmId === activeFarm.id);
  const adjustments = isLive
    ? liveAdjustments
    : state.eggAdjustments.filter((a) => a.farmId === activeFarm.id);

  const handleCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBatch = batchId || activeBatches[0]?.id || '';
    if (!isLive) {
      const res = recordEggCollection({
        batchId: targetBatch,
        date: colDate,
        grade: colGrade,
        quantity: Number(colQty),
      });
      setFeedback(res);
      if (res.ok) setShowCollect(false);
      return;
    }

    setSubmitting(true);
    try {
      await operationsApi.collectEggs({
        farmId: liveFarmId,
        batchId: targetBatch,
        date: colDate,
        grade: colGrade,
        quantity: Number(colQty),
      });
      setFeedback({ ok: true, message: `Recorded ${colQty} ${colGrade} eggs.` });
      setShowCollect(false);
      await loadEggs();
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof ApiError ? err.message : 'Unable to save egg collection.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLive) {
      const res = recordEggAdjustment({
        date: adjDate,
        grade: adjGrade,
        quantity: Number(adjQty),
        reason: adjReason,
        notes: adjNotes,
      });
      setFeedback(res);
      if (res.ok) {
        setShowAdjust(false);
        setAdjNotes('');
      }
      return;
    }

    setSubmitting(true);
    try {
      await operationsApi.adjustEggs({
        farmId: liveFarmId,
        date: adjDate,
        grade: adjGrade,
        quantity: Number(adjQty),
        reason: adjReason,
        notes: adjNotes.trim(),
      });
      setFeedback({ ok: true, message: 'Egg adjustment recorded.' });
      setShowAdjust(false);
      setAdjNotes('');
      await loadEggs();
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof ApiError ? err.message : 'Unable to record egg adjustment.' });
    } finally {
      setSubmitting(false);
    }
  };

  const batchCode = (id: string) =>
    activeBatches.find((b) => b.id === id)?.batchCode ??
    state.batches.find((b) => b.id === id)?.batchCode ??
    id;

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{t.eggs.title}</h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                isLive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {isLive ? 'Live API' : 'Demo Mode'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isLive ? farms.find((f) => f.id === liveFarmId)?.name : activeFarm.name} · Collection − Sales − Adjustments = Available Stock
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isLive && (
            <button
              type="button"
              onClick={() => void loadEggs()}
              className="p-2 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[38px]"
              aria-label="Refresh eggs"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdjust(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg min-h-[38px]"
          >
            <MinusCircle className="w-3.5 h-3.5 text-amber-600" />
            <span>{t.eggs.recordAdjustment}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setBatchId(activeBatches[0]?.id ?? '');
              setShowCollect(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            <span>{t.eggs.recordCollection}</span>
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Collected', value: totals.collected, cls: 'text-slate-900' },
          { label: 'Sold', value: totals.sold, cls: 'text-emerald-700' },
          { label: 'Broken / Adjusted', value: totals.adjusted, cls: 'text-amber-700' },
          { label: 'Available Stock', value: totals.available, cls: 'text-emerald-800' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">{kpi.label}</div>
            <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${kpi.cls}`}>
              {formatNumberIN(kpi.value)}
            </div>
          </div>
        ))}
      </div>

      {/* Grade Breakdown */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {GRADES.map((g) => {
          const row = stockByGrade[g];
          return (
            <div key={g} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{g}</div>
              <div className="text-lg font-bold font-mono text-slate-900">
                {formatNumberIN(row.available)}
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                +{row.collected} · -{row.sold} sold · -{row.adjusted} adj
              </div>
            </div>
          );
        })}
      </div>

      {/* Ledgers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
            Recent Collections
          </div>
          {collections.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{t.common.noData}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Batch</th>
                    <th className="py-2.5 px-3">Grade</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3">By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {collections.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{formatDateIN(c.date, lang)}</td>
                      <td className="py-2.5 px-3 font-mono">{batchCode(c.batchId)}</td>
                      <td className="py-2.5 px-3 capitalize">{c.grade}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-700">
                        +{formatNumberIN(c.quantity)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">{c.actorName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
            Breakage & Adjustments
          </div>
          {adjustments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{t.common.noData}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Grade</th>
                    <th className="py-2.5 px-3">Reason</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {adjustments.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{formatDateIN(a.date, lang)}</td>
                      <td className="py-2.5 px-3 capitalize">{a.grade}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        <span className="capitalize">{a.reason.replace('_', ' ')}</span> · {a.notes}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-amber-700">
                        -{formatNumberIN(a.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Collect Eggs Modal */}
      <Modal open={showCollect} onClose={() => setShowCollect(false)} title={t.eggs.recordCollection}>
        <form onSubmit={(e) => void handleCollect(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Batch *</label>
              <select
                required
                value={batchId || activeBatches[0]?.id || ''}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {activeBatches.map((b) => (
                  <option key={b.id} value={b.id}>{b.batchCode}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
              <input type="date" required value={colDate} onChange={(e) => setColDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Grade</label>
              <select value={colGrade} onChange={(e) => setColGrade(e.target.value as EggGrade)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white capitalize">
                {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
              <input type="number" min={1} required value={colQty} onChange={(e) => setColQty(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setShowCollect(false)} className="px-4 py-2 text-sm text-slate-700 rounded-lg hover:bg-slate-100">{t.common.cancel}</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg">{t.common.save}</button>
          </div>
        </form>
      </Modal>

      {/* Adjust Eggs Modal */}
      <Modal open={showAdjust} onClose={() => setShowAdjust(false)} title={t.eggs.recordAdjustment}>
        <form onSubmit={(e) => void handleAdjust(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
              <input type="date" required value={adjDate} onChange={(e) => setAdjDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Grade</label>
              <select value={adjGrade} onChange={(e) => setAdjGrade(e.target.value as EggGrade)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white capitalize">
                {GRADES.map((g) => <option key={g} value={g}>{g} ({stockByGrade[g].available} avail)</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
              <input type="number" min={1} required value={adjQty} onChange={(e) => setAdjQty(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason Type</label>
              <select value={adjReason} onChange={(e) => setAdjReason(e.target.value as EggAdjustmentDto['reason'])} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                <option value="broken">Broken</option>
                <option value="damaged">Damaged</option>
                <option value="self_consumed">Self Consumed</option>
                <option value="reconciliation">Reconciliation</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes *</label>
            <input type="text" required value={adjNotes} onChange={(e) => setAdjNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setShowAdjust(false)} className="px-4 py-2 text-sm text-slate-700 rounded-lg hover:bg-slate-100">{t.common.cancel}</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-lg">{t.common.confirm}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

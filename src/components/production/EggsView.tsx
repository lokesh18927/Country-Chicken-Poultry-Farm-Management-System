import React, { useState } from 'react';
import { MinusCircle, Plus } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { EggAdjustmentRecord, EggGrade } from '../../types/poultry';
import { formatDateIN, formatNumberIN, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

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

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [showCollect, setShowCollect] = useState(false);
  const [showAdjust, setShowAdjust] = useState(false);

  const activeBatches = state.batches.filter(
    (b) => b.farmId === activeFarm.id && b.status === 'active'
  );

  // Collect form
  const [batchId, setBatchId] = useState(activeBatches[0]?.id || '');
  const [colDate, setColDate] = useState(todayISO());
  const [colGrade, setColGrade] = useState<EggGrade>('standard');
  const [colQty, setColQty] = useState('120');

  // Adjust form
  const [adjDate, setAdjDate] = useState(todayISO());
  const [adjGrade, setAdjGrade] = useState<EggGrade>('standard');
  const [adjQty, setAdjQty] = useState('5');
  const [adjReason, setAdjReason] = useState<EggAdjustmentRecord['reason']>('broken');
  const [adjNotes, setAdjNotes] = useState('');

  const stockByGrade = getEggStockByGrade(activeFarm.id);
  const totals = Object.values(stockByGrade).reduce(
    (acc, r) => ({
      collected: acc.collected + r.collected,
      sold: acc.sold + r.sold,
      adjusted: acc.adjusted + r.adjusted,
      available: acc.available + r.available,
    }),
    { collected: 0, sold: 0, adjusted: 0, available: 0 }
  );

  const farmCollections = state.eggCollections.filter((e) => e.farmId === activeFarm.id);
  const farmAdjustments = state.eggAdjustments.filter((a) => a.farmId === activeFarm.id);

  const handleCollect = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordEggCollection({
      batchId: batchId || activeBatches[0]?.id || '',
      date: colDate,
      grade: colGrade,
      quantity: Number(colQty),
    });
    setFeedback(res);
    if (res.ok) setShowCollect(false);
  };

  const handleAdjust = (e: React.FormEvent) => {
    e.preventDefault();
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
  };

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.eggs.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeFarm.name} · Opening + Collection − Sales − Adjustments = Closing Balance
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdjust(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg min-h-[40px]"
          >
            <MinusCircle className="w-3.5 h-3.5 text-amber-600" />
            <span>{t.eggs.recordAdjustment}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setBatchId(activeBatches[0]?.id || '');
              setShowCollect(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>{t.eggs.recordCollection}</span>
          </button>
        </div>
      </div>

      {/* Reconciliation Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <div className="text-xs text-slate-500">{t.dashboard.collected}</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumberIN(totals.collected)}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">{t.dashboard.sold}</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            −{formatNumberIN(totals.sold)}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">{t.dashboard.adjusted}</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-amber-700 mt-1">
            −{formatNumberIN(totals.adjusted)}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">{t.dashboard.closingBalance}</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-emerald-700 mt-1">
            {formatNumberIN(totals.available)}
          </div>
        </div>
      </div>

      {/* Grade-wise Stock Balance */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Grade-wise Egg Stock</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">{t.eggs.grade}</th>
                <th className="py-2.5 px-4 text-right">{t.dashboard.collected}</th>
                <th className="py-2.5 px-4 text-right">{t.dashboard.sold}</th>
                <th className="py-2.5 px-4 text-right">{t.dashboard.adjusted}</th>
                <th className="py-2.5 px-4 text-right">{t.dashboard.closingBalance}</th>
                <th className="py-2.5 px-4 text-right">Trays (30s)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(Object.keys(stockByGrade) as EggGrade[]).map((grade) => {
                const r = stockByGrade[grade];
                return (
                  <tr key={grade} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {t.eggs.grades[grade]}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatNumberIN(r.collected)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatNumberIN(r.sold)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                      {formatNumberIN(r.adjusted)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatNumberIN(r.available)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                      {(r.available / 30).toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collection & Adjustments History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Egg Collection Log</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                  <th className="py-2.5 px-4">{t.common.date}</th>
                  <th className="py-2.5 px-4">{t.common.batch}</th>
                  <th className="py-2.5 px-4">{t.eggs.grade}</th>
                  <th className="py-2.5 px-4 text-right">{t.common.quantity}</th>
                  <th className="py-2.5 px-4">{t.common.actor}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {farmCollections.map((c) => {
                  const batch = state.batches.find((b) => b.id === c.batchId);
                  return (
                    <tr key={c.id}>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                        {formatDateIN(c.date, lang)}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-800">
                        {batch?.batchCode || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{t.eggs.grades[c.grade]}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        +{formatNumberIN(c.quantity)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{c.actorName}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Breakage & Adjustments</h3>
          </div>
          {farmAdjustments.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">{t.common.noData}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {farmAdjustments.map((a) => (
                <div key={a.id} className="px-5 py-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900">
                      {t.eggs.grades[a.grade]} · <span className="capitalize">{a.reason.replace('_', ' ')}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {formatDateIN(a.date, lang)} · {a.notes}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-xs font-semibold text-amber-700 shrink-0">
                    −{a.quantity}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Collect Eggs Modal */}
      <Modal
        open={showCollect}
        onClose={() => setShowCollect(false)}
        title={t.eggs.recordCollection}
      >
        <form onSubmit={handleCollect} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.batch} *
              </label>
              <select
                required
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {activeBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode} ({b.breed})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={colDate}
                onChange={(e) => setColDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.eggs.grade} *
              </label>
              <select
                value={colGrade}
                onChange={(e) => setColGrade(e.target.value as EggGrade)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="standard">{t.eggs.grades.standard}</option>
                <option value="large">{t.eggs.grades.large}</option>
                <option value="pullet">{t.eggs.grades.pullet}</option>
                <option value="hatching">{t.eggs.grades.hatching}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.quantity} (Eggs) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={colQty}
                onChange={(e) => setColQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowCollect(false)}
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

      {/* Adjustment Modal */}
      <Modal
        open={showAdjust}
        onClose={() => setShowAdjust(false)}
        title={t.eggs.recordAdjustment}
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
                {t.eggs.grade} *
              </label>
              <select
                value={adjGrade}
                onChange={(e) => setAdjGrade(e.target.value as EggGrade)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="standard">
                  {t.eggs.grades.standard} ({stockByGrade.standard.available} avail)
                </option>
                <option value="large">
                  {t.eggs.grades.large} ({stockByGrade.large.available} avail)
                </option>
                <option value="pullet">
                  {t.eggs.grades.pullet} ({stockByGrade.pullet.available} avail)
                </option>
                <option value="hatching">
                  {t.eggs.grades.hatching} ({stockByGrade.hatching.available} avail)
                </option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.eggs.adjustmentReason} *
              </label>
              <select
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value as EggAdjustmentRecord['reason'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="broken">Broken / Cracked</option>
                <option value="damaged">Damaged / Spoiled</option>
                <option value="self_consumed">Home / Staff Consumption</option>
                <option value="reconciliation">Stock Reconciliation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.quantity} *
              </label>
              <input
                type="number"
                min={1}
                required
                value={adjQty}
                onChange={(e) => setAdjQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.common.notes}</label>
            <input
              type="text"
              value={adjNotes}
              onChange={(e) => setAdjNotes(e.target.value)}
              placeholder="Optional explanation"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAdjust(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-lg"
            >
              {t.common.confirm}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

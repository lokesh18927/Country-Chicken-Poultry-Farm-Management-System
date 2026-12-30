import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, RotateCcw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';
import { BatchDto, batchesApi } from '../../services/batchesApi';
import { FinancialEntryDto, operationsApi } from '../../services/operationsApi';
import { PaymentMode } from '../../types/poultry';
import { formatDateIN, formatINR, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

export const FinanceView: React.FC = () => {
  const { state, lang, t, activeFarm, recordFinancialEntry, reverseFinancialEntry } = useFarm();
  const { isAuthenticated, farms, activeFarmId, activeRole } = useAuth();
  const isLive = isAuthenticated;
  const liveFarmId = activeFarmId ?? farms[0]?.id ?? '';
  const canReverse = !isLive || activeRole === 'tenant_owner' || activeRole === 'accounts_operator';

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [entryModalKind, setEntryModalKind] = useState<'expense' | 'income' | null>(null);
  const [reverseId, setReverseId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [liveData, setLiveData] = useState<{
    entries: FinancialEntryDto[];
    income: number;
    expense: number;
    operatingResult: number;
  }>({ entries: [], income: 0, expense: 0, operatingResult: 0 });
  const [liveBatches, setLiveBatches] = useState<BatchDto[]>([]);

  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState('Labour & Wages');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [batchId, setBatchId] = useState('');
  const [description, setDescription] = useState('');

  const loadFinance = useCallback(async () => {
    if (!isLive || !liveFarmId) return;
    setLoading(true);
    try {
      const fRes = await operationsApi.listFinance(liveFarmId);
      setLiveData(fRes);
      try {
        const bRes = await batchesApi.list({ farmId: liveFarmId });
        setLiveBatches(bRes.batches);
      } catch {
        setLiveBatches([]);
      }
    } catch (e) {
      setFeedback({ ok: false, message: e instanceof ApiError ? e.message : 'Failed to load financial ledger.' });
    } finally {
      setLoading(false);
    }
  }, [isLive, liveFarmId]);

  useEffect(() => {
    if (isLive) void loadFinance();
  }, [isLive, loadFinance]);

  const demoEntries = state.financialEntries.filter((f) => f.farmId === activeFarm.id);
  const demoIncome =
    state.sales
      .filter((s) => s.farmId === activeFarm.id && s.invoiceStatus === 'confirmed')
      .reduce((sum, s) => sum + s.totalAmount, 0) +
    demoEntries.reduce((sum, f) => (f.kind === 'income' && !f.isReversed ? sum + f.amount : sum), 0);
  const demoExpense = demoEntries.reduce(
    (sum, f) => (f.kind === 'expense' && !f.isReversed ? sum + f.amount : sum),
    0
  );

  const entries: FinancialEntryDto[] = isLive
    ? liveData.entries
    : demoEntries.map((f) => ({
        ...f,
        batchId: f.batchId ?? null,
        referenceId: f.referenceId ?? null,
        reason: f.reason ?? null,
        reversedEntryId: f.reversedEntryId ?? null,
        isReversed: Boolean(f.isReversed),
      }));
  const income = isLive ? liveData.income : demoIncome;
  const expense = isLive ? liveData.expense : demoExpense;
  const netResult = isLive ? liveData.operatingResult : demoIncome - demoExpense;
  const batchOptions = isLive ? liveBatches : state.batches.filter((b) => b.farmId === activeFarm.id);

  const openModal = (kind: 'expense' | 'income') => {
    setCategory(kind === 'expense' ? 'Labour & Wages' : 'Poultry Manure Sale');
    setAmount('');
    setDescription('');
    setEntryModalKind(kind);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryModalKind) return;
    if (!isLive) {
      const res = recordFinancialEntry({
        kind: entryModalKind,
        category,
        date,
        amount: Number(amount),
        paymentMode,
        batchId: batchId || undefined,
        description,
      });
      setFeedback(res);
      if (res.ok) setEntryModalKind(null);
      return;
    }

    setSubmitting(true);
    try {
      await operationsApi.createFinanceEntry({
        farmId: liveFarmId,
        kind: entryModalKind,
        category: category.trim(),
        date,
        amount: Number(amount),
        paymentMode,
        batchId: batchId || undefined,
        description: description.trim(),
      });
      setFeedback({ ok: true, message: `${entryModalKind} entry recorded.` });
      setEntryModalKind(null);
      await loadFinance();
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof ApiError ? err.message : 'Unable to save entry.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseId) return;
    if (!isLive) {
      const res = reverseFinancialEntry(reverseId, reverseReason);
      setFeedback(res);
      if (res.ok) {
        setReverseId(null);
        setReverseReason('');
      }
      return;
    }

    setSubmitting(true);
    try {
      await operationsApi.reverseFinanceEntry(reverseId, reverseReason.trim());
      setFeedback({ ok: true, message: 'Entry reversed with audit record.' });
      setReverseId(null);
      setReverseReason('');
      await loadFinance();
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof ApiError ? err.message : 'Unable to reverse entry.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{t.nav.finance}</h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                isLive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {isLive ? 'Live API' : 'Demo Mode'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isLive ? farms.find((f) => f.id === liveFarmId)?.name : activeFarm.name} · Immutable income & expense ledger
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isLive && (
            <button
              type="button"
              onClick={() => void loadFinance()}
              className="p-2 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[38px]"
              aria-label="Refresh finance"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button type="button" onClick={() => openModal('expense')} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg min-h-[38px]">
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
          <button type="button" onClick={() => openModal('income')} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[38px]">
            <Plus className="w-4 h-4" />
            <span>Add Income</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Income</div>
          <div className="text-xl font-bold font-mono text-emerald-700 mt-1">{formatINR(income)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Expenses</div>
          <div className="text-xl font-bold font-mono text-red-700 mt-1">{formatINR(expense)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Operating Result</div>
          <div className={`text-xl font-bold font-mono mt-1 ${netResult >= 0 ? 'text-slate-900' : 'text-red-700'}`}>
            {formatINR(netResult)}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {entries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">{t.common.noData}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <tr key={entry.id} className={entry.isReversed ? 'opacity-60 line-through bg-slate-50/50' : ''}>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{formatDateIN(entry.date, lang)}</td>
                    <td className="py-3 px-4 text-xs capitalize font-medium">{entry.kind}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{entry.category}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{entry.description}</td>
                    <td className={`py-3 px-4 text-right font-mono font-semibold ${entry.kind === 'income' ? 'text-emerald-700' : entry.kind === 'expense' ? 'text-red-700' : 'text-slate-600'}`}>
                      {formatINR(entry.amount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canReverse && entry.kind !== 'reversal' && !entry.isReversed && (
                        <button
                          type="button"
                          onClick={() => setReverseId(entry.id)}
                          title="Reverse entry"
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(entryModalKind)}
        onClose={() => setEntryModalKind(null)}
        title={entryModalKind === 'expense' ? 'Record Expense' : 'Record Other Income'}
      >
        <form onSubmit={(e) => void handleSaveEntry(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹) *</label>
              <input type="number" min={0.01} step={0.01} required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
              <input type="text" required value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode</label>
              <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as PaymentMode)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="credit">Credit</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Batch (optional)</label>
            <select value={batchId} onChange={(e) => setBatchId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              <option value="">General farm overhead</option>
              {batchOptions.map((b) => <option key={b.id} value={b.id}>{b.batchCode}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description *</label>
            <input type="text" required value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setEntryModalKind(null)} className="px-4 py-2 text-sm text-slate-700 rounded-lg hover:bg-slate-100">{t.common.cancel}</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg">{t.common.save}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(reverseId)} onClose={() => setReverseId(null)} title="Reverse Financial Entry">
        <form onSubmit={(e) => void handleReverse(e)} className="space-y-4">
          <p className="text-xs text-slate-600">
            The original entry is preserved for auditability and offset by a compensating reversal record.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason *</label>
            <input type="text" required value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setReverseId(null)} className="px-4 py-2 text-sm text-slate-700 rounded-lg hover:bg-slate-100">{t.common.cancel}</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg">Confirm Reversal</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

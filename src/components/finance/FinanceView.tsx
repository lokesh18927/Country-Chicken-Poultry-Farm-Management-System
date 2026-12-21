import React, { useState } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { PaymentMode } from '../../types/poultry';
import { formatDateIN, formatINR, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

export const FinanceView: React.FC = () => {
  const {
    state,
    lang,
    t,
    activeFarm,
    recordFinancialEntry,
    reverseFinancialEntry,
  } = useFarm();

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [entryModalKind, setEntryModalKind] = useState<'expense' | 'income' | null>(null);
  const [reverseId, setReverseId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  // Form
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState('Labour & Wages');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [batchId, setBatchId] = useState('');
  const [description, setDescription] = useState('');

  const farmId = activeFarm.id;
  const activeBatches = state.batches.filter((b) => b.farmId === farmId);
  const entries = state.financialEntries.filter((f) => f.farmId === farmId);

  const salesIncome = state.sales
    .filter((s) => s.farmId === farmId && s.invoiceStatus === 'confirmed')
    .reduce((sum, s) => sum + s.totalAmount, 0);

  const otherIncome = entries.reduce((sum, f) => {
    if (f.kind === 'income') return sum + f.amount;
    if (f.kind === 'reversal') {
      const orig = entries.find((o) => o.id === f.reversedEntryId);
      return orig?.kind === 'income' ? sum + f.amount : sum;
    }
    return sum;
  }, 0);

  const totalExpenses = entries.reduce((sum, f) => {
    if (f.kind === 'expense') return sum + f.amount;
    if (f.kind === 'reversal') {
      const orig = entries.find((o) => o.id === f.reversedEntryId);
      return orig?.kind === 'expense' ? sum + f.amount : sum;
    }
    return sum;
  }, 0);

  const netResult = salesIncome + otherIncome - totalExpenses;

  const openModal = (kind: 'expense' | 'income') => {
    setCategory(kind === 'expense' ? 'Labour & Wages' : 'Poultry Manure Sale');
    setAmount('');
    setDescription('');
    setEntryModalKind(kind);
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryModalKind) return;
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
  };

  const handleReverse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseId) return;
    const res = reverseFinancialEntry(reverseId, reverseReason);
    setFeedback(res);
    if (res.ok) {
      setReverseId(null);
      setReverseReason('');
    }
  };

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.finance.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeFarm.name} · Immutable ledger with reversal corrections
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openModal('income')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.finance.recordIncome}</span>
          </button>
          <button
            type="button"
            onClick={() => openModal('expense')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>{t.finance.recordExpense}</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">{t.finance.totalIncome}</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {formatINR(salesIncome + otherIncome)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono">
            Sales {formatINR(salesIncome)} + Other {formatINR(otherIncome)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">{t.finance.totalExpenses}</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-red-700 mt-1">
            {formatINR(totalExpenses)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">{t.finance.netResult}</div>
          <div
            className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
              netResult >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatINR(netResult)}
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {entries.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">{t.common.noData}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">{t.common.date}</th>
                  <th className="py-3 px-4">Type / Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => {
                  const batch = state.batches.find((b) => b.id === entry.batchId);
                  return (
                    <tr
                      key={entry.id}
                      className={entry.isReversed ? 'opacity-55 bg-slate-50/50' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateIN(entry.date, lang)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs font-semibold capitalize text-slate-900">
                          {entry.kind} · {entry.category}
                        </div>
                        {batch && (
                          <div className="text-[11px] font-mono text-slate-500">
                            Batch {batch.batchCode}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {entry.description}
                        {entry.reason && (
                          <div className="text-[11px] text-amber-700 mt-0.5">
                            Reason: {entry.reason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs uppercase text-slate-500 font-mono">
                        {entry.paymentMode}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          entry.kind === 'income'
                            ? 'text-emerald-700'
                            : entry.kind === 'reversal'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {entry.kind === 'income' ? '+' : ''}
                        {formatINR(entry.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {entry.kind !== 'reversal' && !entry.isReversed && (
                          <button
                            type="button"
                            onClick={() => setReverseId(entry.id)}
                            title={t.finance.reverseEntry}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reverse</span>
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

      {/* Record Expense / Income Modal */}
      <Modal
        open={Boolean(entryModalKind)}
        onClose={() => setEntryModalKind(null)}
        title={entryModalKind === 'expense' ? t.finance.recordExpense : t.finance.recordIncome}
      >
        <form onSubmit={handleSaveEntry} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {entryModalKind === 'expense' ? (
                  <>
                    <option value="Labour & Wages">Labour & Wages</option>
                    <option value="Electricity & Brooder Heating">
                      Electricity & Brooder Heating
                    </option>
                    <option value="Transport & Delivery">Transport & Delivery</option>
                    <option value="Shed Maintenance & Litter">Shed Maintenance & Litter</option>
                    <option value="Veterinary Visit">Veterinary Visit</option>
                    <option value="Miscellaneous">Miscellaneous</option>
                  </>
                ) : (
                  <>
                    <option value="Poultry Manure Sale">Poultry Manure Sale</option>
                    <option value="Empty Gunny Bags">Empty Gunny Bags</option>
                    <option value="Govt Subsidy / Grant">Govt Subsidy / Grant</option>
                    <option value="Other Farm Income">Other Farm Income</option>
                  </>
                )}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹) *</label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI / Online</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Allocate to Batch (Optional)
            </label>
            <select
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="">Farm-wide (Unallocated)</option>
              {activeBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode} · {b.breed}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description *</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Enter clear payment/expense details"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setEntryModalKind(null)}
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

      {/* Reverse Entry Modal */}
      <Modal
        open={Boolean(reverseId)}
        onClose={() => setReverseId(null)}
        title={t.finance.reverseEntry}
        subtitle="Original transaction stays intact; a compensating reversal entry is added."
      >
        <form onSubmit={handleReverse} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Reason for Reversal *
            </label>
            <input
              type="text"
              required
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="e.g. Duplicate entry or wrong amount entered"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setReverseId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-lg"
            >
              Post Reversal
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

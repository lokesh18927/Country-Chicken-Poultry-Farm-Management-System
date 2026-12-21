import React, { useState } from 'react';
import { Ban, CheckCircle2, Plus, Printer, RefreshCw } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { EggGrade, PaymentMode, PaymentStatus, SaleInvoice } from '../../types/poultry';
import { formatDateIN, formatINR, formatNumberIN, generateId, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

export const SalesView: React.FC = () => {
  const {
    state,
    lang,
    t,
    activeFarm,
    getBatchCurrentCount,
    getEggStockByGrade,
    createSaleInvoice,
    updateSalePaymentStatus,
    cancelSaleInvoice,
  } = useFarm();

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [saleModalType, setSaleModalType] = useState<'eggs' | 'birds' | null>(null);
  const [printInvoice, setPrintInvoice] = useState<SaleInvoice | null>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Form state with idempotencyKey (FR-SALES-07)
  const [idemKey, setIdemKey] = useState(() => generateId('idem'));
  const [saleDate, setSaleDate] = useState(todayISO());
  const [customerId, setCustomerId] = useState('');
  const [eggGrade, setEggGrade] = useState<EggGrade>('standard');
  const [batchId, setBatchId] = useState('');
  const [birdMethod, setBirdMethod] = useState<'count' | 'weight'>('count');
  const [weightKg, setWeightKg] = useState('15');
  const [quantity, setQuantity] = useState('60');
  const [rate, setRate] = useState('12');
  const [discount, setDiscount] = useState('0');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [paymentRef, setPaymentRef] = useState('');

  const customers = state.contacts.filter(
    (c) => c.farmId === activeFarm.id && c.kind === 'customer'
  );
  const activeBatches = state.batches.filter(
    (b) => b.farmId === activeFarm.id && b.status === 'active'
  );
  const eggStock = getEggStockByGrade(activeFarm.id);
  const farmSales = state.sales.filter((s) => s.farmId === activeFarm.id);

  const openNewSale = (type: 'eggs' | 'birds') => {
    setIdemKey(generateId('idem'));
    setCustomerId(customers[0]?.id || '');
    setBatchId(activeBatches[0]?.id || '');
    setQuantity(type === 'eggs' ? '60' : '10');
    setRate(type === 'eggs' ? '12' : '450');
    setDiscount('0');
    setPaymentRef('');
    setPaymentStatus('paid');
    setSaleModalType(type);
  };

  const handleSubmitSale = (e: React.FormEvent) => {
    e.preventDefault();
    if (!saleModalType) return;
    const res = createSaleInvoice({
      idempotencyKey: idemKey,
      saleType: saleModalType,
      date: saleDate,
      customerId,
      eggGrade: saleModalType === 'eggs' ? eggGrade : undefined,
      batchId: saleModalType === 'birds' ? batchId : undefined,
      birdSaleMethod: saleModalType === 'birds' ? birdMethod : undefined,
      weightKg: saleModalType === 'birds' && birdMethod === 'weight' ? Number(weightKg) : undefined,
      quantity: Number(quantity),
      rate: Number(rate),
      discount: Number(discount || 0),
      paymentMode,
      paymentStatus,
      paymentReference: paymentRef,
    });
    setFeedback(res);
    if (res.ok) {
      setSaleModalType(null);
    }
  };

  const handleCancelInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetId) return;
    const res = cancelSaleInvoice(cancelTargetId, cancelReason);
    setFeedback(res);
    if (res.ok) {
      setCancelTargetId(null);
      setCancelReason('');
    }
  };

  const computedTotal = (() => {
    const qty =
      saleModalType === 'birds' && birdMethod === 'weight'
        ? Number(weightKg || 0)
        : Number(quantity || 0);
    return Math.max(0, qty * Number(rate || 0) - Number(discount || 0));
  })();

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.sales.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeFarm.name} · Atomic stock deduction & idempotent billing
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openNewSale('birds')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.sales.newBirdSale}</span>
          </button>
          <button
            type="button"
            onClick={() => openNewSale('eggs')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>{t.sales.newEggSale}</span>
          </button>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        {farmSales.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">{t.common.noData}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">{t.sales.invoiceNumber}</th>
                  <th className="py-3 px-4">{t.common.date}</th>
                  <th className="py-3 px-4">{t.sales.customer}</th>
                  <th className="py-3 px-4">Item / Qty</th>
                  <th className="py-3 px-4 text-right">{t.common.total}</th>
                  <th className="py-3 px-4">{t.sales.paymentStatus}</th>
                  <th className="py-3 px-4 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {farmSales.map((inv) => (
                  <tr
                    key={inv.id}
                    className={
                      inv.invoiceStatus === 'cancelled' ? 'bg-slate-50/50 opacity-60' : 'hover:bg-slate-50/70'
                    }
                  >
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {inv.invoiceNumber}
                      {inv.invoiceStatus === 'cancelled' && (
                        <div className="text-[11px] font-sans text-red-700">Cancelled</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateIN(inv.date, lang)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{inv.customerName}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      <span className="font-mono font-semibold">{formatNumberIN(inv.quantity)}</span>{' '}
                      {inv.unitLabel}
                      {inv.eggGrade ? ` · ${t.eggs.grades[inv.eggGrade]}` : ''}
                      {inv.batchCode ? ` · ${inv.batchCode}` : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(inv.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          inv.paymentStatus === 'paid'
                            ? 'text-emerald-700'
                            : inv.paymentStatus === 'pending'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {inv.paymentStatus.toUpperCase()}
                      </span>
                      <span className="text-slate-400"> · {inv.paymentMode.toUpperCase()}</span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {inv.invoiceStatus === 'confirmed' && inv.paymentStatus !== 'paid' && (
                          <button
                            type="button"
                            onClick={() =>
                              setFeedback(
                                updateSalePaymentStatus(
                                  inv.id,
                                  'paid',
                                  `VERIFIED-${Date.now().toString().slice(-4)}`
                                )
                              )
                            }
                            title={t.sales.verifyPayment}
                            className="px-2 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md inline-flex items-center gap-1"
                          >
                            {inv.paymentStatus === 'failed' ? (
                              <RefreshCw className="w-3 h-3" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            <span>{t.sales.verifyPayment}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintInvoice(inv)}
                          title={t.sales.printBill}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {inv.invoiceStatus === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => setCancelTargetId(inv.id)}
                            title={t.sales.cancelInvoice}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-md"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Sale Modal */}
      <Modal
        open={Boolean(saleModalType)}
        onClose={() => setSaleModalType(null)}
        title={saleModalType === 'eggs' ? t.sales.newEggSale : t.sales.newBirdSale}
        subtitle={`Idempotency protected · Key ${idemKey.slice(0, 14)}`}
      >
        <form onSubmit={handleSubmitSale} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.sales.customer} *
              </label>
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {saleModalType === 'eggs' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.eggs.grade} *
              </label>
              <select
                value={eggGrade}
                onChange={(e) => setEggGrade(e.target.value as EggGrade)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="standard">
                  {t.eggs.grades.standard} ({eggStock.standard.available} available)
                </option>
                <option value="large">
                  {t.eggs.grades.large} ({eggStock.large.available} available)
                </option>
                <option value="pullet">
                  {t.eggs.grades.pullet} ({eggStock.pullet.available} available)
                </option>
                <option value="hatching">
                  {t.eggs.grades.hatching} ({eggStock.hatching.available} available)
                </option>
              </select>
            </div>
          ) : (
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
                      {b.batchCode} ({getBatchCurrentCount(b.id)} birds)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Billing Basis
                </label>
                <select
                  value={birdMethod}
                  onChange={(e) => setBirdMethod(e.target.value as 'count' | 'weight')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="count">Per Bird Count</option>
                  <option value="weight">By Live Weight (kg)</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {saleModalType === 'eggs' ? 'Eggs Qty *' : 'Bird Count *'}
              </label>
              <input
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            {saleModalType === 'birds' && birdMethod === 'weight' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Total Weight (kg) *
                </label>
                <input
                  type="number"
                  min={0.5}
                  step="0.1"
                  required
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.sales.discount}
                </label>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.rate} *
              </label>
              <input
                type="number"
                min={0}
                step="0.5"
                required
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.sales.paymentMode}
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI / Online</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="credit">Credit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.sales.paymentStatus}
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending / Timeout</option>
                <option value="failed">Failed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reference #
              </label>
              <input
                type="text"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="UPI / Receipt ref"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="text-sm font-medium text-slate-700">Invoice Total</span>
            <span className="text-lg font-semibold font-mono text-slate-900">
              {formatINR(computedTotal)}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setSaleModalType(null)}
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

      {/* Cancel Invoice Modal */}
      <Modal
        open={Boolean(cancelTargetId)}
        onClose={() => setCancelTargetId(null)}
        title={t.sales.cancelInvoice}
        subtitle="Stock will be reversed back to ledger and original invoice retained in audit trail."
      >
        <form onSubmit={handleCancelInvoice} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Cancellation Reason *
            </label>
            <input
              type="text"
              required
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Customer returned order / billing mistake"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setCancelTargetId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
            >
              Confirm Cancellation
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Receipt Modal (FR-SALES-05) */}
      <Modal
        open={Boolean(printInvoice)}
        onClose={() => setPrintInvoice(null)}
        title={`Receipt — ${printInvoice?.invoiceNumber || ''}`}
      >
        {printInvoice && (
          <div className="space-y-4">
            <div className="p-5 border border-slate-200 rounded-lg bg-white space-y-4">
              <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                <div>
                  <div className="text-base font-bold text-slate-900">{activeFarm.name}</div>
                  <div className="text-xs text-slate-500">
                    {activeFarm.location}, {activeFarm.district}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-mono font-semibold text-slate-900">
                    {printInvoice.invoiceNumber}
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    {formatDateIN(printInvoice.date, lang)}
                  </div>
                </div>
              </div>

              <div className="text-xs">
                <div className="text-slate-500">Billed To:</div>
                <div className="font-semibold text-slate-900 text-sm mt-0.5">
                  {printInvoice.customerName}
                </div>
              </div>

              <table className="w-full text-xs border-y border-slate-200">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-100">
                    <th className="py-2">Description</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Rate</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-2.5 text-slate-900">
                      {printInvoice.saleType === 'eggs'
                        ? `Country Chicken Eggs (${printInvoice.eggGrade || 'standard'})`
                        : `Live Country Birds (${printInvoice.batchCode || ''})`}
                    </td>
                    <td className="py-2.5 text-right font-mono">
                      {printInvoice.quantity} {printInvoice.unitLabel}
                    </td>
                    <td className="py-2.5 text-right font-mono">{formatINR(printInvoice.rate)}</td>
                    <td className="py-2.5 text-right font-mono font-semibold">
                      {formatINR(printInvoice.totalAmount + printInvoice.discount)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="space-y-1 text-xs text-right">
                {printInvoice.discount > 0 && (
                  <div className="text-slate-500">
                    Discount: <span className="font-mono">−{formatINR(printInvoice.discount)}</span>
                  </div>
                )}
                <div className="text-base font-bold text-slate-900">
                  Total: <span className="font-mono">{formatINR(printInvoice.totalAmount)}</span>
                </div>
                <div className="text-slate-500">
                  Payment: {printInvoice.paymentStatus.toUpperCase()} ({printInvoice.paymentMode.toUpperCase()})
                  {printInvoice.paymentReference ? ` · Ref: ${printInvoice.paymentReference}` : ''}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => setPrintInvoice(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                {t.common.close}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                <Printer className="w-4 h-4" />
                <span>{t.common.print}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

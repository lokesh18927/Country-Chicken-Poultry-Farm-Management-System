import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Ban, CheckCircle2, Plus, Printer, RefreshCw, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';
import { BatchDto, batchesApi } from '../../services/batchesApi';
import {
  ContactDto,
  EggStockByGradeDto,
  SaleInvoiceDto,
  operationsApi,
} from '../../services/operationsApi';
import { EggGrade, PaymentMode, PaymentStatus } from '../../types/poultry';
import { formatDateIN, formatINR, formatNumberIN, generateId, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';
import {
  CustomerThermalReceipt,
  ThermalReceipt,
  printCustomerThermalReceipt,
  printThermalReceipt,
} from './ThermalReceipt';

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
  const { isAuthenticated, farms, activeFarmId, activeRole } = useAuth();
  const isLive = isAuthenticated;
  const liveFarmId = activeFarmId ?? farms[0]?.id ?? '';
  const canCancel = !isLive || activeRole === 'tenant_owner' || activeRole === 'accounts_operator';

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [saleModalType, setSaleModalType] = useState<'eggs' | 'birds' | null>(null);
  const [printInvoice, setPrintInvoice] = useState<SaleInvoiceDto | null>(null);
  const [showCustomerBill, setShowCustomerBill] = useState(false);
  const [billCustomerId, setBillCustomerId] = useState('');
  const [billPeriod, setBillPeriod] = useState<'all' | 'today' | 'range'>('all');
  const [billFromDate, setBillFromDate] = useState(todayISO());
  const [billToDate, setBillToDate] = useState(todayISO());
  const [billPendingOnly, setBillPendingOnly] = useState(false);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [liveSales, setLiveSales] = useState<SaleInvoiceDto[]>([]);
  const [liveCustomers, setLiveCustomers] = useState<ContactDto[]>([]);
  const [liveBatches, setLiveBatches] = useState<BatchDto[]>([]);
  const [liveEggStock, setLiveEggStock] = useState<EggStockByGradeDto>({
    standard: { collected: 0, sold: 0, adjusted: 0, available: 0 },
    large: { collected: 0, sold: 0, adjusted: 0, available: 0 },
    pullet: { collected: 0, sold: 0, adjusted: 0, available: 0 },
    hatching: { collected: 0, sold: 0, adjusted: 0, available: 0 },
  });

  const [idemKey, setIdemKey] = useState(() => generateId('idem'));
  const [saleDate, setSaleDate] = useState(todayISO());
  const [customerMode, setCustomerMode] = useState<'select' | 'custom'>('select');
  const [customerId, setCustomerId] = useState('');
  const [customCustomerName, setCustomCustomerName] = useState('');
  const [customCustomerPhone, setCustomCustomerPhone] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [eggGrade, setEggGrade] = useState<EggGrade>('standard');
  const [batchId, setBatchId] = useState('');
  const [birdMethod, setBirdMethod] = useState<'count' | 'weight'>('count');
  const [birdSex, setBirdSex] = useState<'male' | 'female' | 'mixed' | 'chick'>('male');
  const [weightKg, setWeightKg] = useState('15');
  const [quantity, setQuantity] = useState('60');
  const [rate, setRate] = useState('12');
  const [discount, setDiscount] = useState('0');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [paymentRef, setPaymentRef] = useState('');

  const loadSales = useCallback(async () => {
    if (!isLive || !liveFarmId) return;
    setLoading(true);
    try {
      const [sRes, cRes, eRes] = await Promise.all([
        operationsApi.listSales(liveFarmId),
        operationsApi.listContacts(liveFarmId, 'customer'),
        operationsApi.listEggs(liveFarmId),
      ]);
      setLiveSales(sRes.sales);
      setLiveCustomers(cRes.contacts);
      setLiveEggStock(eRes.stockByGrade);
      try {
        const bRes = await batchesApi.list({ farmId: liveFarmId, status: 'active' });
        setLiveBatches(bRes.batches);
      } catch {
        setLiveBatches([]);
      }
    } catch (e) {
      setFeedback({ ok: false, message: e instanceof ApiError ? e.message : 'Failed to load sales.' });
    } finally {
      setLoading(false);
    }
  }, [isLive, liveFarmId]);

  useEffect(() => {
    if (isLive) void loadSales();
  }, [isLive, loadSales]);

  const customers = isLive
    ? liveCustomers
    : state.contacts.filter((c) => c.farmId === activeFarm.id && c.kind === 'customer');
  const activeBatches = isLive
    ? liveBatches
    : state.batches.filter((b) => b.farmId === activeFarm.id && b.status === 'active');
  const eggStock = isLive ? liveEggStock : getEggStockByGrade(activeFarm.id);
  const sales: SaleInvoiceDto[] = isLive
    ? liveSales
    : state.sales
        .filter((s) => s.farmId === activeFarm.id)
        .map((s) => ({
          ...s,
          eggGrade: s.eggGrade ?? null,
          batchId: s.batchId ?? null,
          batchCode: s.batchCode ?? null,
          birdSaleMethod: s.birdSaleMethod ?? null,
          birdSexCategory: s.birdSexCategory ?? null,
          weightKg: s.weightKg ?? null,
          paymentReference: s.paymentReference ?? null,
          cancellationReason: s.cancellationReason ?? null,
        }));

  const openNewSale = (type: 'eggs' | 'birds') => {
    setIdemKey(generateId('idem'));
    setModalError(null);
    const hasSavedCustomers = customers.length > 0;
    setCustomerMode(hasSavedCustomers ? 'select' : 'custom');
    setCustomerId(customers[0]?.id || '');
    setCustomCustomerName('');
    setCustomCustomerPhone('');
    setBatchId(activeBatches[0]?.id || '');
    setBirdSex('male');
    setQuantity(type === 'eggs' ? '60' : '10');
    setRate(type === 'eggs' ? '12' : '450');
    setDiscount('0');
    setPaymentRef('');
    setPaymentStatus('paid');
    setSaleModalType(type);
  };

  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saleModalType) return;
    setModalError(null);

    const usingCustomCustomer = customerMode === 'custom';
    const trimmedCustomName = customCustomerName.trim();
    const trimmedCustomPhone = customCustomerPhone.trim();

    if (usingCustomCustomer && trimmedCustomName.length < 2) {
      setModalError(
        lang === 'mr'
          ? 'कृपया ग्राहकाचे नाव टाका (किमान २ अक्षरे).'
          : 'Please enter a customer name (at least 2 characters).'
      );
      return;
    }
    if (!usingCustomCustomer && !customerId) {
      setModalError(
        lang === 'mr'
          ? 'कृपया यादीतून ग्राहक निवडा किंवा "नवीन नाव टाका" वर क्लिक करा.'
          : 'Please select a customer or click "Type New Name" to enter one.'
      );
      return;
    }

    const customerPayload = usingCustomCustomer
      ? {
          customerName: trimmedCustomName,
          customerPhone: trimmedCustomPhone || undefined,
        }
      : { customerId };

    if (!isLive) {
      const res = createSaleInvoice({
        idempotencyKey: idemKey,
        saleType: saleModalType,
        date: saleDate,
        ...customerPayload,
        eggGrade: saleModalType === 'eggs' ? eggGrade : undefined,
        batchId: saleModalType === 'birds' ? batchId : undefined,
        birdSaleMethod: saleModalType === 'birds' ? birdMethod : undefined,
        birdSexCategory: saleModalType === 'birds' ? birdSex : undefined,
        weightKg: saleModalType === 'birds' && birdMethod === 'weight' ? Number(weightKg) : undefined,
        quantity: Number(quantity),
        rate: Number(rate),
        discount: Number(discount || 0),
        paymentMode,
        paymentStatus,
        paymentReference: paymentRef,
      });
      if (res.ok) {
        setFeedback(res);
        setSaleModalType(null);
      } else {
        setModalError(res.message);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await operationsApi.createSale({
        farmId: liveFarmId,
        idempotencyKey: idemKey,
        saleType: saleModalType,
        date: saleDate,
        ...customerPayload,
        eggGrade: saleModalType === 'eggs' ? eggGrade : undefined,
        batchId: saleModalType === 'birds' ? batchId : undefined,
        birdSaleMethod: saleModalType === 'birds' ? birdMethod : undefined,
        birdSexCategory: saleModalType === 'birds' ? birdSex : undefined,
        weightKg: saleModalType === 'birds' && birdMethod === 'weight' ? Number(weightKg) : undefined,
        quantity: Number(quantity),
        rate: Number(rate),
        discount: Number(discount || 0),
        paymentMode,
        paymentStatus,
        paymentReference: paymentRef.trim() || undefined,
      });
      setFeedback({
        ok: true,
        message: res.duplicate
          ? `Duplicate submit prevented — returned existing invoice ${res.invoice.invoiceNumber}.`
          : `Created invoice ${res.invoice.invoiceNumber} (${formatINR(res.invoice.totalAmount)}).`,
      });
      setSaleModalType(null);
      setPrintInvoice(res.invoice);
      await loadSales();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Unable to create sale.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkPaid = async (saleId: string) => {
    if (!isLive) {
      setFeedback(updateSalePaymentStatus(saleId, 'paid'));
      return;
    }
    try {
      const res = await operationsApi.updateSalePayment(saleId, 'paid');
      setFeedback({ ok: true, message: `Invoice ${res.invoice.invoiceNumber} marked paid.` });
      await loadSales();
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof ApiError ? err.message : 'Unable to update payment.' });
    }
  };

  const handleCancelInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetId) return;
    if (!isLive) {
      const res = cancelSaleInvoice(cancelTargetId, cancelReason);
      setFeedback(res);
      if (res.ok) {
        setCancelTargetId(null);
        setCancelReason('');
      }
      return;
    }
    setSubmitting(true);
    try {
      const res = await operationsApi.cancelSale(cancelTargetId, cancelReason.trim());
      setFeedback({ ok: true, message: `Invoice ${res.invoice.invoiceNumber} cancelled and reversed.` });
      setCancelTargetId(null);
      setCancelReason('');
      await loadSales();
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof ApiError ? err.message : 'Unable to cancel invoice.' });
    } finally {
      setSubmitting(false);
    }
  };

  const computedTotal = Math.max(
    0,
    (saleModalType === 'birds' && birdMethod === 'weight'
      ? Number(weightKg || 0)
      : Number(quantity || 0)) *
      Number(rate || 0) -
      Number(discount || 0)
  );

  const availableBirds = (id: string) => {
    if (isLive) return liveBatches.find((b) => b.id === id)?.stats.current ?? 0;
    return getBatchCurrentCount(id);
  };

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{t.nav.sales}</h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                isLive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {isLive ? 'Live API' : 'Demo Mode'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isLive ? farms.find((f) => f.id === liveFarmId)?.name : activeFarm.name} · Idempotent invoicing & automatic stock deduction
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLive && (
            <button
              type="button"
              onClick={() => void loadSales()}
              className="p-2 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[38px]"
              aria-label="Refresh sales"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => openNewSale('eggs')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            <span>Egg Sale</span>
          </button>
          <button
            type="button"
            onClick={() => openNewSale('birds')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg min-h-[38px]"
          >
            <Plus className="w-4 h-4 text-emerald-700" />
            <span>Bird Sale</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const firstWithSale = sales.find((s) => s.invoiceStatus === 'confirmed')?.customerId ?? customers[0]?.id ?? '';
              setBillCustomerId((prev) => prev || firstWithSale);
              setBillPeriod('all');
              setBillPendingOnly(false);
              setShowCustomerBill(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg min-h-[38px]"
          >
            <Printer className="w-4 h-4" />
            <span>{lang === 'mr' ? 'ग्राहक 80mm बिल' : 'Customer 80mm Bill'}</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {sales.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">{t.common.noData}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.map((s) => (
                  <tr key={s.id} className={s.invoiceStatus === 'cancelled' ? 'opacity-60 bg-slate-50/60' : ''}>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">
                      {s.invoiceNumber}
                      {s.invoiceStatus === 'cancelled' && (
                        <span className="block text-[10px] text-red-700">CANCELLED</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {formatDateIN(s.date, lang)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-800">{s.customerName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {s.saleType === 'eggs' ? (
                        `${formatNumberIN(s.quantity)} ${s.eggGrade} eggs`
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>
                            {formatNumberIN(s.quantity)} birds ({s.batchCode ?? ''})
                          </span>
                          {s.birdSexCategory && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                s.birdSexCategory === 'male'
                                  ? 'bg-sky-50 text-sky-800 border border-sky-200'
                                  : s.birdSexCategory === 'female'
                                    ? 'bg-pink-50 text-pink-800 border border-pink-200'
                                    : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {s.birdSexCategory === 'male'
                                ? lang === 'mr' ? 'नर (M)' : 'Male'
                                : s.birdSexCategory === 'female'
                                  ? lang === 'mr' ? 'मादी (F)' : 'Female'
                                  : s.birdSexCategory === 'chick'
                                    ? lang === 'mr' ? 'पिल्ले' : 'Chick'
                                    : lang === 'mr' ? 'मिश्र' : 'Mixed'}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900">
                      {formatINR(s.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-xs capitalize">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          s.paymentStatus === 'paid'
                            ? 'bg-emerald-50 text-emerald-800'
                            : s.paymentStatus === 'pending'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {s.paymentStatus} · {s.paymentMode.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPrintInvoice(s)}
                          title={lang === 'mr' ? '80mm बिल प्रिंट करा' : 'Preview & Print 80mm Bill'}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline text-[11px]">80mm</span>
                        </button>
                        {s.invoiceStatus === 'confirmed' && s.paymentStatus !== 'paid' && (
                          <button
                            type="button"
                            onClick={() => void handleMarkPaid(s.id)}
                            title="Mark paid"
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {s.invoiceStatus === 'confirmed' && canCancel && (
                          <button
                            type="button"
                            onClick={() => setCancelTargetId(s.id)}
                            title="Cancel invoice"
                            className="p-1.5 text-red-700 hover:bg-red-50 rounded-md"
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
        onClose={() => {
          setModalError(null);
          setSaleModalType(null);
        }}
        title={saleModalType === 'eggs' ? 'New Egg Sale Invoice' : 'New Bird Sale Invoice'}
      >
        <form onSubmit={(e) => void handleSubmitSale(e)} className="space-y-4">
          {modalError && (
            <div
              role="alert"
              className="px-3 py-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{modalError}</span>
            </div>
          )}

          {/* Customer Selector or Direct Name Entry */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-slate-700">
                {lang === 'mr' ? 'ग्राहक (Customer) *' : 'Customer *'}
              </label>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setCustomerMode((prev) => (prev === 'select' ? 'custom' : 'select'));
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>
                  {customerMode === 'select'
                    ? lang === 'mr'
                      ? 'नवीन ग्राहक नाव टाका'
                      : 'Type New Customer Name'
                    : lang === 'mr'
                      ? 'जतन केलेला ग्राहक निवडा'
                      : 'Choose Saved Customer'}
                </span>
              </button>
            </div>

            {customerMode === 'select' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="">
                      {customers.length === 0
                        ? lang === 'mr'
                          ? 'कोणताही ग्राहक जतन नाही'
                          : 'No saved customers yet'
                        : lang === 'mr'
                          ? 'ग्राहक निवडा'
                          : 'Select customer'}
                    </option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <input
                    type="date"
                    aria-label={lang === 'mr' ? 'दिनांक' : 'Sale Date'}
                    required
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 p-3 bg-emerald-50/40 border border-emerald-200/80 rounded-lg">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      {lang === 'mr' ? 'ग्राहकाचे नाव *' : 'Customer Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={customCustomerName}
                      onChange={(e) => setCustomCustomerName(e.target.value)}
                      placeholder={lang === 'mr' ? 'उदा. राजेश पाटील' : 'e.g. Rajesh Patil'}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      {lang === 'mr' ? 'मोबाईल (ऐच्छिक)' : 'Phone (optional)'}
                    </label>
                    <input
                      type="tel"
                      value={customCustomerPhone}
                      onChange={(e) => setCustomCustomerPhone(e.target.value)}
                      placeholder="+91 98230 00000"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                  <input
                    type="date"
                    required
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <span className="text-[11px] text-emerald-800">
                    {lang === 'mr'
                      ? 'हा ग्राहक आपोआप Contacts मध्ये जतन होईल.'
                      : 'Customer will be saved automatically to Contacts.'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {saleModalType === 'eggs' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Egg Grade</label>
              <select value={eggGrade} onChange={(e) => setEggGrade(e.target.value as EggGrade)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white capitalize">
                {(['standard', 'large', 'pullet', 'hatching'] as EggGrade[]).map((g) => (
                  <option key={g} value={g}>
                    {g} ({eggStock[g].available} avail)
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Source Batch *</label>
                  <select required value={batchId} onChange={(e) => setBatchId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                    <option value="">Select batch</option>
                    {activeBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batchCode} ({availableBirds(b.id)} birds)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sale Basis</label>
                  <select value={birdMethod} onChange={(e) => setBirdMethod(e.target.value as 'count' | 'weight')} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                    <option value="count">By Bird Count</option>
                    <option value="weight">By Live Weight (kg)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {lang === 'mr' ? 'पक्षी प्रकार (नर / मादी) *' : 'Bird Type (Male / Female) *'}
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'male', en: 'Male (M)', mr: 'नर (M)', active: 'bg-sky-700 text-white border-sky-700' },
                      { id: 'female', en: 'Female (F)', mr: 'मादी (F)', active: 'bg-pink-700 text-white border-pink-700' },
                      { id: 'mixed', en: 'Mixed', mr: 'मिश्र', active: 'bg-slate-800 text-white border-slate-800' },
                      { id: 'chick', en: 'Chick', mr: 'पिल्ले', active: 'bg-amber-700 text-white border-amber-700' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBirdSex(opt.id)}
                      className={`py-2 px-2 text-xs font-semibold rounded-lg border transition-colors ${
                        birdSex === opt.id
                          ? opt.active
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {lang === 'mr' ? opt.mr : opt.en}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className={`grid gap-3 ${saleModalType === 'birds' && birdMethod === 'weight' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {saleModalType === 'eggs' ? 'Eggs Qty *' : 'Birds Qty *'}
              </label>
              <input type="number" min={1} required value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg" />
            </div>
            {saleModalType === 'birds' && birdMethod === 'weight' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Weight (kg) *</label>
                <input type="number" min={0.1} step={0.1} required value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg" />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Rate (₹) *</label>
              <input type="number" min={0} step={0.01} required value={rate} onChange={(e) => setRate(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Discount (₹)</label>
              <input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode</label>
              <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as PaymentMode)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="credit">Credit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ref / UTR</label>
              <input type="text" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex justify-between items-center text-sm">
            <span className="text-slate-600">Net Total</span>
            <span className="font-mono font-bold text-slate-900">{formatINR(computedTotal)}</span>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setSaleModalType(null)} className="px-4 py-2 text-sm text-slate-700 rounded-lg hover:bg-slate-100">{t.common.cancel}</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-70">
              {submitting ? 'Saving…' : 'Confirm Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Cancel Invoice Modal */}
      <Modal open={Boolean(cancelTargetId)} onClose={() => setCancelTargetId(null)} title="Cancel Invoice & Reverse Stock">
        <form onSubmit={(e) => void handleCancelInvoice(e)} className="space-y-4">
          <p className="text-xs text-slate-600">
            Cancelling reverses linked bird/egg stock and posted income while keeping the original invoice for audit history.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Cancellation Reason *</label>
            <input type="text" required value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setCancelTargetId(null)} className="px-4 py-2 text-sm text-slate-700 rounded-lg hover:bg-slate-100">{t.common.cancel}</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg">Confirm Cancel</button>
          </div>
        </form>
      </Modal>

      {/* 80mm Thermal Receipt Print Preview Modal */}
      <Modal
        open={Boolean(printInvoice)}
        onClose={() => setPrintInvoice(null)}
        title={
          lang === 'mr'
            ? `80mm बिल — ${printInvoice?.invoiceNumber ?? ''}`
            : `80mm Thermal Bill — ${printInvoice?.invoiceNumber ?? ''}`
        }
      >
        {printInvoice && (() => {
          const liveFarm = farms.find((f) => f.id === liveFarmId);
          const farmInfo = isLive && liveFarm
            ? { name: liveFarm.name, location: liveFarm.location, district: liveFarm.district }
            : { name: activeFarm.name, location: activeFarm.location, district: activeFarm.district };

          return (
            <div className="space-y-4">
              <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 overflow-x-auto">
                <ThermalReceipt invoice={printInvoice} farm={farmInfo} lang={lang} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 no-print">
                <button
                  type="button"
                  onClick={() => {
                    const cid = printInvoice.customerId;
                    setPrintInvoice(null);
                    setBillCustomerId(cid);
                    setBillPeriod('all');
                    setBillPendingOnly(false);
                    setShowCustomerBill(true);
                  }}
                  className="text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 hover:underline"
                >
                  {lang === 'mr'
                    ? 'या ग्राहकाचे सर्व एकत्रित 80mm बिल →'
                    : 'All bills for this customer (80mm) →'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPrintInvoice(null)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => printThermalReceipt(printInvoice, farmInfo, lang)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{lang === 'mr' ? '80mm बिल प्रिंट करा' : 'Print 80mm Bill'}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Customer Combined 80mm Bill Modal */}
      <Modal
        open={showCustomerBill}
        onClose={() => setShowCustomerBill(false)}
        title={lang === 'mr' ? 'एका ग्राहकाचे एकत्रित 80mm बिल' : 'Combined Customer 80mm Bill'}
      >
        {(() => {
          const liveFarm = farms.find((f) => f.id === liveFarmId);
          const farmInfo = isLive && liveFarm
            ? { name: liveFarm.name, location: liveFarm.location, district: liveFarm.district }
            : { name: activeFarm.name, location: activeFarm.location, district: activeFarm.district };

          // Unique customers from confirmed sales + saved contacts
          const customerMap = new Map<string, { id: string; name: string; phone?: string }>();
          for (const c of customers) {
            customerMap.set(c.id, { id: c.id, name: c.name, phone: c.phone || undefined });
          }
          for (const s of sales) {
            if (!customerMap.has(s.customerId)) {
              customerMap.set(s.customerId, { id: s.customerId, name: s.customerName });
            }
          }
          const billCustomers = Array.from(customerMap.values());
          const selectedCustomer =
            customerMap.get(billCustomerId) ?? billCustomers[0] ?? null;
          const today = todayISO();

          const filteredInvoices = selectedCustomer
            ? sales
                .filter((s) => s.invoiceStatus === 'confirmed' && s.customerId === selectedCustomer.id)
                .filter((s) => {
                  if (billPendingOnly && s.paymentStatus === 'paid') return false;
                  if (billPeriod === 'today') return s.date === today;
                  if (billPeriod === 'range') return s.date >= billFromDate && s.date <= billToDate;
                  return true;
                })
                .sort((a, b) => a.date.localeCompare(b.date) || a.invoiceNumber.localeCompare(b.invoiceNumber))
            : [];

          const cleanPeriodLabel =
            billPeriod === 'today'
              ? `${formatDateIN(today, lang)} (${lang === 'mr' ? 'आजचे' : 'Today'})`
              : billPeriod === 'range'
                ? `${formatDateIN(billFromDate, lang)} – ${formatDateIN(billToDate, lang)}`
                : lang === 'mr'
                  ? 'सर्व बिले'
                  : 'All Confirmed';
          const finalPeriodLabel = billPendingOnly
            ? `${cleanPeriodLabel} · ${lang === 'mr' ? 'फक्त बाकी' : 'Pending'}`
            : cleanPeriodLabel;

          return (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === 'mr' ? 'ग्राहक निवडा *' : 'Select Customer *'}
                  </label>
                  <select
                    value={selectedCustomer?.id ?? ''}
                    onChange={(e) => setBillCustomerId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    {billCustomers.map((c) => {
                      const count = sales.filter(
                        (s) => s.invoiceStatus === 'confirmed' && s.customerId === c.id
                      ).length;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({count})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === 'mr' ? 'कालावधी' : 'Period'}
                  </label>
                  <select
                    value={billPeriod}
                    onChange={(e) => setBillPeriod(e.target.value as 'all' | 'today' | 'range')}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="all">{lang === 'mr' ? 'सर्व बिले' : 'All Confirmed Bills'}</option>
                    <option value="today">{lang === 'mr' ? 'आजचे बिले' : "Today's Bills"}</option>
                    <option value="range">{lang === 'mr' ? 'दिनांक निवडा' : 'Custom Date Range'}</option>
                  </select>
                </div>
              </div>

              {billPeriod === 'range' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {lang === 'mr' ? 'पासून' : 'From'}
                    </label>
                    <input
                      type="date"
                      value={billFromDate}
                      onChange={(e) => setBillFromDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {lang === 'mr' ? 'पर्यंत' : 'To'}
                    </label>
                    <input
                      type="date"
                      value={billToDate}
                      onChange={(e) => setBillToDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={billPendingOnly}
                  onChange={(e) => setBillPendingOnly(e.target.checked)}
                  className="rounded border-slate-300 accent-emerald-800"
                />
                <span>{lang === 'mr' ? 'फक्त बाकी असलेली बिले दाखवा' : 'Show pending (unpaid) bills only'}</span>
              </label>

              {selectedCustomer && filteredInvoices.length > 0 ? (
                <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 overflow-x-auto max-h-[55vh] overflow-y-auto">
                  <CustomerThermalReceipt
                    customerName={selectedCustomer.name}
                    customerPhone={selectedCustomer.phone}
                    invoices={filteredInvoices}
                    farm={farmInfo}
                    lang={lang}
                    periodLabel={finalPeriodLabel}
                  />
                </div>
              ) : (
                <div className="py-8 px-4 text-center text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl">
                  {lang === 'mr'
                    ? 'या ग्राहकासाठी निवडलेल्या कालावधीत कोणतीही बिले नाहीत.'
                    : 'No confirmed bills found for this customer and filter.'}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 no-print">
                <span className="text-[11px] text-slate-500">
                  {lang === 'mr'
                    ? `एकाच 80mm पावतीवर ${filteredInvoices.length} बिले`
                    : `${filteredInvoices.length} bill(s) combined on one 80mm receipt`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCustomerBill(false)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedCustomer || filteredInvoices.length === 0}
                    onClick={() =>
                      selectedCustomer &&
                      printCustomerThermalReceipt(
                        selectedCustomer.name,
                        selectedCustomer.phone,
                        filteredInvoices,
                        farmInfo,
                        lang,
                        finalPeriodLabel
                      )
                    }
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{lang === 'mr' ? '80mm बिल प्रिंट करा' : 'Print 80mm Bill'}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  IndianRupee,
  Package,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';
import {
  ManureSaleDto,
  ManureSalesSummaryDto,
  operationsApi,
} from '../../services/operationsApi';
import { formatDateIN, formatINR, formatNumberIN, generateId, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';

const DEMO_STORAGE_KEY = 'deshiflock_demo_manure_sales';

function loadDemoSales(): ManureSaleDto[] {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ManureSaleDto[]) : [];
  } catch {
    return [];
  }
}

function saveDemoSales(sales: ManureSaleDto[]): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(sales));
  } catch {
    // Ignore storage errors
  }
}

function computeSummary(sales: ManureSaleDto[]): ManureSalesSummaryDto {
  let totalBags = 0;
  let totalAmount = 0;
  let paidAmount = 0;
  let pendingAmount = 0;
  for (const s of sales) {
    totalBags += s.totalBags;
    totalAmount += s.totalAmount;
    if (s.paymentStatus === 'paid') paidAmount += s.totalAmount;
    else pendingAmount += s.totalAmount;
  }
  return {
    totalBags,
    totalAmount: Number(totalAmount.toFixed(2)),
    paidAmount: Number(paidAmount.toFixed(2)),
    pendingAmount: Number(pendingAmount.toFixed(2)),
  };
}

export const ManureSalesView: React.FC = () => {
  const { lang, activeFarm, activeUser } = useFarm();
  const { isAuthenticated, farms, activeFarmId, activeRole } = useAuth();
  const isLive = isAuthenticated;
  const liveFarmId = activeFarmId ?? farms[0]?.id ?? '';
  const canDelete = !isLive || activeRole === 'tenant_owner' || activeRole === 'accounts_operator';

  const copy =
    lang === 'mr'
      ? {
          pageTitle: 'खत विक्री',
          totalBagsCard: 'एकूण गोणी',
          totalAmountCard: 'एकूण रक्कम',
          paid: 'जमा (Paid)',
          pending: 'बाकी (Pending)',
          paidShort: 'जमा',
          pendingShort: 'बाकी',
          all: 'सर्व',
          f1Label: '१. ग्राहकाचे नाव *',
          f1Placeholder: 'ग्राहकाचे नाव टाका',
          f2Label: '२. एकूण गोणी संख्या *',
          f2Placeholder: 'उदा. 25',
          f3Label: '३. प्रति गोणी दर (₹) *',
          f3Placeholder: 'उदा. 150',
          f4Label: '४. एकूण रक्कम (₹)',
          f5Label: '५. विक्री दिनांक *',
          f6Label: '६. पेमेंट स्थिती *',
          saveBtn: 'विक्री जतन करा',
          savingBtn: 'जतन होत आहे...',
          searchPlaceholder: 'ग्राहक शोधा...',
          loading: 'लोड होत आहे...',
          empty: 'अद्याप कोणतीही खत विक्री नोंदवलेली नाही.',
          colDate: 'विक्री दिनांक',
          colCustomer: 'ग्राहकाचे नाव',
          colBags: 'गोणी',
          colPrice: 'दर / गोणी',
          colTotal: 'एकूण रक्कम',
          colStatus: 'पेमेंट स्थिती',
          colActions: 'कृती',
          markPending: 'बाकी करा',
          markPaid: 'जमा करा',
          deleteLabel: 'हटवा',
          errName: 'कृपया वैध ग्राहकाचे नाव टाका.',
          errBags: 'एकूण गोणी संख्या ० पेक्षा जास्त पूर्ण संख्या असावी.',
          errPrice: 'कृपया वैध प्रति गोणी दर (₹) टाका.',
          errDate: 'कृपया विक्री दिनांक निवडा.',
          errFarm: 'कृपया आधी फार्म निवडा.',
          errLoad: 'खत विक्री माहिती लोड करता आली नाही.',
          errSave: 'खत विक्री जतन करता आली नाही.',
          errUpdate: 'पेमेंट स्थिती बदलता आली नाही.',
          errDelete: 'नोंद हटवता आली नाही.',
          savedMsg: (name: string, amt: string) => `${name} ची खत विक्री जतन झाली (${amt}).`,
          statusMsg: (name: string, status: 'paid' | 'pending') =>
            `${name} ची स्थिती "${status === 'paid' ? 'जमा' : 'बाकी'}" केली.`,
          deletedMsg: (name: string) => `${name} ची नोंद हटवली.`,
        }
      : {
          pageTitle: 'Manure Sales',
          totalBagsCard: 'Total Bags',
          totalAmountCard: 'Total Amount',
          paid: 'Paid',
          pending: 'Pending',
          paidShort: 'Paid',
          pendingShort: 'Pending',
          all: 'All',
          f1Label: '1. Customer Name *',
          f1Placeholder: 'Enter customer name',
          f2Label: '2. Total Number of Bags *',
          f2Placeholder: 'e.g. 25',
          f3Label: '3. Price Per Bag (₹) *',
          f3Placeholder: 'e.g. 150',
          f4Label: '4. Total Amount (₹)',
          f5Label: '5. Sale Date *',
          f6Label: '6. Payment Status *',
          saveBtn: 'Save Sale',
          savingBtn: 'Saving...',
          searchPlaceholder: 'Search customer...',
          loading: 'Loading...',
          empty: 'No manure sales recorded yet.',
          colDate: 'Sale Date',
          colCustomer: 'Customer Name',
          colBags: 'Bags',
          colPrice: 'Price / Bag',
          colTotal: 'Total Amount',
          colStatus: 'Payment Status',
          colActions: 'Actions',
          markPending: 'Mark Pending',
          markPaid: 'Mark Paid',
          deleteLabel: 'Delete',
          errName: 'Please enter a valid customer name.',
          errBags: 'Total Number of Bags must be a whole number greater than 0.',
          errPrice: 'Please enter a valid Price Per Bag (₹).',
          errDate: 'Please select a valid Sale Date.',
          errFarm: 'Please select a farm first.',
          errLoad: 'Failed to load manure sales.',
          errSave: 'Failed to save manure sale.',
          errUpdate: 'Failed to update payment status.',
          errDelete: 'Failed to delete entry.',
          savedMsg: (name: string, amt: string) => `Saved manure sale for ${name} (${amt}).`,
          statusMsg: (name: string, status: 'paid' | 'pending') =>
            `${name} marked as ${status.toUpperCase()}.`,
          deletedMsg: (name: string) => `Deleted entry for ${name}.`,
        };

  // Form state (6 requested options)
  const [customerName, setCustomerName] = useState('');
  const [totalBags, setTotalBags] = useState('');
  const [pricePerBag, setPricePerBag] = useState('');
  const [saleDate, setSaleDate] = useState(todayISO());
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending'>('paid');

  // Auto-calculated Total Amount (₹)
  const totalAmount = useMemo(() => {
    const bags = Number(totalBags);
    const price = Number(pricePerBag);
    if (!Number.isFinite(bags) || !Number.isFinite(price) || bags <= 0 || price < 0) return 0;
    return Number((bags * price).toFixed(2));
  }, [totalBags, pricePerBag]);

  // Records & UI state
  const [liveSales, setLiveSales] = useState<ManureSaleDto[]>([]);
  const [liveSummary, setLiveSummary] = useState<ManureSalesSummaryDto>({
    totalBags: 0,
    totalAmount: 0,
    paidAmount: 0,
    pendingAmount: 0,
  });
  const [demoSales, setDemoSales] = useState<ManureSaleDto[]>(() => loadDemoSales());
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [search, setSearch] = useState('');

  const loadSales = useCallback(async () => {
    if (!isLive || !liveFarmId) return;
    setLoading(true);
    try {
      const res = await operationsApi.listManureSales(liveFarmId);
      setLiveSales(res.sales);
      setLiveSummary(res.summary);
    } catch (e) {
      setFeedback({
        ok: false,
        message: e instanceof ApiError ? e.message : copy.errLoad,
      });
    } finally {
      setLoading(false);
    }
  }, [isLive, liveFarmId, copy.errLoad]);

  useEffect(() => {
    if (isLive) void loadSales();
  }, [isLive, loadSales]);

  const sales = useMemo(
    () => (isLive ? liveSales : demoSales.filter((s) => s.farmId === activeFarm.id)),
    [isLive, liveSales, demoSales, activeFarm.id]
  );

  const summary = useMemo(
    () => (isLive ? liveSummary : computeSummary(sales)),
    [isLive, liveSummary, sales]
  );

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'all' && s.paymentStatus !== statusFilter) return false;
      if (q && !s.customerName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [sales, statusFilter, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customerName.trim();
    const bags = Number(totalBags);
    const price = Number(pricePerBag);

    if (cleanName.length < 2) {
      setFeedback({ ok: false, message: copy.errName });
      return;
    }
    if (!Number.isInteger(bags) || bags <= 0) {
      setFeedback({ ok: false, message: copy.errBags });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setFeedback({ ok: false, message: copy.errPrice });
      return;
    }
    if (!saleDate) {
      setFeedback({ ok: false, message: copy.errDate });
      return;
    }

    if (!isLive) {
      const entry: ManureSaleDto = {
        id: generateId('mnr'),
        farmId: activeFarm.id,
        customerName: cleanName,
        totalBags: bags,
        pricePerBag: Number(price.toFixed(2)),
        totalAmount: Number((bags * price).toFixed(2)),
        saleDate,
        paymentStatus,
        actorName: activeUser.name,
        createdAt: new Date().toISOString(),
      };
      const updated = [entry, ...demoSales];
      setDemoSales(updated);
      saveDemoSales(updated);
      setFeedback({ ok: true, message: copy.savedMsg(cleanName, formatINR(entry.totalAmount)) });
      setCustomerName('');
      setTotalBags('');
      setPricePerBag('');
      setSaleDate(todayISO());
      setPaymentStatus('paid');
      return;
    }

    if (!liveFarmId) {
      setFeedback({ ok: false, message: copy.errFarm });
      return;
    }

    setSubmitting(true);
    try {
      const res = await operationsApi.createManureSale({
        farmId: liveFarmId,
        customerName: cleanName,
        totalBags: bags,
        pricePerBag: Number(price.toFixed(2)),
        saleDate,
        paymentStatus,
      });
      setFeedback({
        ok: true,
        message: copy.savedMsg(res.sale.customerName, formatINR(res.sale.totalAmount)),
      });
      setCustomerName('');
      setTotalBags('');
      setPricePerBag('');
      setSaleDate(todayISO());
      setPaymentStatus('paid');
      await loadSales();
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof ApiError ? err.message : copy.errSave,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePayment = async (sale: ManureSaleDto) => {
    const nextStatus: 'paid' | 'pending' = sale.paymentStatus === 'paid' ? 'pending' : 'paid';
    if (!isLive) {
      const updated = demoSales.map((s) =>
        s.id === sale.id ? { ...s, paymentStatus: nextStatus } : s
      );
      setDemoSales(updated);
      saveDemoSales(updated);
      setFeedback({ ok: true, message: copy.statusMsg(sale.customerName, nextStatus) });
      return;
    }
    try {
      await operationsApi.updateManureSalePayment(sale.id, nextStatus);
      setFeedback({ ok: true, message: copy.statusMsg(sale.customerName, nextStatus) });
      await loadSales();
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof ApiError ? err.message : copy.errUpdate,
      });
    }
  };

  const handleDelete = async (sale: ManureSaleDto) => {
    if (!isLive) {
      const updated = demoSales.filter((s) => s.id !== sale.id);
      setDemoSales(updated);
      saveDemoSales(updated);
      setFeedback({ ok: true, message: copy.deletedMsg(sale.customerName) });
      return;
    }
    try {
      await operationsApi.deleteManureSale(sale.id);
      setFeedback({ ok: true, message: copy.deletedMsg(sale.customerName) });
      await loadSales();
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof ApiError ? err.message : copy.errDelete,
      });
    }
  };

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Page Title — strictly "Manure Sales" only */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">{copy.pageTitle}</h2>
        {isLive && (
          <button
            type="button"
            onClick={() => void loadSales()}
            disabled={loading}
            aria-label="Refresh"
            className="p-2 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[38px] min-w-[38px] flex items-center justify-center"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Package className="w-3.5 h-3.5 text-emerald-700" />
            <span>{copy.totalBagsCard}</span>
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {formatNumberIN(summary.totalBags)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <IndianRupee className="w-3.5 h-3.5 text-slate-700" />
            <span>{copy.totalAmountCard}</span>
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {formatINR(summary.totalAmount)}
          </div>
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
            <span>{copy.paidShort}</span>
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-900 mt-1 tabular-nums">
            {formatINR(summary.paidAmount)}
          </div>
        </div>

        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
            <Clock className="w-3.5 h-3.5 text-amber-700" />
            <span>{copy.pendingShort}</span>
          </div>
          <div className="text-2xl font-bold font-mono text-amber-900 mt-1 tabular-nums">
            {formatINR(summary.pendingAmount)}
          </div>
        </div>
      </div>

      {/* Entry Form — Exactly 6 Options */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. Customer Name */}
          <div>
            <label
              htmlFor="manure-customer-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {copy.f1Label}
            </label>
            <input
              id="manure-customer-name"
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={copy.f1Placeholder}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 min-h-[44px]"
            />
          </div>

          {/* 2. Total Number of Bags */}
          <div>
            <label
              htmlFor="manure-total-bags"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {copy.f2Label}
            </label>
            <input
              id="manure-total-bags"
              type="number"
              min={1}
              step={1}
              required
              value={totalBags}
              onChange={(e) => setTotalBags(e.target.value)}
              placeholder={copy.f2Placeholder}
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 min-h-[44px]"
            />
          </div>

          {/* 3. Price Per Bag (₹) */}
          <div>
            <label
              htmlFor="manure-price-per-bag"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {copy.f3Label}
            </label>
            <input
              id="manure-price-per-bag"
              type="number"
              min={0}
              step="0.01"
              required
              value={pricePerBag}
              onChange={(e) => setPricePerBag(e.target.value)}
              placeholder={copy.f3Placeholder}
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 min-h-[44px]"
            />
          </div>

          {/* 4. Total Amount (₹) – Auto-Calculated */}
          <div>
            <label
              htmlFor="manure-total-amount"
              className="block text-xs font-semibold text-emerald-900 mb-1.5"
            >
              {copy.f4Label}
            </label>
            <input
              id="manure-total-amount"
              type="text"
              readOnly
              value={formatINR(totalAmount)}
              className="w-full px-3.5 py-2.5 text-base font-bold font-mono text-emerald-950 bg-emerald-50 border border-emerald-300 rounded-xl cursor-default min-h-[44px] tabular-nums"
            />
          </div>

          {/* 5. Sale Date */}
          <div>
            <label
              htmlFor="manure-sale-date"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {copy.f5Label}
            </label>
            <input
              id="manure-sale-date"
              type="date"
              required
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 min-h-[44px]"
            />
          </div>

          {/* 6. Payment Status (Paid / Pending) */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              {copy.f6Label}
            </span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label={copy.colStatus}>
              <button
                type="button"
                onClick={() => setPaymentStatus('paid')}
                className={`py-2.5 px-3 text-sm font-semibold rounded-xl border transition-colors min-h-[44px] ${
                  paymentStatus === 'paid'
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                }`}
              >
                {copy.paid}
              </button>
              <button
                type="button"
                onClick={() => setPaymentStatus('pending')}
                className={`py-2.5 px-3 text-sm font-semibold rounded-xl border transition-colors min-h-[44px] ${
                  paymentStatus === 'pending'
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                }`}
              >
                {copy.pending}
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-6 py-3 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-xl shadow-xs transition-colors min-h-[46px]"
          >
            {submitting ? copy.savingBtn : copy.saveBtn}
          </button>
        </div>
      </form>

      {/* Sales Records */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg self-start">
            {(['all', 'paid', 'pending'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? copy.all : st === 'paid' ? copy.paidShort : copy.pendingShort}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={copy.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        {loading && filteredSales.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">{copy.loading}</div>
        ) : filteredSales.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">{copy.empty}</div>
        ) : (
          <>
            {/* Desktop / Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">{copy.colDate}</th>
                    <th className="py-3 px-4">{copy.colCustomer}</th>
                    <th className="py-3 px-4 text-right">{copy.colBags}</th>
                    <th className="py-3 px-4 text-right">{copy.colPrice}</th>
                    <th className="py-3 px-4 text-right">{copy.colTotal}</th>
                    <th className="py-3 px-4">{copy.colStatus}</th>
                    <th className="py-3 px-4 text-right">{copy.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSales.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {formatDateIN(s.saleDate, lang)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{s.customerName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                        {formatNumberIN(s.totalBags)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(s.pricePerBag)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatINR(s.totalAmount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            s.paymentStatus === 'paid'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {s.paymentStatus === 'paid' ? copy.paidShort : copy.pendingShort}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleTogglePayment(s)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                              s.paymentStatus === 'paid'
                                ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                : 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            {s.paymentStatus === 'paid' ? copy.markPending : copy.markPaid}
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(s)}
                              aria-label={copy.deleteLabel}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredSales.map((s) => (
                <div key={s.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">{s.customerName}</div>
                      <div className="text-xs font-mono text-slate-500 mt-0.5">
                        {formatDateIN(s.saleDate, lang)}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                        s.paymentStatus === 'paid'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {s.paymentStatus === 'paid' ? copy.paidShort : copy.pendingShort}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-xl p-2.5">
                    <div>
                      <div className="text-slate-500">{copy.colBags}</div>
                      <div className="font-mono font-semibold text-slate-900">
                        {formatNumberIN(s.totalBags)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{copy.colPrice}</div>
                      <div className="font-mono font-semibold text-slate-900">
                        {formatINR(s.pricePerBag)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-slate-500">{copy.colTotal}</div>
                      <div className="font-mono font-bold text-emerald-900">
                        {formatINR(s.totalAmount)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => void handleTogglePayment(s)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                        s.paymentStatus === 'paid'
                          ? 'text-amber-800 bg-amber-50 border-amber-200'
                          : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      {s.paymentStatus === 'paid' ? copy.markPending : copy.markPaid}
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(s)}
                        aria-label={copy.deleteLabel}
                        className="p-1.5 text-red-600 bg-red-50 border border-red-200 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

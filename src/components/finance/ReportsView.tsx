import React, { useCallback, useEffect, useState } from 'react';
import { Download, Printer, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';
import { ReportSummaryDto, operationsApi } from '../../services/operationsApi';
import { exportToCSV, formatINR, formatNumberIN, todayISO } from '../../utils/formatters';

export const ReportsView: React.FC = () => {
  const { state, t, activeFarm, getItemBalance } = useFarm();
  const { isAuthenticated, farms, activeFarmId } = useAuth();
  const isLive = isAuthenticated;
  const liveFarmId = activeFarmId ?? farms[0]?.id ?? '';

  const today = todayISO();
  const [periodMode, setPeriodMode] = useState<'daily' | 'monthly' | 'yearly'>('monthly');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(today);
  const [liveReport, setLiveReport] = useState<ReportSummaryDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (mode: 'daily' | 'monthly' | 'yearly') => {
    setPeriodMode(mode);
    const now = new Date();
    const end = todayISO();
    if (mode === 'daily') {
      setFromDate(end);
      setToDate(end);
    } else if (mode === 'monthly') {
      const start = new Date(now);
      start.setDate(start.getDate() - 30);
      setFromDate(start.toISOString().slice(0, 10));
      setToDate(end);
    } else {
      const start = new Date(now.getFullYear(), 0, 1);
      setFromDate(start.toISOString().slice(0, 10));
      setToDate(end);
    }
  };

  const loadReport = useCallback(async () => {
    if (!isLive || !liveFarmId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await operationsApi.getReportSummary(liveFarmId, fromDate, toDate);
      setLiveReport(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load report.');
    } finally {
      setLoading(false);
    }
  }, [isLive, liveFarmId, fromDate, toDate]);

  useEffect(() => {
    if (isLive) void loadReport();
  }, [isLive, loadReport]);

  const demoSummary = (() => {
    const farmId = activeFarm.id;
    const inRange = (dt: string) => dt >= fromDate && dt <= toDate;
    const sales = state.sales.filter((s) => s.farmId === farmId && s.invoiceStatus === 'confirmed' && inRange(s.date));
    const eggSalesAmount = sales.filter((s) => s.saleType === 'eggs').reduce((a, b) => a + b.totalAmount, 0);
    const birdSalesAmount = sales.filter((s) => s.saleType === 'birds').reduce((a, b) => a + b.totalAmount, 0);
    const fin = state.financialEntries.filter((f) => f.farmId === farmId && inRange(f.date));
    const expense = fin.filter((f) => f.kind === 'expense' && !f.isReversed).reduce((a, b) => a + b.amount, 0);
    const otherIncome = fin.filter((f) => f.kind === 'income' && !f.isReversed).reduce((a, b) => a + b.amount, 0);
    const income = eggSalesAmount + birdSalesAmount + otherIncome;
    const collected = state.eggCollections.filter((e) => e.farmId === farmId && inRange(e.date)).reduce((a, b) => a + b.quantity, 0);
    const sold = sales.filter((s) => s.saleType === 'eggs').reduce((a, b) => a + b.quantity, 0);
    const adjusted = state.eggAdjustments.filter((a) => a.farmId === farmId && inRange(a.date)).reduce((s, x) => s + x.quantity, 0);
    const totalValue = state.inventoryItems
      .filter((i) => i.farmId === farmId)
      .reduce((s, i) => s + Math.max(0, getItemBalance(i.id)) * i.unitCost, 0);
    return {
      finance: { income, expense, operatingResult: income - expense },
      sales: { invoiceCount: sales.length, eggSalesAmount, birdSalesAmount },
      eggs: { opening: 0, collected, sold, adjusted, closing: Math.max(0, collected - sold - adjusted) },
      inventory: { totalValue },
    };
  })();

  const report = isLive && liveReport ? liveReport : demoSummary;

  const handleExport = () => {
    exportToCSV(
      `deshiflock-report-${fromDate}-to-${toDate}.csv`,
      ['Metric', 'Value'],
      [
        ['Period From', fromDate],
        ['Period To', toDate],
        ['Total Income (INR)', report.finance.income],
        ['Total Expense (INR)', report.finance.expense],
        ['Operating Result (INR)', report.finance.operatingResult],
        ['Eggs Collected', report.eggs.collected],
        ['Eggs Sold', report.eggs.sold],
        ['Eggs Adjusted', report.eggs.adjusted],
        ['Inventory Value (INR)', report.inventory.totalValue],
      ]
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{t.nav.reports}</h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                isLive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {isLive ? 'Live API' : 'Demo Mode'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Reconciled operational & financial summary ({fromDate} to {toDate})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="flex p-1 bg-slate-100 border border-slate-200 rounded-lg">
            {(['daily', 'monthly', 'yearly'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => applyPreset(m)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                  periodMode === m ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg" />
          {isLive && (
            <button type="button" onClick={() => void loadReport()} className="p-2 bg-white border border-slate-200 rounded-lg" aria-label="Refresh report">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button type="button" onClick={handleExport} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50">
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg">
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>
      </div>

      {isLive && error && (
        <div role="alert" className="px-4 py-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Income</div>
          <div className="text-xl font-bold font-mono text-emerald-700 mt-1">{formatINR(report.finance.income)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Expense</div>
          <div className="text-xl font-bold font-mono text-red-700 mt-1">{formatINR(report.finance.expense)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Operating Result</div>
          <div className="text-xl font-bold font-mono text-slate-900 mt-1">{formatINR(report.finance.operatingResult)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Inventory Valuation</div>
          <div className="text-xl font-bold font-mono text-slate-900 mt-1">{formatINR(report.inventory.totalValue)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Egg Reconciliation</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
            {[
              { label: 'Opening', val: report.eggs.opening },
              { label: 'Collected', val: report.eggs.collected },
              { label: 'Sold', val: report.eggs.sold },
              { label: 'Adjusted', val: report.eggs.adjusted },
              { label: 'Closing', val: report.eggs.closing },
            ].map((item) => (
              <div key={item.label} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-center">
                <div className="text-slate-500 font-sans text-[11px]">{item.label}</div>
                <div className="font-bold text-slate-900 mt-0.5">{formatNumberIN(item.val)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Sales Breakdown</h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Confirmed Invoices</span>
              <span className="font-mono font-semibold">{formatNumberIN(report.sales.invoiceCount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Egg Sales</span>
              <span className="font-mono font-semibold text-emerald-700">{formatINR(report.sales.eggSalesAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Bird Sales</span>
              <span className="font-mono font-semibold text-emerald-700">{formatINR(report.sales.birdSalesAmount)}</span>
            </div>
          </div>
        </div>
      </div>

      {isLive && liveReport && liveReport.finance.byCategory.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
            Financial Category Breakdown
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {liveReport.finance.byCategory.map((c) => (
                <tr key={`${c.kind}-${c.category}`}>
                  <td className="py-2.5 px-4 font-medium text-slate-800">{c.category}</td>
                  <td className="py-2.5 px-4 capitalize text-slate-500">{c.kind}</td>
                  <td className={`py-2.5 px-4 text-right font-mono font-semibold ${c.kind === 'income' ? 'text-emerald-700' : 'text-red-700'}`}>
                    {formatINR(c.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

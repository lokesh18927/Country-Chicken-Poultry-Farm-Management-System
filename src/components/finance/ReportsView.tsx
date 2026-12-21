import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useFarm } from '../../context/FarmContext';
import { InventoryCategory } from '../../types/poultry';
import { exportToCSV, formatDateIN, formatINR, formatNumberIN, todayISO } from '../../utils/formatters';

export const ReportsView: React.FC = () => {
  const { state, lang, t, activeFarm, getItemBalance } = useFarm();

  const [periodMode, setPeriodMode] = useState<'daily' | 'monthly' | 'yearly'>('monthly');
  const today = todayISO();
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(today);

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

  const farmId = activeFarm.id;
  const inRange = (dt: string) => dt >= fromDate && dt <= toDate;

  const report = useMemo(() => {
    const salesInRange = state.sales.filter(
      (s) => s.farmId === farmId && s.invoiceStatus === 'confirmed' && inRange(s.date)
    );
    const eggSalesRev = salesInRange
      .filter((s) => s.saleType === 'eggs')
      .reduce((sum, s) => sum + s.totalAmount, 0);
    const birdSalesRev = salesInRange
      .filter((s) => s.saleType === 'birds')
      .reduce((sum, s) => sum + s.totalAmount, 0);

    const finInRange = state.financialEntries.filter(
      (f) => f.farmId === farmId && inRange(f.date)
    );
    const otherIncome = finInRange.reduce((sum, f) => {
      if (f.kind === 'income') return sum + f.amount;
      if (f.kind === 'reversal') {
        const orig = state.financialEntries.find((o) => o.id === f.reversedEntryId);
        return orig?.kind === 'income' ? sum + f.amount : sum;
      }
      return sum;
    }, 0);
    const expenses = finInRange.reduce((sum, f) => {
      if (f.kind === 'expense') return sum + f.amount;
      if (f.kind === 'reversal') {
        const orig = state.financialEntries.find((o) => o.id === f.reversedEntryId);
        return orig?.kind === 'expense' ? sum + f.amount : sum;
      }
      return sum;
    }, 0);

    const totalIncome = eggSalesRev + birdSalesRev + otherIncome;
    const operatingResult = totalIncome - expenses;

    // Egg reconciliation for period
    const openingEggs =
      state.eggCollections
        .filter((e) => e.farmId === farmId && e.date < fromDate)
        .reduce((s, e) => s + e.quantity, 0) -
      state.sales
        .filter(
          (s) =>
            s.farmId === farmId &&
            s.saleType === 'eggs' &&
            s.invoiceStatus === 'confirmed' &&
            s.date < fromDate
        )
        .reduce((s, x) => s + x.quantity, 0) -
      state.eggAdjustments
        .filter((a) => a.farmId === farmId && a.date < fromDate)
        .reduce((s, a) => s + a.quantity, 0);

    const collectedEggs = state.eggCollections
      .filter((e) => e.farmId === farmId && inRange(e.date))
      .reduce((s, e) => s + e.quantity, 0);
    const soldEggs = salesInRange
      .filter((s) => s.saleType === 'eggs')
      .reduce((s, x) => s + x.quantity, 0);
    const adjustedEggs = state.eggAdjustments
      .filter((a) => a.farmId === farmId && inRange(a.date))
      .reduce((s, a) => s + a.quantity, 0);
    const closingEggs = openingEggs + collectedEggs - soldEggs - adjustedEggs;

    // Flock movements in period
    const birdTx = state.birdTransactions.filter((b) => b.farmId === farmId && inRange(b.date));
    const birdsPlaced = birdTx
      .filter((b) => b.type === 'placement' || b.type === 'purchase')
      .reduce((s, x) => s + x.quantity, 0);
    const birdsMortality = birdTx
      .filter((b) => b.type === 'mortality')
      .reduce((s, x) => s + x.quantity, 0);
    const birdsSold = birdTx
      .filter((b) => b.type === 'sale')
      .reduce((s, x) => s + x.quantity, 0);

    return {
      eggSalesRev,
      birdSalesRev,
      otherIncome,
      totalIncome,
      expenses,
      operatingResult,
      openingEggs,
      collectedEggs,
      soldEggs,
      adjustedEggs,
      closingEggs,
      birdsPlaced,
      birdsMortality,
      birdsSold,
      txCount: salesInRange.length + finInRange.length + birdTx.length,
    };
  }, [state, farmId, fromDate, toDate]);

  const categories: InventoryCategory[] = ['feed', 'hydroponic', 'vegetables', 'medicine'];
  const invValuation = categories.map((cat) => {
    const items = state.inventoryItems.filter((i) => i.farmId === farmId && i.category === cat);
    const value = items.reduce((s, i) => s + Math.max(0, getItemBalance(i.id)) * i.unitCost, 0);
    return { cat, count: items.length, value };
  });

  const handleExportCSV = () => {
    exportToCSV(
      `DeshiFlock_Report_${activeFarm.district}_${fromDate}_to_${toDate}.csv`,
      ['Section', 'Metric', 'Value', 'Unit / Notes'],
      [
        ['Scope', 'Farm', activeFarm.name, activeFarm.timezone],
        ['Scope', 'Period', `${fromDate} to ${toDate}`, periodMode],
        ['Financial', 'Egg Sales Revenue', report.eggSalesRev, 'INR'],
        ['Financial', 'Live Bird Sales Revenue', report.birdSalesRev, 'INR'],
        ['Financial', 'Other Farm Income', report.otherIncome, 'INR'],
        ['Financial', 'Total Operating Income', report.totalIncome, 'INR'],
        ['Financial', 'Total Operating Expenses', report.expenses, 'INR'],
        ['Financial', 'Net Operating Result', report.operatingResult, 'INR'],
        ['Eggs', 'Opening Balance', report.openingEggs, 'eggs'],
        ['Eggs', 'Collected in Period', report.collectedEggs, 'eggs'],
        ['Eggs', 'Sold in Period', report.soldEggs, 'eggs'],
        ['Eggs', 'Breakage / Adjustments', report.adjustedEggs, 'eggs'],
        ['Eggs', 'Closing Balance', report.closingEggs, 'eggs'],
        ['Flock', 'Birds Placed / Added', report.birdsPlaced, 'birds'],
        ['Flock', 'Mortality', report.birdsMortality, 'birds'],
        ['Flock', 'Birds Sold', report.birdsSold, 'birds'],
        ...invValuation.map((v) => ['Inventory', v.cat, v.value, 'INR valuation']),
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.reports.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeFarm.name} · {activeFarm.timezone}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg">
            {(
              [
                { id: 'daily', label: t.reports.periodDaily },
                { id: 'monthly', label: t.reports.periodMonthly },
                { id: 'yearly', label: t.reports.periodYearly },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  periodMode === p.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <input
            type="date"
            aria-label={t.reports.fromDate}
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
          />
          <span className="text-xs text-slate-400">→</span>
          <input
            type="date"
            aria-label={t.reports.toDate}
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
          />

          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.common.exportCsv}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[38px]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t.common.print}</span>
          </button>
        </div>
      </div>

      {/* Report Scope Metadata */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>
          <strong className="text-slate-900">{activeFarm.name}</strong> ·{' '}
          {formatDateIN(fromDate, lang)} – {formatDateIN(toDate, lang)}
        </span>
        <span className="font-mono text-slate-500">
          Timezone: {activeFarm.timezone} · Currency: {activeFarm.currency}
        </span>
      </div>

      {report.txCount === 0 && report.collectedEggs === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
          No operational or financial activity recorded in this selected date range. Zero totals are
          displayed below.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Financial Summary */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            {t.reports.financialSummary}
          </h3>
          <div className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">Egg Sales Revenue</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatINR(report.eggSalesRev)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">Live Bird Sales Revenue</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatINR(report.birdSalesRev)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">Other Farm Income</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatINR(report.otherIncome)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between font-semibold">
              <span className="text-slate-900">Total Income</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatINR(report.totalIncome)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">Total Operating Expenses</span>
              <span className="font-mono tabular-nums text-red-700">
                −{formatINR(report.expenses)}
              </span>
            </div>
            <div className="pt-3 flex justify-between text-base font-bold">
              <span className="text-slate-900">{t.finance.netResult}</span>
              <span
                className={`font-mono tabular-nums ${
                  report.operatingResult >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {formatINR(report.operatingResult)}
              </span>
            </div>
          </div>
        </div>

        {/* Egg Reconciliation Summary */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">{t.reports.eggSummary}</h3>
          <div className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">{t.dashboard.opening}</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatNumberIN(report.openingEggs)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">{t.dashboard.collected}</span>
              <span className="font-mono tabular-nums text-emerald-700">
                +{formatNumberIN(report.collectedEggs)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">{t.dashboard.sold}</span>
              <span className="font-mono tabular-nums text-slate-900">
                −{formatNumberIN(report.soldEggs)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">{t.dashboard.adjusted}</span>
              <span className="font-mono tabular-nums text-amber-700">
                −{formatNumberIN(report.adjustedEggs)}
              </span>
            </div>
            <div className="pt-3 flex justify-between text-base font-bold">
              <span className="text-slate-900">{t.dashboard.closingBalance}</span>
              <span className="font-mono tabular-nums text-emerald-700">
                {formatNumberIN(report.closingEggs)}
              </span>
            </div>
          </div>
        </div>

        {/* Flock Movement Summary */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">{t.reports.flockSummary}</h3>
          <div className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">Birds Placed / Added</span>
              <span className="font-mono tabular-nums text-emerald-700">
                +{formatNumberIN(report.birdsPlaced)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">Mortality Recorded</span>
              <span className="font-mono tabular-nums text-red-700">
                −{formatNumberIN(report.birdsMortality)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600">Live Birds Sold</span>
              <span className="font-mono tabular-nums text-slate-900">
                −{formatNumberIN(report.birdsSold)}
              </span>
            </div>
          </div>
        </div>

        {/* Category Inventory Valuation */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            {t.reports.inventorySummary}
          </h3>
          <div className="divide-y divide-slate-100 text-sm">
            {invValuation.map((row) => (
              <div key={row.cat} className="py-2.5 flex justify-between">
                <span className="capitalize text-slate-700">
                  {row.cat} ({row.count} items)
                </span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatINR(row.value)}
                </span>
              </div>
            ))}
            <div className="pt-3 flex justify-between text-base font-bold">
              <span className="text-slate-900">Combined Valuation</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatINR(invValuation.reduce((s, r) => s + r.value, 0))}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

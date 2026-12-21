import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Egg,
  Feather,
  Package,
  ShoppingBag,
} from 'lucide-react';
import { useFarm } from '../../context/FarmContext';
import { InventoryCategory } from '../../types/poultry';
import { formatDateIN, formatINR, formatNumberIN, todayISO } from '../../utils/formatters';

export const DashboardView: React.FC = () => {
  const {
    state,
    lang,
    t,
    activeFarm,
    setActiveScreen,
    getBatchCurrentCount,
    getItemBalance,
    getEggStockByGrade,
  } = useFarm();

  const farmId = activeFarm.id;
  const today = todayISO();

  const farmBatches = state.batches.filter((b) => b.farmId === farmId);
  const activeBatches = farmBatches.filter((b) => b.status === 'active');
  const liveBirds = activeBatches.reduce((sum, b) => sum + getBatchCurrentCount(b.id), 0);

  const eggStockByGrade = getEggStockByGrade(farmId);
  const eggTotals = Object.values(eggStockByGrade).reduce(
    (acc, g) => ({
      collected: acc.collected + g.collected,
      sold: acc.sold + g.sold,
      adjusted: acc.adjusted + g.adjusted,
      available: acc.available + g.available,
    }),
    { collected: 0, sold: 0, adjusted: 0, available: 0 }
  );

  const todayEggs = state.eggCollections
    .filter((e) => e.farmId === farmId && e.date === today)
    .reduce((sum, e) => sum + e.quantity, 0);

  const confirmedSales = state.sales.filter(
    (s) => s.farmId === farmId && s.invoiceStatus === 'confirmed'
  );
  const totalSalesRevenue = confirmedSales.reduce((sum, s) => sum + s.totalAmount, 0);

  const otherIncome = state.financialEntries
    .filter((f) => f.farmId === farmId && f.kind === 'income' && !f.isReversed)
    .reduce((sum, f) => sum + f.amount, 0);

  const totalExpenses = state.financialEntries
    .filter((f) => f.farmId === farmId && (f.kind === 'expense' || f.kind === 'reversal'))
    .reduce((sum, f) => {
      if (f.kind === 'expense') return sum + f.amount;
      if (f.kind === 'reversal') {
        const orig = state.financialEntries.find((o) => o.id === f.reversedEntryId);
        return orig?.kind === 'expense' ? sum + f.amount : sum;
      }
      return sum;
    }, 0);

  const operatingResult = totalSalesRevenue + otherIncome - totalExpenses;

  // Inventory valuation by category (FR-INV-01 & FR-REPORT-03: single source, no double counting)
  const categories: InventoryCategory[] = ['feed', 'hydroponic', 'vegetables', 'medicine'];
  const categoryLabels: Record<InventoryCategory, string> = {
    feed: t.dashboard.feedStock,
    hydroponic: t.dashboard.hydroponicFodder,
    vegetables: t.dashboard.vegetables,
    medicine: t.dashboard.medicine,
  };

  const categoryValuation = categories.map((cat) => {
    const items = state.inventoryItems.filter((i) => i.farmId === farmId && i.category === cat);
    const value = items.reduce((sum, item) => {
      const bal = Math.max(0, getItemBalance(item.id));
      return sum + bal * item.unitCost;
    }, 0);
    const totalUnits = items.reduce((sum, item) => sum + Math.max(0, getItemBalance(item.id)), 0);
    return { category: cat, label: categoryLabels[cat], count: items.length, totalUnits, value };
  });

  const combinedInventoryValue = categoryValuation.reduce((sum, c) => sum + c.value, 0);

  const activeNotifications = state.notifications.filter(
    (n) => n.farmId === farmId && !n.dismissed
  );
  const pendingReminders = state.reminders.filter(
    (r) => r.farmId === farmId && r.status === 'pending'
  );

  const recentAudits = state.auditEvents
    .filter((a) => a.farmId === farmId || !a.farmId)
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Header & Quick Entry Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight text-balance">
            {t.dashboard.title}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {activeFarm.name} · {activeFarm.location} · {activeFarm.timezone}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveScreen('eggs')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Egg className="w-3.5 h-3.5" />
            <span>{t.dashboard.recordEggs}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveScreen('batches')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Feather className="w-3.5 h-3.5 text-slate-500" />
            <span>{t.dashboard.recordMortality}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveScreen('inventory')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Package className="w-3.5 h-3.5 text-slate-500" />
            <span>{t.dashboard.issueFeed}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveScreen('sales')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-slate-500" />
            <span>{t.dashboard.newSale}</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Strip (4 columns) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.dashboard.liveBirds}</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatNumberIN(liveBirds)}
            </span>
            <span className="text-xs text-slate-500">
              {activeBatches.length} {t.dashboard.activeBatches}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveScreen('batches')}
            className="mt-3 text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
          >
            <span>{t.nav.batches}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.dashboard.availableEggs}</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatNumberIN(eggTotals.available)}
            </span>
            <span className="text-xs text-emerald-700 font-medium font-mono tabular-nums">
              +{formatNumberIN(todayEggs)} {t.dashboard.todayCollected}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveScreen('eggs')}
            className="mt-3 text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
          >
            <span>{t.nav.eggs}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.dashboard.monthSales}</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatINR(totalSalesRevenue)}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {confirmedSales.length} invoices
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveScreen('sales')}
            className="mt-3 text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
          >
            <span>{t.nav.sales}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.dashboard.operatingResult}</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                operatingResult >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {formatINR(operatingResult)}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Exp {formatINR(totalExpenses)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveScreen('reports')}
            className="mt-3 text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
          >
            <span>{t.nav.reports}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Middle Section: Egg Reconciliation + 4-Category Inventory Valuation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Egg Reconciliation (FR-EGG-03) */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              {t.dashboard.eggReconciliation}
            </h3>
            <button
              type="button"
              onClick={() => setActiveScreen('eggs')}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              {t.nav.eggs}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-3 py-3 border-y border-slate-100 text-center">
            <div>
              <div className="text-[11px] text-slate-500">{t.dashboard.collected}</div>
              <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {formatNumberIN(eggTotals.collected)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">{t.dashboard.sold}</div>
              <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                −{formatNumberIN(eggTotals.sold)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">{t.dashboard.adjusted}</div>
              <div className="text-base font-semibold font-mono tabular-nums text-amber-700 mt-0.5">
                −{formatNumberIN(eggTotals.adjusted)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">{t.dashboard.closingBalance}</div>
              <div className="text-base font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                {formatNumberIN(eggTotals.available)}
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-100">
                  <th className="py-2 font-medium">{t.eggs.grade}</th>
                  <th className="py-2 font-medium text-right">{t.dashboard.collected}</th>
                  <th className="py-2 font-medium text-right">{t.dashboard.sold}</th>
                  <th className="py-2 font-medium text-right">{t.dashboard.adjusted}</th>
                  <th className="py-2 font-medium text-right">{t.dashboard.closingBalance}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(Object.keys(eggStockByGrade) as Array<keyof typeof eggStockByGrade>).map(
                  (grade) => {
                    const row = eggStockByGrade[grade];
                    return (
                      <tr key={grade} className="hover:bg-slate-50/70">
                        <td className="py-2 font-medium text-slate-800">
                          {t.eggs.grades[grade]}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-slate-600">
                          {formatNumberIN(row.collected)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-slate-600">
                          {formatNumberIN(row.sold)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-slate-600">
                          {formatNumberIN(row.adjusted)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatNumberIN(row.available)}
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Combined 4-Category Inventory Ledger Valuation (FR-INV-01 & FR-REPORT-03) */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {t.dashboard.inventorySummary}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t.dashboard.inventoryValue}:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {formatINR(combinedInventoryValue)}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveScreen('inventory')}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              {t.nav.inventory}
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {categoryValuation.map((cat) => (
              <div key={cat.category} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-slate-800">{cat.label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {cat.count} tracked items · {formatNumberIN(cat.totalUnits)} units in stock
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                    {formatINR(cat.value)}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {combinedInventoryValue > 0
                      ? `${Math.round((cat.value / combinedInventoryValue) * 100)}% of stock`
                      : '0%'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Section: Exceptions & Reminders + Recent Audit Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              {t.dashboard.alertsAndReminders}
            </h3>
            <button
              type="button"
              onClick={() => setActiveScreen('notifications_audit')}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              View All
            </button>
          </div>

          {activeNotifications.length === 0 && pendingReminders.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>All stock levels and vaccination tasks are on track.</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeNotifications.slice(0, 4).map((n) => (
                <div key={n.id} className="py-3 flex items-start gap-3">
                  <AlertTriangle
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      n.severity === 'critical' ? 'text-red-600' : 'text-amber-600'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900">{n.title}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{n.message}</div>
                  </div>
                </div>
              ))}
              {pendingReminders.slice(0, 3).map((r) => {
                const isOverdue = r.dueDate < today;
                return (
                  <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">{r.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Due {formatDateIN(r.dueDate, lang)}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        isOverdue ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {isOverdue ? t.health.overdue : t.health.upcoming}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">{t.dashboard.recentActivity}</h3>
            <button
              type="button"
              onClick={() => setActiveScreen('notifications_audit')}
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              {t.nav.notifications_audit}
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentAudits.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">{t.common.noData}</p>
            ) : (
              recentAudits.map((a) => (
                <div key={a.id} className="py-2.5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900">{a.summary}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {a.actorName} · {a.entity}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                    {formatDateIN(a.timestamp, lang)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

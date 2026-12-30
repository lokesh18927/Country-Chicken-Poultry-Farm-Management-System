import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Egg,
  Feather,
  IndianRupee,
  Package,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Skull,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFarm } from '../../context/FarmContext';
import {
  DashboardDto,
  ExpenseCategorySummaryDto,
  FinancialEntryDto,
  SectionUsageSummaryDto,
  operationsApi,
} from '../../services/operationsApi';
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
  const { isAuthenticated, farms, activeFarmId } = useAuth();
  const isLive = isAuthenticated;
  const liveFarmId = activeFarmId ?? farms[0]?.id ?? '';

  const [liveDash, setLiveDash] = useState<DashboardDto | null>(null);
  const [loading, setLoading] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!isLive || !liveFarmId) return;
    setLoading(true);
    try {
      const data = await operationsApi.getDashboard(liveFarmId);
      setLiveDash(data);
    } catch {
      // Keep zero/empty state cleanly on error
    } finally {
      setLoading(false);
    }
  }, [isLive, liveFarmId]);

  useEffect(() => {
    if (isLive) void loadDashboard();
  }, [isLive, loadDashboard]);

  // ---------- Demo mode computation (when unauthenticated) ----------
  const farmId = activeFarm.id;
  const today = todayISO();
  const monthPrefix = today.slice(0, 7);

  const demoBatches = state.batches.filter((b) => b.farmId === farmId);
  const demoActiveBatches = demoBatches.filter((b) => b.status === 'active').length;
  const demoLiveBirds = demoBatches
    .filter((b) => b.status === 'active')
    .reduce((sum, b) => sum + getBatchCurrentCount(b.id), 0);

  const demoBirdTxs = state.birdTransactions.filter((tx) => tx.farmId === farmId);
  const demoBirdsPlaced = demoBirdTxs
    .filter((tx) => tx.type === 'placement' || tx.type === 'purchase')
    .reduce((s, tx) => s + tx.quantity, 0);
  const demoBirdsSold = demoBirdTxs
    .filter((tx) => tx.type === 'sale')
    .reduce((s, tx) => s + tx.quantity, 0);
  const demoTotalMortality = demoBirdTxs
    .filter((tx) => tx.type === 'mortality')
    .reduce((s, tx) => s + tx.quantity, 0);
  const demoMonthMortality = demoBirdTxs
    .filter((tx) => tx.type === 'mortality' && tx.date.startsWith(monthPrefix))
    .reduce((s, tx) => s + tx.quantity, 0);
  const demoTodayMortality = demoBirdTxs
    .filter((tx) => tx.type === 'mortality' && tx.date === today)
    .reduce((s, tx) => s + tx.quantity, 0);

  const demoEggStock = getEggStockByGrade(farmId);
  const demoEggTotals = Object.values(demoEggStock).reduce(
    (acc, g) => ({
      collected: acc.collected + g.collected,
      sold: acc.sold + g.sold,
      adjusted: acc.adjusted + g.adjusted,
      closing: acc.closing + g.available,
    }),
    { collected: 0, sold: 0, adjusted: 0, closing: 0 }
  );
  const demoTodayEggs = state.eggCollections
    .filter((e) => e.farmId === farmId && e.date === today)
    .reduce((s, e) => s + e.quantity, 0);

  const demoConfirmedSales = state.sales.filter(
    (s) => s.farmId === farmId && s.invoiceStatus === 'confirmed'
  );
  const demoTotalSales = demoConfirmedSales.reduce((s, x) => s + x.totalAmount, 0);
  const demoMonthSales = demoConfirmedSales
    .filter((s) => s.date.startsWith(monthPrefix))
    .reduce((s, x) => s + x.totalAmount, 0);
  const demoTodaySales = demoConfirmedSales
    .filter((s) => s.date === today)
    .reduce((s, x) => s + x.totalAmount, 0);

  const demoFinEntries = state.financialEntries.filter((f) => f.farmId === farmId && !f.isReversed);
  const demoOtherTotalIncome = demoFinEntries
    .filter((f) => f.kind === 'income')
    .reduce((s, x) => s + x.amount, 0);
  const demoOtherMonthIncome = demoFinEntries
    .filter((f) => f.kind === 'income' && f.date.startsWith(monthPrefix))
    .reduce((s, x) => s + x.amount, 0);
  const demoOtherTodayIncome = demoFinEntries
    .filter((f) => f.kind === 'income' && f.date === today)
    .reduce((s, x) => s + x.amount, 0);

  const demoExpenseEntries = demoFinEntries.filter((f) => f.kind === 'expense');
  const demoTotalExpense = demoExpenseEntries.reduce((s, x) => s + x.amount, 0);
  const demoMonthExpense = demoExpenseEntries
    .filter((f) => f.date.startsWith(monthPrefix))
    .reduce((s, x) => s + x.amount, 0);
  const demoTodayExpense = demoExpenseEntries
    .filter((f) => f.date === today)
    .reduce((s, x) => s + x.amount, 0);

  const demoExpenseCatMap = new Map<string, ExpenseCategorySummaryDto>();
  for (const e of demoExpenseEntries) {
    const existing = demoExpenseCatMap.get(e.category) ?? {
      category: e.category,
      today: 0,
      month: 0,
      total: 0,
    };
    existing.total += e.amount;
    if (e.date.startsWith(monthPrefix)) existing.month += e.amount;
    if (e.date === today) existing.today += e.amount;
    demoExpenseCatMap.set(e.category, existing);
  }
  const demoExpenseByCategory = Array.from(demoExpenseCatMap.values()).sort(
    (a, b) => b.total - a.total
  );
  const demoRecentExpenses: FinancialEntryDto[] = [...demoExpenseEntries]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8)
    .map((f) => ({
      ...f,
      batchId: f.batchId ?? null,
      referenceId: f.referenceId ?? null,
      reason: f.reason ?? null,
      reversedEntryId: f.reversedEntryId ?? null,
      isReversed: Boolean(f.isReversed),
    }));

  const demoCatValues: Record<InventoryCategory, number> = {
    feed: 0,
    hydroponic: 0,
    vegetables: 0,
    medicine: 0,
  };
  for (const item of state.inventoryItems.filter((i) => i.farmId === farmId)) {
    demoCatValues[item.category] += Math.max(0, getItemBalance(item.id)) * item.unitCost;
  }
  const demoInvTotal = Object.values(demoCatValues).reduce((a, b) => a + b, 0);

  // ---------- Unified metrics (Live API or Demo Mode) ----------
  const liveBirds = isLive ? liveDash?.liveBirds ?? 0 : demoLiveBirds;
  const activeBatches = isLive ? liveDash?.activeBatches ?? 0 : demoActiveBatches;
  const totalBirdsPlaced = isLive ? liveDash?.totalBirdsPlaced ?? 0 : demoBirdsPlaced;
  const totalBirdsSold = isLive ? liveDash?.totalBirdsSold ?? 0 : demoBirdsSold;
  const totalMortality = isLive ? liveDash?.totalMortality ?? 0 : demoTotalMortality;
  const monthMortality = isLive ? liveDash?.monthMortality ?? 0 : demoMonthMortality;
  const todayMortality = isLive ? liveDash?.todayMortality ?? 0 : demoTodayMortality;

  const totalEggsCollected = isLive ? liveDash?.totalEggsCollected ?? 0 : demoEggTotals.collected;
  const availableEggs = isLive ? liveDash?.availableEggs ?? 0 : demoEggTotals.closing;
  const todayCollectedEggs = isLive ? liveDash?.todayCollectedEggs ?? 0 : demoTodayEggs;

  const todaySales = isLive ? liveDash?.todaySales ?? 0 : demoTodaySales;
  const monthSales = isLive ? liveDash?.monthSales ?? 0 : demoMonthSales;
  const totalSales = isLive ? liveDash?.totalSales ?? 0 : demoTotalSales;

  const todayIncome = isLive ? liveDash?.todayIncome ?? 0 : demoTodaySales + demoOtherTodayIncome;
  const monthIncome = isLive ? liveDash?.monthIncome ?? 0 : demoMonthSales + demoOtherMonthIncome;
  const totalIncome = isLive ? liveDash?.totalIncome ?? 0 : demoTotalSales + demoOtherTotalIncome;

  const todayExpense = isLive ? liveDash?.todayExpense ?? 0 : demoTodayExpense;
  const monthExpense = isLive ? liveDash?.monthExpense ?? 0 : demoMonthExpense;
  const totalExpense = isLive ? liveDash?.totalExpense ?? 0 : demoTotalExpense;

  const todayResult = isLive ? liveDash?.todayResult ?? 0 : todayIncome - todayExpense;
  const monthResult = isLive ? liveDash?.operatingResult ?? 0 : monthIncome - monthExpense;
  const totalResult = isLive ? liveDash?.totalResult ?? 0 : totalIncome - totalExpense;

  const inventoryValue = isLive ? liveDash?.inventoryValue ?? 0 : demoInvTotal;
  const invByCat = isLive
    ? liveDash?.inventoryByCategory ?? { feed: 0, hydroponic: 0, vegetables: 0, medicine: 0 }
    : demoCatValues;
  const eggRec = isLive
    ? liveDash?.eggReconciliation ?? { collected: 0, sold: 0, adjusted: 0, closing: 0 }
    : demoEggTotals;

  const openInventorySection = (tab: InventoryCategory | 'unexpected') => {
    try {
      sessionStorage.setItem('deshiflock_inventory_tab', tab);
    } catch {
      // Ignore storage errors
    }
    setActiveScreen('inventory');
  };

  const expenseByCategory = isLive ? liveDash?.expenseByCategory ?? [] : demoExpenseByCategory;
  const demoSectionUsage: SectionUsageSummaryDto[] = (
    ['feed', 'hydroponic', 'vegetables', 'medicine'] as InventoryCategory[]
  ).map((cat) => {
    const catItems = state.inventoryItems.filter((i) => i.farmId === farmId && i.category === cat);
    const catTxs = state.inventoryTransactions.filter(
      (tx) => tx.farmId === farmId && tx.category === cat
    );
    const expRow = demoExpenseByCategory.find((e) => e.category === cat);
    return {
      category: cat,
      unit: catItems[0]?.unit ?? (cat === 'medicine' ? 'ml' : 'kg'),
      purchasedTodayQty: catTxs
        .filter((tx) => tx.type === 'purchase' && tx.date === today)
        .reduce((s, tx) => s + tx.quantity, 0),
      purchasedTodayCost: catTxs
        .filter((tx) => tx.type === 'purchase' && tx.date === today)
        .reduce((s, tx) => s + tx.totalCost, 0),
      usedTodayQty: catTxs
        .filter((tx) => tx.type === 'issue' && tx.date === today)
        .reduce((s, tx) => s + tx.quantity, 0),
      usedTodayValue: catTxs
        .filter((tx) => tx.type === 'issue' && tx.date === today)
        .reduce((s, tx) => s + tx.totalCost, 0),
      usedMonthQty: catTxs
        .filter((tx) => tx.type === 'issue' && tx.date.startsWith(monthPrefix))
        .reduce((s, tx) => s + tx.quantity, 0),
      usedMonthValue: catTxs
        .filter((tx) => tx.type === 'issue' && tx.date.startsWith(monthPrefix))
        .reduce((s, tx) => s + tx.totalCost, 0),
      stockQty: catItems.reduce((s, i) => s + Math.max(0, getItemBalance(i.id)), 0),
      stockValue: demoCatValues[cat],
      expenseToday: expRow?.today ?? 0,
      expenseMonth: expRow?.month ?? 0,
      expenseTotal: expRow?.total ?? 0,
    };
  });
  const sectionUsage = isLive
    ? liveDash?.sectionUsage ?? demoSectionUsage.map((s) => ({
        ...s,
        purchasedTodayQty: 0,
        purchasedTodayCost: 0,
        usedTodayQty: 0,
        usedTodayValue: 0,
        usedMonthQty: 0,
        usedMonthValue: 0,
        stockQty: 0,
        stockValue: 0,
        expenseToday: 0,
        expenseMonth: 0,
        expenseTotal: 0,
      }))
    : demoSectionUsage;
  const unexpectedExp = expenseByCategory.find((e) => e.category === 'unexpected') ?? {
    category: 'unexpected',
    today: 0,
    month: 0,
    total: 0,
  };
  const recentExpenses = isLive ? liveDash?.recentExpenses ?? [] : demoRecentExpenses;
  const recentSales = isLive
    ? liveDash?.recentSales ?? []
    : [...demoConfirmedSales]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6)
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

  // Demo Male/Female breakdown
  const emptySex = () => ({ male: 0, female: 0, mixed: 0, chick: 0 });
  const demoSexBreakdown = {
    live: emptySex(),
    placed: emptySex(),
    sold: emptySex(),
    mortality: emptySex(),
    todayMortality: emptySex(),
    monthMortality: emptySex(),
  };
  const activeBatchIds = new Set(demoBatches.filter((b) => b.status === 'active').map((b) => b.id));
  for (const tx of demoBirdTxs) {
    const k = tx.sexCategory ?? 'mixed';
    if (activeBatchIds.has(tx.batchId)) demoSexBreakdown.live[k] += tx.signedDelta;
    if (tx.type === 'placement' || tx.type === 'purchase') demoSexBreakdown.placed[k] += tx.quantity;
    if (tx.type === 'sale') demoSexBreakdown.sold[k] += tx.quantity;
    if (tx.type === 'mortality') {
      demoSexBreakdown.mortality[k] += tx.quantity;
      if (tx.date === today) demoSexBreakdown.todayMortality[k] += tx.quantity;
      if (tx.date.startsWith(monthPrefix)) demoSexBreakdown.monthMortality[k] += tx.quantity;
    }
  }
  demoSexBreakdown.live.male = Math.max(0, demoSexBreakdown.live.male);
  demoSexBreakdown.live.female = Math.max(0, demoSexBreakdown.live.female);
  demoSexBreakdown.live.mixed = Math.max(0, demoSexBreakdown.live.mixed);
  demoSexBreakdown.live.chick = Math.max(0, demoSexBreakdown.live.chick);

  const sexBreakdown = isLive
    ? liveDash?.birdSexBreakdown ?? {
        live: emptySex(),
        placed: emptySex(),
        sold: emptySex(),
        mortality: emptySex(),
        todayMortality: emptySex(),
        monthMortality: emptySex(),
      }
    : demoSexBreakdown;

  const categoryLabels: Record<InventoryCategory, string> = {
    feed: t.dashboard.feedStock,
    hydroponic: t.dashboard.hydroponicFodder,
    vegetables: t.dashboard.vegetables,
    medicine: t.dashboard.medicine,
  };

  const labels =
    lang === 'mr'
      ? {
          totalBirds: 'एकूण जिवंत पक्षी',
          placed: 'एकूण भरती',
          sold: 'विकलेले',
          totalEggs: 'एकूण अंडी',
          availNow: 'शिल्लक स्टॉक',
          totalMortality: 'एकूण मरतूक',
          today: 'आज',
          thisMonth: 'या महिन्यात',
          totalSales: 'एकूण विक्री',
          totalExpenses: 'एकूण खर्च',
          netResult: 'निव्वळ नफा / तोटा',
          dailySummary: 'दैनिक विक्री व खर्च (आज)',
          monthlySummary: 'मासिक विक्री व खर्च (चालू महिना)',
          sales: 'विक्री',
          income: 'एकूण उत्पन्न',
          expenses: 'खर्च',
          net: 'निव्वळ',
          allExpenses: 'सर्व खर्चांचा तपशील (Category-wise)',
          category: 'खर्चाचा प्रकार',
          allTime: 'एकूण (सर्व)',
          recentExpenses: 'अलीकडील खर्च नोंदी',
          recentSales: 'अलीकडील विक्री बिले',
          noExpenses: 'अजून कोणताही खर्च नोंदवला नाही.',
          noSales: 'अजून कोणतीही विक्री नोंदवली नाही.',
          openFinance: 'सर्व खर्च पहा',
          openSales: 'सर्व विक्री पहा',
        }
      : {
          totalBirds: 'Total Live Birds',
          placed: 'Placed',
          sold: 'Sold',
          totalEggs: 'Total Eggs',
          availNow: 'Available',
          totalMortality: 'Total Mortality',
          today: 'Today',
          thisMonth: 'This Month',
          totalSales: 'Total Sales',
          totalExpenses: 'Total Expenses',
          netResult: 'Total Net Result',
          dailySummary: 'Daily Sales & Expenses (Today)',
          monthlySummary: 'Monthly Sales & Expenses (This Month)',
          sales: 'Sales',
          income: 'Total Income',
          expenses: 'Expenses',
          net: 'Net',
          allExpenses: 'All Expenses Breakdown (Category-wise)',
          category: 'Expense Category',
          allTime: 'Total',
          recentExpenses: 'Recent Expense Entries',
          recentSales: 'Recent Sales Invoices',
          noExpenses: 'No expenses recorded yet.',
          noSales: 'No sales recorded yet.',
          openFinance: 'Open Finance',
          openSales: 'Open Sales',
        };

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{t.dashboard.title}</h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                isLive
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {isLive ? 'Live API' : 'Demo Mode'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isLive ? farms.find((f) => f.id === liveFarmId)?.name : activeFarm.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLive && (
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="p-2 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              aria-label="Refresh dashboard"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveScreen('eggs')}
            className="px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800"
          >
            {t.dashboard.recordEggs}
          </button>
          <button
            type="button"
            onClick={() => setActiveScreen('batches')}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50"
          >
            {t.dashboard.recordMortality}
          </button>
          <button
            type="button"
            onClick={() => setActiveScreen('sales')}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50"
          >
            {t.dashboard.newSale}
          </button>
          <button
            type="button"
            onClick={() => openInventorySection('feed')}
            className="px-3 py-1.5 text-xs font-medium bg-amber-50 border border-amber-200 text-amber-900 rounded-lg hover:bg-amber-100"
          >
            {lang === 'mr' ? 'खाद्य व वापर खर्च' : 'Feed & Expenses'}
          </button>
          <button
            type="button"
            onClick={() => setActiveScreen('finance')}
            className="px-3 py-1.5 text-xs font-medium bg-red-50 border border-red-200 text-red-800 rounded-lg hover:bg-red-100"
          >
            + {labels.expenses}
          </button>
        </div>
      </div>

      {/* Primary All-Time KPIs: Birds, Eggs, Mortality, Sales, Expenses, Net */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{labels.totalBirds}</span>
            <Feather className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNumberIN(liveBirds)}
          </div>
          <div className="text-[11px] font-medium mt-1 flex flex-wrap gap-x-2">
            <span className="text-sky-800">M: {formatNumberIN(sexBreakdown.live.male)}</span>
            <span className="text-pink-800">F: {formatNumberIN(sexBreakdown.live.female)}</span>
            {sexBreakdown.live.mixed + sexBreakdown.live.chick > 0 && (
              <span className="text-slate-500">
                Mix: {formatNumberIN(sexBreakdown.live.mixed + sexBreakdown.live.chick)}
              </span>
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {activeBatches} active · {labels.placed}: {formatNumberIN(totalBirdsPlaced)} · {labels.sold}:{' '}
            {formatNumberIN(totalBirdsSold)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{labels.totalEggs}</span>
            <Egg className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {formatNumberIN(totalEggsCollected)}
          </div>
          <div className="text-[11px] text-emerald-700 mt-1">
            {labels.availNow}: {formatNumberIN(availableEggs)} · +{formatNumberIN(todayCollectedEggs)}{' '}
            {labels.today}
          </div>
        </div>

        <div className="bg-white border border-red-200/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-red-700 font-medium">
            <span>{labels.totalMortality}</span>
            <Skull className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-red-700 mt-1">
            {formatNumberIN(totalMortality)}
          </div>
          <div className="text-[11px] font-medium mt-1 flex flex-wrap gap-x-2">
            <span className="text-sky-800">M: {formatNumberIN(sexBreakdown.mortality.male)}</span>
            <span className="text-pink-800">F: {formatNumberIN(sexBreakdown.mortality.female)}</span>
            {sexBreakdown.mortality.mixed + sexBreakdown.mortality.chick > 0 && (
              <span className="text-slate-500">
                Mix: {formatNumberIN(sexBreakdown.mortality.mixed + sexBreakdown.mortality.chick)}
              </span>
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {labels.today}: {formatNumberIN(todayMortality)} · {labels.thisMonth}:{' '}
            {formatNumberIN(monthMortality)}
          </div>
        </div>

        <div className="bg-white border border-emerald-200/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-emerald-800 font-medium">
            <span>{labels.totalSales}</span>
            <ShoppingBag className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-800 mt-1">
            {formatINR(totalSales)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {labels.income}: {formatINR(totalIncome)}
          </div>
        </div>

        <div className="bg-white border border-red-200/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-red-800 font-medium">
            <span>{labels.totalExpenses}</span>
            <TrendingDown className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-red-700 mt-1">
            {formatINR(totalExpense)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {expenseByCategory.length} categories
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 font-medium">
            <span>{labels.netResult}</span>
            {totalResult >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-700" />
            ) : (
              <TrendingDown className="w-4 h-4 text-red-600" />
            )}
          </div>
          <div
            className={`text-2xl font-bold font-mono mt-1 ${
              totalResult >= 0 ? 'text-emerald-800' : 'text-red-700'
            }`}
          >
            {formatINR(totalResult)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {t.dashboard.inventoryValue}: {formatINR(inventoryValue)}
          </div>
        </div>
      </div>

      {/* Male / Female Bird Breakdown Card: Live, Sold & Mortality */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            {lang === 'mr'
              ? 'नर (Male) व मादी (Female) पक्षी तपशील — जिवंत, विक्री व मरतूक'
              : 'Male & Female Bird Breakdown — Live, Sold & Mortality'}
          </h3>
          <div className="flex items-center gap-3 text-[11px]">
            <button
              type="button"
              onClick={() => setActiveScreen('batches')}
              className="text-emerald-700 font-semibold hover:underline"
            >
              {lang === 'mr' ? 'बॅच / मरतूक नोंद →' : 'Batches / Mortality →'}
            </button>
            <button
              type="button"
              onClick={() => setActiveScreen('sales')}
              className="text-emerald-700 font-semibold hover:underline"
            >
              {lang === 'mr' ? 'पक्षी विक्री →' : 'Bird Sales →'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-xs font-semibold text-slate-700 mb-2">
              {lang === 'mr' ? 'सध्याचे जिवंत पक्षी' : 'Live Birds Now'}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-sky-50 border border-sky-200 py-2">
                <div className="text-[10px] font-semibold text-sky-800">{lang === 'mr' ? 'नर (M)' : 'Male'}</div>
                <div className="text-lg font-bold font-mono text-sky-950">{formatNumberIN(sexBreakdown.live.male)}</div>
              </div>
              <div className="rounded-lg bg-pink-50 border border-pink-200 py-2">
                <div className="text-[10px] font-semibold text-pink-800">{lang === 'mr' ? 'मादी (F)' : 'Female'}</div>
                <div className="text-lg font-bold font-mono text-pink-950">{formatNumberIN(sexBreakdown.live.female)}</div>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 py-2">
                <div className="text-[10px] font-semibold text-slate-600">{lang === 'mr' ? 'मिश्र' : 'Mixed'}</div>
                <div className="text-lg font-bold font-mono text-slate-900">
                  {formatNumberIN(sexBreakdown.live.mixed + sexBreakdown.live.chick)}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
            <div className="text-xs font-semibold text-emerald-900 mb-2">
              {lang === 'mr' ? 'विकलेले पक्षी (M / F)' : 'Birds Sold (M / F)'}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-sky-50 border border-sky-200 py-2">
                <div className="text-[10px] font-semibold text-sky-800">{lang === 'mr' ? 'नर (M)' : 'Male'}</div>
                <div className="text-lg font-bold font-mono text-sky-950">{formatNumberIN(sexBreakdown.sold.male)}</div>
              </div>
              <div className="rounded-lg bg-pink-50 border border-pink-200 py-2">
                <div className="text-[10px] font-semibold text-pink-800">{lang === 'mr' ? 'मादी (F)' : 'Female'}</div>
                <div className="text-lg font-bold font-mono text-pink-950">{formatNumberIN(sexBreakdown.sold.female)}</div>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 py-2">
                <div className="text-[10px] font-semibold text-slate-600">{lang === 'mr' ? 'मिश्र' : 'Mixed'}</div>
                <div className="text-lg font-bold font-mono text-slate-900">
                  {formatNumberIN(sexBreakdown.sold.mixed + sexBreakdown.sold.chick)}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-red-200/80 bg-red-50/40 p-3.5">
            <div className="text-xs font-semibold text-red-900 mb-2">
              {lang === 'mr' ? 'मरण पावलेले (मरतूक M / F)' : 'Mortality (M / F)'}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-sky-50 border border-sky-200 py-2">
                <div className="text-[10px] font-semibold text-sky-800">{lang === 'mr' ? 'नर (M)' : 'Male'}</div>
                <div className="text-lg font-bold font-mono text-sky-950">{formatNumberIN(sexBreakdown.mortality.male)}</div>
              </div>
              <div className="rounded-lg bg-pink-50 border border-pink-200 py-2">
                <div className="text-[10px] font-semibold text-pink-800">{lang === 'mr' ? 'मादी (F)' : 'Female'}</div>
                <div className="text-lg font-bold font-mono text-pink-950">{formatNumberIN(sexBreakdown.mortality.female)}</div>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 py-2">
                <div className="text-[10px] font-semibold text-slate-600">{lang === 'mr' ? 'मिश्र' : 'Mixed'}</div>
                <div className="text-lg font-bold font-mono text-slate-900">
                  {formatNumberIN(sexBreakdown.mortality.mixed + sexBreakdown.mortality.chick)}
                </div>
              </div>
            </div>
          </div>
        </div>
        {sexBreakdown.live.mixed + sexBreakdown.live.chick > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sky-50/70 border border-sky-200 px-3 py-2 text-[11px] text-sky-950">
            <span>
              {lang === 'mr'
                ? 'पिल्ले लहान असताना नर/मादी ओळखता येत नाहीत म्हणून "मिश्र" मध्ये दिसतात. २ महिन्यांनंतर Batches मध्ये जाऊन नर / मादी संख्या सेट करा.'
                : 'Chicks start under "Mixed" until sex can be identified (~2 months). Set exact Male/Female counts anytime in Batches.'}
            </span>
            <button
              type="button"
              onClick={() => setActiveScreen('batches')}
              className="px-2.5 py-1 rounded-md bg-sky-700 hover:bg-sky-800 text-white font-semibold whitespace-nowrap shrink-0"
            >
              {lang === 'mr' ? 'नर / मादी सेट करा' : 'Set M/F Split'}
            </button>
          </div>
        )}
      </div>

      {/* Daily vs Monthly Sales & Expenses Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-700" />
              <span>{labels.dailySummary}</span>
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              {formatDateIN(isLive && liveDash ? liveDash.today : today, lang)}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-lg p-3">
              <div className="text-emerald-800">{labels.sales}</div>
              <div className="text-base font-bold font-mono text-emerald-900 mt-1">
                {formatINR(todaySales)}
              </div>
            </div>
            <div className="bg-red-50/60 border border-red-200/80 rounded-lg p-3">
              <div className="text-red-800">{labels.expenses}</div>
              <div className="text-base font-bold font-mono text-red-900 mt-1">
                {formatINR(todayExpense)}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div className="text-slate-600">{labels.net}</div>
              <div
                className={`text-base font-bold font-mono mt-1 ${
                  todayResult >= 0 ? 'text-emerald-800' : 'text-red-700'
                }`}
              >
                {formatINR(todayResult)}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-emerald-700" />
              <span>{labels.monthlySummary}</span>
            </h3>
            <span className="text-[11px] font-mono text-slate-400">{monthPrefix}</span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-lg p-3">
              <div className="text-emerald-800">{labels.sales}</div>
              <div className="text-base font-bold font-mono text-emerald-900 mt-1">
                {formatINR(monthSales)}
              </div>
            </div>
            <div className="bg-red-50/60 border border-red-200/80 rounded-lg p-3">
              <div className="text-red-800">{labels.expenses}</div>
              <div className="text-base font-bold font-mono text-red-900 mt-1">
                {formatINR(monthExpense)}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div className="text-slate-600">{labels.net}</div>
              <div
                className={`text-base font-bold font-mono mt-1 ${
                  monthResult >= 0 ? 'text-emerald-800' : 'text-red-700'
                }`}
              >
                {formatINR(monthResult)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Sections: Today's Consumption (Given to Chickens) + Remaining Stock + Expenses */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {lang === 'mr'
                ? 'आज कोंबड्यांनी किती खाल्ले व ५ विभागांचा खर्च'
                : 'Daily Consumption & Expenses — All 5 Sections'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'mr'
                ? 'कोणत्याही विभागावर क्लिक करून खरेदी किंवा "आज कोंबड्यांना दिले" नोंदवा.'
                : 'Click any section to log bulk purchase stock or today’s feed given to birds.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {sectionUsage.map((sec) => {
            const nameMap: Record<InventoryCategory, { en: string; mr: string }> = {
              feed: { en: 'Feed', mr: 'खाद्य (Feed)' },
              hydroponic: { en: 'Hydroponic', mr: 'हायड्रोपोनिक चारा' },
              vegetables: { en: 'Vegetables', mr: 'भाजीपाला (कोबी/भोपळा)' },
              medicine: { en: 'Medicine', mr: 'औषधे (Medicine)' },
            };
            return (
              <button
                key={sec.category}
                type="button"
                onClick={() => openInventorySection(sec.category)}
                className="text-left rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/30 p-3.5 transition-all space-y-2 group cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-900 group-hover:text-emerald-900 truncate">
                    {lang === 'mr' ? nameMap[sec.category].mr : nameMap[sec.category].en}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-700 shrink-0" />
                </div>

                <div className="rounded-lg bg-amber-50 border border-amber-200/80 px-2.5 py-1.5">
                  <div className="text-[10px] font-semibold text-amber-900">
                    {lang === 'mr' ? 'आज कोंबड्यांनी खाल्ले / वापर' : 'Given to Birds Today'}
                  </div>
                  <div className="text-sm font-bold font-mono text-amber-950 tabular-nums">
                    {formatNumberIN(sec.usedTodayQty)} {sec.unit}
                    <span className="text-[10px] font-normal text-amber-800 ml-1">
                      ({formatINR(sec.usedTodayValue)})
                    </span>
                  </div>
                </div>

                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between text-slate-600">
                    <span>{lang === 'mr' ? 'शिल्लक स्टॉक' : 'Stock Left'}</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatNumberIN(sec.stockQty)} {sec.unit}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>{lang === 'mr' ? 'आजचा खर्च' : 'Today Exp.'}</span>
                    <span className="font-mono font-semibold text-rose-700">
                      {formatINR(sec.expenseToday)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>{lang === 'mr' ? 'एकूण खर्च' : 'Total Exp.'}</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {formatINR(sec.expenseTotal)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => openInventorySection('unexpected')}
            className="text-left rounded-xl border border-rose-200 bg-rose-50/40 hover:bg-rose-50 hover:border-rose-400 p-3.5 transition-all space-y-2 group cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-bold text-rose-900 truncate">
                {lang === 'mr' ? 'अचानक खर्च' : 'Unexpected Exp.'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-rose-400 group-hover:text-rose-700 shrink-0" />
            </div>

            <div className="rounded-lg bg-white/80 border border-rose-200 px-2.5 py-1.5">
              <div className="text-[10px] font-semibold text-rose-800">
                {lang === 'mr' ? 'आजचे अचानक खर्च' : 'Today Sudden Exp.'}
              </div>
              <div className="text-sm font-bold font-mono text-rose-950 tabular-nums">
                {formatINR(unexpectedExp.today)}
              </div>
            </div>

            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between text-slate-600">
                <span>{lang === 'mr' ? 'या महिन्यात' : 'This Month'}</span>
                <span className="font-mono font-semibold text-rose-800">
                  {formatINR(unexpectedExp.month)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{lang === 'mr' ? 'एकूण अचानक खर्च' : 'Total Sudden'}</span>
                <span className="font-mono font-semibold text-rose-900">
                  {formatINR(unexpectedExp.total)}
                </span>
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* ALL Expenses Category Breakdown + Recent Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-red-600" />
              <span>{labels.allExpenses}</span>
            </h3>
            <button
              type="button"
              onClick={() => setActiveScreen('finance')}
              className="text-xs text-emerald-700 inline-flex items-center gap-1 hover:underline"
            >
              {labels.openFinance} <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {expenseByCategory.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{labels.noExpenses}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                    <th className="py-2.5 px-4">{labels.category}</th>
                    <th className="py-2.5 px-3 text-right">{labels.today}</th>
                    <th className="py-2.5 px-3 text-right">{labels.thisMonth}</th>
                    <th className="py-2.5 px-4 text-right">{labels.allTime}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenseByCategory.map((cat) => {
                    const share = totalExpense > 0 ? Math.round((cat.total / totalExpense) * 100) : 0;
                    return (
                      <tr key={cat.category} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-800 capitalize">
                            {cat.category.replace('_', ' ')}
                          </div>
                          <div className="mt-1 h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-red-500/80 rounded-full"
                              style={{ width: `${share}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                          {formatINR(cat.today)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                          {formatINR(cat.month)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-red-700">
                          {formatINR(cat.total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
              <Receipt className="w-4 h-4 text-slate-600" />
              <span>{labels.recentExpenses}</span>
            </h3>
            <button
              type="button"
              onClick={() => setActiveScreen('finance')}
              className="text-xs text-emerald-700 inline-flex items-center gap-1 hover:underline"
            >
              {labels.openFinance} <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {recentExpenses.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{labels.noExpenses}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentExpenses.map((ex) => (
                    <tr key={ex.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {formatDateIN(ex.date, lang)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-800">{ex.description}</div>
                        <div className="text-[11px] text-slate-500 capitalize">
                          {ex.category.replace('_', ' ')} · {ex.paymentMode.replace('_', ' ')}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-red-700 whitespace-nowrap">
                        {formatINR(ex.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Egg Reconciliation & Inventory Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">{t.dashboard.eggReconciliation}</h3>
            <button
              type="button"
              onClick={() => setActiveScreen('eggs')}
              className="text-xs text-emerald-700 inline-flex items-center gap-1 hover:underline"
            >
              Open <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center font-mono text-xs">
            {[
              { label: t.dashboard.collected, v: eggRec.collected, cls: 'text-slate-900' },
              { label: t.dashboard.sold, v: eggRec.sold, cls: 'text-emerald-700' },
              { label: t.dashboard.adjusted, v: eggRec.adjusted, cls: 'text-amber-700' },
              { label: t.dashboard.closingBalance, v: eggRec.closing, cls: 'text-emerald-900' },
            ].map((x) => (
              <div key={x.label} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                <div className="text-[11px] font-sans text-slate-500 truncate">{x.label}</div>
                <div className={`font-bold mt-0.5 ${x.cls}`}>{formatNumberIN(x.v)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
              <Package className="w-4 h-4 text-slate-600" />
              <span>{t.dashboard.inventorySummary}</span>
            </h3>
            <button
              type="button"
              onClick={() => setActiveScreen('inventory')}
              className="text-xs text-emerald-700 inline-flex items-center gap-1 hover:underline"
            >
              Open <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {(['feed', 'hydroponic', 'vegetables', 'medicine'] as InventoryCategory[]).map((cat) => (
              <div
                key={cat}
                className="flex justify-between items-center bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
              >
                <span className="text-slate-600">{categoryLabels[cat]}</span>
                <span className="font-mono font-semibold text-slate-900">
                  {formatINR(invByCat[cat])}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Sales */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">{labels.recentSales}</h3>
          <button
            type="button"
            onClick={() => setActiveScreen('sales')}
            className="text-xs text-emerald-700 inline-flex items-center gap-1 hover:underline"
          >
            {labels.openSales} <ArrowRight className="w-3 h-3" />
          </button>
        </div>
        {recentSales.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">{labels.noSales}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                  <th className="py-2.5 px-4">Invoice</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Item</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentSales.map((s) => (
                  <tr key={s.id} className={s.invoiceStatus === 'cancelled' ? 'opacity-60' : ''}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      {s.invoiceNumber}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">
                      {formatDateIN(s.date, lang)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-800">{s.customerName}</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {s.saleType === 'eggs'
                        ? `${formatNumberIN(s.quantity)} ${s.eggGrade} eggs`
                        : `${formatNumberIN(s.quantity)} birds (${s.batchCode ?? ''})`}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-700">
                      {formatINR(s.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Alerts & Reminders */}
      {isLive && liveDash && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Active Alerts ({liveDash.unreadNotifications} unread)
            </h3>
            {liveDash.notifications.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                <span>All systems healthy — no active alerts.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {liveDash.notifications.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start gap-2 text-xs bg-amber-50/50 border border-amber-200 rounded-lg p-2.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900">{n.title}</div>
                      <div className="text-slate-600">{n.message}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Upcoming Reminders ({liveDash.overdueReminders} overdue)
            </h3>
            {liveDash.recentReminders.length === 0 ? (
              <div className="text-xs text-slate-500">No pending reminders.</div>
            ) : (
              <div className="space-y-2">
                {liveDash.recentReminders.map((r) => (
                  <div
                    key={r.id}
                    className="flex justify-between items-center text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <span className="font-medium text-slate-800">{r.title}</span>
                    <span
                      className={`font-mono ${
                        r.isOverdue ? 'text-red-700 font-semibold' : 'text-slate-500'
                      }`}
                    >
                      {formatDateIN(r.dueDate, lang)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

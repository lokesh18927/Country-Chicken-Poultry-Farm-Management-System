import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ClipboardCheck,
  History,
  Loader2,
  Lock,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  Skull,
  Unlock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';
import {
  BatchAuditEventDto,
  BatchDto,
  BirdTransactionDto,
  SexCategory,
  batchesApi,
} from '../../services/batchesApi';
import { formatDateIN, formatNumberIN, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

interface UnifiedBatchRow {
  id: string;
  farmId: string;
  batchCode: string;
  breed: string;
  placementDate: string;
  openingQuantity: number;
  status: 'active' | 'closed';
  closedDate?: string | null;
  notes?: string | null;
  current: number;
  purchased: number;
  mortality: number;
  sold: number;
  mortalityRate: string;
  sexCounts: { male: number; female: number; mixed: number; chick: number };
}

function extractApiError(error: unknown, fallback: string): {
  message: string;
  fieldErrors: Record<string, string>;
} {
  if (error instanceof ApiError) {
    return { message: error.message, fieldErrors: error.fieldErrors };
  }
  return { message: fallback, fieldErrors: {} };
}

export const BatchesView: React.FC = () => {
  const {
    state,
    lang,
    t,
    activeFarm,
    getBatchStats,
    createBatch,
    recordMortality,
    transferBirds,
    reconcileBatchStock,
    toggleBatchStatus,
  } = useFarm();
  const { isAuthenticated, activeRole, farms: authFarms, activeFarmId, setActiveFarmId } = useAuth();

  const isLive = isAuthenticated;
  const canManageBatches = !isLive || activeRole === 'tenant_owner' || activeRole === 'farm_manager';
  const canRecordEvents =
    !isLive ||
    activeRole === 'tenant_owner' ||
    activeRole === 'farm_manager' ||
    activeRole === 'employee';

  const selectedLiveFarmId = activeFarmId ?? authFarms[0]?.id ?? '';
  const selectedLiveFarm = authFarms.find((f) => f.id === selectedLiveFarmId) ?? authFarms[0] ?? null;

  // Filters & search
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'closed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<ActionResult | null>(null);

  // Live API state
  const [liveBatches, setLiveBatches] = useState<BatchDto[]>([]);
  const [liveAllActiveBatches, setLiveAllActiveBatches] = useState<BatchDto[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Live ledger & audit modal state
  const [liveLedgerRows, setLiveLedgerRows] = useState<BirdTransactionDto[]>([]);
  const [liveLedgerLoading, setLiveLedgerLoading] = useState(false);
  const [liveAuditRows, setLiveAuditRows] = useState<BatchAuditEventDto[]>([]);
  const [liveAuditLoading, setLiveAuditLoading] = useState(false);
  const [ledgerTab, setLedgerTab] = useState<'ledger' | 'audit'>('ledger');

  // Modals
  const [showCreate, setShowCreate] = useState(false);
  const [mortalityBatchId, setMortalityBatchId] = useState<string | null>(null);
  const [additionBatchId, setAdditionBatchId] = useState<string | null>(null);
  const [transferBatchId, setTransferBatchId] = useState<string | null>(null);
  const [reconcileBatchId, setReconcileBatchId] = useState<string | null>(null);
  const [sexSplitBatch, setSexSplitBatch] = useState<UnifiedBatchRow | null>(null);
  const [splitDate, setSplitDate] = useState(todayISO());
  const [splitMale, setSplitMale] = useState('');
  const [splitFemale, setSplitFemale] = useState('');
  const [splitReason, setSplitReason] = useState('');
  const [statusModalBatch, setStatusModalBatch] = useState<UnifiedBatchRow | null>(null);
  const [ledgerBatchId, setLedgerBatchId] = useState<string | null>(null);

  // Create form
  const [batchCode, setBatchCode] = useState('');
  const [breed, setBreed] = useState('Deshi Gavran');
  const [placementDate, setPlacementDate] = useState(todayISO());
  const [openingQuantity, setOpeningQuantity] = useState('250');
  const [maleCount, setMaleCount] = useState('');
  const [femaleCount, setFemaleCount] = useState('');
  const [notes, setNotes] = useState('');

  // Mortality form
  const [mortDate, setMortDate] = useState(todayISO());
  const [mortQty, setMortQty] = useState('1');
  const [mortSex, setMortSex] = useState<SexCategory>('mixed');
  const [mortReason, setMortReason] = useState('');

  // Addition form (Module 3 live API)
  const [addDate, setAddDate] = useState(todayISO());
  const [addQty, setAddQty] = useState('25');
  const [addSex, setAddSex] = useState<SexCategory>('mixed');
  const [addSource, setAddSource] = useState('');
  const [addReason, setAddReason] = useState('');

  // Transfer form
  const [targetBatchId, setTargetBatchId] = useState('');
  const [transferDate, setTransferDate] = useState(todayISO());
  const [transferQty, setTransferQty] = useState('10');
  const [transferReason, setTransferReason] = useState('');

  // Reconcile form
  const [recDate, setRecDate] = useState(todayISO());
  const [countedQty, setCountedQty] = useState('');
  const [recReason, setRecReason] = useState('');

  // Status toggle form
  const [statusReason, setStatusReason] = useState('');

  const loadLiveBatches = useCallback(async () => {
    if (!isLive || !selectedLiveFarmId) return;
    setLiveLoading(true);
    setLiveError(null);
    try {
      const [filteredRes, activeAllRes] = await Promise.all([
        batchesApi.list({
          farmId: selectedLiveFarmId,
          status: statusFilter === 'all' ? undefined : statusFilter,
          search: searchQuery.trim() || undefined,
        }),
        batchesApi.list({ status: 'active' }),
      ]);
      setLiveBatches(filteredRes.batches);
      setLiveAllActiveBatches(activeAllRes.batches);
    } catch (error) {
      const { message } = extractApiError(error, 'Failed to load batches from backend.');
      setLiveError(message);
    } finally {
      setLiveLoading(false);
    }
  }, [isLive, selectedLiveFarmId, statusFilter, searchQuery]);

  useEffect(() => {
    if (isLive) {
      void loadLiveBatches();
    }
  }, [isLive, loadLiveBatches]);

  const rows: UnifiedBatchRow[] = useMemo(() => {
    if (isLive) {
      return liveBatches.map((b) => ({
        id: b.id,
        farmId: b.farmId,
        batchCode: b.batchCode,
        breed: b.breed,
        placementDate: b.placementDate,
        openingQuantity: b.openingQuantity,
        status: b.status,
        closedDate: b.closedDate,
        notes: b.notes,
        current: b.stats.current,
        purchased: b.stats.purchased,
        mortality: b.stats.mortality,
        sold: b.stats.sold,
        mortalityRate: b.stats.mortalityRate.toFixed(1),
        sexCounts: b.stats.sexCounts ?? { male: 0, female: 0, mixed: b.stats.current, chick: 0 },
      }));
    }

    const q = searchQuery.trim().toLowerCase();
    return state.batches
      .filter((b) => {
        if (b.farmId !== activeFarm.id) return false;
        if (statusFilter !== 'all' && b.status !== statusFilter) return false;
        if (
          q &&
          !b.batchCode.toLowerCase().includes(q) &&
          !b.breed.toLowerCase().includes(q) &&
          !(b.notes ?? '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((b) => {
        const stats = getBatchStats(b.id);
        const rate =
          b.openingQuantity > 0
            ? ((stats.mortality / b.openingQuantity) * 100).toFixed(1)
            : '0.0';
        const sexCounts = { male: 0, female: 0, mixed: 0, chick: 0 };
        for (const tx of state.birdTransactions.filter((t) => t.batchId === b.id)) {
          const k = tx.sexCategory ?? 'mixed';
          sexCounts[k] += tx.signedDelta;
        }
        sexCounts.male = Math.max(0, sexCounts.male);
        sexCounts.female = Math.max(0, sexCounts.female);
        sexCounts.mixed = Math.max(0, sexCounts.mixed);
        sexCounts.chick = Math.max(0, sexCounts.chick);
        return {
          id: b.id,
          farmId: b.farmId,
          batchCode: b.batchCode,
          breed: b.breed,
          placementDate: b.placementDate,
          openingQuantity: b.openingQuantity,
          status: b.status,
          closedDate: b.closedDate ?? null,
          notes: b.notes ?? null,
          current: stats.current,
          purchased: 0,
          mortality: stats.mortality,
          sold: stats.sold,
          mortalityRate: rate,
          sexCounts,
        };
      });
  }, [isLive, liveBatches, state.batches, activeFarm.id, statusFilter, searchQuery, getBatchStats]);

  const transferDestinations = useMemo(() => {
    if (isLive) {
      return liveAllActiveBatches.filter((b) => b.id !== transferBatchId);
    }
    return state.batches.filter((b) => b.status === 'active' && b.id !== transferBatchId);
  }, [isLive, liveAllActiveBatches, state.batches, transferBatchId]);

  const totalLiveBirds = useMemo(
    () => rows.filter((r) => r.status === 'active').reduce((sum, r) => sum + r.current, 0),
    [rows]
  );

  const openLedgerModal = async (batchId: string) => {
    setLedgerBatchId(batchId);
    setLedgerTab('ledger');
    if (!isLive) return;
    setLiveLedgerLoading(true);
    setLiveAuditLoading(canManageBatches);
    try {
      const ledgerRes = await batchesApi.ledger(batchId);
      setLiveLedgerRows(ledgerRes.transactions);
      if (canManageBatches) {
        const auditRes = await batchesApi.audit(batchId);
        setLiveAuditRows(auditRes.events);
      } else {
        setLiveAuditRows([]);
      }
    } catch (error) {
      const { message } = extractApiError(error, 'Unable to load batch ledger.');
      setFeedback({ ok: false, message });
    } finally {
      setLiveLedgerLoading(false);
      setLiveAuditLoading(false);
    }
  };

  const resetModalErrors = () => setFormErrors({});

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    resetModalErrors();

    if (!isLive) {
      const res = createBatch({
        batchCode,
        breed,
        placementDate,
        openingQuantity: Number(openingQuantity),
        notes,
      });
      setFeedback(res);
      if (res.ok) {
        setShowCreate(false);
        setBatchCode('');
        setNotes('');
      }
      return;
    }

    if (!selectedLiveFarmId) {
      setFeedback({ ok: false, message: 'Please complete farm setup before creating a batch.' });
      return;
    }

    setSubmitting(true);
    try {
      const parsedMale = maleCount.trim() !== '' ? Number(maleCount) : undefined;
      const parsedFemale = femaleCount.trim() !== '' ? Number(femaleCount) : undefined;
      const res = await batchesApi.create({
        farmId: selectedLiveFarmId,
        batchCode: batchCode.trim(),
        breed: breed.trim(),
        placementDate,
        openingQuantity: Number(openingQuantity),
        maleCount: parsedMale !== undefined || parsedFemale !== undefined ? parsedMale ?? 0 : undefined,
        femaleCount: parsedMale !== undefined || parsedFemale !== undefined ? parsedFemale ?? 0 : undefined,
        notes: notes.trim() || undefined,
      });
      setFeedback({ ok: true, message: `Batch ${res.batch.batchCode} created.` });
      setShowCreate(false);
      setBatchCode('');
      setMaleCount('');
      setFemaleCount('');
      setNotes('');
      await loadLiveBatches();
    } catch (error) {
      const { message, fieldErrors } = extractApiError(error, 'Failed to create batch.');
      setFormErrors(fieldErrors);
      setFeedback({ ok: false, message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleMortality = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mortalityBatchId) return;
    resetModalErrors();

    if (!isLive) {
      const res = recordMortality({
        batchId: mortalityBatchId,
        date: mortDate,
        quantity: Number(mortQty),
        sexCategory: mortSex,
        reason: mortReason,
      });
      setFeedback(res);
      if (res.ok) {
        setMortalityBatchId(null);
        setMortQty('1');
        setMortReason('');
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await batchesApi.recordMortality(mortalityBatchId, {
        date: mortDate,
        quantity: Number(mortQty),
        sexCategory: mortSex,
        reason: mortReason.trim(),
      });
      setFeedback({
        ok: true,
        message: `Recorded ${mortQty} mortality in ${res.batch.batchCode}. Remaining: ${res.batch.stats.current}.`,
      });
      setMortalityBatchId(null);
      setMortQty('1');
      setMortReason('');
      await loadLiveBatches();
    } catch (error) {
      const { message, fieldErrors } = extractApiError(error, 'Failed to record mortality.');
      setFormErrors(fieldErrors);
      setFeedback({ ok: false, message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!additionBatchId || !isLive) return;
    resetModalErrors();
    setSubmitting(true);
    try {
      const res = await batchesApi.recordAddition(additionBatchId, {
        date: addDate,
        quantity: Number(addQty),
        sexCategory: addSex,
        sourceOrDestination: addSource.trim() || undefined,
        reason: addReason.trim(),
      });
      setFeedback({
        ok: true,
        message: `Added ${addQty} birds to ${res.batch.batchCode}. Current count: ${res.batch.stats.current}.`,
      });
      setAdditionBatchId(null);
      setAddQty('25');
      setAddSource('');
      setAddReason('');
      await loadLiveBatches();
    } catch (error) {
      const { message, fieldErrors } = extractApiError(error, 'Failed to record bird addition.');
      setFormErrors(fieldErrors);
      setFeedback({ ok: false, message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferBatchId) return;
    resetModalErrors();

    if (!isLive) {
      const res = transferBirds({
        sourceBatchId: transferBatchId,
        targetBatchId,
        date: transferDate,
        quantity: Number(transferQty),
        reason: transferReason,
      });
      setFeedback(res);
      if (res.ok) {
        setTransferBatchId(null);
        setTransferReason('');
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await batchesApi.transfer(transferBatchId, {
        targetBatchId,
        date: transferDate,
        quantity: Number(transferQty),
        reason: transferReason.trim(),
      });
      setFeedback({
        ok: true,
        message: `Transferred ${transferQty} birds from ${res.sourceBatch.batchCode} to ${res.targetBatch.batchCode}.`,
      });
      setTransferBatchId(null);
      setTransferReason('');
      await loadLiveBatches();
    } catch (error) {
      const { message, fieldErrors } = extractApiError(error, 'Failed to transfer birds.');
      setFormErrors(fieldErrors);
      setFeedback({ ok: false, message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetSexSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sexSplitBatch) return;
    resetModalErrors();

    const m = Number(splitMale || 0);
    const f = Number(splitFemale || 0);
    if (m + f !== sexSplitBatch.current) {
      setFormErrors({
        maleCount:
          lang === 'mr'
            ? `नर (${m}) + मादी (${f}) = ${m + f}. एकूण जिवंत पक्षी ${sexSplitBatch.current} असणे आवश्यक आहे.`
            : `Male (${m}) + Female (${f}) = ${m + f}. Must equal ${sexSplitBatch.current} live birds.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await batchesApi.setSexSplit(sexSplitBatch.id, {
        date: splitDate,
        maleCount: m,
        femaleCount: f,
        reason: splitReason.trim() || '2-month maturity Male/Female count',
      });
      setFeedback({
        ok: true,
        message:
          lang === 'mr'
            ? `${res.batch.batchCode}: नर ${m} आणि मादी ${f} अचूक सेट झाले (एकूण ${res.batch.stats.current}).`
            : `Updated ${res.batch.batchCode}: Male ${m}, Female ${f} (Total ${res.batch.stats.current}).`,
      });
      setSexSplitBatch(null);
      await loadLiveBatches();
    } catch (error) {
      const { message, fieldErrors } = extractApiError(error, 'Failed to update Male / Female split.');
      setFormErrors(fieldErrors);
      setFeedback({ ok: false, message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcileBatchId) return;
    resetModalErrors();

    if (!isLive) {
      const res = reconcileBatchStock({
        batchId: reconcileBatchId,
        date: recDate,
        countedQuantity: Number(countedQty),
        reason: recReason,
      });
      setFeedback(res);
      if (res.ok) {
        setReconcileBatchId(null);
        setCountedQty('');
        setRecReason('');
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await batchesApi.reconcile(reconcileBatchId, {
        date: recDate,
        countedQuantity: Number(countedQty),
        reason: recReason.trim(),
      });
      setFeedback({
        ok: true,
        message: res.adjusted
          ? `Reconciled ${res.batch.batchCode}: variance ${res.variance > 0 ? '+' : ''}${res.variance}. New count: ${res.batch.stats.current}.`
          : `Physical count matches ledger for ${res.batch.batchCode} (0 variance).`,
      });
      setReconcileBatchId(null);
      setCountedQty('');
      setRecReason('');
      await loadLiveBatches();
    } catch (error) {
      const { message, fieldErrors } = extractApiError(error, 'Failed to reconcile batch stock.');
      setFormErrors(fieldErrors);
      setFeedback({ ok: false, message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalBatch) return;
    resetModalErrors();
    const nextStatus = statusModalBatch.status === 'active' ? 'closed' : 'active';

    if (!isLive) {
      const res = toggleBatchStatus(statusModalBatch.id, statusReason.trim() || 'Status updated');
      setFeedback(res);
      if (res.ok) {
        setStatusModalBatch(null);
        setStatusReason('');
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await batchesApi.updateStatus(statusModalBatch.id, {
        status: nextStatus,
        reason: statusReason.trim(),
      });
      setFeedback({
        ok: true,
        message: `Batch ${res.batch.batchCode} marked ${res.batch.status}.`,
      });
      setStatusModalBatch(null);
      setStatusReason('');
      await loadLiveBatches();
    } catch (error) {
      const { message, fieldErrors } = extractApiError(error, 'Failed to update batch status.');
      setFormErrors(fieldErrors);
      setFeedback({ ok: false, message });
    } finally {
      setSubmitting(false);
    }
  };

  const activeRowForModal = (id: string | null) => rows.find((r) => r.id === id) ?? null;
  const ledgerBatch = activeRowForModal(ledgerBatchId);
  const reconcileBatch = activeRowForModal(reconcileBatchId);
  const reconcileVariance =
    reconcileBatch && countedQty.trim() !== '' && Number.isFinite(Number(countedQty))
      ? Number(countedQty) - reconcileBatch.current
      : null;

  const demoLedgerRows = !isLive
    ? state.birdTransactions.filter((tx) => tx.batchId === ledgerBatchId)
    : [];

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-semibold text-slate-900">{t.batches.title}</h2>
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
            {(isLive ? selectedLiveFarm?.name : activeFarm.name) || 'No farm selected'} · Active
            birds:{' '}
            <span className="font-mono font-semibold text-slate-700">
              {formatNumberIN(totalLiveBirds)}
            </span>{' '}
            · Append-only bird stock ledger
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isLive && authFarms.length > 1 && (
            <select
              aria-label="Filter by farm"
              value={selectedLiveFarmId}
              onChange={(e) => setActiveFarmId(e.target.value)}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {authFarms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.common.search}
              className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg w-40 sm:w-48 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg">
            {(['all', 'active', 'closed'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === s
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s === 'all' ? t.common.all : s === 'active' ? t.common.active : t.common.closed}
              </button>
            ))}
          </div>

          {isLive && (
            <button
              type="button"
              onClick={() => void loadLiveBatches()}
              disabled={liveLoading}
              title="Refresh batches"
              className="p-2 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[38px] min-w-[38px] inline-flex items-center justify-center"
            >
              <RefreshCw className={`w-4 h-4 ${liveLoading ? 'animate-spin' : ''}`} />
            </button>
          )}

          {canManageBatches && (
            <button
              type="button"
              onClick={() => {
                resetModalErrors();
                setShowCreate(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Plus className="w-4 h-4" />
              <span>{t.batches.newBatch}</span>
            </button>
          )}
        </div>
      </div>

      {/* Live API Error Banner */}
      {isLive && liveError && (
        <div
          role="alert"
          className="px-4 py-3 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-3"
        >
          <span>{liveError}</span>
          <button
            type="button"
            onClick={() => void loadLiveBatches()}
            className="px-3 py-1 bg-white border border-red-200 rounded-lg text-red-700 hover:bg-red-100 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Batches Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {isLive && liveLoading && rows.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500 inline-flex items-center justify-center gap-2 w-full">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
            <span>Loading flock batches…</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">{t.common.noData}</p>
            {canManageBatches && (
              <button
                type="button"
                onClick={() => {
                  resetModalErrors();
                  setShowCreate(true);
                }}
                className="mt-3 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                {t.batches.newBatch}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">{t.batches.batchCode}</th>
                  <th className="py-3 px-4">{t.batches.breed}</th>
                  <th className="py-3 px-4">{t.batches.placementDate}</th>
                  <th className="py-3 px-4 text-right">{t.batches.openingCount}</th>
                  <th className="py-3 px-4 text-right">{t.batches.mortalityTotal}</th>
                  <th className="py-3 px-4 text-right">{t.batches.soldTotal}</th>
                  <th className="py-3 px-4 text-right">{t.batches.currentCount}</th>
                  <th className="py-3 px-4">{t.common.status}</th>
                  <th className="py-3 px-4 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((batch) => (
                  <tr key={batch.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {batch.batchCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{batch.breed}</div>
                      {batch.notes && (
                        <div className="text-xs text-slate-500 truncate max-w-[200px]">
                          {batch.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
                      {formatDateIN(batch.placementDate, lang)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatNumberIN(batch.openingQuantity)}
                      {batch.purchased > 0 && (
                        <span className="text-[11px] text-emerald-700 block">
                          +{formatNumberIN(batch.purchased)} added
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                      {formatNumberIN(batch.mortality)}{' '}
                      <span className="text-[11px] text-slate-400">({batch.mortalityRate}%)</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatNumberIN(batch.sold)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      <div>{formatNumberIN(batch.current)}</div>
                      <div className="text-[10px] font-medium flex justify-end gap-1.5 mt-0.5">
                        <span className="text-sky-800">M:{formatNumberIN(batch.sexCounts.male)}</span>
                        <span className="text-pink-800">F:{formatNumberIN(batch.sexCounts.female)}</span>
                        {batch.sexCounts.mixed + batch.sexCounts.chick > 0 && (
                          <span className="text-slate-400">
                            Mix:{formatNumberIN(batch.sexCounts.mixed + batch.sexCounts.chick)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium ${
                          batch.status === 'active' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {batch.status === 'active' ? t.common.active : t.common.closed}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {batch.status === 'active' && canRecordEvents && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                resetModalErrors();
                                setMortalityBatchId(batch.id);
                              }}
                              title={t.batches.recordMortality}
                              className="px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md inline-flex items-center gap-1"
                            >
                              <Skull className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">{t.batches.recordMortality}</span>
                            </button>
                            {isLive && (
                              <button
                                type="button"
                                onClick={() => {
                                  resetModalErrors();
                                  setAdditionBatchId(batch.id);
                                }}
                                title="Record bird addition / purchase"
                                className="px-2 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-md inline-flex items-center gap-1"
                              >
                                <PlusCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                        {batch.status === 'active' && canManageBatches && (
                          <>
                            {isLive && (
                              <button
                                type="button"
                                onClick={() => {
                                  resetModalErrors();
                                  setSplitDate(todayISO());
                                  const half = Math.floor(batch.current / 2);
                                  const hasExistingSplit =
                                    batch.sexCounts.male > 0 || batch.sexCounts.female > 0;
                                  setSplitMale(
                                    String(hasExistingSplit ? batch.sexCounts.male : half)
                                  );
                                  setSplitFemale(
                                    String(
                                      hasExistingSplit
                                        ? Math.max(0, batch.current - batch.sexCounts.male)
                                        : batch.current - half
                                    )
                                  );
                                  setSplitReason(
                                    lang === 'mr'
                                      ? '२ महिन्यांनंतर नर / मादी मोजणी'
                                      : '2-month maturity Male/Female count'
                                  );
                                  setSexSplitBatch(batch);
                                }}
                                title={
                                  lang === 'mr'
                                    ? 'नर / मादी संख्या सेट करा'
                                    : 'Set Male / Female split'
                                }
                                className="px-2 py-1 text-[11px] font-semibold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md whitespace-nowrap"
                              >
                                {lang === 'mr' ? 'M/F सेट' : 'Set M/F'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                resetModalErrors();
                                const candidates = isLive
                                  ? liveAllActiveBatches.filter((o) => o.id !== batch.id)
                                  : state.batches.filter(
                                      (o) => o.status === 'active' && o.id !== batch.id
                                    );
                                setTargetBatchId(candidates[0]?.id ?? '');
                                setTransferBatchId(batch.id);
                              }}
                              title={t.batches.transferBirds}
                              className="px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md inline-flex items-center gap-1"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                resetModalErrors();
                                setCountedQty(String(batch.current));
                                setReconcileBatchId(batch.id);
                              }}
                              title={t.batches.reconcileStock}
                              className="px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md inline-flex items-center gap-1"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void openLedgerModal(batch.id)}
                          title={t.batches.viewLedger}
                          className="px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md inline-flex items-center gap-1"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                        {canManageBatches && (
                          <button
                            type="button"
                            onClick={() => {
                              resetModalErrors();
                              setStatusReason(
                                batch.status === 'active'
                                  ? 'Cycle completed'
                                  : 'Reopened by authorized user'
                              );
                              setStatusModalBatch(batch);
                            }}
                            title={
                              batch.status === 'active'
                                ? t.batches.closeBatch
                                : t.batches.reopenBatch
                            }
                            className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md inline-flex items-center gap-1"
                          >
                            {batch.status === 'active' ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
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

      {/* Create Batch Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title={t.batches.newBatch}>
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.batchCode} *
              </label>
              <input
                type="text"
                required
                value={batchCode}
                disabled={submitting}
                onChange={(e) => setBatchCode(e.target.value)}
                placeholder="GAV-2026-04"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {formErrors.batchCode && (
                <p className="mt-1 text-xs text-red-700">{formErrors.batchCode}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.placementDate} *
              </label>
              <input
                type="date"
                required
                value={placementDate}
                disabled={submitting}
                onChange={(e) => setPlacementDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {formErrors.placementDate && (
                <p className="mt-1 text-xs text-red-700">{formErrors.placementDate}</p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.breed} *
              </label>
              <input
                type="text"
                required
                value={breed}
                disabled={submitting}
                onChange={(e) => setBreed(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {formErrors.breed && <p className="mt-1 text-xs text-red-700">{formErrors.breed}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.openingCount} *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={openingQuantity}
                disabled={submitting}
                onChange={(e) => setOpeningQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {formErrors.openingQuantity && (
                <p className="mt-1 text-xs text-red-700">{formErrors.openingQuantity}</p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 border border-slate-200 p-3">
            <div>
              <label className="block text-xs font-medium text-sky-900 mb-1">
                {lang === 'mr' ? 'नर संख्या (Male) — ऐच्छिक' : 'Male Count (Optional)'}
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={maleCount}
                disabled={submitting}
                onChange={(e) => {
                  setMaleCount(e.target.value);
                  const m = Number(e.target.value || 0);
                  const f = Number(femaleCount || 0);
                  if (m + f > 0) setOpeningQuantity(String(m + f));
                }}
                placeholder="e.g. 500"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
              {formErrors.maleCount && (
                <p className="mt-1 text-xs text-red-700">{formErrors.maleCount}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-pink-900 mb-1">
                {lang === 'mr' ? 'मादी संख्या (Female) — ऐच्छिक' : 'Female Count (Optional)'}
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={femaleCount}
                disabled={submitting}
                onChange={(e) => {
                  setFemaleCount(e.target.value);
                  const m = Number(maleCount || 0);
                  const f = Number(e.target.value || 0);
                  if (m + f > 0) setOpeningQuantity(String(m + f));
                }}
                placeholder="e.g. 500"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-600"
              />
              {formErrors.femaleCount && (
                <p className="mt-1 text-xs text-red-700">{formErrors.femaleCount}</p>
              )}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.common.notes}</label>
            <input
              type="text"
              value={notes}
              disabled={submitting}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Shed or source hatchery notes"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-70 rounded-lg inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t.common.save}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Mortality Modal */}
      <Modal
        open={Boolean(mortalityBatchId)}
        onClose={() => setMortalityBatchId(null)}
        title={t.batches.recordMortality}
        subtitle={
          mortalityBatchId
            ? `Available birds: ${activeRowForModal(mortalityBatchId)?.current ?? 0}`
            : undefined
        }
      >
        <form onSubmit={(e) => void handleMortality(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={mortDate}
                disabled={submitting}
                onChange={(e) => setMortDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.quantity} *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={mortQty}
                disabled={submitting}
                onChange={(e) => setMortQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
              {formErrors.quantity && (
                <p className="mt-1 text-xs text-red-700">{formErrors.quantity}</p>
              )}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {lang === 'mr' ? 'मरतूक प्रकार (नर / मादी) *' : `${t.batches.sexCategory} (M / F) *`}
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
                  disabled={submitting}
                  onClick={() => setMortSex(opt.id)}
                  className={`py-2 px-2 text-xs font-semibold rounded-lg border transition-colors ${
                    mortSex === opt.id
                      ? opt.active
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {lang === 'mr' ? opt.mr : opt.en}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.common.reason} *
            </label>
            <input
              type="text"
              required
              value={mortReason}
              disabled={submitting}
              onChange={(e) => setMortReason(e.target.value)}
              placeholder="e.g. Heat stress, predator, sudden weakness"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            {formErrors.reason && <p className="mt-1 text-xs text-red-700">{formErrors.reason}</p>}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setMortalityBatchId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-800 disabled:opacity-70 rounded-lg inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t.common.confirm}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Bird Addition / Purchase Modal */}
      <Modal
        open={Boolean(additionBatchId)}
        onClose={() => setAdditionBatchId(null)}
        title="Record Bird Addition / Purchase"
        subtitle={
          additionBatchId
            ? `Batch: ${activeRowForModal(additionBatchId)?.batchCode ?? ''} · Current: ${activeRowForModal(additionBatchId)?.current ?? 0}`
            : undefined
        }
      >
        <form onSubmit={(e) => void handleAddition(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={addDate}
                disabled={submitting}
                onChange={(e) => setAddDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.quantity} *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={addQty}
                disabled={submitting}
                onChange={(e) => setAddQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
              {formErrors.quantity && (
                <p className="mt-1 text-xs text-red-700">{formErrors.quantity}</p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.sexCategory}
              </label>
              <select
                value={addSex}
                disabled={submitting}
                onChange={(e) => setAddSex(e.target.value as SexCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="mixed">Mixed</option>
                <option value="female">Female (Hen)</option>
                <option value="male">Male (Rooster)</option>
                <option value="chick">Chick</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Source / Hatchery
              </label>
              <input
                type="text"
                value={addSource}
                disabled={submitting}
                onChange={(e) => setAddSource(e.target.value)}
                placeholder="e.g. Sahyadri Hatchery"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.common.reason} *
            </label>
            <input
              type="text"
              required
              value={addReason}
              disabled={submitting}
              onChange={(e) => setAddReason(e.target.value)}
              placeholder="e.g. Supplement flock lot with new chicks"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            {formErrors.reason && <p className="mt-1 text-xs text-red-700">{formErrors.reason}</p>}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setAdditionBatchId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-70 rounded-lg inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t.common.save}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal
        open={Boolean(transferBatchId)}
        onClose={() => setTransferBatchId(null)}
        title={t.batches.transferBirds}
        subtitle={
          transferBatchId
            ? `Available in source batch: ${activeRowForModal(transferBatchId)?.current ?? 0}`
            : undefined
        }
      >
        <form onSubmit={(e) => void handleTransfer(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.batches.targetBatch} *
            </label>
            <select
              required
              value={targetBatchId}
              disabled={submitting}
              onChange={(e) => setTargetBatchId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">Select destination batch</option>
              {transferDestinations.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode} · {b.breed}
                </option>
              ))}
            </select>
            {formErrors.targetBatchId && (
              <p className="mt-1 text-xs text-red-700">{formErrors.targetBatchId}</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={transferDate}
                disabled={submitting}
                onChange={(e) => setTransferDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.quantity} *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={transferQty}
                disabled={submitting}
                onChange={(e) => setTransferQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
              {formErrors.quantity && (
                <p className="mt-1 text-xs text-red-700">{formErrors.quantity}</p>
              )}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.common.reason} *
            </label>
            <input
              type="text"
              required
              value={transferReason}
              disabled={submitting}
              onChange={(e) => setTransferReason(e.target.value)}
              placeholder="e.g. Moving growers to layer shed"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setTransferBatchId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-70 rounded-lg inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t.common.confirm}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Physical Stock Reconciliation Modal */}
      <Modal
        open={Boolean(reconcileBatchId)}
        onClose={() => setReconcileBatchId(null)}
        title={t.batches.reconcileStock}
        subtitle="Records variance as an auditable adjustment without modifying prior ledger rows."
      >
        <form onSubmit={(e) => void handleReconcile(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <input
                type="date"
                required
                value={recDate}
                disabled={submitting}
                onChange={(e) => setRecDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.batches.countedQty} *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={countedQty}
                disabled={submitting}
                onChange={(e) => setCountedQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
              {reconcileVariance !== null && (
                <p
                  className={`mt-1 text-xs font-mono ${
                    reconcileVariance === 0
                      ? 'text-slate-500'
                      : reconcileVariance > 0
                        ? 'text-emerald-700'
                        : 'text-red-700'
                  }`}
                >
                  System: {reconcileBatch?.current} · Variance:{' '}
                  {reconcileVariance > 0 ? `+${reconcileVariance}` : reconcileVariance}
                </p>
              )}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.common.reason} *
            </label>
            <input
              type="text"
              required
              value={recReason}
              disabled={submitting}
              onChange={(e) => setRecReason(e.target.value)}
              placeholder="e.g. Monthly physical headcount audit"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setReconcileBatchId(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-70 rounded-lg inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t.common.save}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Close / Reopen Batch Confirmation Modal */}
      <Modal
        open={Boolean(statusModalBatch)}
        onClose={() => setStatusModalBatch(null)}
        title={
          statusModalBatch?.status === 'active'
            ? `${t.batches.closeBatch} — ${statusModalBatch.batchCode}`
            : `${t.batches.reopenBatch} — ${statusModalBatch?.batchCode ?? ''}`
        }
        subtitle={
          statusModalBatch?.status === 'active'
            ? 'Closed batches remain viewable in history and reject new transactions until reopened.'
            : 'Reopening restores normal stock transactions for this batch.'
        }
      >
        <form onSubmit={(e) => void handleStatusSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.common.reason} *
            </label>
            <input
              type="text"
              required
              value={statusReason}
              disabled={submitting}
              onChange={(e) => setStatusReason(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            {formErrors.reason && <p className="mt-1 text-xs text-red-700">{formErrors.reason}</p>}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setStatusModalBatch(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-70 rounded-lg inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t.common.confirm}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Bird Stock Ledger & Audit Modal */}
      <Modal
        open={Boolean(ledgerBatchId)}
        onClose={() => setLedgerBatchId(null)}
        title={`${t.batches.viewLedger} — ${ledgerBatch?.batchCode || ''}`}
        subtitle={ledgerBatch?.breed}
        maxWidth="2xl"
      >
        {isLive && canManageBatches && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg mb-4 w-fit">
            <button
              type="button"
              onClick={() => setLedgerTab('ledger')}
              className={`px-3 py-1 text-xs font-medium rounded-md ${
                ledgerTab === 'ledger' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Stock Ledger
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab('audit')}
              className={`px-3 py-1 text-xs font-medium rounded-md ${
                ledgerTab === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Audit Trail
            </button>
          </div>
        )}

        {ledgerTab === 'ledger' ? (
          isLive && liveLedgerLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">Loading ledger…</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                    <th className="py-2.5 px-3">{t.common.date}</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3 text-right">Delta</th>
                    {isLive && <th className="py-2.5 px-3 text-right">Balance</th>}
                    <th className="py-2.5 px-3">{t.common.reason}</th>
                    <th className="py-2.5 px-3">{t.common.actor}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(isLive ? liveLedgerRows : demoLedgerRows).map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateIN(tx.date, lang)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800 capitalize whitespace-nowrap">
                        {tx.type.replace('_', ' ')}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                          tx.signedDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {tx.signedDelta > 0 ? `+${tx.signedDelta}` : tx.signedDelta}
                      </td>
                      {isLive && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                          {'balanceAfter' in tx ? formatNumberIN(tx.balanceAfter) : '—'}
                        </td>
                      )}
                      <td className="py-2.5 px-3 text-slate-600">
                        {tx.reason}
                        {tx.sourceOrDestination ? ` · ${tx.sourceOrDestination}` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                        {tx.actorName}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : liveAuditLoading ? (
          <div className="py-8 text-center text-xs text-slate-500">Loading audit trail…</div>
        ) : liveAuditRows.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">No audit events recorded.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Summary</th>
                  <th className="py-2.5 px-3">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveAuditRows.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {ev.action}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {ev.summary}
                      {ev.reason ? (
                        <span className="block text-slate-500">Reason: {ev.reason}</span>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {ev.beforeCount ?? '—'} → {ev.afterCount ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
      {/* Set Male / Female Split Modal (after chicks grow ~2 months) */}
      <Modal
        open={Boolean(sexSplitBatch)}
        onClose={() => setSexSplitBatch(null)}
        title={
          lang === 'mr'
            ? `नर / मादी संख्या सेट करा — ${sexSplitBatch?.batchCode ?? ''}`
            : `Set Male / Female Split — ${sexSplitBatch?.batchCode ?? ''}`
        }
        subtitle={
          sexSplitBatch
            ? lang === 'mr'
              ? `सध्याचे एकूण जिवंत पक्षी: ${sexSplitBatch.current} (पक्षी संख्या बदलणार नाही, फक्त नर/मादी वेगळे होतील)`
              : `Total live birds: ${sexSplitBatch.current} (total stays unchanged; only Male/Female classification updates)`
            : undefined
        }
      >
        {sexSplitBatch && (() => {
          const mVal = Number(splitMale || 0);
          const fVal = Number(splitFemale || 0);
          const diff = sexSplitBatch.current - (mVal + fVal);
          return (
            <form onSubmit={(e) => void handleSetSexSplit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.common.date} *
                </label>
                <input
                  type="date"
                  required
                  value={splitDate}
                  disabled={submitting}
                  onChange={(e) => setSplitDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-sky-900 mb-1">
                    {lang === 'mr' ? 'नर संख्या (Male) *' : 'Male Count *'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={sexSplitBatch.current}
                    step={1}
                    required
                    value={splitMale}
                    disabled={submitting}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSplitMale(val);
                      const n = Number(val);
                      if (Number.isInteger(n) && n >= 0 && n <= sexSplitBatch.current) {
                        setSplitFemale(String(sexSplitBatch.current - n));
                      }
                    }}
                    className="w-full px-3 py-2.5 text-base font-mono font-bold text-sky-950 bg-sky-50/60 border border-sky-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-pink-900 mb-1">
                    {lang === 'mr' ? 'मादी संख्या (Female) *' : 'Female Count *'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={sexSplitBatch.current}
                    step={1}
                    required
                    value={splitFemale}
                    disabled={submitting}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSplitFemale(val);
                      const n = Number(val);
                      if (Number.isInteger(n) && n >= 0 && n <= sexSplitBatch.current) {
                        setSplitMale(String(sexSplitBatch.current - n));
                      }
                    }}
                    className="w-full px-3 py-2.5 text-base font-mono font-bold text-pink-950 bg-pink-50/60 border border-pink-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-600"
                  />
                </div>
              </div>

              <div
                className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between border ${
                  diff === 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                <span>
                  {lang === 'mr' ? 'नर + मादी एकूण:' : 'Male + Female Total:'}
                </span>
                <span className="font-mono font-bold">
                  {mVal + fVal} / {sexSplitBatch.current}
                </span>
              </div>

              {formErrors.maleCount && (
                <p className="text-xs font-medium text-red-700">{formErrors.maleCount}</p>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === 'mr' ? 'नोंद / कारण' : 'Reason / Note'}
                </label>
                <input
                  type="text"
                  value={splitReason}
                  disabled={submitting}
                  onChange={(e) => setSplitReason(e.target.value)}
                  placeholder={
                    lang === 'mr'
                      ? 'उदा. २ महिन्यांनंतर ओळख पटली'
                      : 'e.g. Identified Male/Female after 2 months'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setSexSplitBatch(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={submitting || diff !== 0}
                  className="px-4 py-2 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-60 rounded-lg inline-flex items-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{lang === 'mr' ? 'नर / मादी जतन करा' : 'Save M/F Split'}</span>
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>
    </div>
  );
};

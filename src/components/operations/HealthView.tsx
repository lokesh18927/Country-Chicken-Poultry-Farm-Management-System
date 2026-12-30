import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Check, Loader2, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';
import { BatchDto, batchesApi } from '../../services/batchesApi';
import { HealthEventDto, ReminderDto, operationsApi } from '../../services/operationsApi';
import { formatDateIN, todayISO } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

export const HealthView: React.FC = () => {
  const {
    state,
    lang,
    t,
    activeFarm,
    recordHealthEvent,
    createReminder,
    completeReminder,
    rescheduleReminder,
  } = useFarm();
  const { isAuthenticated, farms, activeFarmId } = useAuth();
  const isLive = isAuthenticated;
  const liveFarmId = activeFarmId ?? farms[0]?.id ?? '';

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [showRemModal, setShowRemModal] = useState(false);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);

  const [liveEvents, setLiveEvents] = useState<HealthEventDto[]>([]);
  const [liveReminders, setLiveReminders] = useState<ReminderDto[]>([]);
  const [liveBatches, setLiveBatches] = useState<BatchDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [batchId, setBatchId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState<HealthEventDto['category']>('vaccination');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [nextReminderDate, setNextReminderDate] = useState('');
  const [nextReminderTitle, setNextReminderTitle] = useState('');

  const [remTitle, setRemTitle] = useState('');
  const [remCat, setRemCat] = useState<ReminderDto['category']>('vaccination');
  const [remDueDate, setRemDueDate] = useState(todayISO());
  const [remBatchId, setRemBatchId] = useState('');

  const [newDueDate, setNewDueDate] = useState(todayISO());
  const [rescheduleReason, setRescheduleReason] = useState('');

  const loadData = useCallback(async () => {
    if (!isLive || !liveFarmId) return;
    setLoading(true);
    try {
      const [hRes, bRes] = await Promise.all([
        operationsApi.listHealth(liveFarmId),
        batchesApi.list({ farmId: liveFarmId }),
      ]);
      setLiveEvents(hRes.events);
      setLiveReminders(hRes.reminders);
      setLiveBatches(bRes.batches);
    } catch (e) {
      setFeedback({ ok: false, message: e instanceof ApiError ? e.message : 'Failed to load health data.' });
    } finally {
      setLoading(false);
    }
  }, [isLive, liveFarmId]);

  useEffect(() => {
    if (isLive) void loadData();
  }, [isLive, loadData]);

  const batchOptions = isLive
    ? liveBatches
    : state.batches.filter((b) => b.farmId === activeFarm.id);
  const activeBatches = batchOptions.filter((b) => b.status === 'active');
  const events = isLive ? liveEvents : state.healthEvents.filter((h) => h.farmId === activeFarm.id);
  const today = todayISO();
  const reminders: ReminderDto[] = isLive
    ? liveReminders
    : state.reminders
        .filter((r) => r.farmId === activeFarm.id)
        .map((r) => ({
          ...r,
          batchId: r.batchId ?? null,
          rescheduleReason: r.rescheduleReason ?? null,
          completedAt: r.completedAt ?? null,
          isOverdue: r.status !== 'completed' && r.dueDate < today,
        }));

  const batchCodeFor = (id: string | null) =>
    batchOptions.find((b) => b.id === id)?.batchCode ?? '—';

  const handleLogEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBatchId = batchId || activeBatches[0]?.id || '';
    if (!isLive) {
      const res = recordHealthEvent({
        batchId: targetBatchId,
        date,
        category,
        title,
        notes,
        nextReminderDate: nextReminderDate || undefined,
        nextReminderTitle: nextReminderTitle || undefined,
      });
      setFeedback(res);
      if (res.ok) {
        setShowLogModal(false);
        setTitle('');
        setNotes('');
        setNextReminderDate('');
        setNextReminderTitle('');
      }
      return;
    }

    setSubmitting(true);
    try {
      await operationsApi.createHealthEvent({
        farmId: liveFarmId,
        batchId: targetBatchId,
        date,
        category,
        title: title.trim(),
        notes: notes.trim() || title.trim(),
        nextReminderDate: nextReminderDate || undefined,
        nextReminderTitle: nextReminderTitle.trim() || undefined,
      });
      setFeedback({ ok: true, message: 'Health event saved.' });
      setShowLogModal(false);
      setTitle('');
      setNotes('');
      setNextReminderDate('');
      setNextReminderTitle('');
      await loadData();
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof ApiError ? err.message : 'Unable to save health event.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLive) {
      const res = createReminder({
        title: remTitle,
        category: remCat,
        dueDate: remDueDate,
        batchId: remBatchId || undefined,
      });
      setFeedback(res);
      if (res.ok) {
        setShowRemModal(false);
        setRemTitle('');
      }
      return;
    }

    setSubmitting(true);
    try {
      await operationsApi.createReminder({
        farmId: liveFarmId,
        title: remTitle.trim(),
        category: remCat,
        dueDate: remDueDate,
        batchId: remBatchId || undefined,
      });
      setFeedback({ ok: true, message: 'Reminder scheduled.' });
      setShowRemModal(false);
      setRemTitle('');
      await loadData();
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof ApiError ? err.message : 'Unable to save reminder.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async (id: string) => {
    if (!isLive) {
      setFeedback(completeReminder(id));
      return;
    }
    try {
      await operationsApi.completeReminder(id);
      setFeedback({ ok: true, message: 'Reminder marked completed.' });
      await loadData();
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof ApiError ? err.message : 'Unable to update reminder.' });
    }
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleId) return;
    if (!isLive) {
      const res = rescheduleReminder(rescheduleId, newDueDate, rescheduleReason);
      setFeedback(res);
      if (res.ok) {
        setRescheduleId(null);
        setRescheduleReason('');
      }
      return;
    }
    setSubmitting(true);
    try {
      await operationsApi.rescheduleReminder(rescheduleId, newDueDate, rescheduleReason.trim());
      setFeedback({ ok: true, message: 'Reminder rescheduled.' });
      setRescheduleId(null);
      setRescheduleReason('');
      await loadData();
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof ApiError ? err.message : 'Unable to reschedule reminder.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Safety Disclaimer (FR-HEALTH-04) */}
      <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-2.5 text-xs text-slate-600">
        <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <span>
          Records below are farm-entered operational logs only. DeshiFlock does not provide automated
          veterinary diagnosis or medication dosage recommendations.
        </span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{t.nav.health}</h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                isLive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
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
              onClick={() => void loadData()}
              className="p-2 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[38px]"
              aria-label="Refresh health logs"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowRemModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg min-h-[38px]"
          >
            <CalendarClock className="w-4 h-4 text-emerald-700" />
            <span>Schedule Reminder</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setBatchId(activeBatches[0]?.id ?? '');
              setShowLogModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            <span>Log Health Event</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Reminders */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Reminders & Schedules</h3>
            <span className="text-xs font-mono text-slate-500">
              {reminders.filter((r) => r.status !== 'completed').length} pending
            </span>
          </div>
          {reminders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{t.common.noData}</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {reminders.map((rem) => (
                <div key={rem.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-sm font-medium ${rem.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {rem.title}
                      </span>
                      {rem.isOverdue && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                          OVERDUE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Due: <span className="font-mono">{formatDateIN(rem.dueDate, lang)}</span> ·{' '}
                      <span className="capitalize">{rem.category.replace('_', ' ')}</span>
                      {rem.batchId ? ` · ${batchCodeFor(rem.batchId)}` : ''}
                    </p>
                    {rem.rescheduleReason && (
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Rescheduled: {rem.rescheduleReason}
                      </p>
                    )}
                  </div>
                  {rem.status !== 'completed' && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleComplete(rem.id)}
                        title="Mark completed"
                        className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewDueDate(rem.dueDate);
                          setRescheduleId(rem.id);
                        }}
                        title="Reschedule"
                        className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
                      >
                        <CalendarClock className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Health Event Log */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Health & Vaccination Log</h3>
            <span className="text-xs font-mono text-slate-500">{events.length} entries</span>
          </div>
          {events.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{t.common.noData}</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {events.map((ev) => (
                <div key={ev.id} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900">{ev.title}</span>
                    <span className="text-xs font-mono text-slate-500">
                      {formatDateIN(ev.date, lang)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{ev.notes}</p>
                  <p className="text-[11px] text-slate-400 mt-1 capitalize">
                    {ev.category} · {batchCodeFor(ev.batchId)} · {ev.actorName}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Log Health Event Modal */}
      <Modal open={showLogModal} onClose={() => setShowLogModal(false)} title="Log Health / Vaccination Event">
        <form onSubmit={(e) => void handleLogEvent(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Batch *</label>
              <select
                required
                value={batchId || activeBatches[0]?.id || ''}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {activeBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as HealthEventDto['category'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="vaccination">Vaccination</option>
                <option value="deworming">Deworming</option>
                <option value="supplement">Supplement</option>
                <option value="observation">Observation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Ranikhet LaSota Dose"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Next Reminder Date</label>
              <input
                type="date"
                value={nextReminderDate}
                onChange={(e) => setNextReminderDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reminder Title</label>
              <input
                type="text"
                value={nextReminderTitle}
                onChange={(e) => setNextReminderTitle(e.target.value)}
                placeholder="Optional follow-up title"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setShowLogModal(false)} className="px-4 py-2 text-sm text-slate-700 rounded-lg hover:bg-slate-100">
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg inline-flex items-center gap-2 disabled:opacity-70"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t.common.save}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Schedule Reminder Modal */}
      <Modal open={showRemModal} onClose={() => setShowRemModal(false)} title="Schedule Farm Reminder">
        <form onSubmit={(e) => void handleCreateReminder(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
            <input
              type="text"
              required
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={remCat}
                onChange={(e) => setRemCat(e.target.value as ReminderDto['category'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="vaccination">Vaccination</option>
                <option value="fodder_harvest">Fodder Harvest</option>
                <option value="stock_check">Stock Check</option>
                <option value="general">General</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={remDueDate}
                onChange={(e) => setRemDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Batch (optional)</label>
            <select
              value={remBatchId}
              onChange={(e) => setRemBatchId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">All batches / general</option>
              {activeBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setShowRemModal(false)} className="px-4 py-2 text-sm text-slate-700 rounded-lg hover:bg-slate-100">
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Reminder Modal */}
      <Modal open={Boolean(rescheduleId)} onClose={() => setRescheduleId(null)} title="Reschedule Reminder">
        <form onSubmit={(e) => void handleReschedule(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">New Due Date *</label>
            <input
              type="date"
              required
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason *</label>
            <input
              type="text"
              required
              value={rescheduleReason}
              onChange={(e) => setRescheduleReason(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setRescheduleId(null)} className="px-4 py-2 text-sm text-slate-700 rounded-lg hover:bg-slate-100">
              {t.common.cancel}
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg">
              {t.common.confirm}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

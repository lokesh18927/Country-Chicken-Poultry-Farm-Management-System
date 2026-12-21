import React, { useState } from 'react';
import { CalendarClock, Check, Plus, ShieldAlert } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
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

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [showRemModal, setShowRemModal] = useState(false);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);

  const activeBatches = state.batches.filter(
    (b) => b.farmId === activeFarm.id && b.status === 'active'
  );

  // Health Event Form
  const [batchId, setBatchId] = useState(activeBatches[0]?.id || '');
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState<'vaccination' | 'deworming' | 'supplement' | 'observation'>(
    'vaccination'
  );
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [nextReminderDate, setNextReminderDate] = useState('');
  const [nextReminderTitle, setNextReminderTitle] = useState('');

  // Reminder Form
  const [remTitle, setRemTitle] = useState('');
  const [remCat, setRemCat] = useState<'vaccination' | 'fodder_harvest' | 'stock_check' | 'general'>(
    'vaccination'
  );
  const [remDueDate, setRemDueDate] = useState(todayISO());
  const [remBatchId, setRemBatchId] = useState('');

  // Reschedule Form
  const [newDueDate, setNewDueDate] = useState(todayISO());
  const [rescheduleReason, setRescheduleReason] = useState('');

  const farmEvents = state.healthEvents.filter((h) => h.farmId === activeFarm.id);
  const farmReminders = state.reminders.filter((r) => r.farmId === activeFarm.id);
  const today = todayISO();

  const handleLogEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordHealthEvent({
      batchId: batchId || activeBatches[0]?.id || '',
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
  };

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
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
  };

  const handleReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleId) return;
    const res = rescheduleReminder(rescheduleId, newDueDate, rescheduleReason);
    setFeedback(res);
    if (res.ok) {
      setRescheduleId(null);
      setRescheduleReason('');
    }
  };

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Mandatory Non-Diagnostic Disclaimer (FR-HEALTH-04) */}
      <div className="flex items-start gap-3 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <span>{t.health.disclaimer}</span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.health.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{activeFarm.name}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRemModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg min-h-[40px]"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>{t.health.scheduleReminder}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setBatchId(activeBatches[0]?.id || '');
              setShowLogModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>{t.health.logEvent}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Scheduled Reminders */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Vaccination & Farm Task Reminders
          </h3>
          {farmReminders.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">{t.common.noData}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {farmReminders.map((r) => {
                const isOverdue = r.status === 'pending' && r.dueDate < today;
                const isDueToday = r.status === 'pending' && r.dueDate === today;
                return (
                  <div key={r.id} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium ${
                            r.status === 'completed'
                              ? 'text-slate-400 line-through'
                              : 'text-slate-900'
                          }`}
                        >
                          {r.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {formatDateIN(r.dueDate, lang)} · {r.category.replace('_', ' ')}
                        </div>
                        {r.rescheduleReason && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Rescheduled: {r.rescheduleReason}
                          </div>
                        )}
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          r.status === 'completed'
                            ? 'text-emerald-700'
                            : isOverdue
                            ? 'text-red-700'
                            : isDueToday
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {r.status === 'completed'
                          ? t.health.complete
                          : isOverdue
                          ? t.health.overdue
                          : isDueToday
                          ? t.health.dueToday
                          : t.health.upcoming}
                      </span>
                    </div>
                    {r.status === 'pending' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setFeedback(completeReminder(r.id))}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md"
                        >
                          <Check className="w-3 h-3" />
                          <span>{t.health.complete}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewDueDate(r.dueDate);
                            setRescheduleId(r.id);
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                        >
                          {t.health.reschedule}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Health Event Log */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Recorded Health & Vaccine Log</h3>
          </div>
          {farmEvents.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">{t.common.noData}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{t.common.date}</th>
                    <th className="py-2.5 px-4">{t.common.batch}</th>
                    <th className="py-2.5 px-4">Event / Category</th>
                    <th className="py-2.5 px-4">{t.common.actor}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {farmEvents.map((ev) => {
                    const batch = state.batches.find((b) => b.id === ev.batchId);
                    return (
                      <tr key={ev.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatDateIN(ev.date, lang)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {batch?.batchCode || '—'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm font-medium text-slate-900">{ev.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            <span className="capitalize">{ev.category}</span>
                            {ev.notes ? ` · ${ev.notes}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">{ev.actorName}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Log Health Event Modal */}
      <Modal
        open={showLogModal}
        onClose={() => setShowLogModal(false)}
        title={t.health.logEvent}
      >
        <form onSubmit={handleLogEvent} className="space-y-4">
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
                    {b.batchCode} ({b.breed})
                  </option>
                ))}
              </select>
            </div>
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
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="vaccination">Vaccination</option>
                <option value="deworming">Deworming</option>
                <option value="supplement">Vitamin / Supplement</option>
                <option value="observation">General Observation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. R2B Booster"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t.common.notes}</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Farm-entered operational details"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Optional Next Reminder Date
              </label>
              <input
                type="date"
                value={nextReminderDate}
                onChange={(e) => setNextReminderDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Next Reminder Title
              </label>
              <input
                type="text"
                value={nextReminderTitle}
                onChange={(e) => setNextReminderTitle(e.target.value)}
                placeholder="e.g. Next booster due"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowLogModal(false)}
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

      {/* Schedule Reminder Modal */}
      <Modal
        open={showRemModal}
        onClose={() => setShowRemModal(false)}
        title={t.health.scheduleReminder}
      >
        <form onSubmit={handleCreateReminder} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
            <input
              type="text"
              required
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="e.g. Ranikhet Booster — Batch GAV-2026-01"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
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
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={remCat}
                onChange={(e) => setRemCat(e.target.value as typeof remCat)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="vaccination">Vaccination</option>
                <option value="fodder_harvest">Fodder Harvest</option>
                <option value="stock_check">Stock Check</option>
                <option value="general">General Task</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Batch (Optional)
            </label>
            <select
              value={remBatchId}
              onChange={(e) => setRemBatchId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="">All / Farm-level</option>
              {activeBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowRemModal(false)}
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

      {/* Reschedule Reminder Modal */}
      <Modal
        open={Boolean(rescheduleId)}
        onClose={() => setRescheduleId(null)}
        title={t.health.reschedule}
      >
        <form onSubmit={handleReschedule} className="space-y-4">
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
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.common.reason} *
            </label>
            <input
              type="text"
              required
              value={rescheduleReason}
              onChange={(e) => setRescheduleReason(e.target.value)}
              placeholder="e.g. Vaccine shipment arriving tomorrow"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setRescheduleId(null)}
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
    </div>
  );
};

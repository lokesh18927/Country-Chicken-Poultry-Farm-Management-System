import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';
import { ContactDto, operationsApi } from '../../services/operationsApi';
import { formatINR } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

export const ContactsView: React.FC = () => {
  const { state, t, activeFarm, createContact } = useFarm();
  const { isAuthenticated, farms, activeFarmId } = useAuth();
  const isLive = isAuthenticated;
  const liveFarmId = activeFarmId ?? farms[0]?.id ?? '';

  const [kindFilter, setKindFilter] = useState<'all' | 'customer' | 'supplier'>('all');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [liveContacts, setLiveContacts] = useState<ContactDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [kind, setKind] = useState<'customer' | 'supplier'>('customer');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstOrNote, setGstOrNote] = useState('');

  const loadContacts = useCallback(async () => {
    if (!isLive || !liveFarmId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await operationsApi.listContacts(
        liveFarmId,
        kindFilter === 'all' ? undefined : kindFilter,
        search.trim() || undefined
      );
      setLiveContacts(res.contacts);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Failed to load contacts.');
    } finally {
      setLoading(false);
    }
  }, [isLive, liveFarmId, kindFilter, search]);

  useEffect(() => {
    if (isLive) void loadContacts();
  }, [isLive, loadContacts]);

  const demoContacts = state.contacts
    .filter((c) => {
      if (c.farmId !== activeFarm.id) return false;
      if (kindFilter !== 'all' && c.kind !== kindFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          (c.address || '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .map((c) => ({
      ...c,
      address: c.address ?? null,
      gstOrNote: c.gstOrNote ?? null,
      totalSalesAmount: state.sales
        .filter((s) => s.customerId === c.id && s.invoiceStatus === 'confirmed')
        .reduce((sum, s) => sum + s.totalAmount, 0),
    }));

  const rows = isLive ? liveContacts : demoContacts;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLive) {
      const res = createContact({ kind, name, phone, address, gstOrNote });
      setFeedback(res);
      if (res.ok) {
        setShowAdd(false);
        setName('');
        setPhone('');
        setAddress('');
        setGstOrNote('');
      }
      return;
    }

    setSubmitting(true);
    try {
      await operationsApi.createContact({
        farmId: liveFarmId,
        kind,
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim() || undefined,
        gstOrNote: gstOrNote.trim() || undefined,
      });
      setFeedback({ ok: true, message: `Added ${kind} "${name.trim()}".` });
      setShowAdd(false);
      setName('');
      setPhone('');
      setAddress('');
      setGstOrNote('');
      await loadContacts();
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof ApiError ? err.message : 'Unable to save contact.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{t.nav.contacts}</h2>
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

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg">
            {(['all', 'customer', 'supplier'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                  kindFilter === k
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {k === 'all' ? t.common.all : `${k}s`}
              </button>
            ))}
          </div>

          {isLive && (
            <button
              type="button"
              onClick={() => void loadContacts()}
              className="p-2 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[38px]"
              aria-label="Refresh contacts"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Contact</span>
          </button>
        </div>
      </div>

      {isLive && loadError && (
        <div role="alert" className="px-4 py-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl flex justify-between items-center">
          <span>{loadError}</span>
          <button type="button" onClick={() => void loadContacts()} className="underline">
            Retry
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {isLive && loading && rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 inline-flex items-center gap-2 justify-center w-full">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
            <span>Loading contacts…</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">{t.common.noData}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4">GST / Note</th>
                  <th className="py-3 px-4 text-right">Confirmed Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-medium capitalize px-2 py-0.5 rounded-full ${
                          c.kind === 'customer'
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {c.kind}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{c.phone}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{c.address || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">{c.gstOrNote || '—'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                      {c.kind === 'customer' ? formatINR(c.totalSalesAmount) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Customer or Supplier">
        <form onSubmit={(e) => void handleAdd(e)} className="space-y-4">
          <div className="flex gap-2">
            {(['customer', 'supplier'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`flex-1 py-2 text-xs font-medium rounded-lg border capitalize ${
                  kind === k
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Name *</label>
            <input
              type="text"
              required
              value={name}
              disabled={submitting}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone *</label>
            <input
              type="tel"
              required
              value={phone}
              disabled={submitting}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              type="text"
              value={address}
              disabled={submitting}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">GST / Note</label>
            <input
              type="text"
              value={gstOrNote}
              disabled={submitting}
              onChange={(e) => setGstOrNote(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm text-slate-700 rounded-lg hover:bg-slate-100">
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
    </div>
  );
};

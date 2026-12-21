import React, { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { formatINR } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

export const ContactsView: React.FC = () => {
  const { state, t, activeFarm, createContact } = useFarm();

  const [kindFilter, setKindFilter] = useState<'all' | 'customer' | 'supplier'>('all');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [kind, setKind] = useState<'customer' | 'supplier'>('customer');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstOrNote, setGstOrNote] = useState('');

  const contacts = state.contacts.filter((c) => {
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
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createContact({ kind, name, phone, address, gstOrNote });
    setFeedback(res);
    if (res.ok) {
      setShowAdd(false);
      setName('');
      setPhone('');
      setAddress('');
      setGstOrNote('');
    }
  };

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.nav.contacts}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{activeFarm.name}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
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

          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Contact</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {contacts.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">{t.common.noData}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Mobile / Phone</th>
                  <th className="py-3 px-4">Address / Notes</th>
                  <th className="py-3 px-4 text-right">Recorded Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contacts.map((c) => {
                  const volume =
                    c.kind === 'customer'
                      ? state.sales
                          .filter(
                            (s) => s.customerId === c.id && s.invoiceStatus === 'confirmed'
                          )
                          .reduce((sum, s) => sum + s.totalAmount, 0)
                      : state.inventoryTransactions
                          .filter((tx) => tx.supplierId === c.id && tx.type === 'purchase')
                          .reduce((sum, tx) => sum + tx.totalCost, 0);

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900">{c.name}</td>
                      <td className="py-3 px-4 text-xs capitalize text-slate-600">{c.kind}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">{c.phone}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {c.address || '—'}
                        {c.gstOrNote ? ` · ${c.gstOrNote}` : ''}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(volume)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Customer or Supplier">
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type *</label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as 'customer' | 'supplier')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="customer">Customer</option>
                <option value="supplier">Supplier</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Phone / Mobile *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes / GSTIN</label>
            <input
              type="text"
              value={gstOrNote}
              onChange={(e) => setGstOrNote(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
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

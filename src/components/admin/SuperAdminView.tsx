import React, { useState } from 'react';
import { Eye, Lock, ShieldCheck, Unlock } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { TenantAccount } from '../../types/poultry';
import { formatDateIN } from '../../utils/formatters';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

export const SuperAdminView: React.FC = () => {
  const { state, lang, toggleTenantStatus, updateTenantLicense, logSupportInspection } = useFarm();

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<TenantAccount | null>(null);
  const [suspendReason, setSuspendReason] = useState('');

  const [inspectTarget, setInspectTarget] = useState<TenantAccount | null>(null);
  const [inspectReason, setInspectReason] = useState('');
  const [authorizedMetadata, setAuthorizedMetadata] = useState<TenantAccount | null>(null);

  const activeCount = state.tenants.filter((t) => t.status === 'active').length;
  const totalFarms = state.tenants.reduce((s, t) => s + t.farmCount, 0);

  const handleToggleTenant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    const res = toggleTenantStatus(suspendTarget.id, suspendReason);
    setFeedback(res);
    if (res.ok) {
      setSuspendTarget(null);
      setSuspendReason('');
    }
  };

  const handleInspectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectTarget || !inspectReason.trim()) return;
    logSupportInspection(inspectTarget.id, inspectReason);
    setAuthorizedMetadata(inspectTarget);
    setInspectTarget(null);
    setInspectReason('');
  };

  return (
    <div className="space-y-6">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Privacy & Tenant Isolation Boundary Notice (FR-ADMIN-02) */}
      <div className="flex items-start gap-3 px-4 py-3 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700">
        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <span>
          Platform Control Plane: Aggregate operational metrics and tenant licensing are visible.
          Tenant farm business ledgers remain isolated unless explicit break-glass support reason is
          logged.
        </span>
      </div>

      {/* Aggregate Platform Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Registered Farm Tenants</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {state.tenants.length}
          </div>
          <div className="text-xs text-emerald-700 mt-1">{activeCount} active</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Provisioned Farm Units</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {totalFarms}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Commercial Entitlement Model</div>
          <div className="text-sm font-semibold text-slate-900 mt-2">One-Time Licence First</div>
          <div className="text-xs text-amber-700 mt-1">
            Subscription tiers pending commercial confirmation
          </div>
        </div>
      </div>

      {/* Tenant Registry & License Entitlements */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Tenant Lifecycle & License Entitlements
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Tenant Organization</th>
                <th className="py-3 px-4">Owner / District</th>
                <th className="py-3 px-4">License Entitlement</th>
                <th className="py-3 px-4">License Status</th>
                <th className="py-3 px-4">Tenant Status</th>
                <th className="py-3 px-4 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.tenants.map((ten) => (
                <tr key={ten.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-medium text-slate-900">
                    {ten.name}
                    <div className="text-xs text-slate-500 font-mono">
                      {ten.farmCount} farms · Since {formatDateIN(ten.licenseEffectiveDate, lang)}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">
                    {ten.ownerName}
                    <div className="text-slate-500">{ten.district}</div>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      aria-label={`License type for ${ten.name}`}
                      value={ten.licenseType}
                      onChange={(e) =>
                        setFeedback(
                          updateTenantLicense(
                            ten.id,
                            e.target.value as TenantAccount['licenseType'],
                            ten.licenseStatus
                          )
                        )
                      }
                      className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                    >
                      <option value="one_time_lifetime">One-Time Lifetime</option>
                      <option value="one_time_annual_support">One-Time + Annual Support</option>
                      <option value="trial">Pilot Trial</option>
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      aria-label={`License status for ${ten.name}`}
                      value={ten.licenseStatus}
                      onChange={(e) =>
                        setFeedback(
                          updateTenantLicense(
                            ten.id,
                            ten.licenseType,
                            e.target.value as TenantAccount['licenseStatus']
                          )
                        )
                      }
                      className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                    >
                      <option value="active">Active</option>
                      <option value="pending_review">Pending Review</option>
                      <option value="expired">Expired</option>
                    </select>
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold capitalize">
                    <span
                      className={ten.status === 'active' ? 'text-emerald-700' : 'text-red-700'}
                    >
                      {ten.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectTarget(ten)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Diagnostics</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSuspendTarget(ten)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                          ten.status === 'active'
                            ? 'text-red-700 hover:bg-red-50'
                            : 'text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {ten.status === 'active' ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>Suspend</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Suspend/Restore Tenant Modal */}
      <Modal
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        title={
          suspendTarget?.status === 'active'
            ? `Suspend Tenant — ${suspendTarget.name}`
            : `Restore Tenant — ${suspendTarget?.name || ''}`
        }
      >
        <form onSubmit={handleToggleTenant} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Audited Reason *
            </label>
            <input
              type="text"
              required
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="e.g. License expired / customer request"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setSuspendTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
            >
              Confirm Action
            </button>
          </div>
        </form>
      </Modal>

      {/* Support Diagnostic Authorization Modal */}
      <Modal
        open={Boolean(inspectTarget)}
        onClose={() => setInspectTarget(null)}
        title="Authorize Support Diagnostic Access"
        subtitle="FR-ADMIN-02: Accessing tenant metadata requires an explicit logged support reason."
      >
        <form onSubmit={handleInspectSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Support Ticket / Reason *
            </label>
            <input
              type="text"
              required
              value={inspectReason}
              onChange={(e) => setInspectReason(e.target.value)}
              placeholder="e.g. Ticket #SUP-104 — Owner requested invoice sync check"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setInspectTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Log & View Metadata
            </button>
          </div>
        </form>
      </Modal>

      {/* Diagnostic Metadata Result Modal */}
      <Modal
        open={Boolean(authorizedMetadata)}
        onClose={() => setAuthorizedMetadata(null)}
        title={`Diagnostic Metadata — ${authorizedMetadata?.name || ''}`}
      >
        {authorizedMetadata && (
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Tenant ID</span>
              <span className="font-mono text-slate-900">{authorizedMetadata.id}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Owner Contact</span>
              <span className="font-mono text-slate-900">{authorizedMetadata.phone}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">License Status</span>
              <span className="font-mono text-slate-900">
                {authorizedMetadata.licenseType} ({authorizedMetadata.licenseStatus})
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-500">Created At</span>
              <span className="font-mono text-slate-900">
                {formatDateIN(authorizedMetadata.createdAt, lang)}
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { useFarm } from '../../context/FarmContext';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS } from '../../i18n/translations';
import { ApiError } from '../../services/apiClient';
import {
  OrganizationAuditEventDto,
  organizationApi,
} from '../../services/organizationApi';
import { NotificationDto, operationsApi } from '../../services/operationsApi';
import { formatDateTimeIN } from '../../utils/formatters';

export const NotificationsAuditView: React.FC = () => {
  const { state, lang, activeFarm, activeUser, markNotificationRead, dismissNotification } =
    useFarm();
  const { isAuthenticated, activeRole, memberships, activeTenant, switchTenant, activeFarmId, farms } = useAuth();
  const liveFarmId = activeFarmId ?? farms[0]?.id ?? '';

  const [tab, setTab] = useState<'alerts' | 'audit'>('alerts');

  // ----- Live audit trail & notifications -----
  const [events, setEvents] = useState<OrganizationAuditEventDto[] | null>(null);
  const [liveNotifications, setLiveNotifications] = useState<NotificationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const isPlatformAdmin = isAuthenticated && activeRole === 'super_admin';

  const reloadNotifications = useCallback(async () => {
    if (!isAuthenticated || isPlatformAdmin || !liveFarmId) {
      setLiveNotifications([]);
      return;
    }
    try {
      const res = await operationsApi.listNotifications(liveFarmId);
      setLiveNotifications(res.notifications);
    } catch {
      setLiveNotifications([]);
    }
  }, [isAuthenticated, isPlatformAdmin, liveFarmId]);

  const reloadAudit = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = isPlatformAdmin
        ? await organizationApi.listPlatformAuditEvents(100)
        : await organizationApi.listTenantAuditEvents(100);
      setEvents(result.events);
    } catch (error) {
      setLoadError(
        error instanceof ApiError ? error.message : 'Failed to load the audit trail.'
      );
    } finally {
      setLoading(false);
    }
  }, [isPlatformAdmin]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void reloadAudit();
    void reloadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, activeTenant?.id, liveFarmId]);

  const alerts = isAuthenticated
    ? liveNotifications
    : state.notifications.filter(
        (n) => (activeUser.role === 'super_admin' || n.farmId === activeFarm.id) && !n.dismissed
      );

  const audits = state.auditEvents.filter(
    (a) => activeUser.role === 'super_admin' || a.farmId === activeFarm.id || !a.farmId
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            In-App Notifications & Audit Trail
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Append-only accountability log & active operational alerts
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAuthenticated && memberships.length > 1 && (
            <select
              aria-label="Select active organization"
              value={activeTenant?.id ?? ''}
              onChange={(e) => void switchTenant(e.target.value)}
              className="max-w-[220px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg"
            >
              {memberships.map((m) => (
                <option key={m.tenantId} value={m.tenantId}>
                  {m.tenantName}
                </option>
              ))}
            </select>
          )}
          <div className="flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('alerts')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                tab === 'alerts' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Active Alerts ({alerts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                tab === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Audit Log ({isAuthenticated ? events?.length ?? 0 : audits.length})
            </button>
          </div>
        </div>
      </div>

      {tab === 'alerts' ? (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {alerts.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">No active alerts.</p>
          ) : (
            alerts.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 ${
                  !n.read ? 'bg-amber-50/30' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      n.severity === 'critical' ? 'text-red-600' : 'text-amber-600'
                    }`}
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{n.message}</div>
                    <div className="text-[11px] text-slate-400 font-mono mt-1">
                      {formatDateTimeIN(n.createdAt, lang)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isAuthenticated) {
                          void operationsApi.readNotification(n.id).then(reloadNotifications);
                        } else {
                          markNotificationRead(n.id);
                        }
                      }}
                      title="Mark read"
                      className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (isAuthenticated) {
                        void operationsApi.dismissNotification(n.id).then(reloadNotifications);
                      } else {
                        dismissNotification(n.id);
                      }
                    }}
                    title="Dismiss"
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : isAuthenticated ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loading && <p className="p-6 text-sm text-slate-500">Loading audit trail…</p>}
          {loadError && (
            <p className="p-6 text-sm text-red-700">{loadError}</p>
          )}
          {!loading && !loadError && events && events.length === 0 && (
            <p className="p-8 text-sm text-slate-500 text-center">
              No audit events recorded yet for this scope.
            </p>
          )}
          {!loading && events && events.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left font-semibold text-slate-600">
                    <th className="py-3 px-4">Timestamp (IST)</th>
                    <th className="py-3 px-4">Actor & Role</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Entity</th>
                    <th className="py-3 px-4">Summary & Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {events.map((event) => (
                    <tr key={event.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatDateTimeIN(event.createdAt, lang)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {event.actorName ?? 'System'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {event.actorRole ? ROLE_LABELS[event.actorRole][lang] : 'platform'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {event.action}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {event.entity ?? '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {event.summary ?? '—'}
                        {event.reason && (
                          <div className="text-[11px] text-amber-700 mt-0.5">
                            Reason: {event.reason}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left font-semibold text-slate-600">
                  <th className="py-3 px-4">Timestamp (IST)</th>
                  <th className="py-3 px-4">Actor & Role</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Entity</th>
                  <th className="py-3 px-4">Summary & Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audits.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTimeIN(a.timestamp, lang)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{a.actorName}</div>
                      <div className="text-[11px] text-slate-500">{a.actorRole}</div>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                      {a.action}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {a.entity}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {a.summary}
                      {a.reason && (
                        <div className="text-[11px] text-amber-700 mt-0.5">
                          Reason: {a.reason}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

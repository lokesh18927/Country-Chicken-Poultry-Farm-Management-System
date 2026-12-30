import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bird,
  Building2,
  CheckCircle2,
  Eye,
  Lock,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useFarm } from '../../context/FarmContext';
import { useAuth } from '../../context/AuthContext';
import { formatDateIN, formatNumberIN } from '../../utils/formatters';
import { ApiError } from '../../services/apiClient';
import {
  PlatformFarmDto,
  PlatformOverviewDto,
  organizationApi,
} from '../../services/organizationApi';
import { Modal } from '../common/Modal';

export const SuperAdminView: React.FC = () => {
  const { state, lang } = useFarm();
  const { isAuthenticated } = useAuth();

  const [farms, setFarms] = useState<PlatformFarmDto[]>([]);
  const [overview, setOverview] = useState<PlatformOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [search, setSearch] = useState('');
  const [selectedFarm, setSelectedFarm] = useState<PlatformFarmDto | null>(null);

  const reloadPlatform = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [farmsRes, overviewRes] = await Promise.all([
        organizationApi.listPlatformFarms(),
        organizationApi.platformOverview(),
      ]);
      setFarms(farmsRes.farms);
      setOverview(overviewRes);
    } catch (error) {
      setLoadError(
        error instanceof ApiError ? error.message : 'Failed to load read-only admin dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      void reloadPlatform();
    }
  }, [isAuthenticated, reloadPlatform]);

  const filteredFarms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return farms.filter((f) => {
      if (statusFilter === 'active' && f.tenantStatus !== 'active') return false;
      if (statusFilter === 'inactive' && f.tenantStatus === 'active') return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.tenantName.toLowerCase().includes(q) ||
        f.ownerName.toLowerCase().includes(q) ||
        (f.ownerEmail ?? '').toLowerCase().includes(q) ||
        (f.ownerPhone ?? '').toLowerCase().includes(q) ||
        f.district.toLowerCase().includes(q) ||
        f.location.toLowerCase().includes(q)
      );
    });
  }, [farms, statusFilter, search]);

  const L =
    lang === 'mr'
      ? {
          badge: 'फक्त पाहण्यासाठी (Read-Only)',
          title: 'अ‍ॅडमिन डॅशबोर्ड',
          subtitle: 'सर्व नोंदणीकृत फार्म्सची माहिती, सक्रिय/निष्क्रिय स्थिती व पक्ष्यांची संख्या.',
          readOnlyNotice:
            'हा डॅशबोर्ड पूर्णपणे Read-Only आहे. अ‍ॅडमिन कोणताही डेटा जोडू, संपादित करू किंवा हटवू शकत नाही.',
          totalFarms: 'एकूण नोंदणीकृत फार्म्स',
          activeFarms: 'सक्रिय फार्म्स',
          inactiveFarms: 'निष्क्रिय फार्म्स',
          activeBirds: 'एकूण जिवंत पक्षी',
          organizations: 'एकूण संस्था (Tenants)',
          all: 'सर्व',
          active: 'सक्रिय',
          inactive: 'निष्क्रिय',
          searchPlaceholder: 'फार्म, मालक, ईमेल, मोबाईल किंवा जिल्हा शोधा...',
          farmCol: 'फार्म व ठिकाण',
          ownerCol: 'मालक व संपर्क',
          districtCol: 'जिल्हा',
          statusCol: 'स्थिती',
          batchesCol: 'सक्रिय बॅचेस',
          birdsCol: 'जिवंत पक्षी',
          licenseCol: 'लायसन्स',
          viewBtn: 'तपशील पहा',
          detailsTitle: 'फार्म तपशील (Read-Only)',
          noFarms: 'कोणतेही फार्म आढळले नाहीत.',
        }
      : {
          badge: 'READ-ONLY ACCESS',
          title: 'Admin Dashboard',
          subtitle:
            'Monitor all registered farms, active/inactive status, farm details, and active bird counts.',
          readOnlyNotice:
            'Strictly read-only monitoring view. Administrators cannot add, edit, delete, or modify any farm data.',
          totalFarms: 'Registered Farms',
          activeFarms: 'Active Farms',
          inactiveFarms: 'Inactive Farms',
          activeBirds: 'Active Birds',
          organizations: 'Organizations',
          all: 'All',
          active: 'Active',
          inactive: 'Inactive',
          searchPlaceholder: 'Search farm, owner, email, phone, or district...',
          farmCol: 'Farm & Location',
          ownerCol: 'Owner & Contact',
          districtCol: 'District',
          statusCol: 'Status',
          batchesCol: 'Active Batches',
          birdsCol: 'Active Birds',
          licenseCol: 'License',
          viewBtn: 'View',
          detailsTitle: 'Farm Details (Read-Only)',
          noFarms: 'No registered farms match your filter.',
        };

  // ---------- Live Authenticated Read-Only Admin Dashboard ----------
  if (isAuthenticated) {
    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-900">{L.title}</h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-300">
                <Lock className="w-3 h-3 text-slate-600" />
                {L.badge}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{L.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => void reloadPlatform()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{lang === 'mr' ? 'रिफ्रेश' : 'Refresh'}</span>
          </button>
        </div>

        {/* Read-Only Banner */}
        <div className="flex items-start gap-3 px-4 py-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs text-emerald-950">
          <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
          <span>{L.readOnlyNotice}</span>
        </div>

        {loadError && (
          <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 font-medium">
            {loadError}
          </div>
        )}

        {/* Overview KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              <span>{L.totalFarms}</span>
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5 tabular-nums">
              {formatNumberIN(overview?.farmsTotal ?? farms.length)}
            </div>
          </div>

          <div className="bg-white border border-emerald-200 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs text-emerald-800 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>{L.activeFarms}</span>
            </div>
            <div className="text-2xl font-bold font-mono text-emerald-900 mt-1.5 tabular-nums">
              {formatNumberIN(
                overview?.farmsActive ?? farms.filter((f) => f.tenantStatus === 'active').length
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
              <XCircle className="w-3.5 h-3.5 text-slate-400" />
              <span>{L.inactiveFarms}</span>
            </div>
            <div className="text-2xl font-bold font-mono text-slate-700 mt-1.5 tabular-nums">
              {formatNumberIN(
                overview?.farmsInactive ?? farms.filter((f) => f.tenantStatus !== 'active').length
              )}
            </div>
          </div>

          <div className="bg-white border border-emerald-200 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs text-emerald-800 font-medium">
              <Bird className="w-3.5 h-3.5 text-emerald-700" />
              <span>{L.activeBirds}</span>
            </div>
            <div className="text-2xl font-bold font-mono text-emerald-950 mt-1.5 tabular-nums">
              {formatNumberIN(
                overview?.activeBirdsTotal ?? farms.reduce((s, f) => s + f.activeBirdCount, 0)
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
            <div className="text-xs text-slate-500 font-medium">{L.organizations}</div>
            <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5 tabular-nums">
              {formatNumberIN(overview?.tenantsTotal ?? 0)}
            </div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg self-start">
              {(['all', 'active', 'inactive'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status === 'all' ? L.all : status === 'active' ? L.active : L.inactive}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={L.searchPlaceholder}
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {lang === 'mr' ? 'माहिती लोड होत आहे...' : 'Loading registered farms...'}
            </div>
          ) : filteredFarms.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">{L.noFarms}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">{L.farmCol}</th>
                    <th className="py-3 px-4">{L.ownerCol}</th>
                    <th className="py-3 px-4">{L.districtCol}</th>
                    <th className="py-3 px-4">{L.statusCol}</th>
                    <th className="py-3 px-4 text-right">{L.batchesCol}</th>
                    <th className="py-3 px-4 text-right">{L.birdsCol}</th>
                    <th className="py-3 px-4">{L.licenseCol}</th>
                    <th className="py-3 px-4 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredFarms.map((farm) => {
                    const isActive = farm.tenantStatus === 'active';
                    return (
                      <tr key={farm.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{farm.name}</div>
                          <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span>{farm.location || farm.tenantName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-xs font-medium text-slate-900">{farm.ownerName}</div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {farm.ownerPhone || farm.ownerEmail || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">{farm.district || '—'}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-300'
                            }`}
                          >
                            {isActive ? L.active : L.inactive}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                          {formatNumberIN(farm.activeBatchCount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-sm font-bold text-emerald-900 tabular-nums">
                          {formatNumberIN(farm.activeBirdCount)}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600 capitalize whitespace-nowrap">
                          {farm.licenseType.replace(/_/g, ' ')} ({farm.licenseStatus})
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedFarm(farm)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{L.viewBtn}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Read-Only Farm Details Modal */}
        <Modal
          open={Boolean(selectedFarm)}
          onClose={() => setSelectedFarm(null)}
          title={selectedFarm ? `${L.detailsTitle} — ${selectedFarm.name}` : L.detailsTitle}
        >
          {selectedFarm && (
            <div className="space-y-2.5 text-xs">
              {[
                ['Farm Name', selectedFarm.name],
                ['Organization', selectedFarm.tenantName],
                ['Status', selectedFarm.tenantStatus === 'active' ? 'Active' : 'Inactive'],
                ['Owner Name', selectedFarm.ownerName],
                ['Owner Email', selectedFarm.ownerEmail ?? '—'],
                ['Owner Phone', selectedFarm.ownerPhone ?? '—'],
                ['Location', selectedFarm.location || '—'],
                ['District', selectedFarm.district || '—'],
                ['Active Bird Count', formatNumberIN(selectedFarm.activeBirdCount)],
                ['Active Batches', formatNumberIN(selectedFarm.activeBatchCount)],
                ['Total Batches', formatNumberIN(selectedFarm.totalBatchCount)],
                ['Team Members', formatNumberIN(selectedFarm.memberCount)],
                [
                  'License',
                  `${selectedFarm.licenseType.replace(/_/g, ' ')} (${selectedFarm.licenseStatus})`,
                ],
                ['Timezone / Currency', `${selectedFarm.timezone} · ${selectedFarm.currency}`],
                ['Registered On', formatDateIN(selectedFarm.createdAt, lang)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-4 py-2 border-b border-slate-100 last:border-b-0"
                >
                  <span className="text-slate-500">{label}</span>
                  <span className="font-semibold text-slate-900 text-right font-mono">{value}</span>
                </div>
              ))}
            </div>
          )}
        </Modal>
      </div>
    );
  }

  // ---------- Demo Mode (Unauthenticated preview) ----------
  const activeDemo = state.tenants.filter((t) => t.status === 'active').length;
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 px-4 py-3 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700">
        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <span>
          Demo Read-Only Admin Preview: Sign in via <strong>Admin Login</strong> to view live
          registered farms and active bird counts.
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Organizations</div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {state.tenants.length}
          </div>
        </div>
        <div className="bg-white border border-emerald-200 rounded-xl p-4">
          <div className="text-xs text-emerald-700">Active</div>
          <div className="text-2xl font-bold font-mono text-emerald-900 mt-1">{activeDemo}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Farms</div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
            {state.tenants.reduce((s, t) => s + t.farmCount, 0)}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Bird,
  Building2,
  ClipboardList,
  Egg,
  HeartPulse,
  IndianRupee,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Package,
  Shield,
  ShoppingBag,
  Sprout,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFarm } from '../../context/FarmContext';
import { ROLE_LABELS } from '../../i18n/translations';
import { ScreenId } from '../../types/poultry';

interface AppShellProps {
  children: React.ReactNode;
  onOpenOnboarding: () => void;
  onOpenLogin?: () => void;
}

interface NavGroup {
  label: string;
  items: { id: ScreenId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  onOpenOnboarding,
  onOpenLogin,
}) => {
  const {
    isAuthenticated,
    user: authUser,
    activeTenant: authTenant,
    activeRole: authRole,
    memberships,
    farms: authFarms,
    activeFarmId,
    setActiveFarmId,
    switchTenant,
    logout,
    syncLocale,
    hasPermission,
  } = useAuth();
  const {
    state,
    lang,
    setLang,
    t,
    activeScreen,
    setActiveScreen,
    activeFarm,
    activeUser,
    tenantFarms,
    canAccess,
    switchFarm,
    switchUser,
  } = useFarm();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const unreadAlerts = state.notifications.filter(
    (n) => n.farmId === activeFarm.id && !n.dismissed && !n.read
  ).length;

  const canAccessScreen = (screen: ScreenId): boolean => {
    if (!isAuthenticated) return canAccess(screen);
    if (screen === 'manure_sales') {
      return hasPermission('manure_sales') || hasPermission('sales');
    }
    return hasPermission(screen);
  };

  const currentRoleLabel = isAuthenticated
    ? authRole
      ? ROLE_LABELS[authRole][lang]
      : 'Onboarding Pending'
    : ROLE_LABELS[activeUser.role][lang];

  const navGroups: NavGroup[] = [
    {
      label: t.navGroups.workspace,
      items: [
        { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
        { id: 'farm_profile', label: t.nav.farm_profile, icon: Building2 },
        { id: 'users_roles', label: t.nav.users_roles, icon: Users },
      ],
    },
    {
      label: t.navGroups.operations,
      items: [
        { id: 'batches', label: t.nav.batches, icon: Bird },
        { id: 'health', label: t.nav.health, icon: HeartPulse },
        { id: 'inventory', label: t.nav.inventory, icon: Package },
      ],
    },
    {
      label: t.navGroups.production,
      items: [{ id: 'eggs', label: t.nav.eggs, icon: Egg }],
    },
    {
      label: t.navGroups.commercial,
      items: [
        { id: 'sales', label: t.nav.sales, icon: ShoppingBag },
        { id: 'manure_sales', label: t.nav.manure_sales, icon: Sprout },
        { id: 'contacts', label: t.nav.contacts, icon: ClipboardList },
      ],
    },
    {
      label: t.navGroups.finance,
      items: [
        { id: 'finance', label: t.nav.finance, icon: IndianRupee },
        { id: 'reports', label: t.nav.reports, icon: BarChart3 },
      ],
    },
    {
      label: t.navGroups.administration,
      items: [
        { id: 'notifications_audit', label: t.nav.notifications_audit, icon: Bell },
        { id: 'super_admin', label: t.nav.super_admin, icon: Shield },
      ],
    },
  ];

  const handleNavClick = (id: ScreenId) => {
    setActiveScreen(id);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <div>
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            DeshiFlock
          </span>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{t.appTagline}</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-2 text-slate-500 hover:text-slate-800 rounded-lg"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) => canAccessScreen(item.id));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeScreen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors min-h-[40px] ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'notifications_audit' && unreadAlerts > 0 && (
                        <span className="font-mono text-xs font-semibold text-amber-700 shrink-0">
                          {unreadAlerts}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 space-y-2 bg-slate-50/70">
        {isAuthenticated ? (
          <div className="space-y-2">
            {memberships.length > 1 && (
              <div>
                <label
                  htmlFor="org-switcher"
                  className="block text-[11px] font-medium text-slate-500 mb-1"
                >
                  Organization
                </label>
                <select
                  id="org-switcher"
                  value={authTenant?.id ?? ''}
                  onChange={(e) => void switchTenant(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {memberships.map((m) => (
                    <option key={m.tenantId} value={m.tenantId}>
                      {m.tenantName} ({ROLE_LABELS[m.role][lang]})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {authRole !== 'super_admin' && authFarms.length > 0 && (
              <div>
                <label
                  htmlFor="auth-farm-switcher"
                  className="block text-[11px] font-medium text-slate-500 mb-1"
                >
                  {t.common.farm}
                </label>
                <select
                  id="auth-farm-switcher"
                  value={activeFarmId ?? ''}
                  onChange={(e) => setActiveFarmId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {authFarms.map((farm) => (
                    <option key={farm.id} value={farm.id}>
                      {farm.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        ) : (
          <div>
            <label
              htmlFor="role-switcher"
              className="block text-[11px] font-medium text-slate-500 mb-1"
            >
              {t.common.roleView}
            </label>
            <select
              id="role-switcher"
              value={activeUser.id}
              onChange={(e) => switchUser(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {state.users
                .filter((u) => u.status === 'active')
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({ROLE_LABELS[u.role][lang]})
                  </option>
                ))}
            </select>
          </div>
        )}
        {isAuthenticated && authUser && (
          <div className="px-2.5 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs">
            <div className="font-semibold text-emerald-900 truncate">{authUser.name}</div>
            <div className="text-[11px] text-emerald-700 truncate">
              {authTenant?.name ?? 'Onboarding Pending'}
              {authRole ? ` · ${ROLE_LABELS[authRole][lang]}` : ''}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onOpenOnboarding}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors min-h-[38px]"
        >
          <Activity className="w-3.5 h-3.5 text-emerald-700" />
          <span className="truncate">{t.common.onboardingWizard}</span>
        </button>
        {isAuthenticated ? (
          <button
            type="button"
            onClick={() => {
              void logout().then(() => onOpenLogin?.());
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors min-h-[38px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="truncate">{lang === 'mr' ? 'लॉगआउट करा' : 'Sign Out'}</span>
          </button>
        ) : (
          onOpenLogin && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-white border border-emerald-200 hover:bg-emerald-50 rounded-lg transition-colors min-h-[38px]"
            >
              <LogIn className="w-3.5 h-3.5 text-emerald-700" />
              <span className="truncate">{lang === 'mr' ? 'लॉगिन करा' : 'Sign In'}</span>
            </button>
          )
        )}
      </div>
    </div>
  );

  const currentNavLabel = t.nav[activeScreen] || activeScreen;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-50">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-8 h-16 flex items-center justify-between gap-4 no-print">
          {/* Left: Mobile toggle + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 truncate hidden sm:inline max-w-[200px]">
                {isAuthenticated
                  ? authRole === 'super_admin'
                    ? 'Platform Control Plane'
                    : authTenant?.name ?? activeFarm.name
                  : activeUser.role === 'super_admin'
                  ? 'Platform Control Plane'
                  : activeFarm.name}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {currentNavLabel}
              </h1>
            </div>
          </div>

          {/* Right: Farm selector, Language Toggle, Alerts */}
          <div className="flex items-center gap-2.5 shrink-0">
            {(isAuthenticated
              ? authRole !== 'super_admin' && authFarms.length > 0
              : activeUser.role !== 'super_admin' && tenantFarms.length > 0) && (
              <select
                aria-label="Select active farm"
                value={isAuthenticated ? activeFarmId ?? '' : activeFarm.id}
                onChange={(e) =>
                  isAuthenticated
                    ? setActiveFarmId(e.target.value)
                    : switchFarm(e.target.value)
                }
                className="hidden md:block max-w-[220px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {(isAuthenticated ? authFarms : tenantFarms).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}

            {/* EN / मराठी Segmented Toggle */}
            <div
              className="flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg"
              role="group"
              aria-label="Language selection"
            >
              <button
                type="button"
                onClick={() => {
                  setLang('en');
                  void syncLocale('en');
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  lang === 'en'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => {
                  setLang('mr');
                  void syncLocale('mr');
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  lang === 'mr'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                मराठी
              </button>
            </div>

            {canAccessScreen('notifications_audit') && (
              <button
                type="button"
                onClick={() => setActiveScreen('notifications_audit')}
                aria-label="View alerts and audit log"
                className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 min-h-[38px] min-w-[38px] flex items-center justify-center"
              >
                <Bell className="w-4 h-4" />
                {unreadAlerts > 0 && (
                  <span className="ml-1 font-mono text-[11px] font-semibold text-amber-700">
                    {unreadAlerts}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1360px] w-full mx-auto">
          {canAccessScreen(activeScreen) ? (
            children
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto mt-12">
              <Shield className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <h2 className="text-base font-semibold text-slate-900">{t.common.restrictedTitle}</h2>
              <p className="text-sm text-slate-600 mt-1.5">{t.common.restrictedMsg}</p>
              <p className="text-xs text-slate-500 mt-3">
                {currentRoleLabel} · {isAuthenticated ? authUser?.name : activeUser.name}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

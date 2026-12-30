/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FarmProvider, useFarm } from './context/FarmContext';
import { AppShell } from './components/layout/AppShell';
import { LoginPage } from './components/auth/LoginPage';
import { OnboardingModal } from './components/auth/OnboardingModal';
import { DashboardView } from './components/dashboard/DashboardView';
import { BatchesView } from './components/operations/BatchesView';
import { HealthView } from './components/operations/HealthView';
import { InventoryView } from './components/operations/InventoryView';
import { EggsView } from './components/production/EggsView';
import { SalesView } from './components/commercial/SalesView';
import { ManureSalesView } from './components/commercial/ManureSalesView';
import { ContactsView } from './components/commercial/ContactsView';
import { FinanceView } from './components/finance/FinanceView';
import { ReportsView } from './components/finance/ReportsView';
import { FarmProfileView } from './components/admin/FarmProfileView';
import { UsersRolesView } from './components/admin/UsersRolesView';
import { NotificationsAuditView } from './components/admin/NotificationsAuditView';
import { SuperAdminView } from './components/admin/SuperAdminView';

const ActiveScreenRouter: React.FC = () => {
  const { activeScreen, setActiveScreen } = useFarm();
  const { isAuthenticated, activeRole } = useAuth();

  useEffect(() => {
    if (!isAuthenticated || !activeRole) return;
    if (activeRole === 'super_admin' && activeScreen !== 'super_admin' && activeScreen !== 'notifications_audit') {
      setActiveScreen('super_admin');
    } else if (activeRole !== 'super_admin' && activeScreen === 'super_admin') {
      setActiveScreen('dashboard');
    }
  }, [isAuthenticated, activeRole, activeScreen, setActiveScreen]);

  if (isAuthenticated && activeRole === 'super_admin') {
    return activeScreen === 'notifications_audit' ? <NotificationsAuditView /> : <SuperAdminView />;
  }

  switch (activeScreen) {
    case 'dashboard':
      return <DashboardView />;
    case 'farm_profile':
      return <FarmProfileView />;
    case 'users_roles':
      return <UsersRolesView />;
    case 'batches':
      return <BatchesView />;
    case 'health':
      return <HealthView />;
    case 'inventory':
      return <InventoryView />;
    case 'eggs':
      return <EggsView />;
    case 'sales':
      return <SalesView />;
    case 'manure_sales':
      return <ManureSalesView />;
    case 'contacts':
      return <ContactsView />;
    case 'finance':
      return <FinanceView />;
    case 'reports':
      return <ReportsView />;
    case 'notifications_audit':
      return <NotificationsAuditView />;
    case 'super_admin':
      return <SuperAdminView />;
    default:
      return <DashboardView />;
  }
};

const AppRoot: React.FC = () => {
  const { status, isAuthenticated } = useAuth();
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [demoMode, setDemoMode] = useState(() => window.location.hash === '#/demo');

  useEffect(() => {
    const syncFromHash = () => {
      if (window.location.hash === '#/demo') {
        setDemoMode(true);
      } else if (window.location.hash === '#/login') {
        setDemoMode(false);
      }
    };
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const openLogin = () => {
    setDemoMode(false);
    window.location.hash = '#/login';
  };

  const enterDemo = () => {
    setDemoMode(true);
    window.location.hash = '#/demo';
  };

  const enterAuthenticatedWorkspace = () => {
    setDemoMode(false);
    if (window.location.hash === '#/login' || window.location.hash === '#/demo') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600">
        <div className="w-11 h-11 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shadow-sm">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
        <div className="text-sm font-semibold text-slate-900">DeshiFlock</div>
        <p className="text-xs text-slate-500">Checking your secure session…</p>
      </div>
    );
  }

  const showWorkspace = isAuthenticated || demoMode;

  return (
    <FarmProvider>
      {showWorkspace ? (
        <AppShell
          onOpenOnboarding={() => setOnboardingOpen(true)}
          onOpenLogin={openLogin}
        >
          <ActiveScreenRouter />
        </AppShell>
      ) : (
        <LoginPage
          onOpenOnboarding={() => setOnboardingOpen(true)}
          onSuccess={enterAuthenticatedWorkspace}
          onBackToWorkspace={enterDemo}
        />
      )}
      <OnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        onAuthenticated={enterAuthenticatedWorkspace}
      />
    </FarmProvider>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppRoot />
    </AuthProvider>
  );
}

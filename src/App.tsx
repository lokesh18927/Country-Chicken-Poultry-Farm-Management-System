/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { FarmProvider, useFarm } from './context/FarmContext';
import { AppShell } from './components/layout/AppShell';
import { OnboardingModal } from './components/auth/OnboardingModal';
import { DashboardView } from './components/dashboard/DashboardView';
import { BatchesView } from './components/operations/BatchesView';
import { HealthView } from './components/operations/HealthView';
import { InventoryView } from './components/operations/InventoryView';
import { EggsView } from './components/production/EggsView';
import { SalesView } from './components/commercial/SalesView';
import { ContactsView } from './components/commercial/ContactsView';
import { FinanceView } from './components/finance/FinanceView';
import { ReportsView } from './components/finance/ReportsView';
import { FarmProfileView } from './components/admin/FarmProfileView';
import { UsersRolesView } from './components/admin/UsersRolesView';
import { NotificationsAuditView } from './components/admin/NotificationsAuditView';
import { SuperAdminView } from './components/admin/SuperAdminView';

const ActiveScreenRouter: React.FC = () => {
  const { activeScreen } = useFarm();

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

export default function App() {
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  return (
    <FarmProvider>
      <AppShell onOpenOnboarding={() => setOnboardingOpen(true)}>
        <ActiveScreenRouter />
      </AppShell>
      <OnboardingModal open={onboardingOpen} onClose={() => setOnboardingOpen(false)} />
    </FarmProvider>
  );
}

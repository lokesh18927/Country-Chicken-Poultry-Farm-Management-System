import { Language, UserRole } from '../types/poultry';
import { apiRequest } from './apiClient';

export interface FarmProfileDto {
  id: string;
  tenantId: string;
  name: string;
  location: string;
  district: string;
  timezone: string;
  currency: string;
  allowNegativeStock: boolean;
  defaultEggUnit: 'piece' | 'tray_30';
  lowStockAlertEnabled: boolean;
  createdAt: string;
}

export interface TenantProfileDto {
  id: string;
  name: string;
  district: string;
  status: 'active' | 'suspended';
  licenseType: 'one_time_lifetime' | 'one_time_annual_support' | 'trial';
  licenseStatus: 'active' | 'expired' | 'pending_review';
  licenseEffectiveDate: string;
  onboardingCompleted: boolean;
  owner: {
    userId: string;
    name: string;
    phone: string | null;
    email: string | null;
  };
  farmCount: number;
  memberCount: number;
  createdAt: string;
}

export interface TenantMemberDto {
  userId: string;
  membershipId: string;
  name: string;
  email: string | null;
  phone: string | null;
  locale: Language;
  role: UserRole;
  status: 'active' | 'invited' | 'deactivated';
  assignedFarmIds: string[];
  lastLoginAt: string | null;
  invitedByUserId: string | null;
  createdAt: string;
}

export interface MemberInvitationResult {
  member: TenantMemberDto;
  linkedExistingAccount: boolean;
  temporaryPassword?: string;
}

export interface OrganizationAuditEventDto {
  id: string;
  tenantId: string | null;
  actorUserId: string | null;
  actorName: string | null;
  actorRole: UserRole | null;
  action: string;
  entity: string | null;
  summary: string | null;
  reason: string | null;
  result: 'success' | 'failure' | 'denied';
  createdAt: string;
}

export interface PlatformTenantDto {
  id: string;
  name: string;
  ownerUserId: string;
  ownerName: string;
  ownerPhone: string | null;
  ownerEmail: string | null;
  district: string;
  status: 'active' | 'suspended';
  licenseType: 'one_time_lifetime' | 'one_time_annual_support' | 'trial';
  licenseStatus: 'active' | 'expired' | 'pending_review';
  licenseEffectiveDate: string;
  farmCount: number;
  memberCount: number;
  createdAt: string;
}

export interface PlatformFarmDto {
  id: string;
  name: string;
  location: string;
  district: string;
  timezone: string;
  currency: string;
  defaultEggUnit: 'piece' | 'tray_30';
  allowNegativeStock: boolean;
  lowStockAlertEnabled: boolean;
  createdAt: string;
  tenantId: string;
  tenantName: string;
  tenantStatus: 'active' | 'suspended';
  licenseType: 'one_time_lifetime' | 'one_time_annual_support' | 'trial';
  licenseStatus: 'active' | 'expired' | 'pending_review';
  ownerName: string;
  ownerEmail: string | null;
  ownerPhone: string | null;
  memberCount: number;
  activeBatchCount: number;
  totalBatchCount: number;
  activeBirdCount: number;
}

export interface PlatformOverviewDto {
  tenantsTotal: number;
  tenantsActive: number;
  tenantsSuspended: number;
  farmsTotal: number;
  farmsActive: number;
  farmsInactive: number;
  activeBirdsTotal: number;
  usersTotal: number;
}

export interface TenantDiagnosticsDto {
  tenantId: string;
  name: string;
  district: string;
  status: 'active' | 'suspended';
  licenseType: 'one_time_lifetime' | 'one_time_annual_support' | 'trial';
  licenseStatus: 'active' | 'expired' | 'pending_review';
  licenseEffectiveDate: string;
  farmCount: number;
  memberCount: number;
  ownerName: string;
  ownerPhone: string | null;
  ownerEmail: string | null;
  createdAt: string;
}

export const organizationApi = {
  listFarms: () =>
    apiRequest<{ farms: FarmProfileDto[] }>('/farms', { method: 'GET' }),

  createFarm: (payload: {
    name: string;
    location: string;
    district: string;
    timezone?: string;
    defaultEggUnit?: 'piece' | 'tray_30';
    lowStockAlertEnabled?: boolean;
  }) =>
    apiRequest<{ farm: FarmProfileDto }>('/farms', { method: 'POST', body: payload }),

  updateFarm: (
    farmId: string,
    patch: {
      name?: string;
      location?: string;
      district?: string;
      defaultEggUnit?: 'piece' | 'tray_30';
      allowNegativeStock?: boolean;
      lowStockAlertEnabled?: boolean;
    }
  ) =>
    apiRequest<{ farm: FarmProfileDto }>(`/farms/${encodeURIComponent(farmId)}`, {
      method: 'PATCH',
      body: patch,
    }),

  getTenantProfile: () =>
    apiRequest<{ tenant: TenantProfileDto }>('/tenants/me', { method: 'GET' }),

  updateTenantProfile: (patch: { name?: string; district?: string }) =>
    apiRequest<{ tenant: TenantProfileDto }>('/tenants/me', {
      method: 'PATCH',
      body: patch,
    }),

  listMembers: () => apiRequest<{ members: TenantMemberDto[] }>('/users', { method: 'GET' }),

  inviteMember: (payload: {
    name: string;
    email?: string;
    phone?: string;
    role: UserRole;
    assignedFarmIds?: string[];
  }) =>
    apiRequest<MemberInvitationResult>('/users/invitations', {
      method: 'POST',
      body: payload,
    }),

  updateMember: (
    userId: string,
    patch: {
      role?: UserRole;
      status?: 'active' | 'deactivated';
      assignedFarmIds?: string[];
      reason?: string;
    }
  ) =>
    apiRequest<{ member: TenantMemberDto }>(`/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: patch,
    }),

  listTenantAuditEvents: (limit = 50) =>
    apiRequest<{ events: OrganizationAuditEventDto[] }>(
      `/audit?limit=${encodeURIComponent(limit)}`,
      { method: 'GET' }
    ),

  platformOverview: () =>
    apiRequest<PlatformOverviewDto>('/admin/overview', { method: 'GET' }),

  listPlatformTenants: () =>
    apiRequest<{ tenants: PlatformTenantDto[] }>('/admin/tenants', { method: 'GET' }),

  listPlatformFarms: () =>
    apiRequest<{ farms: PlatformFarmDto[] }>('/admin/farms', { method: 'GET' }),

  setTenantStatus: (tenantId: string, status: 'active' | 'suspended', reason: string) =>
    apiRequest<{ tenant: PlatformTenantDto }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/status`,
      { method: 'PATCH', body: { status, reason } }
    ),

  updateTenantLicense: (
    tenantId: string,
    licenseType: PlatformTenantDto['licenseType'],
    licenseStatus?: PlatformTenantDto['licenseStatus']
  ) =>
    apiRequest<{ tenant: PlatformTenantDto }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/license`,
      { method: 'PATCH', body: { licenseType, licenseStatus } }
    ),

  tenantDiagnostics: (tenantId: string, reason: string) =>
    apiRequest<{ diagnostics: TenantDiagnosticsDto }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/diagnostics`,
      { method: 'POST', body: { reason } }
    ),

  listPlatformAuditEvents: (limit = 100) =>
    apiRequest<{ events: OrganizationAuditEventDto[] }>(
      `/admin/audit?limit=${encodeURIComponent(limit)}`,
      { method: 'GET' }
    ),
};

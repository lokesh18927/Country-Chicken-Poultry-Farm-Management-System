import {
  FarmRecord,
  MembershipRecord,
  TenantRecord,
  UserRole,
} from '../auth/auth.types.js';

/** Roles that a tenant owner may assign to farm staff. Platform super-admin is not assignable. */
export type AssignableRole = Exclude<UserRole, 'super_admin'>;

export const ASSIGNABLE_ROLES: readonly AssignableRole[] = [
  'tenant_owner',
  'farm_manager',
  'store_operator',
  'sales_operator',
  'accounts_operator',
  'employee',
];

export interface FarmDto {
  id: string;
  tenantId: string;
  name: string;
  location: string;
  district: string;
  timezone: string;
  currency: string;
  allowNegativeStock: boolean;
  defaultEggUnit: FarmRecord['default_egg_unit'];
  lowStockAlertEnabled: boolean;
  createdAt: string;
}

export interface TenantProfileDto {
  id: string;
  name: string;
  district: string;
  status: TenantRecord['status'];
  licenseType: TenantRecord['license_type'];
  licenseStatus: TenantRecord['license_status'];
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
  locale: 'en' | 'mr';
  role: UserRole;
  status: MembershipRecord['status'];
  assignedFarmIds: string[];
  lastLoginAt: string | null;
  invitedByUserId: string | null;
  createdAt: string;
}

export interface MemberInvitationDto {
  member: TenantMemberDto;
  linkedExistingAccount: boolean;
  /** Present only when a brand-new account had to be provisioned (no email/SMS provider configured). */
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
  status: TenantRecord['status'];
  licenseType: TenantRecord['license_type'];
  licenseStatus: TenantRecord['license_status'];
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
  defaultEggUnit: FarmRecord['default_egg_unit'];
  allowNegativeStock: boolean;
  lowStockAlertEnabled: boolean;
  createdAt: string;
  tenantId: string;
  tenantName: string;
  tenantStatus: TenantRecord['status'];
  licenseType: TenantRecord['license_type'];
  licenseStatus: TenantRecord['license_status'];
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
  status: TenantRecord['status'];
  licenseType: TenantRecord['license_type'];
  licenseStatus: TenantRecord['license_status'];
  licenseEffectiveDate: string;
  farmCount: number;
  memberCount: number;
  ownerName: string;
  ownerPhone: string | null;
  ownerEmail: string | null;
  createdAt: string;
}

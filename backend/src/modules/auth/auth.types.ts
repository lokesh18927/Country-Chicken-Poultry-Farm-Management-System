export type Locale = 'en' | 'mr';

export type UserRole =
  | 'tenant_owner'
  | 'farm_manager'
  | 'store_operator'
  | 'sales_operator'
  | 'accounts_operator'
  | 'employee'
  | 'super_admin';

export type PermissionKey =
  | 'dashboard'
  | 'farm_profile'
  | 'users_roles'
  | 'batches'
  | 'health'
  | 'inventory'
  | 'eggs'
  | 'sales'
  | 'manure_sales'
  | 'contacts'
  | 'finance'
  | 'reports'
  | 'notifications_audit'
  | 'super_admin';

/**
 * Authoritative server-side RBAC permission matrix aligned with the frontend
 * `ROLE_PERMISSIONS` catalogue in `src/i18n/translations.ts`.
 */
export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly PermissionKey[]>> = Object.freeze({
  tenant_owner: [
    'dashboard',
    'farm_profile',
    'users_roles',
    'batches',
    'health',
    'inventory',
    'eggs',
    'sales',
    'manure_sales',
    'contacts',
    'finance',
    'reports',
    'notifications_audit',
  ],
  farm_manager: [
    'dashboard',
    'batches',
    'health',
    'inventory',
    'eggs',
    'reports',
    'notifications_audit',
  ],
  store_operator: ['dashboard', 'inventory', 'contacts', 'notifications_audit'],
  sales_operator: ['dashboard', 'eggs', 'sales', 'manure_sales', 'contacts', 'notifications_audit'],
  accounts_operator: ['dashboard', 'sales', 'manure_sales', 'contacts', 'finance', 'reports', 'notifications_audit'],
  employee: ['dashboard', 'batches', 'eggs', 'inventory', 'health'],
  super_admin: ['super_admin', 'notifications_audit'],
});

export interface UserRecord {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  password_hash: string;
  locale: Locale;
  status: 'active' | 'deactivated';
  token_version: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantRecord {
  id: string;
  name: string;
  owner_user_id: string;
  district: string;
  status: 'active' | 'suspended';
  license_type: 'one_time_lifetime' | 'one_time_annual_support' | 'trial';
  license_status: 'active' | 'expired' | 'pending_review';
  license_effective_date: string;
  onboarding_completed: number;
  created_at: string;
  updated_at: string;
}

export interface FarmRecord {
  id: string;
  tenant_id: string;
  name: string;
  location: string;
  district: string;
  timezone: string;
  currency: string;
  allow_negative_stock: number;
  default_egg_unit: 'piece' | 'tray_30';
  low_stock_alert_enabled: number;
  created_at: string;
  updated_at: string;
}

export interface MembershipRecord {
  id: string;
  user_id: string;
  tenant_id: string;
  role: UserRole;
  status: 'active' | 'invited' | 'deactivated';
  assigned_farm_ids: string;
  created_at: string;
  updated_at: string;
}

export interface SessionRecord {
  id: string;
  user_id: string;
  active_tenant_id: string | null;
  token_family_id: string;
  refresh_token_hash: string;
  user_agent: string | null;
  ip_address: string | null;
  remember_me: number;
  expires_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  revoked_reason: string | null;
  created_at: string;
}

export interface AuditEventRecord {
  id: string;
  tenant_id: string | null;
  actor_user_id: string | null;
  actor_role: UserRole | null;
  action: string;
  identifier_masked: string | null;
  ip_address: string | null;
  user_agent: string | null;
  request_id: string | null;
  result: 'success' | 'failure' | 'denied';
  metadata_json: string | null;
  created_at: string;
}

export interface AuthUserDto {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  locale: Locale;
  status: 'active' | 'deactivated';
  lastLoginAt: string | null;
  createdAt: string;
}

export interface TenantSummaryDto {
  id: string;
  name: string;
  district: string;
  status: 'active' | 'suspended';
  licenseType: TenantRecord['license_type'];
  licenseStatus: TenantRecord['license_status'];
  licenseEffectiveDate: string;
  onboardingCompleted: boolean;
}

export interface FarmSummaryDto {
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
}

export interface MembershipDto {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantStatus: TenantRecord['status'];
  role: UserRole;
  status: MembershipRecord['status'];
  assignedFarmIds: string[];
  permissions: readonly PermissionKey[];
  onboardingCompleted: boolean;
}

export interface SessionDto {
  id: string;
  activeTenantId: string | null;
  userAgent: string | null;
  ipAddress: string | null;
  rememberMe: boolean;
  expiresAt: string;
  lastUsedAt: string | null;
  createdAt: string;
  isCurrent: boolean;
}

export interface AuthAuditEventDto {
  id: string;
  tenantId: string | null;
  actorUserId: string | null;
  actorRole: UserRole | null;
  action: string;
  identifierMasked: string | null;
  ipAddress: string | null;
  requestId: string | null;
  result: 'success' | 'failure' | 'denied';
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuthContextPayload {
  user: AuthUserDto;
  activeTenant: TenantSummaryDto | null;
  activeRole: UserRole | null;
  permissions: readonly PermissionKey[];
  memberships: MembershipDto[];
  farms: FarmSummaryDto[];
  onboardingRequired: boolean;
  sessionId: string;
}

export interface AuthTokenPayload extends AuthContextPayload {
  accessToken: string;
  accessTokenExpiresIn: number;
}

export interface RequestAuthContext {
  userId: string;
  sessionId: string;
  tokenVersion: number;
  activeTenantId: string | null;
  role: UserRole | null;
  permissions: readonly PermissionKey[];
  assignedFarmIds: readonly string[];
  locale: Locale;
  /** True when the user holds any active `super_admin` membership (platform control plane). */
  platformSuperAdmin: boolean;
}

export interface ClientMetadata {
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export type AuthAuditAction =
  | 'REGISTER'
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'TOKEN_REFRESHED'
  | 'REFRESH_REUSE_DETECTED'
  | 'SESSION_REVOKED'
  | 'PASSWORD_CHANGED'
  | 'LOCALE_UPDATED'
  | 'TENANT_ONBOARDED'
  | 'TENANT_SWITCHED'
  | 'ACCESS_DENIED'
  // Module 2 — farm profile, tenant, membership & platform administration
  | 'FARM_CREATED'
  | 'FARM_UPDATED'
  | 'TENANT_PROFILE_UPDATED'
  | 'USER_INVITED'
  | 'MEMBER_UPDATED'
  | 'TENANT_SUSPENDED'
  | 'TENANT_RESTORED'
  | 'LICENSE_UPDATED'
  | 'SUPPORT_DIAGNOSTIC_ACCESS';

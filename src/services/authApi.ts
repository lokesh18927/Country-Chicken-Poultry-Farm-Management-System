import { Language, ScreenId, UserRole } from '../types/poultry';
import { apiRequest } from './apiClient';

export interface AuthUserDto {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  locale: Language;
  status: 'active' | 'deactivated';
  lastLoginAt: string | null;
  createdAt: string;
}

export interface TenantSummaryDto {
  id: string;
  name: string;
  district: string;
  status: 'active' | 'suspended';
  licenseType: 'one_time_lifetime' | 'one_time_annual_support' | 'trial';
  licenseStatus: 'active' | 'expired' | 'pending_review';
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
  tenantStatus: 'active' | 'suspended';
  role: UserRole;
  status: 'active' | 'invited' | 'deactivated';
  assignedFarmIds: string[];
  permissions: ScreenId[];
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

export interface AuthContextPayload {
  user: AuthUserDto;
  activeTenant: TenantSummaryDto | null;
  activeRole: UserRole | null;
  permissions: ScreenId[];
  memberships: MembershipDto[];
  farms: FarmSummaryDto[];
  onboardingRequired: boolean;
  sessionId: string;
}

export interface AuthTokenPayload extends AuthContextPayload {
  accessToken: string;
  accessTokenExpiresIn: number;
}

export interface RegisterRequest {
  name: string;
  email?: string;
  phone?: string;
  password: string;
  locale: Language;
  rememberMe?: boolean;
  farmName?: string;
  tenantName?: string;
  location?: string;
  district?: string;
  defaultEggUnit?: 'piece' | 'tray_30';
}

export interface LoginRequest {
  identifier: string;
  password: string;
  rememberMe?: boolean;
  loginScope?: 'admin' | 'farm';
}

export interface OnboardingRequest {
  farmName: string;
  tenantName?: string;
  location: string;
  district: string;
  timezone?: string;
  defaultEggUnit?: 'piece' | 'tray_30';
  locale?: Language;
}

export const authApi = {
  register: (payload: RegisterRequest) =>
    apiRequest<AuthTokenPayload>('/auth/register', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    }),

  login: (payload: LoginRequest) =>
    apiRequest<AuthTokenPayload>('/auth/login', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    }),

  refresh: () =>
    apiRequest<AuthTokenPayload>('/auth/refresh', {
      method: 'POST',
      skipAuth: true,
      skipRefreshRetry: true,
    }),

  logout: () =>
    apiRequest<{ loggedOut: boolean }>('/auth/logout', {
      method: 'POST',
      skipRefreshRetry: true,
    }),

  me: () => apiRequest<AuthContextPayload>('/auth/me', { method: 'GET' }),

  updateLocale: (locale: Language) =>
    apiRequest<{ user: AuthUserDto }>('/auth/me/locale', {
      method: 'PATCH',
      body: { locale },
    }),

  completeOnboarding: (payload: OnboardingRequest) =>
    apiRequest<AuthTokenPayload>('/auth/onboarding', {
      method: 'POST',
      body: payload,
    }),

  switchTenant: (tenantId: string) =>
    apiRequest<AuthTokenPayload>('/auth/switch-tenant', {
      method: 'POST',
      body: { tenantId },
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<AuthTokenPayload>('/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    }),

  listSessions: () => apiRequest<{ sessions: SessionDto[] }>('/auth/sessions', { method: 'GET' }),

  revokeSession: (sessionId: string) =>
    apiRequest<{ revoked: boolean; sessionId: string }>(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),
};

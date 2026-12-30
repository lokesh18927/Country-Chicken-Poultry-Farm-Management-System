import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Language, ScreenId, UserRole } from '../types/poultry';
import {
  registerTokenRefreshHandler,
  setAccessToken,
  setActiveTenantHeader,
} from '../services/apiClient';
import {
  authApi,
  AuthContextPayload,
  AuthTokenPayload,
  AuthUserDto,
  FarmSummaryDto,
  LoginRequest,
  MembershipDto,
  OnboardingRequest,
  RegisterRequest,
  SessionDto,
  TenantSummaryDto,
} from '../services/authApi';

// Non-sensitive flag indicating a browser refresh cookie may exist. Never stores tokens.
const SESSION_HINT_KEY = 'deshiflock_has_session';

interface AuthContextValue {
  status: 'loading' | 'authenticated' | 'unauthenticated';
  isAuthenticated: boolean;
  user: AuthUserDto | null;
  activeTenant: TenantSummaryDto | null;
  activeRole: UserRole | null;
  permissions: ScreenId[];
  memberships: MembershipDto[];
  farms: FarmSummaryDto[];
  onboardingRequired: boolean;
  sessionId: string | null;
  activeFarmId: string | null;
  setActiveFarmId: (farmId: string | null) => void;
  sessions: SessionDto[];
  reloadSessions: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  reloadContext: () => Promise<void>;
  login: (input: LoginRequest) => Promise<AuthTokenPayload>;
  register: (input: RegisterRequest) => Promise<AuthTokenPayload>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<string | null>;
  completeOnboarding: (input: OnboardingRequest) => Promise<AuthTokenPayload>;
  switchTenant: (tenantId: string) => Promise<AuthTokenPayload>;
  syncLocale: (locale: Language) => Promise<void>;
  hasPermission: (permission: ScreenId) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function setSessionHint(present: boolean): void {
  try {
    if (present) {
      localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<'loading' | 'authenticated' | 'unauthenticated'>(() =>
    hasSessionHint() ? 'loading' : 'unauthenticated'
  );
  const [sessionState, setSessionState] = useState<AuthContextPayload | null>(null);
  const [sessions, setSessions] = useState<SessionDto[]>([]);
  const [activeFarmId, setActiveFarmId] = useState<string | null>(null);

  const applyAuthenticatedPayload = useCallback((payload: AuthTokenPayload) => {
    setAccessToken(payload.accessToken);
    setActiveTenantHeader(payload.activeTenant?.id ?? null);
    setSessionHint(true);
    setSessionState({
      user: payload.user,
      activeTenant: payload.activeTenant,
      activeRole: payload.activeRole,
      permissions: payload.permissions,
      memberships: payload.memberships,
      farms: payload.farms,
      onboardingRequired: payload.onboardingRequired,
      sessionId: payload.sessionId,
    });
    setStatus('authenticated');
  }, []);

  const clearAuthState = useCallback(() => {
    setAccessToken(null);
    setActiveTenantHeader(null);
    setSessionHint(false);
    setSessionState(null);
    setSessions([]);
    setActiveFarmId(null);
    setStatus('unauthenticated');
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    try {
      const payload = await authApi.refresh();
      applyAuthenticatedPayload(payload);
      return payload.accessToken;
    } catch {
      clearAuthState();
      return null;
    }
  }, [applyAuthenticatedPayload, clearAuthState]);

  useEffect(() => {
    registerTokenRefreshHandler(refreshSession);
    return () => registerTokenRefreshHandler(null);
  }, [refreshSession]);

  useEffect(() => {
    if (!hasSessionHint()) return;
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(
    async (input: LoginRequest) => {
      const payload = await authApi.login(input);
      applyAuthenticatedPayload(payload);
      return payload;
    },
    [applyAuthenticatedPayload]
  );

  const register = useCallback(
    async (input: RegisterRequest) => {
      const payload = await authApi.register(input);
      applyAuthenticatedPayload(payload);
      return payload;
    },
    [applyAuthenticatedPayload]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearAuthState();
    }
  }, [clearAuthState]);

  const completeOnboarding = useCallback(
    async (input: OnboardingRequest) => {
      const payload = await authApi.completeOnboarding(input);
      applyAuthenticatedPayload(payload);
      return payload;
    },
    [applyAuthenticatedPayload]
  );

  const switchTenant = useCallback(
    async (tenantId: string) => {
      const payload = await authApi.switchTenant(tenantId);
      applyAuthenticatedPayload(payload);
      return payload;
    },
    [applyAuthenticatedPayload]
  );

  const syncLocale = useCallback(
    async (locale: Language) => {
      if (status !== 'authenticated') return;
      try {
        const { user } = await authApi.updateLocale(locale);
        setSessionState((prev) => (prev ? { ...prev, user } : prev));
      } catch {
        // Leave local UI language responsive even if offline
      }
    },
    [status]
  );

  const reloadSessions = useCallback(async (): Promise<void> => {
    if (status !== 'authenticated') return;
    try {
      const { sessions: list } = await authApi.listSessions();
      setSessions(list);
    } catch {
      setSessions([]);
    }
  }, [status]);

  useEffect(() => {
    void reloadSessions();
  }, [reloadSessions]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const payload = await authApi.changePassword(currentPassword, newPassword);
      applyAuthenticatedPayload(payload);
    },
    [applyAuthenticatedPayload]
  );

  const reloadContext = useCallback(async (): Promise<void> => {
    if (status !== 'authenticated') return;
    try {
      const payload = await authApi.me();
      setSessionState({
        user: payload.user,
        activeTenant: payload.activeTenant,
        activeRole: payload.activeRole,
        permissions: payload.permissions,
        memberships: payload.memberships,
        farms: payload.farms,
        onboardingRequired: payload.onboardingRequired,
        sessionId: payload.sessionId,
      });
    } catch {
      clearAuthState();
    }
  }, [status, clearAuthState]);

  // Keep the selected farm valid whenever the authenticated farm list changes.
  useEffect(() => {
    const farmIds = sessionState?.farms.map((farm) => farm.id) ?? [];
    if (farmIds.length === 0) {
      if (activeFarmId !== null) setActiveFarmId(null);
      return;
    }
    if (!activeFarmId || !farmIds.includes(activeFarmId)) {
      setActiveFarmId(farmIds[0]);
    }
  }, [sessionState?.farms, activeFarmId]);

  const hasPermission = useCallback(
    (permission: ScreenId) => {
      return sessionState?.permissions.includes(permission) ?? false;
    },
    [sessionState]
  );

  return (
    <AuthContext.Provider
      value={{
        status,
        isAuthenticated: status === 'authenticated',
        user: sessionState?.user ?? null,
        activeTenant: sessionState?.activeTenant ?? null,
        activeRole: sessionState?.activeRole ?? null,
        permissions: sessionState?.permissions ?? [],
        memberships: sessionState?.memberships ?? [],
        farms: sessionState?.farms ?? [],
        onboardingRequired: sessionState?.onboardingRequired ?? false,
        sessionId: sessionState?.sessionId ?? null,
        activeFarmId,
        setActiveFarmId,
        sessions,
        reloadSessions,
        changePassword,
        reloadContext,
        login,
        register,
        logout,
        refreshSession,
        completeOnboarding,
        switchTenant,
        syncLocale,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}

export interface ApiMeta {
  requestId: string;
  timestamp: string;
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details: Record<string, string> | Record<string, unknown> | null;
  };
  meta: ApiMeta;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: Record<string, string> | Record<string, unknown> | null;
  public readonly requestId?: string;

  constructor(options: {
    message: string;
    status: number;
    code: string;
    details?: Record<string, string> | Record<string, unknown> | null;
    requestId?: string;
  }) {
    super(options.message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.details = options.details ?? null;
    this.requestId = options.requestId;
  }

  get fieldErrors(): Record<string, string> {
    if (!this.details || typeof this.details !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.details)) {
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  }
}

const DEFAULT_API_BASE_URL = 'http://localhost:4000/api/v1';

export function getApiBaseUrl(): string {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
      : undefined;
  let base = (configured?.trim() || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  // Guard against bare hostnames (e.g. "app.onrender.com/api/v1") missing a protocol,
  // which browsers resolve relative to the frontend origin and cause 405 on static hosts.
  if (
    base &&
    !base.startsWith('/') &&
    !/^https?:\/\//i.test(base)
  ) {
    base = `https://${base}`;
  }
  return base;
}

// Keep access tokens strictly in memory (never localStorage) per Architecture v1.0 Section 4.
let inMemoryAccessToken: string | null = null;
let inMemoryTenantId: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;
let refreshHandler: (() => Promise<string | null>) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setActiveTenantHeader(tenantId: string | null): void {
  inMemoryTenantId = tenantId;
}

export function registerTokenRefreshHandler(handler: (() => Promise<string | null>) | null): void {
  refreshHandler = handler;
}

async function runSingleFlightRefresh(): Promise<string | null> {
  if (!refreshHandler) return null;
  if (!refreshInFlight) {
    refreshInFlight = refreshHandler().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  skipAuth?: boolean;
  skipRefreshRetry?: boolean;
  headers?: Record<string, string>;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (!options.skipAuth && inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  if (!options.skipAuth && inMemoryTenantId) {
    headers['X-Tenant-Id'] = inMemoryTenantId;
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError({
      message: 'Unable to reach the DeshiFlock backend server. Check your connection and try again.',
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  let parsed: ApiSuccessEnvelope<T> | ApiErrorEnvelope | null = null;
  try {
    parsed = (await response.json()) as ApiSuccessEnvelope<T> | ApiErrorEnvelope;
  } catch {
    parsed = null;
  }

  if (
    response.status === 401 &&
    !options.skipAuth &&
    !options.skipRefreshRetry &&
    parsed &&
    !parsed.success &&
    parsed.error.code === 'TOKEN_EXPIRED'
  ) {
    const renewedToken = await runSingleFlightRefresh();
    if (renewedToken) {
      return apiRequest<T>(path, { ...options, skipRefreshRetry: true });
    }
  }

  if (!response.ok || !parsed || !parsed.success) {
    if (parsed && !parsed.success) {
      throw new ApiError({
        message: parsed.error.message,
        status: response.status,
        code: parsed.error.code,
        details: parsed.error.details,
        requestId: parsed.meta?.requestId,
      });
    }
    if (response.status === 405) {
      throw new ApiError({
        message:
          'Login request hit a static host (405 Method Not Allowed). Verify VITE_API_BASE_URL points to your Render backend URL ending in /api/v1.',
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
      });
    }
    throw new ApiError({
      message: `Request failed with status ${response.status}.`,
      status: response.status,
      code: 'HTTP_ERROR',
    });
  }

  return parsed.data;
}

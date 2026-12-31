import crypto from 'node:crypto';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type NodeEnv = 'development' | 'test' | 'production';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';
export type CookieSameSite = 'lax' | 'strict' | 'none';

export interface AppConfig {
  nodeEnv: NodeEnv;
  port: number;
  host: string;
  apiPrefix: string;
  logLevel: LogLevel;
  corsOrigins: string[];
  databasePath: string;
  runMigrationsOnStart: boolean;
  jwtSecret: string;
  jwtIssuer: string;
  jwtAudience: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  refreshTokenRememberDays: number;
  refreshCookieName: string;
  refreshCookieSameSite: CookieSameSite;
  authRateLimitWindowMs: number;
  authRateLimitMaxAttempts: number;
  superAdminEmail?: string;
  superAdminPhone?: string;
  superAdminName: string;
  superAdminPassword?: string;
  platformTenantName: string;
}

const VALID_NODE_ENVS: ReadonlySet<string> = new Set(['development', 'test', 'production']);
const VALID_LOG_LEVELS: ReadonlySet<string> = new Set(['debug', 'info', 'warn', 'error', 'silent']);
const VALID_SAME_SITE: ReadonlySet<string> = new Set(['lax', 'strict', 'none']);

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = path.resolve(CURRENT_DIR, '..', '..');

let envLoaded = false;

function loadDotEnvFile(): void {
  if (envLoaded) return;
  envLoaded = true;
  dotenv.config({ path: path.join(BACKEND_ROOT, '.env'), quiet: true });
}

function parsePort(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return 4000;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error(`Invalid PORT value "${raw}". Expected an integer between 0 and 65535.`);
  }
  return parsed;
}

function parseNodeEnv(raw: string | undefined): NodeEnv {
  const value = (raw ?? 'development').trim().toLowerCase();
  if (!VALID_NODE_ENVS.has(value)) {
    throw new Error(
      `Invalid NODE_ENV value "${raw}". Expected one of: development, test, production.`
    );
  }
  return value as NodeEnv;
}

function parseLogLevel(raw: string | undefined, nodeEnv: NodeEnv): LogLevel {
  if (raw === undefined || raw.trim() === '') {
    return nodeEnv === 'test' ? 'silent' : 'info';
  }
  const value = raw.trim().toLowerCase();
  if (!VALID_LOG_LEVELS.has(value)) {
    throw new Error(
      `Invalid LOG_LEVEL value "${raw}". Expected one of: debug, info, warn, error, silent.`
    );
  }
  return value as LogLevel;
}

function parseApiPrefix(raw: string | undefined): string {
  const value = (raw ?? '/api/v1').trim();
  if (!value.startsWith('/')) {
    throw new Error(`Invalid API_PREFIX value "${raw}". Prefix must start with "/".`);
  }
  const normalized = value.replace(/\/+$/, '');
  return normalized === '' ? '/api/v1' : normalized;
}

function parseBoolean(raw: string | undefined, defaultValue: boolean, name: string): boolean {
  if (raw === undefined || raw.trim() === '') return defaultValue;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  throw new Error(`Invalid ${name} value "${raw}". Expected "true" or "false".`);
}

function parseCorsOrigins(raw: string | undefined): string[] {
  const value = (raw ?? 'http://localhost:3000').trim();
  if (value === '') return [];
  return value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);
}

function parseCookieSameSite(raw: string | undefined): CookieSameSite {
  if (raw === undefined || raw.trim() === '') return 'lax';
  const value = raw.trim().toLowerCase();
  if (!VALID_SAME_SITE.has(value)) {
    throw new Error(
      `Invalid REFRESH_COOKIE_SAME_SITE value "${raw}". Expected one of: lax, strict, none.`
    );
  }
  return value as CookieSameSite;
}

function parseDatabasePath(raw: string | undefined, nodeEnv: NodeEnv): string {
  const fallback = nodeEnv === 'test' ? ':memory:' : './data/deshiflock.sqlite';
  const value = (raw ?? fallback).trim();
  if (value === '') {
    throw new Error('Invalid DATABASE_PATH value. Provide a file path or ":memory:".');
  }
  if (value === ':memory:') return value;
  return path.isAbsolute(value) ? value : path.resolve(BACKEND_ROOT, value);
}

function parsePositiveInt(
  raw: string | undefined,
  defaultValue: number,
  name: string,
  min = 1
): number {
  if (raw === undefined || raw.trim() === '') return defaultValue;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min) {
    throw new Error(`Invalid ${name} value "${raw}". Expected an integer >= ${min}.`);
  }
  return parsed;
}

let cachedDevJwtSecret: string | null = null;

function parseOptionalTrimmed(raw: string | undefined): string | undefined {
  const value = raw?.trim();
  return value ? value : undefined;
}

function parseJwtSecret(raw: string | undefined, nodeEnv: NodeEnv): string {
  const value = raw?.trim();
  if (value && value.length >= 32) {
    return value;
  }
  if (value && value.length < 32) {
    throw new Error('Invalid JWT_SECRET value. Secret must be at least 32 characters long.');
  }
  if (nodeEnv === 'production') {
    throw new Error('Missing required JWT_SECRET environment variable in production.');
  }
  if (!cachedDevJwtSecret) {
    cachedDevJwtSecret = crypto.randomBytes(48).toString('hex');
  }
  return cachedDevJwtSecret;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (env === process.env) {
    loadDotEnvFile();
  }

  const nodeEnv = parseNodeEnv(env.NODE_ENV);
  const jwtIssuer = (env.JWT_ISSUER ?? 'deshiflock-api').trim() || 'deshiflock-api';
  const jwtAudience = (env.JWT_AUDIENCE ?? 'deshiflock-client').trim() || 'deshiflock-client';
  const refreshCookieName =
    (env.REFRESH_COOKIE_NAME ?? 'df_refresh_token').trim() || 'df_refresh_token';
  const refreshCookieSameSite = parseCookieSameSite(env.REFRESH_COOKIE_SAME_SITE);

  return Object.freeze({
    nodeEnv,
    port: parsePort(env.PORT),
    host: (env.HOST ?? '0.0.0.0').trim() || '0.0.0.0',
    apiPrefix: parseApiPrefix(env.API_PREFIX),
    logLevel: parseLogLevel(env.LOG_LEVEL, nodeEnv),
    corsOrigins: parseCorsOrigins(env.CORS_ORIGIN),
    databasePath: parseDatabasePath(env.DATABASE_PATH, nodeEnv),
    runMigrationsOnStart: parseBoolean(
      env.DATABASE_RUN_MIGRATIONS_ON_START,
      true,
      'DATABASE_RUN_MIGRATIONS_ON_START'
    ),
    jwtSecret: parseJwtSecret(env.JWT_SECRET, nodeEnv),
    jwtIssuer,
    jwtAudience,
    accessTokenTtlSeconds: parsePositiveInt(
      env.ACCESS_TOKEN_TTL_SECONDS,
      900,
      'ACCESS_TOKEN_TTL_SECONDS',
      60
    ),
    refreshTokenTtlDays: parsePositiveInt(
      env.REFRESH_TOKEN_TTL_DAYS,
      7,
      'REFRESH_TOKEN_TTL_DAYS',
      1
    ),
    refreshTokenRememberDays: parsePositiveInt(
      env.REFRESH_TOKEN_REMEMBER_DAYS,
      30,
      'REFRESH_TOKEN_REMEMBER_DAYS',
      1
    ),
    refreshCookieName,
    refreshCookieSameSite,
    authRateLimitWindowMs: parsePositiveInt(
      env.AUTH_RATE_LIMIT_WINDOW_MS,
      15 * 60 * 1000,
      'AUTH_RATE_LIMIT_WINDOW_MS',
      1000
    ),
    authRateLimitMaxAttempts: parsePositiveInt(
      env.AUTH_RATE_LIMIT_MAX_ATTEMPTS,
      10,
      'AUTH_RATE_LIMIT_MAX_ATTEMPTS',
      1
    ),
    superAdminEmail: parseOptionalTrimmed(env.SUPER_ADMIN_EMAIL),
    superAdminPhone: parseOptionalTrimmed(env.SUPER_ADMIN_PHONE),
    superAdminName: (env.SUPER_ADMIN_NAME ?? 'DeshiFlock Platform Admin').trim() ||
      'DeshiFlock Platform Admin',
    superAdminPassword: parseOptionalTrimmed(env.SUPER_ADMIN_PASSWORD),
    platformTenantName: (env.PLATFORM_TENANT_NAME ?? 'DeshiFlock Platform').trim() ||
      'DeshiFlock Platform',
  });
}

export { BACKEND_ROOT };

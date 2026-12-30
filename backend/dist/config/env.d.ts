export type NodeEnv = 'development' | 'test' | 'production';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';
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
    authRateLimitWindowMs: number;
    authRateLimitMaxAttempts: number;
    superAdminEmail?: string;
    superAdminPhone?: string;
    superAdminName: string;
    superAdminPassword?: string;
    platformTenantName: string;
}
declare const BACKEND_ROOT: string;
export declare function loadConfig(env?: NodeJS.ProcessEnv): AppConfig;
export { BACKEND_ROOT };

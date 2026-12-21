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
}
declare const BACKEND_ROOT: string;
export declare function loadConfig(env?: NodeJS.ProcessEnv): AppConfig;
export { BACKEND_ROOT };

import { LogLevel } from '../config/env.js';
export type LogMeta = Record<string, unknown>;
export interface Logger {
    readonly level: LogLevel;
    debug: (message: string, meta?: LogMeta) => void;
    info: (message: string, meta?: LogMeta) => void;
    warn: (message: string, meta?: LogMeta) => void;
    error: (message: string, meta?: LogMeta) => void;
}
export declare function createLogger(level?: LogLevel, service?: string): Logger;

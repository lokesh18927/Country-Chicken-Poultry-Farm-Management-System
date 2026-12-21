import { LogLevel } from '../config/env.js';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

export type LogMeta = Record<string, unknown>;

export interface Logger {
  readonly level: LogLevel;
  debug: (message: string, meta?: LogMeta) => void;
  info: (message: string, meta?: LogMeta) => void;
  warn: (message: string, meta?: LogMeta) => void;
  error: (message: string, meta?: LogMeta) => void;
}

function serializeMeta(meta?: LogMeta): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const serialized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (value instanceof Error) {
      serialized[key] = {
        name: value.name,
        message: value.message,
        stack: value.stack,
      };
    } else {
      serialized[key] = value;
    }
  }
  return serialized;
}

export function createLogger(level: LogLevel = 'info', service = 'deshiflock-backend'): Logger {
  const threshold = LEVEL_PRIORITY[level];

  const write = (entryLevel: Exclude<LogLevel, 'silent'>, message: string, meta?: LogMeta): void => {
    if (LEVEL_PRIORITY[entryLevel] < threshold) return;

    const payload = {
      timestamp: new Date().toISOString(),
      level: entryLevel,
      service,
      message,
      ...(meta ? { meta: serializeMeta(meta) } : {}),
    };

    const line = JSON.stringify(payload);
    if (entryLevel === 'error') {
      console.error(line);
    } else if (entryLevel === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }
  };

  return {
    level,
    debug: (message, meta) => write('debug', message, meta),
    info: (message, meta) => write('info', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    error: (message, meta) => write('error', message, meta),
  };
}

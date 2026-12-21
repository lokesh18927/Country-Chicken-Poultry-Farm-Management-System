import { DatabaseSync } from 'node:sqlite';
import { Logger } from '../common/logger.js';
export declare const DEFAULT_MIGRATIONS_DIR: string;
export interface MigrationResult {
    applied: string[];
    skipped: string[];
}
export declare function ensureMigrationsTable(db: DatabaseSync): void;
export declare function getAppliedMigrations(db: DatabaseSync): Set<string>;
export declare function runMigrations(db: DatabaseSync, logger: Logger, migrationsDir?: string): MigrationResult;

import { DatabaseSync } from 'node:sqlite';
import { Logger } from '../common/logger.js';
import { DatabaseHealthStatus } from '../common/types.js';
export interface DatabaseClient {
    readonly path: string;
    readonly isConnected: boolean;
    connect: () => DatabaseSync;
    getConnection: () => DatabaseSync;
    healthCheck: () => DatabaseHealthStatus;
    close: () => void;
}
export declare function createDatabaseClient(databasePath: string, logger: Logger): DatabaseClient;

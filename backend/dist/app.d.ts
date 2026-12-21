import { Express } from 'express';
import { Logger } from './common/logger.js';
import { AppConfig } from './config/env.js';
import { DatabaseClient } from './database/client.js';
export interface AppDependencies {
    config: AppConfig;
    logger?: Logger;
    dbClient?: DatabaseClient;
}
export interface CreatedApp {
    app: Express;
    logger: Logger;
    dbClient: DatabaseClient;
}
/**
 * Constructs the Express application without starting an HTTP listener.
 * Safe to import directly in automated tests.
 */
export declare function createApp(deps: AppDependencies): CreatedApp;

import { Router } from 'express';
import { AppConfig } from '../config/env.js';
import { DatabaseClient } from '../database/client.js';
export interface RouteDependencies {
    config: AppConfig;
    dbClient: DatabaseClient;
}
/**
 * Registers versioned API routes under `config.apiPrefix` (default: `/api/v1`).
 * Future business modules should be mounted here one module at a time, e.g.:
 *   router.use('/auth', createAuthRouter(deps));
 */
export declare function createApiRouter(deps: RouteDependencies): Router;

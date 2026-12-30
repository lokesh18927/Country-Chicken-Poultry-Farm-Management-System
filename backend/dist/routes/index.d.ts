import { Router } from 'express';
import { Logger } from '../common/logger.js';
import { AppConfig } from '../config/env.js';
import { DatabaseClient } from '../database/client.js';
export interface RouteDependencies {
    config: AppConfig;
    dbClient: DatabaseClient;
    logger: Logger;
}
/**
 * Registers versioned API routes under `config.apiPrefix` (default: `/api/v1`).
 * All four DeshiFlock modules share Module 1's auth & RBAC middleware.
 */
export declare function createApiRouter(deps: RouteDependencies): Router;

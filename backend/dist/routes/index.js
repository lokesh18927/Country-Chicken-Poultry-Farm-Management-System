import { Router } from 'express';
import { createHealthRouter } from './health.routes.js';
/**
 * Registers versioned API routes under `config.apiPrefix` (default: `/api/v1`).
 * Future business modules should be mounted here one module at a time, e.g.:
 *   router.use('/auth', createAuthRouter(deps));
 */
export function createApiRouter(deps) {
    const router = Router();
    router.use(createHealthRouter(deps.config, deps.dbClient));
    return router;
}
//# sourceMappingURL=index.js.map
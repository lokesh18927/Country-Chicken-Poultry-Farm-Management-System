import express from 'express';
import { createLogger } from './common/logger.js';
import { createDatabaseClient } from './database/client.js';
import { globalErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestContextMiddleware } from './middleware/requestContext.js';
import { corsMiddleware, securityHeadersMiddleware } from './middleware/security.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createApiRouter } from './routes/index.js';
/**
 * Constructs the Express application without starting an HTTP listener.
 * Safe to import directly in automated tests.
 */
export function createApp(deps) {
    const logger = deps.logger ?? createLogger(deps.config.logLevel);
    const dbClient = deps.dbClient ?? createDatabaseClient(deps.config.databasePath, logger);
    const app = express();
    app.disable('x-powered-by');
    app.use(requestContextMiddleware(logger));
    app.use(securityHeadersMiddleware);
    app.use(corsMiddleware(deps.config.corsOrigins));
    app.use(express.json({ limit: '1mb' }));
    // Root health endpoint for liveness/readiness checks
    app.use(createHealthRouter(deps.config, dbClient));
    // Versioned API router (future business modules mount here)
    app.use(deps.config.apiPrefix, createApiRouter({ config: deps.config, dbClient }));
    // Centralized 404 & error handling
    app.use(notFoundHandler);
    app.use(globalErrorHandler(logger));
    return { app, logger, dbClient };
}
//# sourceMappingURL=app.js.map
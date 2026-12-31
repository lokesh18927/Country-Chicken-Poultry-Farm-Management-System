import express, { Express } from 'express';
import { createLogger, Logger } from './common/logger.js';
import { AppConfig } from './config/env.js';
import { createDatabaseClient, DatabaseClient } from './database/client.js';
import { globalErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestContextMiddleware } from './middleware/requestContext.js';
import { corsMiddleware, securityHeadersMiddleware } from './middleware/security.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createApiRouter } from './routes/index.js';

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
export function createApp(deps: AppDependencies): CreatedApp {
  const logger = deps.logger ?? createLogger(deps.config.logLevel);
  const dbClient = deps.dbClient ?? createDatabaseClient(deps.config.databasePath, logger);

  const app = express();
  app.disable('x-powered-by');
  if (deps.config.nodeEnv === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(requestContextMiddleware(logger));
  app.use(securityHeadersMiddleware);
  app.use(corsMiddleware(deps.config.corsOrigins));
  app.use(express.json({ limit: '1mb' }));

  // Root health endpoint for liveness/readiness checks
  app.use(createHealthRouter(deps.config, dbClient));

  // Versioned API router
  app.use(deps.config.apiPrefix, createApiRouter({ config: deps.config, dbClient, logger }));

  // Centralized 404 & error handling
  app.use(notFoundHandler);
  app.use(globalErrorHandler(logger));

  return { app, logger, dbClient };
}

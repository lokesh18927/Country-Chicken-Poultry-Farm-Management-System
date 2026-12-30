import http from 'node:http';
import { createApp } from './app.js';
import { createLogger } from './common/logger.js';
import { loadConfig } from './config/env.js';
import { createDatabaseClient } from './database/client.js';
import { runMigrations } from './database/migrator.js';
import { AuthRepository } from './modules/auth/auth.repository.js';
import { ensureSuperAdminBootstrap } from './modules/organization/organization.routes.js';
function startServer() {
    const config = loadConfig();
    const logger = createLogger(config.logLevel);
    const dbClient = createDatabaseClient(config.databasePath, logger);
    const db = dbClient.connect();
    if (config.runMigrationsOnStart) {
        const migrationResult = runMigrations(db, logger);
        logger.info('Database migrations verified', {
            appliedCount: migrationResult.applied.length,
            skippedCount: migrationResult.skipped.length,
        });
    }
    // Optional platform control-plane super-admin bootstrap (Module 2).
    ensureSuperAdminBootstrap({
        config,
        authRepository: new AuthRepository(dbClient),
        logger,
    });
    const { app } = createApp({ config, logger, dbClient });
    const server = http.createServer(app);
    let isShuttingDown = false;
    const shutdown = (signal) => {
        if (isShuttingDown)
            return;
        isShuttingDown = true;
        logger.info('Shutdown signal received; closing resources', { signal });
        server.close((error) => {
            if (error) {
                logger.error('Error while closing HTTP server', { error });
            }
            dbClient.close();
            logger.info('Server shutdown complete');
            process.exit(error ? 1 : 0);
        });
        setTimeout(() => {
            logger.warn('Forced shutdown timeout reached; exiting');
            dbClient.close();
            process.exit(1);
        }, 10_000).unref();
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    server.listen(config.port, config.host, () => {
        logger.info('DeshiFlock backend started', {
            environment: config.nodeEnv,
            host: config.host,
            port: config.port,
            apiPrefix: config.apiPrefix,
            healthUrl: `http://localhost:${config.port}/health`,
        });
    });
    server.on('error', (error) => {
        logger.error('HTTP server failed to start', { error });
        dbClient.close();
        process.exit(1);
    });
}
try {
    startServer();
}
catch (error) {
    console.error('Failed to start backend server:', error instanceof Error ? error.message : error);
    process.exit(1);
}
//# sourceMappingURL=server.js.map
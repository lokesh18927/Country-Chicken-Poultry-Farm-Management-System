import { createLogger } from '../common/logger.js';
import { loadConfig } from '../config/env.js';
import { createDatabaseClient } from './client.js';
import { runMigrations } from './migrator.js';
function main() {
    const config = loadConfig();
    const logger = createLogger(config.logLevel);
    const dbClient = createDatabaseClient(config.databasePath, logger);
    try {
        const db = dbClient.connect();
        const result = runMigrations(db, logger);
        logger.info('Migration command finished', {
            appliedCount: result.applied.length,
            skippedCount: result.skipped.length,
        });
    }
    finally {
        dbClient.close();
    }
}
try {
    main();
}
catch (error) {
    console.error('Migration failed:', error instanceof Error ? error.message : error);
    process.exit(1);
}
//# sourceMappingURL=migrate.js.map
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { AppError } from '../common/errors.js';
function ensureParentDirectory(databasePath) {
    if (databasePath === ':memory:')
        return;
    const dir = path.dirname(databasePath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
}
export function createDatabaseClient(databasePath, logger) {
    let connection = null;
    const connect = () => {
        if (connection)
            return connection;
        try {
            ensureParentDirectory(databasePath);
            const db = new DatabaseSync(databasePath);
            db.exec('PRAGMA foreign_keys = ON;');
            db.exec('PRAGMA busy_timeout = 5000;');
            if (databasePath !== ':memory:') {
                db.exec('PRAGMA journal_mode = WAL;');
            }
            db.prepare('SELECT 1 AS ok').get();
            connection = db;
            logger.info('Database connected', { engine: 'sqlite', target: databasePath });
            return db;
        }
        catch (error) {
            logger.error('Database connection failed', { engine: 'sqlite', target: databasePath, error });
            throw new AppError('Failed to connect to database.', {
                statusCode: 503,
                code: 'DATABASE_CONNECTION_ERROR',
                details: { engine: 'sqlite', target: databasePath },
                cause: error,
            });
        }
    };
    const getConnection = () => {
        if (!connection) {
            throw new AppError('Database connection has not been initialized.', {
                statusCode: 503,
                code: 'DATABASE_NOT_INITIALIZED',
            });
        }
        return connection;
    };
    const healthCheck = () => {
        const start = performance.now();
        try {
            const db = getConnection();
            db.prepare('SELECT 1 AS ok').get();
            return {
                status: 'up',
                engine: 'sqlite',
                target: databasePath === ':memory:' ? ':memory:' : path.basename(databasePath),
                latencyMs: Number((performance.now() - start).toFixed(2)),
            };
        }
        catch (error) {
            return {
                status: 'down',
                engine: 'sqlite',
                target: databasePath === ':memory:' ? ':memory:' : path.basename(databasePath),
                latencyMs: Number((performance.now() - start).toFixed(2)),
                error: error instanceof Error ? error.message : 'Unknown database error',
            };
        }
    };
    const close = () => {
        if (!connection)
            return;
        try {
            connection.close();
            logger.info('Database connection closed', { engine: 'sqlite', target: databasePath });
        }
        catch (error) {
            logger.error('Error while closing database connection', { error });
        }
        finally {
            connection = null;
        }
    };
    return {
        get path() {
            return databasePath;
        },
        get isConnected() {
            return connection !== null;
        },
        connect,
        getConnection,
        healthCheck,
        close,
    };
}
//# sourceMappingURL=client.js.map
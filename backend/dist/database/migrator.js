import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_MIGRATIONS_DIR = path.join(CURRENT_DIR, 'migrations');
export function ensureMigrationsTable(db) {
    db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    );
  `);
}
export function getAppliedMigrations(db) {
    ensureMigrationsTable(db);
    const rows = db.prepare('SELECT name FROM _migrations ORDER BY name ASC').all();
    return new Set(rows.map((row) => row.name));
}
export function runMigrations(db, logger, migrationsDir = DEFAULT_MIGRATIONS_DIR) {
    ensureMigrationsTable(db);
    if (!fs.existsSync(migrationsDir)) {
        logger.debug('No migrations directory present; skipping SQL migrations', { migrationsDir });
        return { applied: [], skipped: [] };
    }
    const files = fs
        .readdirSync(migrationsDir)
        .filter((file) => file.endsWith('.sql'))
        .sort((a, b) => a.localeCompare(b));
    const appliedSet = getAppliedMigrations(db);
    const insertStmt = db.prepare('INSERT INTO _migrations (name, applied_at) VALUES (?, ?)');
    const applied = [];
    const skipped = [];
    for (const file of files) {
        if (appliedSet.has(file)) {
            skipped.push(file);
            continue;
        }
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8').trim();
        if (sql.length === 0) {
            skipped.push(file);
            continue;
        }
        db.exec('BEGIN IMMEDIATE;');
        try {
            db.exec(sql);
            insertStmt.run(file, new Date().toISOString());
            db.exec('COMMIT;');
            applied.push(file);
            logger.info('Applied database migration', { migration: file });
        }
        catch (error) {
            db.exec('ROLLBACK;');
            logger.error('Database migration failed; rolled back', { migration: file, error });
            throw error;
        }
    }
    return { applied, skipped };
}
//# sourceMappingURL=migrator.js.map
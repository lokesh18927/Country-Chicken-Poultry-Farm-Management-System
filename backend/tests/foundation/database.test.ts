import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createLogger } from '../../src/common/logger.js';
import { createDatabaseClient } from '../../src/database/client.js';
import { getAppliedMigrations, runMigrations } from '../../src/database/migrator.js';

describe('database foundation', () => {
  const logger = createLogger('silent');

  it('connects to in-memory SQLite, reports health up, and closes cleanly', () => {
    const dbClient = createDatabaseClient(':memory:', logger);

    assert.equal(dbClient.isConnected, false);
    assert.equal(dbClient.healthCheck().status, 'down');

    dbClient.connect();
    assert.equal(dbClient.isConnected, true);

    const health = dbClient.healthCheck();
    assert.equal(health.status, 'up');
    assert.equal(health.engine, 'sqlite');
    assert.equal(health.target, ':memory:');
    assert.equal(typeof health.latencyMs, 'number');

    dbClient.close();
    assert.equal(dbClient.isConnected, false);
    assert.equal(dbClient.healthCheck().status, 'down');
  });

  it('applies SQL migrations idempotently and records them in _migrations', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deshiflock-mig-'));
    fs.writeFileSync(
      path.join(tmpDir, '001_infra_probe.sql'),
      'CREATE TABLE _infra_probe (id INTEGER PRIMARY KEY, label TEXT NOT NULL);'
    );

    const dbClient = createDatabaseClient(':memory:', logger);
    try {
      const db = dbClient.connect();

      const firstRun = runMigrations(db, logger, tmpDir);
      assert.deepEqual(firstRun.applied, ['001_infra_probe.sql']);
      assert.deepEqual(firstRun.skipped, []);

      const secondRun = runMigrations(db, logger, tmpDir);
      assert.deepEqual(secondRun.applied, []);
      assert.deepEqual(secondRun.skipped, ['001_infra_probe.sql']);

      const applied = getAppliedMigrations(db);
      assert.equal(applied.has('001_infra_probe.sql'), true);
    } finally {
      dbClient.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

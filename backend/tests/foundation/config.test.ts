import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { BACKEND_ROOT, loadConfig } from '../../src/config/env.js';

describe('loadConfig', () => {
  it('applies safe defaults when optional env vars are omitted', () => {
    const config = loadConfig({});
    assert.equal(config.nodeEnv, 'development');
    assert.equal(config.port, 4000);
    assert.equal(config.host, '0.0.0.0');
    assert.equal(config.apiPrefix, '/api/v1');
    assert.equal(config.logLevel, 'info');
    assert.deepEqual(config.corsOrigins, ['http://localhost:3000']);
    assert.equal(config.refreshCookieSameSite, 'lax');
    assert.equal(config.databasePath, path.resolve(BACKEND_ROOT, './data/deshiflock.sqlite'));
    assert.equal(config.runMigrationsOnStart, true);
  });

  it('uses :memory: database and silent logs by default in test mode', () => {
    const config = loadConfig({ NODE_ENV: 'test' });
    assert.equal(config.nodeEnv, 'test');
    assert.equal(config.logLevel, 'silent');
    assert.equal(config.databasePath, ':memory:');
  });

  it('normalizes trailing slashes in API_PREFIX and parses CORS origins', () => {
    const config = loadConfig({
      API_PREFIX: '/api/v2///',
      CORS_ORIGIN: 'http://localhost:3000/, https://farm.example.com/ ',
      DATABASE_RUN_MIGRATIONS_ON_START: 'false',
      REFRESH_COOKIE_SAME_SITE: 'none',
      PORT: '5050',
    });
    assert.equal(config.apiPrefix, '/api/v2');
    assert.deepEqual(config.corsOrigins, ['http://localhost:3000', 'https://farm.example.com']);
    assert.equal(config.refreshCookieSameSite, 'none');
    assert.equal(config.runMigrationsOnStart, false);
    assert.equal(config.port, 5050);
  });

  it('rejects invalid PORT, NODE_ENV, LOG_LEVEL, API_PREFIX, and boolean values', () => {
    assert.throws(() => loadConfig({ PORT: 'not-a-port' }), /Invalid PORT/);
    assert.throws(() => loadConfig({ PORT: '70000' }), /Invalid PORT/);
    assert.throws(() => loadConfig({ NODE_ENV: 'staging' }), /Invalid NODE_ENV/);
    assert.throws(() => loadConfig({ LOG_LEVEL: 'verbose' }), /Invalid LOG_LEVEL/);
    assert.throws(() => loadConfig({ API_PREFIX: 'api/v1' }), /Invalid API_PREFIX/);
    assert.throws(
      () => loadConfig({ DATABASE_RUN_MIGRATIONS_ON_START: 'yes' }),
      /Invalid DATABASE_RUN_MIGRATIONS_ON_START/
    );
    assert.throws(
      () => loadConfig({ REFRESH_COOKIE_SAME_SITE: 'cross' }),
      /Invalid REFRESH_COOKIE_SAME_SITE/
    );
  });

  it('enforces strong JWT_SECRET in production', () => {
    assert.throws(
      () => loadConfig({ NODE_ENV: 'production' }),
      /Missing required JWT_SECRET/
    );
    assert.throws(
      () => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'too-short' }),
      /at least 32 characters/
    );
    const prod = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: '0123456789abcdef0123456789abcdef',
    });
    assert.equal(prod.jwtSecret.length, 32);
  });
});

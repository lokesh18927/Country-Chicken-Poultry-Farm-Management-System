import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/common/logger.js';
import { loadConfig } from '../../src/config/env.js';
import { createDatabaseClient } from '../../src/database/client.js';

interface TestServer {
  baseUrl: string;
  close: () => Promise<void>;
  dbClient: ReturnType<typeof createDatabaseClient>;
}

const activeServers: TestServer[] = [];

async function startTestServer(connectDb = true): Promise<TestServer> {
  const config = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', PORT: '0' });
  const logger = createLogger(config.logLevel);
  const dbClient = createDatabaseClient(':memory:', logger);
  if (connectDb) {
    dbClient.connect();
  }

  const { app } = createApp({ config, logger, dbClient });
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address() as AddressInfo;
  const testServer: TestServer = {
    baseUrl: `http://127.0.0.1:${address.port}`,
    dbClient,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      dbClient.close();
    },
  };

  activeServers.push(testServer);
  return testServer;
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const server = activeServers.pop();
    if (server) {
      await server.close();
    }
  }
});

describe('backend foundation HTTP app', () => {
  it('returns 200 OK on GET /health and GET /api/v1/health when database is connected', async () => {
    const server = await startTestServer(true);

    for (const route of ['/health', '/api/v1/health']) {
      const response = await fetch(`${server.baseUrl}${route}`, {
        headers: { 'x-request-id': 'test-req-123' },
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('x-request-id'), 'test-req-123');
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');

      const body = (await response.json()) as {
        success: boolean;
        data: { status: string; service: string; database: { status: string; engine: string } };
        meta: { requestId: string; timestamp: string };
      };

      assert.equal(body.success, true);
      assert.equal(body.data.status, 'ok');
      assert.equal(body.data.service, 'deshiflock-backend');
      assert.equal(body.data.database.status, 'up');
      assert.equal(body.data.database.engine, 'sqlite');
      assert.equal(body.meta.requestId, 'test-req-123');
      assert.ok(body.meta.timestamp);
    }
  });

  it('returns 503 degraded on GET /health when database is not connected', async () => {
    const server = await startTestServer(false);
    const response = await fetch(`${server.baseUrl}/health`);

    assert.equal(response.status, 503);
    const body = (await response.json()) as {
      success: boolean;
      data: { status: string; database: { status: string } };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'degraded');
    assert.equal(body.data.database.status, 'down');
  });

  it('returns standard 404 JSON envelope for unknown routes', async () => {
    const server = await startTestServer(true);
    const response = await fetch(`${server.baseUrl}/api/v1/nonexistent`);

    assert.equal(response.status, 404);
    const body = (await response.json()) as {
      success: boolean;
      error: { code: string; message: string };
      meta: { requestId: string };
    };

    assert.equal(body.success, false);
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.match(body.error.message, /\/api\/v1\/nonexistent/);
    assert.ok(body.meta.requestId);
  });

  it('returns standard 400 JSON envelope for malformed JSON payloads', async () => {
    const server = await startTestServer(true);
    const response = await fetch(`${server.baseUrl}/api/v1/health`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"bad":',
    });

    assert.equal(response.status, 400);
    const body = (await response.json()) as {
      success: boolean;
      error: { code: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_JSON');
  });

  it('applies configured CORS headers for allowed frontend origin', async () => {
    const server = await startTestServer(true);
    const response = await fetch(`${server.baseUrl}/health`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:3000' },
    });

    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:3000');
  });
});

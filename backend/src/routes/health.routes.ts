import { Router } from 'express';
import { sendSuccess } from '../common/response.js';
import { HealthPayload } from '../common/types.js';
import { AppConfig } from '../config/env.js';
import { DatabaseClient } from '../database/client.js';

export function createHealthRouter(config: AppConfig, dbClient: DatabaseClient): Router {
  const router = Router();

  router.get('/health', (req, res) => {
    const dbStatus = dbClient.healthCheck();
    const isHealthy = dbStatus.status === 'up';

    const payload: HealthPayload = {
      status: isHealthy ? 'ok' : 'degraded',
      service: 'deshiflock-backend',
      environment: config.nodeEnv,
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      database: dbStatus,
    };

    sendSuccess(req, res, payload, isHealthy ? 200 : 503);
  });

  return router;
}

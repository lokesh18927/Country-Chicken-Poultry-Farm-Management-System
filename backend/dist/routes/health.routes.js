import { Router } from 'express';
import { sendSuccess } from '../common/response.js';
export function createHealthRouter(config, dbClient) {
    const router = Router();
    router.get('/health', (req, res) => {
        const dbStatus = dbClient.healthCheck();
        const isHealthy = dbStatus.status === 'up';
        const payload = {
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
//# sourceMappingURL=health.routes.js.map
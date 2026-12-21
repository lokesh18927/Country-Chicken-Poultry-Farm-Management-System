export interface ResponseMeta {
    requestId: string;
    timestamp: string;
}
export interface ApiErrorBody {
    code: string;
    message: string;
    details: unknown;
}
export interface ApiSuccessResponse<T = unknown> {
    success: true;
    data: T;
    meta: ResponseMeta;
}
export interface ApiErrorResponse {
    success: false;
    error: ApiErrorBody;
    meta: ResponseMeta;
}
export interface DatabaseHealthStatus {
    status: 'up' | 'down';
    engine: 'sqlite';
    target: string;
    latencyMs: number;
    error?: string;
}
export interface HealthPayload {
    status: 'ok' | 'degraded';
    service: string;
    environment: string;
    uptimeSeconds: number;
    database: DatabaseHealthStatus;
}

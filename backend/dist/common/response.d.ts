import { Request, Response } from 'express';
import { ApiErrorResponse, ApiSuccessResponse, ResponseMeta } from './types.js';
export declare function buildMeta(req: Request): ResponseMeta;
export declare function sendSuccess<T>(req: Request, res: Response, data: T, statusCode?: number): Response<ApiSuccessResponse<T>>;
export declare function sendError(req: Request, res: Response, options: {
    statusCode: number;
    code: string;
    message: string;
    details?: unknown;
}): Response<ApiErrorResponse>;

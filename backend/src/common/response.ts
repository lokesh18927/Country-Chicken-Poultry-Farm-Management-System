import { Request, Response } from 'express';
import { ApiErrorResponse, ApiSuccessResponse, ResponseMeta } from './types.js';

export function buildMeta(req: Request): ResponseMeta {
  return {
    requestId: req.requestId ?? 'unknown',
    timestamp: new Date().toISOString(),
  };
}

export function sendSuccess<T>(
  req: Request,
  res: Response,
  data: T,
  statusCode = 200
): Response<ApiSuccessResponse<T>> {
  return res.status(statusCode).json({
    success: true,
    data,
    meta: buildMeta(req),
  });
}

export function sendError(
  req: Request,
  res: Response,
  options: {
    statusCode: number;
    code: string;
    message: string;
    details?: unknown;
  }
): Response<ApiErrorResponse> {
  return res.status(options.statusCode).json({
    success: false,
    error: {
      code: options.code,
      message: options.message,
      details: options.details ?? null,
    },
    meta: buildMeta(req),
  });
}

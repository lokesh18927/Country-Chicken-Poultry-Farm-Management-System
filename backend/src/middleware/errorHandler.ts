import { NextFunction, Request, Response } from 'express';
import { createNotFoundError, isAppError } from '../common/errors.js';
import { Logger } from '../common/logger.js';
import { sendError } from '../common/response.js';

interface BodyParserSyntaxError extends SyntaxError {
  status?: number;
  body?: unknown;
}

function isJsonSyntaxError(error: unknown): error is BodyParserSyntaxError {
  return (
    error instanceof SyntaxError &&
    typeof (error as BodyParserSyntaxError).status === 'number' &&
    (error as BodyParserSyntaxError).status === 400 &&
    'body' in (error as object)
  );
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(createNotFoundError(`Route ${req.method} ${req.originalUrl} not found.`));
}

export function globalErrorHandler(logger: Logger) {
  return (error: unknown, req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) {
      next(error);
      return;
    }

    if (isJsonSyntaxError(error)) {
      sendError(req, res, {
        statusCode: 400,
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      });
      return;
    }

    if (isAppError(error)) {
      if (error.statusCode >= 500) {
        logger.error('Operational server error', {
          requestId: req.requestId,
          code: error.code,
          error,
        });
      }
      sendError(req, res, {
        statusCode: error.statusCode,
        code: error.code,
        message: error.message,
        details: error.details,
      });
      return;
    }

    logger.error('Unhandled application error', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      error,
    });

    sendError(req, res, {
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred.',
    });
  };
}

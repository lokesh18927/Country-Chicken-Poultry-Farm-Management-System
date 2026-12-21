import { createNotFoundError, isAppError } from '../common/errors.js';
import { sendError } from '../common/response.js';
function isJsonSyntaxError(error) {
    return (error instanceof SyntaxError &&
        typeof error.status === 'number' &&
        error.status === 400 &&
        'body' in error);
}
export function notFoundHandler(req, _res, next) {
    next(createNotFoundError(`Route ${req.method} ${req.originalUrl} not found.`));
}
export function globalErrorHandler(logger) {
    return (error, req, res, next) => {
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
//# sourceMappingURL=errorHandler.js.map
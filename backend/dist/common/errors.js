export class AppError extends Error {
    statusCode;
    code;
    details;
    isOperational;
    constructor(message, options = {}) {
        super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
        this.name = 'AppError';
        this.statusCode = options.statusCode ?? 500;
        this.code = options.code ?? 'INTERNAL_ERROR';
        this.details = options.details ?? null;
        this.isOperational = options.isOperational ?? true;
        Error.captureStackTrace?.(this, this.constructor);
    }
}
export function createNotFoundError(message, details = null) {
    return new AppError(message, {
        statusCode: 404,
        code: 'NOT_FOUND',
        details,
    });
}
export function createBadRequestError(message, details = null) {
    return new AppError(message, {
        statusCode: 400,
        code: 'BAD_REQUEST',
        details,
    });
}
export function createServiceUnavailableError(message, details = null) {
    return new AppError(message, {
        statusCode: 503,
        code: 'SERVICE_UNAVAILABLE',
        details,
    });
}
export function isAppError(error) {
    return error instanceof AppError;
}
//# sourceMappingURL=errors.js.map
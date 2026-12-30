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
export function createBadRequestError(message, code = 'BAD_REQUEST', details = null) {
    return new AppError(message, {
        statusCode: 400,
        code,
        details,
    });
}
export function createValidationError(message, fieldErrors) {
    return new AppError(message, {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        details: fieldErrors,
    });
}
export function createUnauthorizedError(message, code = 'UNAUTHORIZED', details = null) {
    return new AppError(message, {
        statusCode: 401,
        code,
        details,
    });
}
export function createForbiddenError(message, code = 'FORBIDDEN', details = null) {
    return new AppError(message, {
        statusCode: 403,
        code,
        details,
    });
}
export function createConflictError(message, code = 'CONFLICT', details = null) {
    return new AppError(message, {
        statusCode: 409,
        code,
        details,
    });
}
export function createTooManyRequestsError(message, details = null) {
    return new AppError(message, {
        statusCode: 429,
        code: 'TOO_MANY_REQUESTS',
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
export declare class AppError extends Error {
    readonly statusCode: number;
    readonly code: string;
    readonly details: unknown;
    readonly isOperational: boolean;
    constructor(message: string, options?: {
        statusCode?: number;
        code?: string;
        details?: unknown;
        isOperational?: boolean;
        cause?: unknown;
    });
}
export declare function createNotFoundError(message: string, details?: unknown): AppError;
export declare function createBadRequestError(message: string, details?: unknown): AppError;
export declare function createServiceUnavailableError(message: string, details?: unknown): AppError;
export declare function isAppError(error: unknown): error is AppError;

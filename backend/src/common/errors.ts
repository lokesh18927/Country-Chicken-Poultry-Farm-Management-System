export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details: unknown;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    options: {
      statusCode?: number;
      code?: string;
      details?: unknown;
      isOperational?: boolean;
      cause?: unknown;
    } = {}
  ) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.statusCode = options.statusCode ?? 500;
    this.code = options.code ?? 'INTERNAL_ERROR';
    this.details = options.details ?? null;
    this.isOperational = options.isOperational ?? true;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export function createNotFoundError(message: string, details: unknown = null): AppError {
  return new AppError(message, {
    statusCode: 404,
    code: 'NOT_FOUND',
    details,
  });
}

export function createBadRequestError(message: string, details: unknown = null): AppError {
  return new AppError(message, {
    statusCode: 400,
    code: 'BAD_REQUEST',
    details,
  });
}

export function createServiceUnavailableError(message: string, details: unknown = null): AppError {
  return new AppError(message, {
    statusCode: 503,
    code: 'SERVICE_UNAVAILABLE',
    details,
  });
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

import { NextFunction, Request, Response } from 'express';
import { Logger } from '../common/logger.js';
export declare function notFoundHandler(req: Request, _res: Response, next: NextFunction): void;
export declare function globalErrorHandler(logger: Logger): (error: unknown, req: Request, res: Response, next: NextFunction) => void;

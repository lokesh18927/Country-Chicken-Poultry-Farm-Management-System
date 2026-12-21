import { NextFunction, Request, Response } from 'express';
import { Logger } from '../common/logger.js';
export declare function requestContextMiddleware(logger: Logger): (req: Request, res: Response, next: NextFunction) => void;

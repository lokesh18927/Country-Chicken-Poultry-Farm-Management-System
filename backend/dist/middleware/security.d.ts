import { NextFunction, Request, Response } from 'express';
export declare function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void;
export declare function corsMiddleware(allowedOrigins: string[]): (req: Request, res: Response, next: NextFunction) => void;

import { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../common/response.js';
import {
    parseAdditionInput,
    parseBatchStatusInput,
    parseCreateBatchInput,
    parseMortalityInput,
    parseReconcileInput,
    parseSetSexSplitInput,
    parseTransferInput,
} from './batches.schemas.js';
import { BatchesService } from './batches.service.js';
import { BatchStatus } from './batches.types.js';

export class BatchesController {
    constructor(private readonly service: BatchesService) { }

    list = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const farmId = typeof req.query.farmId === 'string' ? req.query.farmId.trim() : undefined;
            const rawStatus =
                typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : undefined;
            const status: BatchStatus | undefined =
                rawStatus === 'active' || rawStatus === 'closed' ? rawStatus : undefined;
            const search = typeof req.query.search === 'string' ? req.query.search : undefined;

            const batches = this.service.listBatches(req.auth!, {
                farmId: farmId || undefined,
                status,
                search,
            });
            sendSuccess(req, res, { batches }, 200);
        } catch (error) {
            next(error);
        }
    };

    getById = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const batch = this.service.getBatch(req.auth!, String(req.params.batchId ?? ''));
            sendSuccess(req, res, { batch }, 200);
        } catch (error) {
            next(error);
        }
    };

    create = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const input = parseCreateBatchInput(req.body);
            const batch = this.service.createBatch(req.auth!, input, req.requestId ?? null);
            sendSuccess(req, res, { batch }, 201);
        } catch (error) {
            next(error);
        }
    };

    recordMortality = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const input = parseMortalityInput(req.body);
            const batch = this.service.recordMortality(
                req.auth!,
                String(req.params.batchId ?? ''),
                input,
                req.requestId ?? null
            );
            sendSuccess(req, res, { batch }, 201);
        } catch (error) {
            next(error);
        }
    };

    recordAddition = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const input = parseAdditionInput(req.body);
            const batch = this.service.recordAddition(
                req.auth!,
                String(req.params.batchId ?? ''),
                input,
                req.requestId ?? null
            );
            sendSuccess(req, res, { batch }, 201);
        } catch (error) {
            next(error);
        }
    };

    transfer = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const input = parseTransferInput(req.body);
            const result = this.service.transferBirds(
                req.auth!,
                String(req.params.batchId ?? ''),
                input,
                req.requestId ?? null
            );
            sendSuccess(req, res, result, 201);
        } catch (error) {
            next(error);
        }
    };

    reconcile = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const input = parseReconcileInput(req.body);
            const result = this.service.reconcileBatch(
                req.auth!,
                String(req.params.batchId ?? ''),
                input,
                req.requestId ?? null
            );
            sendSuccess(req, res, result, result.adjusted ? 201 : 200);
        } catch (error) {
            next(error);
        }
    };

    setSexSplit = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const input = parseSetSexSplitInput(req.body);
            const batch = this.service.setSexSplit(
                req.auth!,
                String(req.params.batchId ?? ''),
                input,
                req.requestId ?? null
            );
            sendSuccess(req, res, { batch }, 200);
        } catch (error) {
            next(error);
        }
    };

    updateStatus = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const input = parseBatchStatusInput(req.body);
            const batch = this.service.updateBatchStatus(
                req.auth!,
                String(req.params.batchId ?? ''),
                input,
                req.requestId ?? null
            );
            sendSuccess(req, res, { batch }, 200);
        } catch (error) {
            next(error);
        }
    };

    ledger = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const result = this.service.getBatchLedger(req.auth!, String(req.params.batchId ?? ''));
            sendSuccess(req, res, result, 200);
        } catch (error) {
            next(error);
        }
    };

    audit = (req: Request, res: Response, next: NextFunction): void => {
        try {
            const rawLimit = Number(req.query.limit ?? 100);
            const limit = Number.isFinite(rawLimit) ? rawLimit : 100;
            const events = this.service.getBatchAudit(
                req.auth!,
                String(req.params.batchId ?? ''),
                limit
            );
            sendSuccess(req, res, { events }, 200);
        } catch (error) {
            next(error);
        }
    };
}


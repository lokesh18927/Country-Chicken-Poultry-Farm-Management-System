import { createValidationError } from '../../common/errors.js';
import { BatchStatus, SexCategory } from './batches.types.js';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const BATCH_CODE_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/;
const VALID_SEX_CATEGORIES: ReadonlySet<string> = new Set(['mixed', 'female', 'male', 'chick']);
const VALID_STATUSES: ReadonlySet<string> = new Set(['active', 'closed']);

function asObject(body: unknown): Record<string, unknown> {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw createValidationError('Request body must be a JSON object.', {
            body: 'Expected a JSON object.',
        });
    }
    return body as Record<string, unknown>;
}

function readString(obj: Record<string, unknown>, key: string): string {
    const value = obj[key];
    return typeof value === 'string' ? value : '';
}

function isValidIsoDate(value: string): boolean {
    if (!ISO_DATE_REGEX.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function parsePositiveInteger(
    raw: unknown,
    field: string,
    errors: Record<string, string>,
    allowZero = false
): number {
    const value = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
    if (typeof value !== 'number' || !Number.isInteger(value)) {
        errors[field] = `${field} must be a whole number.`;
        return 0;
    }
    if (allowZero ? value < 0 : value <= 0) {
        errors[field] = allowZero
            ? `${field} cannot be negative.`
            : `${field} must be greater than zero.`;
        return 0;
    }
    if (value > 1_000_000) {
        errors[field] = `${field} exceeds maximum supported count (1,000,000).`;
        return 0;
    }
    return value;
}

export interface CreateBatchInput {
    farmId: string;
    batchCode: string;
    breed: string;
    placementDate: string;
    openingQuantity: number;
    maleCount?: number;
    femaleCount?: number;
    notes: string | null;
}

export function parseCreateBatchInput(body: unknown): CreateBatchInput {
    const obj = asObject(body);
    const errors: Record<string, string> = {};

    const farmId = readString(obj, 'farmId').trim();
    const batchCode = readString(obj, 'batchCode').trim().toUpperCase();
    const breed = readString(obj, 'breed').trim();
    const placementDate = readString(obj, 'placementDate').trim();
    const rawNotes = readString(obj, 'notes').trim();

    if (!farmId) {
        errors.farmId = 'Farm ID is required.';
    }
    if (!batchCode || !BATCH_CODE_REGEX.test(batchCode)) {
        errors.batchCode =
            'Batch code must be 2-40 characters using letters, numbers, hyphens, or underscores.';
    }
    if (!breed || breed.length < 2 || breed.length > 120) {
        errors.breed = 'Breed must be between 2 and 120 characters.';
    }
    if (!placementDate || !isValidIsoDate(placementDate)) {
        errors.placementDate = 'Placement date must be a valid date (YYYY-MM-DD).';
    }
    const openingQuantity = parsePositiveInteger(obj.openingQuantity, 'openingQuantity', errors, false);
    let maleCount: number | undefined;
    let femaleCount: number | undefined;
    const hasMale = obj.maleCount !== undefined && obj.maleCount !== null && String(obj.maleCount).trim() !== '';
    const hasFemale = obj.femaleCount !== undefined && obj.femaleCount !== null && String(obj.femaleCount).trim() !== '';
    if (hasMale || hasFemale) {
        maleCount = hasMale ? parsePositiveInteger(obj.maleCount, 'maleCount', errors, true) : 0;
        femaleCount = hasFemale ? parsePositiveInteger(obj.femaleCount, 'femaleCount', errors, true) : 0;
        if (!errors.maleCount && !errors.femaleCount && maleCount + femaleCount > 0 && maleCount + femaleCount !== openingQuantity) {
            errors.maleCount = `Male (${maleCount}) + Female (${femaleCount}) must equal Opening Quantity (${openingQuantity}).`;
        }
    }
    if (rawNotes.length > 500) {
        errors.notes = 'Notes must not exceed 500 characters.';
    }

    if (Object.keys(errors).length > 0) {
        throw createValidationError('Please correct the highlighted batch fields.', errors);
    }

    return {
        farmId,
        batchCode,
        breed,
        placementDate,
        openingQuantity,
        maleCount,
        femaleCount,
        notes: rawNotes || null,
    };
}

export interface RecordMortalityInput {
    date: string;
    quantity: number;
    sexCategory: SexCategory;
    reason: string;
}

export function parseMortalityInput(body: unknown): RecordMortalityInput {
    const obj = asObject(body);
    const errors: Record<string, string> = {};

    const date = readString(obj, 'date').trim();
    const quantity = parsePositiveInteger(obj.quantity, 'quantity', errors, false);
    const rawSex = readString(obj, 'sexCategory').trim().toLowerCase() || 'mixed';
    const reason = readString(obj, 'reason').trim();

    if (!date || !isValidIsoDate(date)) {
        errors.date = 'Date must be a valid date (YYYY-MM-DD).';
    }
    if (!VALID_SEX_CATEGORIES.has(rawSex)) {
        errors.sexCategory = 'Sex category must be mixed, female, male, or chick.';
    }
    if (!reason || reason.length < 2 || reason.length > 300) {
        errors.reason = 'Reason is required (2-300 characters).';
    }

    if (Object.keys(errors).length > 0) {
        throw createValidationError('Please correct the mortality entry fields.', errors);
    }

    return {
        date,
        quantity,
        sexCategory: rawSex as SexCategory,
        reason,
    };
}

export interface RecordAdditionInput {
    date: string;
    quantity: number;
    sexCategory: SexCategory;
    sourceOrDestination: string | null;
    reason: string;
}

export function parseAdditionInput(body: unknown): RecordAdditionInput {
    const obj = asObject(body);
    const errors: Record<string, string> = {};

    const date = readString(obj, 'date').trim();
    const quantity = parsePositiveInteger(obj.quantity, 'quantity', errors, false);
    const rawSex = readString(obj, 'sexCategory').trim().toLowerCase() || 'mixed';
    const source = readString(obj, 'sourceOrDestination').trim();
    const reason = readString(obj, 'reason').trim();

    if (!date || !isValidIsoDate(date)) {
        errors.date = 'Date must be a valid date (YYYY-MM-DD).';
    }
    if (!VALID_SEX_CATEGORIES.has(rawSex)) {
        errors.sexCategory = 'Sex category must be mixed, female, male, or chick.';
    }
    if (!reason || reason.length < 2 || reason.length > 300) {
        errors.reason = 'Reason is required (2-300 characters).';
    }
    if (source.length > 160) {
        errors.sourceOrDestination = 'Source must not exceed 160 characters.';
    }

    if (Object.keys(errors).length > 0) {
        throw createValidationError('Please correct the bird addition fields.', errors);
    }

    return {
        date,
        quantity,
        sexCategory: rawSex as SexCategory,
        sourceOrDestination: source || null,
        reason,
    };
}

export interface TransferBirdsInput {
    targetBatchId: string;
    date: string;
    quantity: number;
    reason: string;
}

export function parseTransferInput(body: unknown): TransferBirdsInput {
    const obj = asObject(body);
    const errors: Record<string, string> = {};

    const targetBatchId = readString(obj, 'targetBatchId').trim();
    const date = readString(obj, 'date').trim();
    const quantity = parsePositiveInteger(obj.quantity, 'quantity', errors, false);
    const reason = readString(obj, 'reason').trim();

    if (!targetBatchId) {
        errors.targetBatchId = 'Destination batch is required.';
    }
    if (!date || !isValidIsoDate(date)) {
        errors.date = 'Date must be a valid date (YYYY-MM-DD).';
    }
    if (!reason || reason.length < 2 || reason.length > 300) {
        errors.reason = 'Reason is required (2-300 characters).';
    }

    if (Object.keys(errors).length > 0) {
        throw createValidationError('Please correct the bird transfer fields.', errors);
    }

    return {
        targetBatchId,
        date,
        quantity,
        reason,
    };
}

export interface ReconcileBatchInput {
    date: string;
    countedQuantity: number;
    reason: string;
}

export function parseReconcileInput(body: unknown): ReconcileBatchInput {
    const obj = asObject(body);
    const errors: Record<string, string> = {};

    const date = readString(obj, 'date').trim();
    const countedQuantity = parsePositiveInteger(obj.countedQuantity, 'countedQuantity', errors, true);
    const reason = readString(obj, 'reason').trim();

    if (!date || !isValidIsoDate(date)) {
        errors.date = 'Date must be a valid date (YYYY-MM-DD).';
    }
    if (!reason || reason.length < 2 || reason.length > 300) {
        errors.reason = 'Reason is required for physical stock reconciliation.';
    }

    if (Object.keys(errors).length > 0) {
        throw createValidationError('Please correct the reconciliation fields.', errors);
    }

    return {
        date,
        countedQuantity,
        reason,
    };
}

export interface UpdateBatchStatusInput {
    status: BatchStatus;
    reason: string;
}

export function parseBatchStatusInput(body: unknown): UpdateBatchStatusInput {
    const obj = asObject(body);
    const errors: Record<string, string> = {};

    const status = readString(obj, 'status').trim().toLowerCase();
    const reason = readString(obj, 'reason').trim();

    if (!VALID_STATUSES.has(status)) {
        errors.status = 'Status must be "active" or "closed".';
    }
    if (!reason || reason.length < 2 || reason.length > 300) {
        errors.reason = 'Reason is required when changing batch status.';
    }

    if (Object.keys(errors).length > 0) {
        throw createValidationError('Please correct the batch status fields.', errors);
    }

    return {
        status: status as BatchStatus,
        reason,
    };
}

export interface SetSexSplitInput {
    date: string;
    maleCount: number;
    femaleCount: number;
    reason: string;
}

export function parseSetSexSplitInput(body: unknown): SetSexSplitInput {
    const obj = asObject(body);
    const errors: Record<string, string> = {};

    const date = readString(obj, 'date').trim();
    const maleCount = parsePositiveInteger(obj.maleCount, 'maleCount', errors, true);
    const femaleCount = parsePositiveInteger(obj.femaleCount, 'femaleCount', errors, true);
    const rawReason = readString(obj, 'reason').trim();

    if (!date || !isValidIsoDate(date)) {
        errors.date = 'Date must be a valid date (YYYY-MM-DD).';
    }
    if (rawReason.length > 300) {
        errors.reason = 'Reason must not exceed 300 characters.';
    }

    if (Object.keys(errors).length > 0) {
        throw createValidationError('Please enter valid Male and Female counts.', errors);
    }

    return {
        date,
        maleCount,
        femaleCount,
        reason: rawReason || 'Bird maturity Male/Female count update',
    };
}


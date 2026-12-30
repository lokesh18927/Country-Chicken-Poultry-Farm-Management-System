import { createValidationError } from '../../common/errors.js';
import {
  BirdSaleMethod,
  ContactKind,
  EggAdjReason,
  EggGrade,
  HealthCategory,
  InventoryCategory,
  PaymentMode,
  PaymentStatus,
  ReminderCategory,
  SaleType,
} from './operations.types.js';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEALTH_CATS = new Set(['vaccination', 'deworming', 'supplement', 'observation']);
const REM_CATS = new Set(['vaccination', 'fodder_harvest', 'stock_check', 'general']);
const INV_CATS = new Set(['feed', 'hydroponic', 'vegetables', 'medicine']);
const EGG_GRADES = new Set(['standard', 'large', 'pullet', 'hatching']);
const EGG_ADJ_REASONS = new Set(['broken', 'damaged', 'self_consumed', 'reconciliation']);
const CONTACT_KINDS = new Set(['customer', 'supplier']);
const SALE_TYPES = new Set(['eggs', 'birds']);
const BIRD_METHODS = new Set(['count', 'weight']);
const BIRD_SEX_CATS = new Set(['mixed', 'female', 'male', 'chick']);
const PAY_MODES = new Set(['cash', 'upi', 'bank_transfer', 'credit']);
const PAY_STATUSES = new Set(['paid', 'pending', 'failed']);

function asObj(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createValidationError('Request body must be a JSON object.', {
      body: 'Expected a JSON object.',
    });
  }
  return body as Record<string, unknown>;
}

function str(obj: Record<string, unknown>, key: string): string {
  const v = obj[key];
  return typeof v === 'string' ? v.trim() : '';
}

function validDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const dt = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === value;
}

function num(
  raw: unknown,
  field: string,
  errors: Record<string, string>,
  opts: { min?: number; integer?: boolean; allowZero?: boolean } = {}
): number {
  const v = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    errors[field] = `${field} must be a valid number.`;
    return 0;
  }
  if (opts.integer && !Number.isInteger(v)) {
    errors[field] = `${field} must be a whole number.`;
    return 0;
  }
  const min = opts.min ?? (opts.allowZero ? 0 : Number.EPSILON);
  if (opts.allowZero ? v < min : v <= 0 || v < min) {
    errors[field] = opts.allowZero
      ? `${field} cannot be negative.`
      : `${field} must be greater than zero.`;
    return 0;
  }
  return v;
}

function check(errors: Record<string, string>, message = 'Please correct the highlighted fields.'): void {
  if (Object.keys(errors).length > 0) {
    throw createValidationError(message, errors);
  }
}

export function parseHealthEventInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const farmId = str(obj, 'farmId');
  const batchId = str(obj, 'batchId');
  const date = str(obj, 'date');
  const category = str(obj, 'category').toLowerCase();
  const title = str(obj, 'title');
  const notes = str(obj, 'notes');
  const nextReminderDate = str(obj, 'nextReminderDate');
  const nextReminderTitle = str(obj, 'nextReminderTitle');

  if (!farmId) errors.farmId = 'Farm ID is required.';
  if (!batchId) errors.batchId = 'Batch is required.';
  if (!validDate(date)) errors.date = 'Valid date (YYYY-MM-DD) is required.';
  if (!HEALTH_CATS.has(category)) errors.category = 'Invalid health event category.';
  if (!title || title.length < 2) errors.title = 'Title is required.';
  if (nextReminderDate && !validDate(nextReminderDate)) {
    errors.nextReminderDate = 'Reminder date must be YYYY-MM-DD.';
  }
  check(errors);
  return {
    farmId,
    batchId,
    date,
    category: category as HealthCategory,
    title,
    notes: notes || title,
    nextReminderDate: nextReminderDate || undefined,
    nextReminderTitle: nextReminderTitle || undefined,
  };
}

export function parseReminderInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const farmId = str(obj, 'farmId');
  const batchId = str(obj, 'batchId');
  const title = str(obj, 'title');
  const category = str(obj, 'category').toLowerCase();
  const dueDate = str(obj, 'dueDate');

  if (!farmId) errors.farmId = 'Farm ID is required.';
  if (!title || title.length < 2) errors.title = 'Reminder title is required.';
  if (!REM_CATS.has(category)) errors.category = 'Invalid reminder category.';
  if (!validDate(dueDate)) errors.dueDate = 'Valid due date (YYYY-MM-DD) is required.';
  check(errors);
  return {
    farmId,
    batchId: batchId || undefined,
    title,
    category: category as ReminderCategory,
    dueDate,
  };
}

export function parseRescheduleInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const dueDate = str(obj, 'dueDate');
  const reason = str(obj, 'reason');
  if (!validDate(dueDate)) errors.dueDate = 'Valid due date (YYYY-MM-DD) is required.';
  if (!reason || reason.length < 2) errors.reason = 'Reason is required for rescheduling.';
  check(errors);
  return { dueDate, reason };
}

export function parseCreateInventoryItemInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const farmId = str(obj, 'farmId');
  const category = str(obj, 'category').toLowerCase();
  const name = str(obj, 'name');
  const unit = str(obj, 'unit');
  const reorderLevel = num(obj.reorderLevel ?? 0, 'reorderLevel', errors, { allowZero: true });
  const unitCost = num(obj.unitCost ?? 0, 'unitCost', errors, { allowZero: true });
  const batchNumber = str(obj, 'batchNumber');
  const expiryDate = str(obj, 'expiryDate');

  if (!farmId) errors.farmId = 'Farm ID is required.';
  if (!INV_CATS.has(category)) errors.category = 'Invalid inventory category.';
  if (!name || name.length < 2) errors.name = 'Item name is required.';
  if (!unit) {
    errors.unit = 'Unit is required.';
  } else if (/^\d+(\.\d+)?$/.test(unit)) {
    errors.unit = 'Unit must be text such as kg, bag, gm, ml, or litre (not a number).';
  }
  if (expiryDate && !validDate(expiryDate)) errors.expiryDate = 'Expiry date must be YYYY-MM-DD.';
  check(errors);
  return {
    farmId,
    category: category as InventoryCategory,
    name,
    unit,
    reorderLevel,
    unitCost,
    batchNumber: batchNumber || undefined,
    expiryDate: expiryDate || undefined,
  };
}

export function parseInventoryPurchaseInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const date = str(obj, 'date');
  const quantity = num(obj.quantity, 'quantity', errors);
  const rate = num(obj.rate, 'rate', errors, { allowZero: true });
  const supplierId = str(obj, 'supplierId');
  const paymentMode = str(obj, 'paymentMode').toLowerCase() || 'cash';
  const recordExpense = Boolean(obj.recordExpense);
  const batchNumber = str(obj, 'batchNumber');
  const expiryDate = str(obj, 'expiryDate');

  if (!validDate(date)) errors.date = 'Valid date (YYYY-MM-DD) is required.';
  if (!PAY_MODES.has(paymentMode)) errors.paymentMode = 'Invalid payment mode.';
  if (expiryDate && !validDate(expiryDate)) errors.expiryDate = 'Expiry date must be YYYY-MM-DD.';
  check(errors);
  return {
    date,
    quantity,
    rate,
    supplierId: supplierId || undefined,
    paymentMode: paymentMode as PaymentMode,
    recordExpense,
    batchNumber: batchNumber || undefined,
    expiryDate: expiryDate || undefined,
  };
}

export function parseInventoryIssueInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const date = str(obj, 'date');
  const quantity = num(obj.quantity, 'quantity', errors);
  const batchId = str(obj, 'batchId');
  const reason = str(obj, 'reason');
  const allowExpiredOverride = Boolean(obj.allowExpiredOverride);

  if (!validDate(date)) errors.date = 'Valid date (YYYY-MM-DD) is required.';
  if (!reason || reason.length < 2) errors.reason = 'Reason is required.';
  check(errors);
  return { date, quantity, batchId: batchId || undefined, reason, allowExpiredOverride };
}

export function parseInventoryAdjustInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const date = str(obj, 'date');
  const rawDelta = typeof obj.signedDelta === 'string' ? Number(obj.signedDelta) : obj.signedDelta;
  const reason = str(obj, 'reason');
  if (!validDate(date)) errors.date = 'Valid date (YYYY-MM-DD) is required.';
  if (typeof rawDelta !== 'number' || !Number.isFinite(rawDelta) || rawDelta === 0) {
    errors.signedDelta = 'Adjustment delta must be a non-zero number.';
  }
  if (!reason || reason.length < 2) errors.reason = 'Reason is required for stock adjustment.';
  check(errors);
  return { date, signedDelta: rawDelta as number, reason };
}

export function parseStartHydroInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const farmId = str(obj, 'farmId');
  const batchCode = str(obj, 'batchCode').toUpperCase();
  const grainType = str(obj, 'grainType');
  const rawInputKg = num(obj.rawInputKg, 'rawInputKg', errors);
  const expectedYieldKg = num(obj.expectedYieldKg, 'expectedYieldKg', errors);
  const seedCost = num(obj.seedCost ?? 0, 'seedCost', errors, { allowZero: true });
  const startDate = str(obj, 'startDate');
  const expectedReadyDate = str(obj, 'expectedReadyDate');
  const linkedItemId = str(obj, 'linkedItemId');

  if (!farmId) errors.farmId = 'Farm ID is required.';
  if (!batchCode) errors.batchCode = 'Batch code is required.';
  if (!grainType) errors.grainType = 'Grain type is required.';
  if (!validDate(startDate)) errors.startDate = 'Valid start date is required.';
  if (!validDate(expectedReadyDate)) errors.expectedReadyDate = 'Valid ready date is required.';
  if (validDate(startDate) && validDate(expectedReadyDate) && expectedReadyDate < startDate) {
    errors.expectedReadyDate = 'Expected ready date cannot precede start date.';
  }
  if (!linkedItemId) errors.linkedItemId = 'Linked hydroponic inventory item is required.';
  check(errors);
  return {
    farmId,
    batchCode,
    grainType,
    rawInputKg,
    expectedYieldKg,
    seedCost,
    startDate,
    expectedReadyDate,
    linkedItemId,
  };
}

export function parseCompleteHydroInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const readyDate = str(obj, 'readyDate');
  const actualYieldKg = num(obj.actualYieldKg, 'actualYieldKg', errors, { allowZero: true });
  if (!validDate(readyDate)) errors.readyDate = 'Valid ready date is required.';
  check(errors);
  return { readyDate, actualYieldKg };
}

export function parseIssueHydroInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const date = str(obj, 'date');
  const quantityKg = num(obj.quantityKg, 'quantityKg', errors);
  const batchId = str(obj, 'batchId');
  const reason = str(obj, 'reason');
  if (!validDate(date)) errors.date = 'Valid date is required.';
  if (!reason || reason.length < 2) errors.reason = 'Reason is required.';
  check(errors);
  return { date, quantityKg, batchId: batchId || undefined, reason };
}

export function parseEggCollectionInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const farmId = str(obj, 'farmId');
  const batchId = str(obj, 'batchId');
  const date = str(obj, 'date');
  const grade = str(obj, 'grade').toLowerCase();
  const quantity = num(obj.quantity, 'quantity', errors, { integer: true });
  if (!farmId) errors.farmId = 'Farm ID is required.';
  if (!batchId) errors.batchId = 'Active batch is required.';
  if (!validDate(date)) errors.date = 'Valid date is required.';
  if (!EGG_GRADES.has(grade)) errors.grade = 'Invalid egg grade.';
  check(errors);
  return { farmId, batchId, date, grade: grade as EggGrade, quantity };
}

export function parseEggAdjustmentInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const farmId = str(obj, 'farmId');
  const date = str(obj, 'date');
  const grade = str(obj, 'grade').toLowerCase();
  const quantity = num(obj.quantity, 'quantity', errors, { integer: true });
  const reason = str(obj, 'reason').toLowerCase();
  const notes = str(obj, 'notes');
  if (!farmId) errors.farmId = 'Farm ID is required.';
  if (!validDate(date)) errors.date = 'Valid date is required.';
  if (!EGG_GRADES.has(grade)) errors.grade = 'Invalid egg grade.';
  if (!EGG_ADJ_REASONS.has(reason)) errors.reason = 'Invalid egg adjustment reason.';
  if (!notes || notes.length < 2) errors.notes = 'Notes/reason are required.';
  check(errors);
  return { farmId, date, grade: grade as EggGrade, quantity, reason: reason as EggAdjReason, notes };
}

export function parseContactInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const farmId = str(obj, 'farmId');
  const kind = str(obj, 'kind').toLowerCase();
  const name = str(obj, 'name');
  const phone = str(obj, 'phone');
  const address = str(obj, 'address');
  const gstOrNote = str(obj, 'gstOrNote');
  if (!farmId) errors.farmId = 'Farm ID is required.';
  if (!CONTACT_KINDS.has(kind)) errors.kind = 'Kind must be customer or supplier.';
  if (!name || name.length < 2) errors.name = 'Contact name is required.';
  if (!phone || phone.length < 7) errors.phone = 'Valid phone number is required.';
  check(errors);
  return {
    farmId,
    kind: kind as ContactKind,
    name,
    phone,
    address: address || undefined,
    gstOrNote: gstOrNote || undefined,
  };
}

export function parseCreateSaleInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const farmId = str(obj, 'farmId');
  const idempotencyKey = str(obj, 'idempotencyKey');
  const saleType = str(obj, 'saleType').toLowerCase();
  const date = str(obj, 'date');
  const customerId = str(obj, 'customerId');
  const customerName = str(obj, 'customerName');
  const customerPhone = str(obj, 'customerPhone');
  const quantity = num(obj.quantity, 'quantity', errors, { integer: true });
  const rate = num(obj.rate, 'rate', errors, { allowZero: true });
  const discount = num(obj.discount ?? 0, 'discount', errors, { allowZero: true });
  const paymentMode = str(obj, 'paymentMode').toLowerCase();
  const paymentStatus = str(obj, 'paymentStatus').toLowerCase();
  const paymentReference = str(obj, 'paymentReference');

  if (!farmId) errors.farmId = 'Farm ID is required.';
  if (!idempotencyKey || idempotencyKey.length < 4) errors.idempotencyKey = 'Idempotency key is required.';
  if (!SALE_TYPES.has(saleType)) errors.saleType = 'Sale type must be eggs or birds.';
  if (!validDate(date)) errors.date = 'Valid date is required.';
  if (!customerId && !customerName) {
    errors.customerName = 'Select a saved customer or enter a customer name.';
  } else if (!customerId && customerName.length < 2) {
    errors.customerName = 'Customer name must be at least 2 characters.';
  }
  if (!PAY_MODES.has(paymentMode)) errors.paymentMode = 'Invalid payment mode.';
  if (!PAY_STATUSES.has(paymentStatus)) errors.paymentStatus = 'Invalid payment status.';

  let eggGrade: EggGrade | undefined;
  let batchId: string | undefined;
  let birdSaleMethod: BirdSaleMethod | undefined;
  let birdSexCategory: 'mixed' | 'female' | 'male' | 'chick' | undefined;
  let weightKg: number | undefined;

  if (saleType === 'eggs') {
    const g = str(obj, 'eggGrade').toLowerCase();
    if (!EGG_GRADES.has(g)) errors.eggGrade = 'Valid egg grade is required.';
    else eggGrade = g as EggGrade;
  } else if (saleType === 'birds') {
    batchId = str(obj, 'batchId');
    const method = str(obj, 'birdSaleMethod').toLowerCase() || 'count';
    const rawSex = str(obj, 'birdSexCategory').toLowerCase() || 'mixed';
    if (!batchId) errors.batchId = 'Source batch is required for bird sale.';
    if (!BIRD_METHODS.has(method)) errors.birdSaleMethod = 'Method must be count or weight.';
    else birdSaleMethod = method as BirdSaleMethod;
    if (!BIRD_SEX_CATS.has(rawSex)) errors.birdSexCategory = 'Bird sex must be male, female, mixed, or chick.';
    else birdSexCategory = rawSex as 'mixed' | 'female' | 'male' | 'chick';
    if (birdSaleMethod === 'weight') {
      weightKg = num(obj.weightKg, 'weightKg', errors);
    }
  }

  check(errors);
  return {
    farmId,
    idempotencyKey,
    saleType: saleType as SaleType,
    date,
    customerId: customerId || undefined,
    customerName: customerName || undefined,
    customerPhone: customerPhone || undefined,
    eggGrade,
    batchId,
    birdSaleMethod,
    birdSexCategory,
    weightKg,
    quantity,
    rate,
    discount,
    paymentMode: paymentMode as PaymentMode,
    paymentStatus: paymentStatus as PaymentStatus,
    paymentReference: paymentReference || undefined,
  };
}

export function parseUpdateSalePaymentInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const paymentStatus = str(obj, 'paymentStatus').toLowerCase();
  const paymentReference = str(obj, 'paymentReference');
  if (!PAY_STATUSES.has(paymentStatus)) errors.paymentStatus = 'Invalid payment status.';
  check(errors);
  return {
    paymentStatus: paymentStatus as PaymentStatus,
    paymentReference: paymentReference || undefined,
  };
}

export function parseCancelSaleInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const reason = str(obj, 'reason');
  if (!reason || reason.length < 2) errors.reason = 'Cancellation reason is required.';
  check(errors);
  return { reason };
}

export function parseFinancialEntryInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const farmId = str(obj, 'farmId');
  const kind = str(obj, 'kind').toLowerCase();
  const category = str(obj, 'category');
  const date = str(obj, 'date');
  const amount = num(obj.amount, 'amount', errors);
  const paymentMode = str(obj, 'paymentMode').toLowerCase() || 'cash';
  const batchId = str(obj, 'batchId');
  const description = str(obj, 'description');

  if (!farmId) errors.farmId = 'Farm ID is required.';
  if (kind !== 'expense' && kind !== 'income') errors.kind = 'Kind must be expense or income.';
  if (!category) errors.category = 'Category is required.';
  if (!validDate(date)) errors.date = 'Valid date is required.';
  if (!PAY_MODES.has(paymentMode)) errors.paymentMode = 'Invalid payment mode.';
  if (!description || description.length < 2) errors.description = 'Description is required.';
  check(errors);
  return {
    farmId,
    kind: kind as 'expense' | 'income',
    category,
    date,
    amount,
    paymentMode: paymentMode as PaymentMode,
    batchId: batchId || undefined,
    description,
  };
}

export function parseReverseFinancialInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const reason = str(obj, 'reason');
  if (!reason || reason.length < 2) errors.reason = 'Reversal reason is required.';
  check(errors);
  return { reason };
}

export function parseCreateManureSaleInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const farmId = str(obj, 'farmId');
  const customerName = str(obj, 'customerName');
  const totalBags = num(obj.totalBags, 'totalBags', errors, { integer: true });
  const pricePerBag = num(obj.pricePerBag, 'pricePerBag', errors, { allowZero: true });
  const saleDate = str(obj, 'saleDate');
  const paymentStatus = (str(obj, 'paymentStatus').toLowerCase() || 'pending') as string;

  if (!farmId) errors.farmId = 'Farm ID is required.';
  if (!customerName || customerName.length < 2) {
    errors.customerName = 'Customer name is required (at least 2 characters).';
  }
  if (!validDate(saleDate)) errors.saleDate = 'Valid sale date (YYYY-MM-DD) is required.';
  if (paymentStatus !== 'paid' && paymentStatus !== 'pending') {
    errors.paymentStatus = 'Payment status must be paid or pending.';
  }

  check(errors);
  return {
    farmId,
    customerName,
    totalBags,
    pricePerBag,
    saleDate,
    paymentStatus: paymentStatus as 'paid' | 'pending',
  };
}

export function parseUpdateManurePaymentInput(body: unknown) {
  const obj = asObj(body);
  const errors: Record<string, string> = {};
  const paymentStatus = str(obj, 'paymentStatus').toLowerCase();
  if (paymentStatus !== 'paid' && paymentStatus !== 'pending') {
    errors.paymentStatus = 'Payment status must be paid or pending.';
  }
  check(errors);
  return { paymentStatus: paymentStatus as 'paid' | 'pending' };
}

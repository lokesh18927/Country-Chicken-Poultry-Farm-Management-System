import { createValidationError } from '../../common/errors.js';
import {
  isValidEmail,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
} from '../auth/auth.schemas.js';
import { ASSIGNABLE_ROLES, AssignableRole } from './organization.types.js';

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createValidationError('Request body must be a JSON object.', {
      body: 'Expected a JSON object.',
    });
  }
  return body as Record<string, unknown>;
}

function readString(obj: Record<string, unknown>, key: string): string {
  const val = obj[key];
  return typeof val === 'string' ? val : '';
}

function readBoolean(obj: Record<string, unknown>, key: string): boolean | undefined {
  if (!(key in obj)) return undefined;
  return Boolean(obj[key]);
}

function readFarmIdArray(obj: Record<string, unknown>, errors: Record<string, string>): string[] | undefined {
  const raw = obj.assignedFarmIds;
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    errors.assignedFarmIds = 'Assigned farms must be provided as a list of farm IDs.';
    return undefined;
  }
  const ids: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string' || !entry.trim()) {
      errors.assignedFarmIds = 'Assigned farm entries must be non-empty strings.';
      return undefined;
    }
    ids.push(entry.trim());
  }
  return ids;
}

function parseRole(raw: string, errors: Record<string, string>, key = 'role'): AssignableRole | undefined {
  if (!raw) {
    errors[key] = 'Role is required.';
    return undefined;
  }
  const assignable = new Set<string>(ASSIGNABLE_ROLES);
  if (!assignable.has(raw)) {
    errors[key] = 'Role must be one of the tenant staff roles.';
    return undefined;
  }
  return raw as AssignableRole;
}

function parseEggUnit(raw: string): 'piece' | 'tray_30' | undefined {
  if (!raw) return undefined;
  return raw === 'tray_30' ? 'tray_30' : 'piece';
}

function throwIfErrors(errors: Record<string, string>, message: string): void {
  if (Object.keys(errors).length > 0) {
    throw createValidationError(message, errors);
  }
}

export interface CreateFarmInput {
  name: string;
  location: string;
  district: string;
  timezone: string;
  defaultEggUnit: 'piece' | 'tray_30';
  lowStockAlertEnabled: boolean;
}

export function parseCreateFarmInput(body: unknown): CreateFarmInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const name = readString(obj, 'name').trim();
  const location = readString(obj, 'location').trim();
  const district = readString(obj, 'district').trim() || 'Pune, Maharashtra';
  const timezone = readString(obj, 'timezone').trim() || 'Asia/Kolkata';
  const rawUnit = readString(obj, 'defaultEggUnit').trim();

  if (name.length < 2 || name.length > 160) {
    errors.name = 'Farm name must be between 2 and 160 characters.';
  }
  if (location.length < 2 || location.length > 200) {
    errors.location = 'Location must be between 2 and 200 characters.';
  }
  if (district.length < 2 || district.length > 120) {
    errors.district = 'District must be between 2 and 120 characters.';
  }
  if (rawUnit && rawUnit !== 'piece' && rawUnit !== 'tray_30') {
    errors.defaultEggUnit = 'Default egg unit must be "piece" or "tray_30".';
  }

  throwIfErrors(errors, 'Please correct the highlighted farm fields.');
  return {
    name,
    location,
    district,
    timezone,
    defaultEggUnit: parseEggUnit(rawUnit) ?? 'piece',
    lowStockAlertEnabled: readBoolean(obj, 'lowStockAlertEnabled') ?? true,
  };
}

export interface UpdateFarmInput {
  name?: string;
  location?: string;
  district?: string;
  defaultEggUnit?: 'piece' | 'tray_30';
  allowNegativeStock?: boolean;
  lowStockAlertEnabled?: boolean;
}

export function parseUpdateFarmInput(body: unknown): UpdateFarmInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const name = readString(obj, 'name').trim();
  const location = readString(obj, 'location').trim();
  const district = readString(obj, 'district').trim();
  const rawUnit = readString(obj, 'defaultEggUnit').trim();

  const allowNegativeStock = readBoolean(obj, 'allowNegativeStock');
  const lowStockAlertEnabled = readBoolean(obj, 'lowStockAlertEnabled');

  if (name && (name.length < 2 || name.length > 160)) {
    errors.name = 'Farm name must be between 2 and 160 characters.';
  }
  if (location && (location.length < 2 || location.length > 200)) {
    errors.location = 'Location must be between 2 and 200 characters.';
  }
  if (district && (district.length < 2 || district.length > 120)) {
    errors.district = 'District must be between 2 and 120 characters.';
  }
  if (rawUnit && rawUnit !== 'piece' && rawUnit !== 'tray_30') {
    errors.defaultEggUnit = 'Default egg unit must be "piece" or "tray_30".';
  }

  throwIfErrors(errors, 'Please correct the highlighted farm profile fields.');

  const patch: UpdateFarmInput = {};
  if (name) patch.name = name;
  if (location) patch.location = location;
  if (district) patch.district = district;
  if (rawUnit) patch.defaultEggUnit = parseEggUnit(rawUnit);
  if (allowNegativeStock !== undefined) patch.allowNegativeStock = allowNegativeStock;
  if (lowStockAlertEnabled !== undefined) patch.lowStockAlertEnabled = lowStockAlertEnabled;

  if (Object.keys(patch).length === 0) {
    throw createValidationError('At least one farm profile field must be provided.', {
      body: 'Nothing to update.',
    });
  }
  return patch;
}

export interface TenantProfileInput {
  name?: string;
  district?: string;
}

export function parseTenantProfileInput(body: unknown): TenantProfileInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const name = readString(obj, 'name').trim();
  const district = readString(obj, 'district').trim();

  if (name && (name.length < 2 || name.length > 160)) {
    errors.name = 'Organization name must be between 2 and 160 characters.';
  }
  if (district && (district.length < 2 || district.length > 120)) {
    errors.district = 'District must be between 2 and 120 characters.';
  }

  throwIfErrors(errors, 'Please correct the highlighted organization fields.');

  const patch: TenantProfileInput = {};
  if (name) patch.name = name;
  if (district) patch.district = district;

  if (Object.keys(patch).length === 0) {
    throw createValidationError('At least one organization field must be provided.', {
      body: 'Nothing to update.',
    });
  }
  return patch;
}

export interface InviteMemberInput {
  name: string;
  email: string | null;
  phone: string | null;
  role: AssignableRole;
  assignedFarmIds: string[];
}

export function parseInviteMemberInput(body: unknown): InviteMemberInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const name = readString(obj, 'name').trim();
  const rawEmail = readString(obj, 'email');
  const rawPhone = readString(obj, 'phone');
  const role = parseRole(readString(obj, 'role').trim(), errors);
  const assignedFarmIds = readFarmIdArray(obj, errors);

  if (!name || name.length < 2 || name.length > 120) {
    errors.name = 'Full name must be between 2 and 120 characters.';
  }

  const email = rawEmail.trim() ? normalizeEmail(rawEmail) : null;
  const phone = rawPhone.trim() ? normalizePhone(rawPhone) : null;

  if (!email && !phone) {
    errors.identifier = 'Provide at least an email address or mobile number.';
  }
  if (email && !isValidEmail(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (phone && !isValidPhone(phone)) {
    errors.phone = 'Enter a valid 10-digit Indian or E.164 mobile number.';
  }

  throwIfErrors(errors, 'Please correct the highlighted invitation fields.');
  return {
    name,
    email,
    phone,
    role: role!,
    assignedFarmIds: assignedFarmIds ?? [],
  };
}

export interface UpdateMemberInput {
  role?: AssignableRole;
  status?: 'active' | 'deactivated';
  assignedFarmIds?: string[];
  reason?: string;
}

export function parseUpdateMemberInput(body: unknown): UpdateMemberInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const rawRole = readString(obj, 'role').trim();
  const rawStatus = readString(obj, 'status').trim();
  const reason = readString(obj, 'reason').trim();
  const assignedFarmIds = readFarmIdArray(obj, errors);

  const role = rawRole ? parseRole(rawRole, errors) : undefined;

  let status: 'active' | 'deactivated' | undefined;
  if (rawStatus) {
    if (rawStatus !== 'active' && rawStatus !== 'deactivated') {
      errors.status = 'Status must be "active" or "deactivated".';
    } else {
      status = rawStatus;
    }
  }

  if ((role || status) && !reason) {
    errors.reason = 'An audited reason is required for role or access changes.';
  }

  throwIfErrors(errors, 'Please correct the highlighted member update fields.');

  if (!role && !status && assignedFarmIds === undefined) {
    throw createValidationError('At least one membership field must be provided.', {
      body: 'Nothing to update.',
    });
  }

  return {
    role,
    status,
    assignedFarmIds,
    reason: reason || undefined,
  };
}

export interface TenantStatusInput {
  status: 'active' | 'suspended';
  reason: string;
}

export function parseTenantStatusInput(body: unknown): TenantStatusInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const rawStatus = readString(obj, 'status').trim();
  const reason = readString(obj, 'reason').trim();

  if (rawStatus !== 'active' && rawStatus !== 'suspended') {
    errors.status = 'Status must be "active" or "suspended".';
  }
  if (!reason || reason.length < 3 || reason.length > 400) {
    errors.reason = 'An audited reason (3-400 characters) is required for tenant status changes.';
  }

  throwIfErrors(errors, 'Please correct the tenant status fields.');
  return { status: rawStatus as 'active' | 'suspended', reason };
}

export interface TenantLicenseInput {
  licenseType: 'one_time_lifetime' | 'one_time_annual_support' | 'trial';
  licenseStatus?: 'active' | 'expired' | 'pending_review';
}

export function parseTenantLicenseInput(body: unknown): TenantLicenseInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const licenseType = readString(obj, 'licenseType').trim();
  const licenseStatus = readString(obj, 'licenseStatus').trim();

  const validTypes = new Set(['one_time_lifetime', 'one_time_annual_support', 'trial']);
  const validStatuses = new Set(['active', 'expired', 'pending_review']);

  if (!validTypes.has(licenseType)) {
    errors.licenseType = 'License entitlement must be one of the supported commercial models.';
  }
  if (licenseStatus && !validStatuses.has(licenseStatus)) {
    errors.licenseStatus = 'License status must be "active", "expired", or "pending_review".';
  }

  throwIfErrors(errors, 'Please correct the license entitlement fields.');
  return {
    licenseType: licenseType as TenantLicenseInput['licenseType'],
    licenseStatus: licenseStatus
      ? (licenseStatus as TenantLicenseInput['licenseStatus'])
      : undefined,
  };
}

export function parseDiagnosticsInput(body: unknown): string {
  const obj = asObject(body);
  const reason = readString(obj, 'reason').trim();
  if (!reason || reason.length < 3 || reason.length > 400) {
    throw createValidationError('A support reason (3-400 characters) is required.', {
      reason: 'Provide the ticket or support reason authorizing this diagnostic access.',
    });
  }
  return reason;
}

export function parseAuditLimit(query: Record<string, unknown> | undefined): number {
  const raw = Number(query?.limit ?? 50);
  return Number.isFinite(raw) ? raw : 50;
}

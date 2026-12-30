import { createValidationError } from '../../common/errors.js';
import { Locale } from './auth.types.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HAS_LETTER_REGEX = /[A-Za-z]/;
const HAS_NUMBER_REGEX = /[0-9]/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizePhone(raw: string): string {
  const stripped = raw.trim().replace(/[\s\-()]/g, '');
  if (/^\d{10}$/.test(stripped)) {
    return `+91${stripped}`;
  }
  if (/^91\d{10}$/.test(stripped)) {
    return `+${stripped}`;
  }
  if (/^\+\d{10,15}$/.test(stripped)) {
    return stripped;
  }
  return stripped;
}

export function isValidPhone(normalized: string): boolean {
  return /^\+\d{10,15}$/.test(normalized);
}

export function isValidEmail(normalized: string): boolean {
  return normalized.length <= 254 && EMAIL_REGEX.test(normalized);
}

function validatePasswordPolicy(password: string, field: string, errors: Record<string, string>): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors[field] = `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors[field] = `Password must not exceed ${MAX_PASSWORD_LENGTH} characters.`;
  } else if (!HAS_LETTER_REGEX.test(password) || !HAS_NUMBER_REGEX.test(password)) {
    errors[field] = 'Password must contain at least one letter and one number.';
  }
}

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

function parseLocale(raw: string, fallback: Locale = 'en'): Locale {
  const val = raw.trim().toLowerCase();
  if (val === 'mr') return 'mr';
  if (val === 'en' || val === '') return fallback;
  return 'en';
}

export interface RegisterInput {
  name: string;
  email: string | null;
  phone: string | null;
  password: string;
  locale: Locale;
  rememberMe: boolean;
  farm?: {
    tenantName: string;
    farmName?: string;
    location: string;
    district: string;
    timezone: string;
    defaultEggUnit: 'piece' | 'tray_30';
  };
}

export function parseRegisterInput(body: unknown): RegisterInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const name = readString(obj, 'name').trim();
  const rawEmail = readString(obj, 'email');
  const rawPhone = readString(obj, 'phone');
  const password = readString(obj, 'password');
  const rawLocale = readString(obj, 'locale').trim().toLowerCase();
  const rememberMe = Boolean(obj.rememberMe);

  if (!name) {
    errors.name = 'Full name is required.';
  } else if (name.length < 2 || name.length > 120) {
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

  validatePasswordPolicy(password, 'password', errors);

  if (rawLocale && rawLocale !== 'en' && rawLocale !== 'mr') {
    errors.locale = 'Locale must be "en" or "mr".';
  }

  let farm: RegisterInput['farm'] | undefined;
  const rawTenantName = readString(obj, 'farmName').trim() || readString(obj, 'tenantName').trim();
  const rawLocation = readString(obj, 'location').trim();
  const rawDistrict = readString(obj, 'district').trim();

  if (rawTenantName || rawLocation || rawDistrict) {
    if (!rawTenantName) errors.farmName = 'Farm name is required for initial farm setup.';
    if (!rawLocation) errors.location = 'Village / taluka location is required.';
    const district = rawDistrict || 'Pune, Maharashtra';
    const rawUnit = readString(obj, 'defaultEggUnit').trim();
    if (rawUnit && rawUnit !== 'piece' && rawUnit !== 'tray_30') {
      errors.defaultEggUnit = 'Default egg unit must be "piece" or "tray_30".';
    }
    farm = {
      tenantName: rawTenantName,
      farmName: rawTenantName,
      location: rawLocation,
      district,
      timezone: readString(obj, 'timezone').trim() || 'Asia/Kolkata',
      defaultEggUnit: rawUnit === 'tray_30' ? 'tray_30' : 'piece',
    };
  }

  if (Object.keys(errors).length > 0) {
    throw createValidationError('Please correct the highlighted registration fields.', errors);
  }

  return {
    name,
    email,
    phone,
    password,
    locale: parseLocale(rawLocale),
    rememberMe,
    farm,
  };
}

export interface LoginInput {
  identifier: string;
  normalizedEmail: string | null;
  normalizedPhone: string | null;
  password: string;
  rememberMe: boolean;
  loginScope?: 'admin' | 'farm';
}

export function parseLoginInput(body: unknown): LoginInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const identifier = readString(obj, 'identifier').trim()
    || readString(obj, 'email').trim()
    || readString(obj, 'phone').trim();
  const password = readString(obj, 'password');
  const rememberMe = Boolean(obj.rememberMe);
  const rawScope = readString(obj, 'loginScope').trim().toLowerCase();
  const loginScope: LoginInput['loginScope'] =
    rawScope === 'admin' || rawScope === 'farm' ? rawScope : undefined;

  if (!identifier) {
    errors.identifier =
      loginScope === 'admin' ? 'Admin email address is required.' : 'Email or mobile number is required.';
  } else if (loginScope === 'admin' && !isValidEmail(normalizeEmail(identifier))) {
    errors.identifier = 'Enter a valid admin email address.';
  }
  if (!password) {
    errors.password = 'Password is required.';
  }

  if (Object.keys(errors).length > 0) {
    throw createValidationError('Please enter your login credentials.', errors);
  }

  const isEmail = identifier.includes('@');
  return {
    identifier,
    normalizedEmail: isEmail ? normalizeEmail(identifier) : null,
    normalizedPhone: isEmail ? null : normalizePhone(identifier),
    password,
    rememberMe,
    loginScope,
  };
}

export interface OnboardingInput {
  tenantName: string;
  farmName: string;
  location: string;
  district: string;
  timezone: string;
  defaultEggUnit: 'piece' | 'tray_30';
  locale?: Locale;
}

export function parseOnboardingInput(body: unknown): OnboardingInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const farmName = readString(obj, 'farmName').trim();
  const tenantName = readString(obj, 'tenantName').trim() || farmName;
  const location = readString(obj, 'location').trim();
  const district = readString(obj, 'district').trim() || 'Pune, Maharashtra';
  const timezone = readString(obj, 'timezone').trim() || 'Asia/Kolkata';
  const rawUnit = readString(obj, 'defaultEggUnit').trim();
  const rawLocale = readString(obj, 'locale').trim().toLowerCase();

  if (!farmName || farmName.length < 2 || farmName.length > 160) {
    errors.farmName = 'Farm name must be between 2 and 160 characters.';
  }
  if (!location || location.length < 2 || location.length > 200) {
    errors.location = 'Location must be between 2 and 200 characters.';
  }
  if (rawUnit && rawUnit !== 'piece' && rawUnit !== 'tray_30') {
    errors.defaultEggUnit = 'Default egg unit must be "piece" or "tray_30".';
  }
  if (rawLocale && rawLocale !== 'en' && rawLocale !== 'mr') {
    errors.locale = 'Locale must be "en" or "mr".';
  }

  if (Object.keys(errors).length > 0) {
    throw createValidationError('Please complete the required farm setup fields.', errors);
  }

  return {
    tenantName,
    farmName,
    location,
    district,
    timezone,
    defaultEggUnit: rawUnit === 'tray_30' ? 'tray_30' : 'piece',
    locale: rawLocale ? parseLocale(rawLocale) : undefined,
  };
}

export function parseLocaleUpdateInput(body: unknown): Locale {
  const obj = asObject(body);
  const rawLocale = readString(obj, 'locale').trim().toLowerCase();
  if (rawLocale !== 'en' && rawLocale !== 'mr') {
    throw createValidationError('Invalid locale preference.', {
      locale: 'Locale must be "en" or "mr".',
    });
  }
  return rawLocale;
}

export function parseSwitchTenantInput(body: unknown): string {
  const obj = asObject(body);
  const tenantId = readString(obj, 'tenantId').trim();
  if (!tenantId) {
    throw createValidationError('Tenant ID is required.', {
      tenantId: 'Please provide a valid tenantId.',
    });
  }
  return tenantId;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export function parseChangePasswordInput(body: unknown): ChangePasswordInput {
  const obj = asObject(body);
  const errors: Record<string, string> = {};

  const currentPassword = readString(obj, 'currentPassword');
  const newPassword = readString(obj, 'newPassword');

  if (!currentPassword) {
    errors.currentPassword = 'Current password is required.';
  }
  validatePasswordPolicy(newPassword, 'newPassword', errors);

  if (currentPassword && newPassword && currentPassword === newPassword) {
    errors.newPassword = 'New password must be different from the current password.';
  }

  if (Object.keys(errors).length > 0) {
    throw createValidationError('Please correct the password fields.', errors);
  }

  return { currentPassword, newPassword };
}

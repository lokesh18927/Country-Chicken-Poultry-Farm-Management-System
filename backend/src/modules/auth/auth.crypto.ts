import crypto from 'node:crypto';
import { Locale } from './auth.types.js';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SALT_BYTES = 16;

// Fixed dummy hash generated lazily to equalize timing when a user identifier is not found.
let dummyPasswordHash: string | null = null;

export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(SALT_BYTES);
  const derived = crypto.scryptSync(plainPassword, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }

  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltHex = parts[4];
  const expectedHex = parts[5];

  if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p) || !saltHex || !expectedHex) {
    return false;
  }

  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(expectedHex, 'hex');
    const derived = crypto.scryptSync(plainPassword, salt, expected.length, { N: n, r, p });
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function getDummyPasswordHash(): string {
  if (!dummyPasswordHash) {
    dummyPasswordHash = hashPassword(crypto.randomBytes(24).toString('hex'));
  }
  return dummyPasswordHash;
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateEntityId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;
}

export interface AccessTokenClaims {
  sub: string;
  sid: string;
  tid: string | null;
  tv: number;
  loc: Locale;
  typ: 'access';
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signAccessToken(
  payload: Omit<AccessTokenClaims, 'typ' | 'iss' | 'aud' | 'iat' | 'exp' | 'jti'>,
  options: {
    secret: string;
    issuer: string;
    audience: string;
    ttlSeconds: number;
  }
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const claims: AccessTokenClaims = {
    ...payload,
    typ: 'access',
    iss: options.issuer,
    aud: options.audience,
    iat: nowSec,
    exp: nowSec + options.ttlSeconds,
    jti: crypto.randomUUID(),
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto
    .createHmac('sha256', options.secret)
    .update(signingInput)
    .digest('base64url');

  return `${signingInput}.${signature}`;
}

export type VerifyAccessTokenResult =
  | { ok: true; claims: AccessTokenClaims }
  | { ok: false; reason: 'invalid' | 'expired' };

export function verifyAccessToken(
  token: string,
  options: {
    secret: string;
    issuer: string;
    audience: string;
  }
): VerifyAccessTokenResult {
  const segments = token.split('.');
  if (segments.length !== 3) {
    return { ok: false, reason: 'invalid' };
  }

  const [encodedHeader, encodedPayload, encodedSignature] = segments;
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    return { ok: false, reason: 'invalid' };
  }

  try {
    const header = JSON.parse(base64UrlDecode(encodedHeader)) as { alg?: string; typ?: string };
    if (header.alg !== 'HS256' || header.typ !== 'JWT') {
      return { ok: false, reason: 'invalid' };
    }

    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const expectedSig = crypto
      .createHmac('sha256', options.secret)
      .update(signingInput)
      .digest();
    const providedSig = Buffer.from(encodedSignature, 'base64url');

    if (expectedSig.length !== providedSig.length) {
      return { ok: false, reason: 'invalid' };
    }
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) {
      return { ok: false, reason: 'invalid' };
    }

    const claims = JSON.parse(base64UrlDecode(encodedPayload)) as AccessTokenClaims;
    if (
      claims.typ !== 'access' ||
      claims.iss !== options.issuer ||
      claims.aud !== options.audience ||
      typeof claims.sub !== 'string' ||
      typeof claims.sid !== 'string' ||
      typeof claims.tv !== 'number' ||
      typeof claims.exp !== 'number'
    ) {
      return { ok: false, reason: 'invalid' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (claims.exp <= nowSec) {
      return { ok: false, reason: 'expired' };
    }

    return { ok: true, claims };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

export function maskIdentifier(identifier: string): string {
  const trimmed = identifier.trim();
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@');
    const maskedLocal = local ? `${local[0]}***` : '***';
    const domainParts = (domain ?? '').split('.');
    const maskedDomain = domainParts[0] ? `${domainParts[0][0]}***` : '***';
    const tld = domainParts.length > 1 ? `.${domainParts.slice(1).join('.')}` : '';
    return `${maskedLocal}@${maskedDomain}${tld}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

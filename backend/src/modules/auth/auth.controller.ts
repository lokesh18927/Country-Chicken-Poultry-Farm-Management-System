import { NextFunction, Request, Response } from 'express';
import { isAppError } from '../../common/errors.js';
import { sendSuccess } from '../../common/response.js';
import { AppConfig } from '../../config/env.js';
import { extractClientMetadata } from './auth.middleware.js';
import {
  parseChangePasswordInput,
  parseLocaleUpdateInput,
  parseLoginInput,
  parseOnboardingInput,
  parseRegisterInput,
  parseSwitchTenantInput,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const rawValue = pair.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: AppConfig
  ) {}

  private cookieOptions(maxAgeMs: number) {
    const sameSite = this.config.refreshCookieSameSite;
    return {
      httpOnly: true,
      sameSite,
      secure: this.config.nodeEnv === 'production' || sameSite === 'none',
      path: `${this.config.apiPrefix}/auth`,
      maxAge: maxAgeMs,
    };
  }

  private setRefreshCookie(res: Response, token: string, maxAgeMs: number): void {
    res.cookie(this.config.refreshCookieName, token, this.cookieOptions(maxAgeMs));
  }

  private clearRefreshCookie(res: Response): void {
    const sameSite = this.config.refreshCookieSameSite;
    res.clearCookie(this.config.refreshCookieName, {
      httpOnly: true,
      sameSite,
      secure: this.config.nodeEnv === 'production' || sameSite === 'none',
      path: `${this.config.apiPrefix}/auth`,
    });
  }

  private readRefreshToken(req: Request): string | undefined {
    const cookies = parseCookieHeader(req.header('cookie'));
    const fromCookie = cookies[this.config.refreshCookieName];
    if (fromCookie) return fromCookie;

    if (req.body && typeof req.body === 'object') {
      const candidate = (req.body as Record<string, unknown>).refreshToken;
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
    return undefined;
  }

  register = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const input = parseRegisterInput(req.body);
      const result = this.authService.register(input, extractClientMetadata(req));
      this.setRefreshCookie(res, result.refreshToken, result.refreshCookieMaxAgeMs);
      sendSuccess(req, res, result.payload, 201);
    } catch (error) {
      next(error);
    }
  };

  login = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const input = parseLoginInput(req.body);
      const result = this.authService.login(input, extractClientMetadata(req));
      this.setRefreshCookie(res, result.refreshToken, result.refreshCookieMaxAgeMs);
      sendSuccess(req, res, result.payload, 200);
    } catch (error) {
      next(error);
    }
  };

  refresh = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const rawToken = this.readRefreshToken(req);
      const result = this.authService.refresh(rawToken, extractClientMetadata(req));
      this.setRefreshCookie(res, result.refreshToken, result.refreshCookieMaxAgeMs);
      sendSuccess(req, res, result.payload, 200);
    } catch (error) {
      if (isAppError(error) && error.statusCode === 401) {
        this.clearRefreshCookie(res);
      }
      next(error);
    }
  };

  private readBearerToken(req: Request): string | undefined {
    const header = req.header('authorization');
    if (!header) return undefined;
    const parts = header.trim().split(/\s+/);
    if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
      return undefined;
    }
    return parts[1];
  }

  logout = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const rawRefreshToken = this.readRefreshToken(req);
      const rawAccessToken = this.readBearerToken(req);
      this.authService.logout(rawRefreshToken, rawAccessToken, req.auth, extractClientMetadata(req));
      this.clearRefreshCookie(res);
      sendSuccess(req, res, { loggedOut: true }, 200);
    } catch (error) {
      next(error);
    }
  };

  me = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const payload = this.authService.getMe(req.auth!);
      sendSuccess(req, res, payload, 200);
    } catch (error) {
      next(error);
    }
  };

  updateLocale = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const locale = parseLocaleUpdateInput(req.body);
      const user = this.authService.updateLocale(req.auth!, locale, extractClientMetadata(req));
      sendSuccess(req, res, { user }, 200);
    } catch (error) {
      next(error);
    }
  };

  changePassword = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const input = parseChangePasswordInput(req.body);
      const result = this.authService.changePassword(
        req.auth!,
        input,
        extractClientMetadata(req)
      );
      this.setRefreshCookie(res, result.refreshToken, result.refreshCookieMaxAgeMs);
      sendSuccess(req, res, result.payload, 200);
    } catch (error) {
      next(error);
    }
  };

  listSessions = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const sessions = this.authService.listSessions(req.auth!);
      sendSuccess(req, res, { sessions }, 200);
    } catch (error) {
      next(error);
    }
  };

  revokeSession = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const sessionId = String(req.params.sessionId ?? '').trim();
      this.authService.revokeUserSession(req.auth!, sessionId, extractClientMetadata(req));
      if (sessionId === req.auth!.sessionId) {
        this.clearRefreshCookie(res);
      }
      sendSuccess(req, res, { revoked: true, sessionId }, 200);
    } catch (error) {
      next(error);
    }
  };

  completeOnboarding = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const input = parseOnboardingInput(req.body);
      const payload = this.authService.completeOnboarding(
        req.auth!,
        input,
        extractClientMetadata(req)
      );
      sendSuccess(req, res, payload, 201);
    } catch (error) {
      next(error);
    }
  };

  switchTenant = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const tenantId = parseSwitchTenantInput(req.body);
      const payload = this.authService.switchTenant(
        req.auth!,
        tenantId,
        extractClientMetadata(req)
      );
      sendSuccess(req, res, payload, 200);
    } catch (error) {
      next(error);
    }
  };

  listAuditEvents = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const rawLimit = Number(req.query.limit ?? 50);
      const limit = Number.isFinite(rawLimit) ? rawLimit : 50;
      const events = this.authService.listTenantAuditEvents(req.auth!, limit);
      sendSuccess(req, res, { events }, 200);
    } catch (error) {
      next(error);
    }
  };
}

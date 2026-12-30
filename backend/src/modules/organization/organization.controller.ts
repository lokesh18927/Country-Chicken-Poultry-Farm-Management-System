import { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../common/response.js';
import { extractClientMetadata } from '../auth/auth.middleware.js';
import {
  parseAuditLimit,
  parseCreateFarmInput,
  parseDiagnosticsInput,
  parseInviteMemberInput,
  parseTenantLicenseInput,
  parseTenantProfileInput,
  parseTenantStatusInput,
  parseUpdateFarmInput,
  parseUpdateMemberInput,
} from './organization.schemas.js';
import { OrganizationService } from './organization.service.js';

function parseLimit(req: Request): number {
  const raw = Number(req.query.limit ?? 50);
  return Number.isFinite(raw) ? raw : 50;
}

export class OrganizationController {
  constructor(private readonly service: OrganizationService) {}

  listFarms = (req: Request, res: Response, next: NextFunction): void => {
    try {
      sendSuccess(req, res, { farms: this.service.listFarms(req.auth!) }, 200);
    } catch (error) {
      next(error);
    }
  };

  createFarm = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const input = parseCreateFarmInput(req.body);
      const farm = this.service.createFarm(req.auth!, input, extractClientMetadata(req));
      sendSuccess(req, res, { farm }, 201);
    } catch (error) {
      next(error);
    }
  };

  updateFarm = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const farmId = String(req.params.farmId ?? '').trim();
      const input = parseUpdateFarmInput(req.body);
      const farm = this.service.updateFarm(
        req.auth!,
        farmId,
        input,
        extractClientMetadata(req)
      );
      sendSuccess(req, res, { farm }, 200);
    } catch (error) {
      next(error);
    }
  };

  getTenantProfile = (req: Request, res: Response, next: NextFunction): void => {
    try {
      sendSuccess(req, res, { tenant: this.service.getTenantProfile(req.auth!) }, 200);
    } catch (error) {
      next(error);
    }
  };

  updateTenantProfile = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const input = parseTenantProfileInput(req.body);
      const tenant = this.service.updateTenantProfile(
        req.auth!,
        input,
        extractClientMetadata(req)
      );
      sendSuccess(req, res, { tenant }, 200);
    } catch (error) {
      next(error);
    }
  };

  listMembers = (req: Request, res: Response, next: NextFunction): void => {
    try {
      sendSuccess(req, res, { members: this.service.listMembers(req.auth!) }, 200);
    } catch (error) {
      next(error);
    }
  };

  inviteMember = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const input = parseInviteMemberInput(req.body);
      const result = this.service.inviteMember(
        req.auth!,
        input,
        extractClientMetadata(req)
      );
      sendSuccess(req, res, result, 201);
    } catch (error) {
      next(error);
    }
  };

  updateMember = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = String(req.params.userId ?? '').trim();
      const input = parseUpdateMemberInput(req.body);
      const member = this.service.updateMember(
        req.auth!,
        userId,
        input,
        extractClientMetadata(req)
      );
      sendSuccess(req, res, { member }, 200);
    } catch (error) {
      next(error);
    }
  };

  listTenantAuditEvents = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const limit = parseLimit(req);
      const events = this.service.listTenantAuditEvents(req.auth!, limit);
      sendSuccess(req, res, { events }, 200);
    } catch (error) {
      next(error);
    }
  };

  platformOverview = (req: Request, res: Response, next: NextFunction): void => {
    try {
      sendSuccess(req, res, this.service.platformOverview(req.auth!), 200);
    } catch (error) {
      next(error);
    }
  };

  listPlatformTenants = (req: Request, res: Response, next: NextFunction): void => {
    try {
      sendSuccess(req, res, { tenants: this.service.listPlatformTenants(req.auth!) }, 200);
    } catch (error) {
      next(error);
    }
  };

  setTenantStatus = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const tenantId = String(req.params.tenantId ?? '').trim();
      const input = parseTenantStatusInput(req.body);
      const tenant = this.service.setTenantStatus(
        req.auth!,
        tenantId,
        input,
        extractClientMetadata(req)
      );
      sendSuccess(req, res, { tenant }, 200);
    } catch (error) {
      next(error);
    }
  };

  updateTenantLicense = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const tenantId = String(req.params.tenantId ?? '').trim();
      const input = parseTenantLicenseInput(req.body);
      const tenant = this.service.updateTenantLicense(
        req.auth!,
        tenantId,
        input,
        extractClientMetadata(req)
      );
      sendSuccess(req, res, { tenant }, 200);
    } catch (error) {
      next(error);
    }
  };

  tenantDiagnostics = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const tenantId = String(req.params.tenantId ?? '').trim();
      const reason = parseDiagnosticsInput(req.body);
      const metadata = this.service.tenantDiagnostics(
        req.auth!,
        tenantId,
        reason,
        extractClientMetadata(req)
      );
      sendSuccess(req, res, { diagnostics: metadata }, 200);
    } catch (error) {
      next(error);
    }
  };

  listPlatformAuditEvents = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const limit = parseAuditLimit(req.query as Record<string, unknown>);
      const events = this.service.listPlatformAuditEvents(req.auth!, limit);
      sendSuccess(req, res, { events }, 200);
    } catch (error) {
      next(error);
    }
  };

  listPlatformFarms = (req: Request, res: Response, next: NextFunction): void => {
    try {
      sendSuccess(req, res, { farms: this.service.listPlatformFarms(req.auth!) }, 200);
    } catch (error) {
      next(error);
    }
  };
}

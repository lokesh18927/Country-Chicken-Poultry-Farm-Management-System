# Changelog

## 2026-12-28 — Module 4 (Final Module): Operations, Commerce, Finance, Reports & Dashboard

### Added
- Migration `backend/src/database/migrations/004_module4_operations_commerce_finance.sql` (`health_events`, `farm_reminders`, `inventory_items`, `inventory_transactions`, `hydroponic_batches`, `egg_collections`, `egg_adjustments`, `contacts`, `invoice_sequences`, `sales_invoices`, `financial_entries`, `notifications`)
- Backend Module 4 under `backend/src/modules/operations/` (`operations.types.ts`, `operations.schemas.ts`, `operations.service.ts`, `operations.controller.ts`, `operations.routes.ts`) mounted under `/api/v1`
- Frontend service `src/services/operationsApi.ts`
- Module 4 integration test suite `backend/tests/modules/operations.test.ts` (31/31 total backend tests passing)
- Split-screen login hero asset `public/assets/login-hero.jpg`
- Automatic `syncOverdueReminderNotifications` and `syncExpiredMedicineNotifications` (raises `critical` alert for expired medicine and clears it once updated)

### Changed
- `src/App.tsx`: made bilingual `LoginPage` the default landing screen when unauthenticated (workspace accessible via login or `#/demo`)
- `src/components/auth/LoginPage.tsx`: rebuilt with professional split-screen layout, custom SVG emblem, dynamic Email/Phone icon, Caps Lock warning, inline validation, and EN/मराठी labels
- `backend/src/modules/operations/operations.schemas.ts` & `operations.service.ts`, `src/components/commercial/SalesView.tsx`: enabled typing a new customer name directly on Egg Sale & Bird Sale invoices (case-insensitively reuses or auto-creates customer in `contacts` within the sale transaction)
- `backend/src/modules/operations/operations.types.ts`, `operations.service.ts`, `src/services/operationsApi.ts`, and `src/components/dashboard/DashboardView.tsx`: expanded dashboard to show total birds placed/live/sold, total/monthly/daily mortality, total/available/today eggs, daily/monthly/total sales & expenses, net result, expense breakdown by category, and recent expense entries
- Wired all Module 4 frontend views (`InventoryView.tsx`, `HealthView.tsx`, `EggsView.tsx`, `ContactsView.tsx`, `SalesView.tsx`, `FinanceView.tsx`, `ReportsView.tsx`, `NotificationsAuditView.tsx`, `DashboardView.tsx`) to live backend APIs with Demo Mode fallback
- Fixed `ReportsView.tsx` `exportToCSV` call signature (3 args)

## 2026-12-26 — Module 3: Flock Batches & Bird Stock Ledger

### Added
- Migration `backend/src/database/migrations/003_module3_batches_bird_ledger.sql` (`batches`, `bird_stock_transactions`, `batch_audit_events`)
- Complete backend Module 3 under `backend/src/modules/batches/` (`batches.types.ts`, `batches.schemas.ts`, `batches.repository.ts`, `batches.service.ts`, `batches.controller.ts`, `batches.routes.ts`) mounted at `/api/v1/batches`
- Frontend service `src/services/batchesApi.ts`
- Module 3 integration test suite `backend/tests/modules/batches.test.ts`

### Changed
- Integrated `src/components/operations/BatchesView.tsx` with live backend APIs (status filter, search, farm switcher, additions, mortality, atomic transfer, reconciliation variance preview, close/reopen modal, running-balance ledger, audit trail tab, role-aware actions) while preserving Demo Mode when unauthenticated
- Mounted `/batches` router inside `backend/src/routes/index.ts` reusing Module 1's `authMiddleware`
- Removed empty duplicate `002_module2_batches_bird_ledger.sql` draft

## 2026-12-26 — Module 1 Production Hardening & Verification

### Changed
- `backend/src/middleware/security.ts`: prevented wildcard `CORS_ORIGIN=*` from ever emitting `Access-Control-Allow-Credentials: true` with reflected arbitrary origins
- `backend/src/modules/auth/auth.controller.ts`: only clear the `HttpOnly` refresh cookie on `401` auth errors in `POST /api/v1/auth/refresh` (preserving sessions on transient `5xx` errors)
- Added security edge-case tests in `backend/tests/modules/auth.test.ts` (missing/tampered JWT, missing refresh cookie, multi-tenant switch, wildcard/disallowed CORS) and `backend/tests/foundation/config.test.ts` (production `JWT_SECRET` enforcement)

## 2026-12-24 — Module 1: Identity, Authentication, Sessions, Tenant Onboarding & RBAC

### Added
- Migration `backend/src/database/migrations/001_module1_identity_auth.sql` (`users`, `tenants`, `farms`, `memberships`, `auth_sessions`, `auth_audit_events`)
- Backend Module 1 under `backend/src/modules/auth/`:
  - `auth.types.ts`, `auth.crypto.ts` (scrypt + HS256 JWT + SHA-256 refresh tokens), `auth.schemas.ts`, `auth.repository.ts`, `auth.service.ts`, `auth.middleware.ts` (JWT verify, tenant context resolution, RBAC, rate limiting), `auth.controller.ts`, `auth.routes.ts`
- Module 1 endpoints mounted under `/api/v1/auth` (`register`, `login`, `refresh`, `logout`, `me`, `me/locale`, `change-password`, `sessions`, `DELETE /sessions/:sessionId`, `onboarding`, `switch-tenant`, `audit`)
- Frontend auth layer: `src/services/apiClient.ts`, `src/services/authApi.ts`, `src/context/AuthContext.tsx`
- Integration tests in `backend/tests/modules/auth.test.ts` (`8` tests; `19/19` total passing)

### Changed
- Extended `backend/src/config/env.ts`, `backend/.env.example`, `backend/src/common/errors.ts`, `backend/src/middleware/security.ts` (CORS credentials + `X-Tenant-Id`), `backend/src/types/express.d.ts`, `backend/src/routes/index.ts`, `backend/src/app.ts`, and `backend/package.json` test glob
- Connected `src/components/auth/LoginPage.tsx`, `src/components/auth/OnboardingModal.tsx`, `src/App.tsx`, and `src/components/layout/AppShell.tsx` to real backend auth APIs
- Fixed `POST /api/v1/auth/logout` to revoke bearer-token session IDs even when called without a matching refresh cookie

## 2026-12-18 — Backend Foundation & Login Page

### Added
- `backend/` shared Express + TypeScript + `node:sqlite` backend foundation:
  - Validated runtime configuration (`src/config/env.ts`, `.env.example`)
  - Database client and idempotent SQL migrator (`src/database/client.ts`, `migrator.ts`, `migrate.ts`)
  - Structured logger, `AppError`, response helpers, request context, security/CORS, and global error middleware
  - Express app factory (`src/app.ts`), server lifecycle (`src/server.ts`), and `GET /health` + `GET /api/v1/health`
  - Foundation tests (`tests/foundation/*.test.ts`) and `backend/README.md`
- `src/components/auth/LoginPage.tsx` bilingual (English/Marathi) login page accessible via `#/login` and sidebar button
- Project context tracking files under `docs/` (`MEMORY.md`, `DECISIONS.md`, `TODO.md`, `CHANGELOG.md`)

### Changed
- Excluded `backend` from root `tsconfig.json` to keep frontend typechecking isolated
- Added `backend/data/*.sqlite*` to `.gitignore`
- Wired optional `#/login` navigation into `src/App.tsx` and `src/components/layout/AppShell.tsx`

# PROJECT MEMORY

## Current State

- **Backend foundation status:** Complete and verified
- **Current implementation phase:** **All 4 Modules (Foundation + Modules 1–4) COMPLETE, integrated & verified**
- **Selected backend stack:** Node.js `>=22.5.0` (verified `v26.15.0`, ESM) + TypeScript (`^7.0.2`) + Express (`^4.21.2`) + `dotenv` (`^17.2.3`) + built-in `node:sqlite` (`DatabaseSync`) + `node:test`
- **Selected frontend stack:** React `19.3.1` + TypeScript + Vite `8.4.4` + Tailwind CSS `4.3.5`

## Completed

- Backend foundation (`backend/src/config`, `database`, `common`, `middleware`, `routes`, `tests/foundation`)
- **Module 1 — Identity, Auth, Sessions, Tenant Onboarding, RBAC & Audit:**
  - Migration `001_module1_identity_auth.sql` applied to `backend/data/deshiflock.sqlite`
  - `backend/src/modules/auth/` (`/api/v1/auth/*`), `LoginPage.tsx`, `OnboardingModal.tsx`, `AuthContext.tsx`, `apiClient.ts`, `authApi.ts`
- **Module 2 — Farm Profiles, Tenant/Member Management & Super Admin:**
  - Migration `002_module2_farm_users_admin.sql` applied
  - `backend/src/modules/organization/` (`/api/v1/farms`, `/tenants/me`, `/users`, `/audit`, `/admin/*`), `organizationApi.ts`, admin views
- **Module 3 — Flock Batches & Bird Stock Ledger (`FR-BATCH-01`..`FR-BATCH-06`):**
  - Migration `003_module3_batches_bird_ledger.sql` (`batches`, `bird_stock_transactions`, `batch_audit_events`) applied
  - `backend/src/modules/batches/` mounted at `/api/v1/batches` reusing Module 1's `authMiddleware`
  - Endpoints: `GET /batches`, `GET /batches/:id`, `POST /batches`, `POST /batches/:id/mortality`, `POST /batches/:id/additions`, `POST /batches/:id/transfer`, `POST /batches/:id/reconcile`, `PATCH /batches/:id/status`, `GET /batches/:id/ledger`, `GET /batches/:id/audit`
  - Frontend: `src/services/batchesApi.ts` and live API-integrated `src/components/operations/BatchesView.tsx`
  - Integration tests: `backend/tests/modules/batches.test.ts` (3/3 passing)
- **Module 4 (Final Module) — Health, Inventory/Hydroponics, Eggs, Contacts, Sales, Finance, Notifications, Reports & Dashboard:**
  - Migration `004_module4_operations_commerce_finance.sql` (`health_events`, `farm_reminders`, `inventory_items`, `inventory_transactions`, `hydroponic_batches`, `egg_collections`, `egg_adjustments`, `contacts`, `invoice_sequences`, `sales_invoices`, `financial_entries`, `notifications`) applied
  - `backend/src/modules/operations/` mounted at `/api/v1` with RBAC, tenant isolation, atomic stock/finance transactions, idempotent invoicing, reversal-only finance edits, and notification sync (low stock, overdue reminders, expired medicine critical alerts)
  - Custom customer name typing on Egg Sale & Bird Sale invoices (auto-creates or reuses customer case-insensitively inside the sale transaction)
  - Comprehensive bilingual Dashboard (`GET /api/v1/dashboard`, `DashboardView.tsx`): Total Live Birds, Total Birds Placed/Sold, Total/Month/Today Mortality, Total/Today/Available Eggs, Daily/Monthly/All-Time Sales, Expenses & Net Operating Result, All Expenses Category Breakdown table, Recent Expense Entries table, Egg Reconciliation, Inventory Breakdown, Recent Sales, and Live Alerts/Reminders
  - Frontend views wired to live APIs with Demo Mode fallback (`#/demo`): `InventoryView.tsx`, `HealthView.tsx`, `EggsView.tsx`, `ContactsView.tsx`, `SalesView.tsx`, `FinanceView.tsx`, `ReportsView.tsx`, `NotificationsAuditView.tsx`, `DashboardView.tsx`
  - Landing UX: Professional split-screen bilingual `LoginPage.tsx` (`public/assets/login-hero.jpg`) shown first when unauthenticated (`src/App.tsx`)
  - Tests & builds verified: `31/31` backend tests passing, `npm.cmd --prefix backend run build` exit 0, `npm.cmd run typecheck` exit 0, `npm.cmd run build` exit 0, live compiled-server end-to-end smoke test passing

## In Progress

- None (all 4 modules complete)

## Important Decisions

- Prior `/docs/*` context files did not exist in this workspace; decisions were derived from existing `package.json`, `src/`, and local runtime tooling and recorded in `docs/DECISIONS.md`.
- Selected built-in `node:sqlite` because no external database servers (`psql`, `mysql`, `mongod`, `sqlite3`, `docker`) are installed locally and sandboxed execution has no package-registry network access.
- Backend reuses workspace-root `node_modules/` dependencies (`express`, `dotenv`, `tsx`, `typescript`, `@types/express`, `@types/node`).
- API version prefix is `/api/v1` with a consistent `{ success, data | error, meta }` JSON envelope.

## Important Constraints

- On Windows PowerShell where `npm.ps1` execution is blocked, run npm commands via `npm.cmd`.
- Do not implement business modules until explicitly requested one by one.
- Keep `src/database/migrations/` strictly for future approved modules.
- Preserve existing frontend workspace behavior (do not lock the demo behind unimplemented backend auth).

## Known Issues

- Password reset via external email/SMS (`FR-AUTH-05`) is pending selection/configuration of an email/SMS provider; authenticated password change (`POST /api/v1/auth/change-password`) is implemented.
- PRD/Architecture PDFs in `public/assets/aistudio/` specify MongoDB as target production DB; backend currently runs on the established `node:sqlite` foundation (ADR-002).
- Root frontend config files (`package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`) are now present and verified (`npm run typecheck` and `npm run build` both pass).
- Removed the empty duplicate `002_module2_batches_bird_ledger.sql` draft and replaced it cleanly with `003_module3_batches_bird_ledger.sql`. Temporary extraction files (`docs/_*`) still exist on disk (left untouched).

## Next Actions

- Configure production environment secrets (`JWT_SECRET`, `CORS_ORIGIN`, `DATABASE_PATH`) and deploy frontend (`dist/`) + backend (`backend/dist/`).
- Optional future enhancement: integrate an external email/SMS provider for `FR-AUTH-05` password reset delivery.

## Important Files

- `backend/src/database/migrations/001_module1_identity_auth.sql` — Module 1 schema
- `backend/src/database/migrations/002_module2_farm_users_admin.sql` — Module 2 schema
- `backend/src/database/migrations/003_module3_batches_bird_ledger.sql` — Module 3 schema
- `backend/src/database/migrations/004_module4_operations_commerce_finance.sql` — Module 4 schema
- `backend/src/modules/auth/` — Auth, sessions, onboarding, RBAC, and audit module
- `backend/src/modules/organization/` — Farm profiles, team/roles, org audit, and super admin
- `backend/src/modules/batches/` — Flock batches & append-only bird stock ledger
- `backend/src/modules/operations/` — Health, inventory/hydroponics, eggs, contacts, sales, finance, notifications, reports & dashboard
- `backend/tests/modules/` — Integration tests for Modules 1–4 (`31/31` total passing)
- `src/services/{apiClient,authApi,organizationApi,batchesApi,operationsApi}.ts` — Typed REST API clients
- `src/context/AuthContext.tsx` — Frontend auth/session state provider
- `src/components/auth/LoginPage.tsx` — Split-screen bilingual login page (default entry screen)
- `src/components/dashboard/DashboardView.tsx` — Full KPI, mortality, egg, daily/monthly sales & expense dashboard
- `src/components/operations/InventoryView.tsx` — Live API-connected inventory & hydroponic cycles view

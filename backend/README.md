# DeshiFlock Backend

## Overview

This directory contains the backend for the **DeshiFlock** Country Chicken Poultry Farm Management System.

It currently provides:

- Centralized, validated environment configuration
- Express application factory separated from HTTP process startup
- SQLite database client (`node:sqlite`) with health checks and graceful close
- Idempotent SQL migration runner (`_migrations` metadata table)
- Structured JSON logger with configurable log levels
- Request ID, HTTP lifecycle logging, CORS, and security headers middleware
- Centralized error handling and consistent API response envelope
- Health and readiness endpoints (`GET /health` and `GET /api/v1/health`)
- **Module 1 — Identity, authentication, sessions, tenant onboarding, RBAC & auth audit** (`src/modules/auth/`)
- **Module 2 — Farm profiles, tenant profile, team members & roles, tenant audit trail, and the platform super-admin control plane** (`src/modules/organization/`)
- **Module 3 — Flock batches & append-only bird stock ledger** (`src/modules/batches/`)
- **Module 4 — Health & reminders, inventory & hydroponic fodder, eggs, contacts, sales invoicing, finance ledger, notifications, reports & dashboard** (`src/modules/operations/`)
- Automated test suites (`node:test`) covering foundation and Modules 1–4 (`31/31` passing)

## Technology Stack

- **Runtime:** Node.js `>=22.5.0` (verified on `v26.15.0`, ESM)
- **Language:** TypeScript (`^7.0.2`)
- **Framework:** Express (`^4.21.2`)
- **Environment Loading:** `dotenv` (`^17.2.3`)
- **Database:** SQLite via built-in `node:sqlite` (`DatabaseSync`)
- **Dev Runner:** `tsx` (`^4.21.0`)
- **Test Runner:** Node.js built-in `node:test` + `node:assert/strict`

> Note: Dependencies are currently resolved from the workspace root `node_modules/`. No separate `npm install` is required inside `backend/` when running inside this repository.

## Directory Structure

```text
backend/
  src/
    config/
      env.ts                # Centralized runtime configuration and validation
    database/
      client.ts             # SQLite DatabaseSync lifecycle and healthCheck()
      migrator.ts           # Idempotent .sql migration runner (_migrations table)
      migrate.ts            # CLI entrypoint for running migrations
      migrations/
        001_module1_identity_auth.sql
        002_module2_farm_users_admin.sql
        003_module3_batches_bird_ledger.sql
        004_module4_operations_commerce_finance.sql
    common/
      errors.ts             # AppError class and common HTTP error factories
      logger.ts             # Configurable structured JSON logger
      response.ts           # Standard success/error response helpers
      types.ts              # Shared API response and health payload types
    middleware/
      requestContext.ts     # X-Request-Id propagation and HTTP request logging
      security.ts           # CORS and basic HTTP security headers
      errorHandler.ts       # 404 handler and centralized error middleware
    routes/
      health.routes.ts      # GET /health (liveness & DB readiness)
      index.ts              # Central API router (auth + organization modules)
    modules/
      README.md             # Module organization convention
      auth/                 # Module 1 — auth, sessions, onboarding, RBAC & audit
      organization/         # Module 2 — farm profiles, members & platform admin
      batches/              # Module 3 — flock batches & bird stock ledger
      operations/           # Module 4 — health, inventory, eggs, sales, finance, reports & dashboard
    types/
      express.d.ts          # Express.Request augmentation (requestId, auth)
    app.ts                  # Importable Express app factory (no server listener)
    server.ts               # Server entrypoint with DB connect and shutdown hooks
  tests/
    foundation/
      config.test.ts        # Environment validation tests
      database.test.ts      # SQLite client and migration runner tests
      app.test.ts           # Health endpoint, 404, JSON error, and CORS tests
    modules/
      auth.test.ts          # Module 1 integration tests
      organization.test.ts  # Module 2 integration tests
      batches.test.ts       # Module 3 integration tests
      operations.test.ts    # Module 4 integration tests
  .env.example              # Local development environment variable template
  package.json
  tsconfig.json
  README.md
```

## Prerequisites

- Node.js `>=22.5.0` (required for built-in `node:sqlite`)
- Dependencies installed at the repository root (`npm install`)

## Installation

From the repository root:

```bash
npm install
```

## Configuration

Copy the example environment file to create your local configuration:

```bash
copy backend\.env.example backend\.env
```

Supported variables:

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `PORT` | `4000` | HTTP server port (`0`–`65535`) |
| `HOST` | `0.0.0.0` | Network interface to bind |
| `API_PREFIX` | `/api/v1` | Prefix for versioned API routes |
| `LOG_LEVEL` | `info` (`silent` in `test`) | `debug`, `info`, `warn`, `error`, or `silent` |
| `CORS_ORIGIN` | `http://localhost:3000` | Comma-separated allowed origins |
| `DATABASE_PATH` | `./data/deshiflock.sqlite` (`:memory:` in `test`) | SQLite file path or `:memory:` |
| `DATABASE_RUN_MIGRATIONS_ON_START` | `true` | Automatically run pending SQL migrations at startup |
| `JWT_SECRET` | random dev secret | Required in production; minimum 32 characters |
| `ACCESS_TOKEN_TTL_SECONDS` | `900` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` / `REFRESH_TOKEN_REMEMBER_DAYS` | `7` / `30` | Refresh cookie lifetimes |
| `AUTH_RATE_LIMIT_WINDOW_MS` / `AUTH_RATE_LIMIT_MAX_ATTEMPTS` | `900000` / `10` | Auth attempt throttling |
| `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PHONE` | empty | Optional platform super-admin bootstrap identifier |
| `SUPER_ADMIN_PASSWORD` | empty | Required only when provisioning a new super-admin account |
| `SUPER_ADMIN_NAME` | `DeshiFlock Platform Admin` | Display name for the bootstrap account |
| `PLATFORM_TENANT_NAME` | `DeshiFlock Platform` | Control-plane tenant used for super-admin membership |

Invalid environment values fail fast during startup with a clear error message.

## Running Locally

From the repository root (on Windows PowerShell where `npm.ps1` may be restricted, use `npm.cmd`):

```bash
# Development mode with watch reload
npm --prefix backend run dev

# Build TypeScript to backend/dist
npm --prefix backend run build

# Run compiled production build
npm --prefix backend start
```

Health endpoints:

- `GET http://localhost:4000/health`
- `GET http://localhost:4000/api/v1/health`

## Database

The backend uses Node's built-in `node:sqlite` (`DatabaseSync`) with `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`, and `PRAGMA journal_mode = WAL` (for file-backed databases).

Run the migration CLI:

```bash
npm --prefix backend run db:migrate
```

Applied migrations:

1. `001_module1_identity_auth.sql` — `users`, `tenants`, `farms`, `memberships`, `auth_sessions`, `auth_audit_events`
2. `002_module2_farm_users_admin.sql` — additive `memberships.invited_by_user_id` / `memberships.status_reason` columns plus supporting indexes
3. `003_module3_batches_bird_ledger.sql` — `batches`, `bird_stock_transactions`, `batch_audit_events`
4. `004_module4_operations_commerce_finance.sql` — `health_events`, `farm_reminders`, `inventory_items`, `inventory_transactions`, `hydroponic_batches`, `egg_collections`, `egg_adjustments`, `contacts`, `invoice_sequences`, `sales_invoices`, `financial_entries`, `notifications`

## Testing

```bash
# Run foundation, Module 1, and Module 2 tests
npm --prefix backend test

# Run tests in watch mode
npm --prefix backend run test:watch

# Typecheck without emitting files
npm --prefix backend run typecheck
```

## API Conventions

- **Base prefix:** `/api/v1` (configurable via `API_PREFIX`)
- **Success envelope:**
  ```json
  { "success": true, "data": {}, "meta": { "requestId": "...", "timestamp": "..." } }
  ```
- **Error envelope:**
  ```json
  { "success": false, "error": { "code": "NOT_FOUND", "message": "...", "details": null }, "meta": { "requestId": "...", "timestamp": "..." } }
  ```
- All authenticated requests send `Authorization: Bearer <accessToken>`; tenant selection uses the strictly server-validated `X-Tenant-Id` header.

### Module 1 — `/api/v1/auth`

`POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `PATCH /me/locale`, `POST /change-password`, `GET /sessions`, `DELETE /sessions/:sessionId`, `POST /onboarding`, `POST /switch-tenant`, `GET /audit`

### Module 2 — farms, tenant profile, members, audit & platform admin

- `GET /api/v1/farms` — list farm units visible to the caller (owner sees all; staff see assigned farms)
- `POST /api/v1/farms` — create a farm unit (tenant owner)
- `PATCH /api/v1/farms/:farmId` — update farm profile rules (name, location, district, egg unit, negative-stock & low-stock toggles)
- `GET /api/v1/tenants/me` — tenant profile summary (owner, license, farm/member counts)
- `PATCH /api/v1/tenants/me` — update tenant name/district
- `GET /api/v1/users` — list tenant memberships with user details
- `POST /api/v1/users/invitations` — invite a staff member (new account gets a one-time password; existing platform accounts are linked)
- `PATCH /api/v1/users/:userId` — change role, status, or farm assignments (audited reason required; self-edit and last-owner demotion blocked)
- `GET /api/v1/audit` — tenant-scoped append-only audit trail with actor names
- `GET /api/v1/admin/overview` — platform aggregate metrics (super admin)
- `GET /api/v1/admin/tenants` — tenant registry with owner, district, farm/member counts, license entitlements
- `PATCH /api/v1/admin/tenants/:tenantId/status` — suspend/restore a tenant (audited reason required)
- `PATCH /api/v1/admin/tenants/:tenantId/license` — update license entitlement and status
- `POST /api/v1/admin/tenants/:tenantId/diagnostics` — log break-glass support access and return tenant metadata
- `GET /api/v1/admin/audit` — platform-wide audit trail (super admin)

### Module 3 — `/api/v1/batches`

- `GET /api/v1/batches`, `GET /api/v1/batches/:id`, `POST /api/v1/batches`
- `POST /api/v1/batches/:id/mortality`, `POST /api/v1/batches/:id/additions`, `POST /api/v1/batches/:id/transfer`, `POST /api/v1/batches/:id/reconcile`
- `PATCH /api/v1/batches/:id/status`, `GET /api/v1/batches/:id/ledger`, `GET /api/v1/batches/:id/audit`

### Module 4 — Operations, Commerce, Finance, Reports & Dashboard

- **Health & Reminders:** `GET /health-records`, `POST /health-records`, `POST /reminders`, `PATCH /reminders/:reminderId/complete`, `PATCH /reminders/:reminderId/reschedule`
- **Inventory & Hydroponics:** `GET /inventory`, `POST /inventory/items`, `POST /inventory/items/:itemId/purchase`, `POST /inventory/items/:itemId/issue`, `POST /inventory/items/:itemId/adjust`, `POST /hydroponics`, `PATCH /hydroponics/:hydroId/complete`, `POST /hydroponics/:hydroId/issue`
- **Eggs:** `GET /eggs`, `POST /eggs/collections`, `POST /eggs/adjustments`
- **Contacts:** `GET /contacts`, `POST /contacts`
- **Sales (idempotent, inline customer creation supported):** `GET /sales`, `POST /sales`, `PATCH /sales/:saleId/payment`, `POST /sales/:saleId/cancel`
- **Finance (reversal-only ledger):** `GET /finance`, `POST /finance/entries`, `POST /finance/entries/:entryId/reverse`
- **Notifications (auto-syncs low stock, overdue reminders & expired medicine):** `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/:id/dismiss`
- **Reports & Dashboard:** `GET /reports/summary`, `GET /dashboard`

## Production Deployment

1. **Build backend & frontend** from the repo root:
   ```bash
   npm run build
   npm --prefix backend run build
   ```
   (`backend`'s build copies `src/database/migrations` into `dist/database/migrations`.)
2. **Configure backend production environment (`backend/.env`):**
   - `NODE_ENV=production`
   - `JWT_SECRET=<random 32+ char secret>` (enforced on startup)
   - `CORS_ORIGIN=https://app.yourdomain.com` (never `*` with credentials)
   - `DATABASE_PATH=/var/lib/deshiflock/deshiflock.sqlite`
   - `DATABASE_RUN_MIGRATIONS_ON_START=true` (or run `npm --prefix backend run db:migrate` explicitly)
3. **Start backend:** `npm --prefix backend start` (probe `GET /health` for readiness).
4. **Serve frontend:** serve static files from `dist/` via Nginx/Caddy/CDN with SPA fallback to `dist/index.html` and configure `VITE_API_BASE_URL` at build time if hosted on a separate origin.
5. **Backups:** schedule consistent SQLite backups (WAL checkpoint + snapshot of `deshiflock.sqlite`).

## Extending Further

New modules can be added under `backend/src/modules/<module-name>/` and mounted inside `backend/src/routes/index.ts`, reusing:

- `loadConfig` (`src/config/env.ts`)
- `DatabaseClient` (`src/database/client.ts`)
- `AppError` & error factories (`src/common/errors.ts`)
- `sendSuccess` / `sendError` (`src/common/response.ts`)
- `Logger` (`src/common/logger.ts`)
- `createApp` (`src/app.ts`) for isolated HTTP tests

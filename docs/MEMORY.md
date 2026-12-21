# PROJECT MEMORY

## Current State

- **Backend foundation status:** Complete and verified
- **Current implementation phase:** Foundation complete; ready for module-by-module backend implementation
- **Selected backend stack:** Node.js `>=22.5.0` (verified `v26.15.0`, ESM) + TypeScript (`^7.0.2`) + Express (`^4.21.2`) + `dotenv` (`^17.2.3`) + built-in `node:sqlite` (`DatabaseSync`) + `node:test`

## Completed

- Backend directory layout under `backend/` (`src/config`, `src/database`, `src/common`, `src/middleware`, `src/routes`, `src/modules`, `tests/foundation`)
- Validated centralized runtime configuration (`backend/src/config/env.ts`) and `backend/.env.example`
- SQLite database client with WAL mode, foreign keys, health check, and graceful close (`backend/src/database/client.ts`)
- Idempotent SQL migration runner (`backend/src/database/migrator.ts`) and CLI (`backend/src/database/migrate.ts`) — `_migrations` table only, zero business tables
- Structured JSON logger (`backend/src/common/logger.ts`)
- Centralized `AppError` class, error factories, response envelope helpers, 404 handler, and global error middleware
- Request ID, HTTP request lifecycle logging, security headers, and CORS middleware (`http://localhost:3000` default)
- Importable Express app factory (`backend/src/app.ts`) separated from process startup & graceful shutdown (`backend/src/server.ts`)
- Health/readiness endpoints: `GET /health` and `GET /api/v1/health`
- Foundation test suite (`11/11` passing) covering config validation, SQLite client, migration runner, health endpoint, 404, malformed JSON, and CORS
- Missing frontend login page created at `src/components/auth/LoginPage.tsx` with EN/Marathi support and hash/sidebar access (`#/login`), without faking backend auth
- Root `tsconfig.json` excludes `backend` so frontend `tsc --noEmit` stays isolated; `.gitignore` ignores `backend/data/*.sqlite*`

## In Progress

- None (foundation phase complete)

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

- None blocking the backend foundation.
- `vite.config.ts` emits a minor Vite 8 warning about `__dirname` vs `import.meta.dirname` (pre-existing, untouched).

## Next Actions

- Begin individual business module implementation only when explicitly requested.
- Recommended first module: **Authentication & Tenant Onboarding** (also connects `src/components/auth/LoginPage.tsx` to real backend endpoints).

## Important Files

- `backend/src/config/env.ts` — Centralized validated configuration
- `backend/src/database/client.ts` — SQLite connection lifecycle and health check
- `backend/src/database/migrator.ts` — Idempotent `.sql` migration runner
- `backend/src/common/errors.ts` — `AppError` and HTTP error factories
- `backend/src/common/logger.ts` — Configurable structured JSON logger
- `backend/src/common/response.ts` — Standard JSON response envelope builders
- `backend/src/routes/index.ts` — Central API router for mounting future modules
- `backend/src/app.ts` — Express app factory (safe to import in tests)
- `backend/src/server.ts` — Process startup and graceful shutdown
- `backend/README.md` — Setup, configuration, database, testing, and module conventions
- `src/components/auth/LoginPage.tsx` — Bilingual frontend login page (backend auth pending)

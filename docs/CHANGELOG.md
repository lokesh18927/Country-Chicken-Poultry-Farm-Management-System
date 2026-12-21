# Changelog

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

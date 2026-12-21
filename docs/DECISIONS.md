# Architecture & Foundation Decisions

## ADR-001: Express + TypeScript Backend in `backend/`
- **Context:** No `/docs/ARCHITECTURE.md` or `backend/` existed. Root `package.json` already includes `express`, `@types/express`, `dotenv`, `tsx`, and `typescript`.
- **Decision:** Initialize `backend/` using ESM TypeScript and Express, reusing installed workspace-root dependencies so the backend builds and runs immediately without external downloads.
- **Consequence:** Clean separation between frontend (`src/`, Vite/DOM types) and backend (`backend/src/`, NodeNext/Node types). Root `tsconfig.json` excludes `backend`.

## ADR-002: SQLite via Built-in `node:sqlite` for Database Foundation
- **Context:** No `/docs/DATABASE.md` existed, and no external DB server or CLI (`psql`, `mysql`, `mongod`, `sqlite3`, `docker`) is installed in the environment. Node.js `v26.15.0` ships built-in `node:sqlite`.
- **Decision:** Implement `backend/src/database/client.ts` using `DatabaseSync` with WAL mode, foreign keys, health checks, and an idempotent SQL migration runner (`_migrations` table only).
- **Consequence:** Database connectivity, readiness probes, and isolated `:memory:` tests are genuinely verified today. If PostgreSQL is later required for production multi-instance deployment, only `backend/src/database/` needs swapping.

## ADR-003: Standard API Envelope & `/api/v1` Prefix
- **Context:** No `/docs/API_CONTRACT.md` existed.
- **Decision:** Use `/api/v1` for versioned routes, expose `GET /health` at both root and `/api/v1/health`, and return `{ success: true, data, meta }` / `{ success: false, error: { code, message, details }, meta }` with `X-Request-Id` propagation.

## ADR-004: Zero-Dependency Logging & Test Runner
- **Context:** Avoid adding unnecessary packages during the foundation phase.
- **Decision:** Use a minimal structured JSON logger (`src/common/logger.ts`) and Node's built-in `node:test` + `node:assert/strict` executed via `node --import tsx --test`.

## ADR-005: Frontend `LoginPage.tsx` Without Fake Backend Auth
- **Context:** The user requested creating the missing login page alongside the backend foundation. `src/components/auth/` only contained `OnboardingModal.tsx`.
- **Decision:** Create `src/components/auth/LoginPage.tsx` matching DeshiFlock's design and EN/Marathi toggle, wired via `#/login` and a sidebar button. Submitting validates fields and displays an honest notice that backend authentication is scheduled next—preserving demo workspace access without fake auth.

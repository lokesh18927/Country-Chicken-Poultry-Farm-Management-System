# TODO

## Completed

- [x] Backend foundation structure (`backend/`)
- [x] Centralized validated environment config (`backend/.env.example`, `backend/src/config/env.ts`)
- [x] SQLite database client and idempotent migration runner (`_migrations` only)
- [x] Structured JSON logger, request ID, CORS, security headers, and centralized error handling
- [x] Express app bootstrap (`app.ts` / `server.ts`) and health endpoints (`GET /health`, `GET /api/v1/health`)
- [x] Foundation automated tests (`11/11` passing) and `backend/README.md`
- [x] Frontend `LoginPage.tsx` UI (`src/components/auth/LoginPage.tsx`) wired at `#/login`

## Pending Business Modules (implement one by one when requested)

- [ ] Authentication, sessions, and authorization (RBAC) — connect `LoginPage.tsx`
- [ ] Tenant onboarding & platform super-admin management
- [ ] Farm profiles & multi-farm switching
- [ ] User & role management
- [ ] Flock batches & bird stock ledger (mortality, transfers, reconciliation)
- [ ] Health events & reminders
- [ ] Inventory (feed, vegetables, medicine) & hydroponic fodder batches
- [ ] Egg collection, grading, adjustments, and reconciliation
- [ ] Customers & suppliers (contacts)
- [ ] Sales invoicing & payment tracking
- [ ] Financial ledger (expenses, income, reversals) & reports
- [ ] Notifications & audit log

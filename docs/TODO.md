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

- [x] **Module 1:** Authentication, sessions, tenant onboarding, RBAC middleware & auth audit log (`POST /api/v1/auth/*`, `LoginPage.tsx`, `OnboardingModal.tsx`)
  - [ ] External email/SMS password reset delivery (`FR-AUTH-05`, blocked on provider selection)
- [x] **Module 2:** Tenant/platform super-admin management, farm profiles, and user/role management (`backend/src/modules/organization/`)
- [x] **Module 3:** Flock batches & append-only bird stock ledger (placement, additions, mortality, atomic transfers, reconciliation, lifecycle, audit) (`backend/src/modules/batches/`, `batchesApi.ts`, `BatchesView.tsx`)
- [x] **Module 4 (Final Module):**
  - [x] Health events & reminders (`GET/POST /health-records`, `POST /reminders`, `PATCH /reminders/:id/complete|reschedule`)
  - [x] Inventory (feed, vegetables, medicine) & hydroponic fodder batches with expired-medicine blocking & critical alert sync (`InventoryView.tsx`)
  - [x] Egg collection, grading, adjustments, and reconciliation (`EggsView.tsx`)
  - [x] Customers & suppliers directory (`ContactsView.tsx`)
  - [x] Sales invoicing (dropdown OR inline new customer name) & payment/cancellation reversal (`SalesView.tsx`)
  - [x] Financial ledger (expenses, income, reversals) & reports (`FinanceView.tsx`, `ReportsView.tsx`)
  - [x] Notifications & audit log (`NotificationsAuditView.tsx`)
  - [x] Comprehensive bilingual Dashboard with all expenses, category breakdown, total eggs, total birds, total sales, total mortality, daily & monthly sales/expenses (`DashboardView.tsx`)
  - [x] Split-screen bilingual `LoginPage.tsx` set as initial landing route (`src/App.tsx`, `#/demo` for demo mode)

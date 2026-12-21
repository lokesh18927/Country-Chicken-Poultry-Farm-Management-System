# DeshiFlock Backend Foundation

## Overview

This directory contains the shared backend foundation for the **DeshiFlock** Country Chicken Poultry Farm Management System.

It currently provides:

- Centralized, validated environment configuration
- Express application factory separated from HTTP process startup
- SQLite database client (`node:sqlite`) with health checks and graceful close
- Idempotent SQL migration runner (`_migrations` metadata table only — no business tables yet)
- Structured JSON logger with configurable log levels
- Request ID, HTTP lifecycle logging, CORS, and security headers middleware
- Centralized error handling and consistent API response envelope
- Health and readiness endpoints (`GET /health` and `GET /api/v1/health`)
- Automated foundation test suite using `node:test`

No business modules (auth, users, tenants, farms, batches, inventory, eggs, sales, finance, health, notifications, or super admin) are implemented yet.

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
      index.ts              # Central API router (mount future modules here)
    modules/
      README.md             # Organization convention for future modules
    types/
      express.d.ts          # Express.Request augmentation (requestId)
    app.ts                  # Importable Express app factory (no server listener)
    server.ts               # Server entrypoint with DB connect and shutdown hooks
  tests/
    foundation/
      config.test.ts        # Environment validation tests
      database.test.ts      # SQLite client and migration runner tests
      app.test.ts           # Health endpoint, 404, JSON error, and CORS tests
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

The foundation uses Node's built-in `node:sqlite` (`DatabaseSync`) with `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`, and `PRAGMA journal_mode = WAL` (for file-backed databases).

Run the migration CLI:

```bash
npm --prefix backend run db:migrate
```

At the foundation stage, only the `_migrations` tracking table is created. Place future numbered `.sql` migration files in `backend/src/database/migrations/` as business modules are implemented.

## Testing

```bash
# Run all foundation tests once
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

## Future Modules

Add business modules one at a time under `backend/src/modules/<module-name>/` and mount each module's router inside `backend/src/routes/index.ts`. Reuse:

- `loadConfig` (`src/config/env.ts`)
- `DatabaseClient` (`src/database/client.ts`)
- `AppError` & error factories (`src/common/errors.ts`)
- `sendSuccess` / `sendError` (`src/common/response.ts`)
- `Logger` (`src/common/logger.ts`)
- `createApp` (`src/app.ts`) for isolated HTTP tests

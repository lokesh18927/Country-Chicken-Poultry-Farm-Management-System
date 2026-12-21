# Future Business Modules

This directory is reserved for domain modules added one by one after the backend foundation phase.

Recommended structure for each module (create only the layers the module actually needs):

```
modules/
  <module-name>/
    <module>.routes.ts       # Express router factory
    <module>.controller.ts   # HTTP request/response handling
    <module>.service.ts      # Business logic and rule validation
    <module>.repository.ts   # Database queries via DatabaseClient
    <module>.schemas.ts      # Request/response validation & types
```

Register each module router inside `src/routes/index.ts` under `config.apiPrefix` (`/api/v1`).
No business modules are implemented during the foundation phase.

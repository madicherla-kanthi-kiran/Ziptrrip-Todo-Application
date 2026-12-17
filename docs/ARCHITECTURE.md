# Architecture — Ziptrrip Full-Stack Todo Platform

```mermaid
flowchart LR
    UI[React SPA + Modular API Client] -->|REST JSON| MW[Security Headers + Rate Limiter + Validator]
    MW --> RT[/api/todos + /stats + /health/]
    RT --> DB[(Node 24 node:sqlite WAL)]
```

## Highlights
- **Persistence (`backend/db/sqlite.js`)**: Uses Node.js 24 native `DatabaseSync` in WAL mode with parameterized SQL statements and one-time legacy `todos.json` import.
- **Validation (`backend/middleware/validate.js`)**: Rejects mass-assignment fields and invalid priority/due-date inputs cleanly (`400`/`422`).
- **Tests (`backend/tests/todos.test.js`)**: Verified via `node --test` (`7/7` integration assertions).

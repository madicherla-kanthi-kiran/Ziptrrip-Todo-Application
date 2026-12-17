# Changelog

## [2.0.0] — SQLite WAL Migration & Security Hardening
- Migrated storage from raw JSON files to Node 24 `node:sqlite` (`DatabaseSync`) in WAL mode with automatic one-time import.
- Fixed mass-assignment bug with field allowlists, added security headers + HTTP `429` rate limiter, `/api/health`, `/api/todos/stats`, search/priority filtering, and `7` `node:test` integration tests.
- Removed legacy tracked `node_modules` and duplicate copy directories; modularized React API client & helpers.

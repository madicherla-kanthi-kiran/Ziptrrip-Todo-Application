# Failure Modes

Known limits, stated plainly. Each entry says what breaks, why, and what to do instead.

## Storage

- **`node:sqlite` needs Node 24+.** Older Node versions cannot load `DatabaseSync`; the engines field in backend/package.json is a hard requirement, not a hint.
- **Single-file SQLite, single writer.** WAL mode helps readers, but concurrent write load serialises; this is a single-instance design.
- **Legacy import runs once.** `todos.json` is imported only when the DB is empty; later edits to the JSON file are ignored by design.

## API

- **Rate limiter is in-memory.** Limits reset on restart and are per-instance; put a shared limiter at the proxy for multi-instance deployment.
- **No authentication.** Anyone who can reach the API can read and modify todos; see SECURITY.md before exposing it beyond localhost.

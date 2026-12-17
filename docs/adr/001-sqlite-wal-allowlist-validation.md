# ADR-001: Native Node 24 `node:sqlite` WAL Store & Field Allowlists

- **Status**: Accepted
- **Context**: Flat JSON file writes risk race corruption under concurrent REST mutations, and unvalidated `req.body` spreading permits mass-assignment injection.
- **Decision**: Adopt Node 24's built-in `node:sqlite` (`DatabaseSync`) with `PRAGMA journal_mode=WAL`, parameterized SQL, and explicit request-body field allowlists.
- **Consequences**: Zero native C++ SQLite build dependencies, ACID durability, and clean 7/7 `node:test` verification.

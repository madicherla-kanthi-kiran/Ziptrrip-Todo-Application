# Security Policy — Ziptrrip Todo Application

- **Mass-Assignment Prevention**: Create/update endpoints strip unknown keys via strict allowlist validation (`backend/middleware/validate.js`).
- **Rate Limiting & Headers**: Sliding-window HTTP `429` limiter (`backend/middleware/rateLimit.js`) and strict CSP/security headers (`backend/middleware/security.js`).
- **Database Integrity**: Uses Node 24 built-in `node:sqlite` (`DatabaseSync`) in WAL mode with parameterized queries only (zero string concatenation).

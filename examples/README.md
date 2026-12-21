# Examples

Requires Node 24+ (native `node:sqlite`).

```bash
cd backend && npm ci && npm test   # 7 integration tests
npm start                          # API on the configured port
```

Try `GET /api/health`, `GET /api/todos/stats`, and a mass-assignment attempt (`{"title":"x","isAdmin":true}`) to see the 400 rejection covered by the tests.

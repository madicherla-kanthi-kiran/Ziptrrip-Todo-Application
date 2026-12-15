# Ziptrrip Todo Application

Full-stack task management application with a hardened **Node.js 24 + Express + built-in SQLite (`node:sqlite`)** backend and a React 18 multi-page frontend.

## Architecture

- **Backend (`backend/`)**:
  - `server.js`: Exports `createApp()` for isolated testing and launches the HTTP server when invoked directly.
  - `db/sqlite.js`: Uses Node 24's built-in `node:sqlite` (`DatabaseSync`) with WAL mode enabled (`backend/data/todos.db`) and automatic one-time migration from `backend/data/todos.json` when the database is empty.
  - `routes/todos.js`: RESTful todo CRUD, search/filter/sort/pagination, and aggregate stats endpoints.
  - `middleware/security.js`: Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Content-Security-Policy`), restricted `ALLOWED_ORIGINS` CORS, and sanitized JSON error responses.
  - `middleware/rateLimit.js`: In-memory sliding-window rate limiter returning `429` with `Retry-After`.
  - `middleware/validate.js`: Strict payload allowlist (`title`, `description`, `priority`, `dueDate`, `completed`, `tags`) preventing mass-assignment attacks, plus query and `:id` validation.
- **Frontend (`frontend/`)**:
  - React 18 + React Router v6 multi-page task workspace (`/` and `/todo?id=...`).

## API Endpoints

| Method | Endpoint                | Description                                                   |
|--------|-------------------------|---------------------------------------------------------------|
| GET    | `/api/health`           | Health check (`status`, `database`, `timestamp`)              |
| GET    | `/api/todos`            | List todos with `?q=&status=&priority=&sort=&page=&limit=`    |
| GET    | `/api/todos/stats`      | Aggregate counts (`total`, `completed`, `pending`, `highPriority`, `byPriority`) |
| GET    | `/api/todos/:id`        | Fetch a single todo by ID                                     |
| POST   | `/api/todos`            | Create a todo (strict allowlist validation)                   |
| PUT    | `/api/todos/:id`        | Update allowlisted fields of a todo                           |
| PATCH  | `/api/todos/:id/toggle` | Toggle todo completion state                                  |
| DELETE | `/api/todos/:id`        | Delete a todo                                                 |

## Local Setup

### Prerequisites
- **Node.js 24+** (required for built-in `node:sqlite` and `node --test`)

### Backend
```bash
cd backend
npm install
npm start
# Server listens on http://localhost:5000 (configurable via PORT)
```

### Frontend
```bash
cd frontend
npm install
npm start
# App opens at http://localhost:3000
```

## Testing

Run the backend test suite (Node built-in test runner):
```bash
cd backend
npm test
```

## Docker

Build and run the hardened non-root backend container:
```bash
docker build -t ziptrrip-todo-backend .
docker run --rm -p 5000:5000 --env-file .env.example ziptrrip-todo-backend
```

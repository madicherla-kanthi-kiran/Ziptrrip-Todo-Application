const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_DB_PATH = path.join(__dirname, '../data/todos.db');
const DEFAULT_SEED_PATH = path.join(__dirname, '../data/todos.json');

function escapeLike(input) {
  return input.replace(/[\\%_]/g, '\\$&');
}

function mapRow(row) {
  if (!row) return null;
  let parsedTags = [];
  try {
    const raw = JSON.parse(row.tags || '[]');
    if (Array.isArray(raw)) parsedTags = raw;
  } catch {
    parsedTags = [];
  }

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    priority: row.priority,
    dueDate: row.due_date ?? null,
    completed: Boolean(row.completed),
    tags: parsedTags,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeSeedItem(item) {
  if (!item || typeof item !== 'object') return null;
  const title = typeof item.title === 'string' ? item.title.trim().slice(0, 140) : '';
  if (!title) return null;

  const priority = ['low', 'medium', 'high'].includes(item.priority)
    ? item.priority
    : 'medium';
  const now = new Date().toISOString();
  const createdAt = typeof item.createdAt === 'string' && item.createdAt ? item.createdAt : now;
  const updatedAt = typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : createdAt;
  const tags = Array.isArray(item.tags)
    ? item.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim().slice(0, 32))
    : [];

  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : crypto.randomUUID(),
    title,
    description: typeof item.description === 'string' ? item.description.trim().slice(0, 2000) : '',
    priority,
    dueDate: typeof item.dueDate === 'string' && item.dueDate.trim() ? item.dueDate.trim() : null,
    completed: item.completed ? 1 : 0,
    tags: JSON.stringify(tags),
    createdAt,
    updatedAt,
  };
}

function createTodoStore(options = {}) {
  const dbPath = options.dbPath || process.env.DB_PATH || DEFAULT_DB_PATH;
  const seedJsonPath = options.seedJsonPath !== undefined ? options.seedJsonPath : DEFAULT_SEED_PATH;

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
      due_date TEXT,
      completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
      tags TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos (completed);
    CREATE INDEX IF NOT EXISTS idx_todos_priority ON todos (priority);
    CREATE INDEX IF NOT EXISTS idx_todos_created_at ON todos (created_at);
  `);

  function importInitialJsonIfEmpty() {
    if (!seedJsonPath || !fs.existsSync(seedJsonPath)) return;
    const { cnt } = db.prepare('SELECT COUNT(*) AS cnt FROM todos').get();
    if (cnt > 0) return;

    const rawText = fs.readFileSync(seedJsonPath, 'utf8').trim();
    if (!rawText) return;

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return;
    }
    if (!Array.isArray(parsed) || parsed.length === 0) return;

    const insertStmt = db.prepare(`
      INSERT OR IGNORE INTO todos (
        id, title, description, priority, due_date, completed, tags, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN');
    try {
      for (const rawItem of parsed) {
        const norm = normalizeSeedItem(rawItem);
        if (!norm) continue;
        insertStmt.run(
          norm.id,
          norm.title,
          norm.description,
          norm.priority,
          norm.dueDate,
          norm.completed,
          norm.tags,
          norm.createdAt,
          norm.updatedAt
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  importInitialJsonIfEmpty();

  const SORT_CLAUSES = {
    newest: 'created_at DESC, rowid DESC',
    oldest: 'created_at ASC, rowid ASC',
    due_asc: 'CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC, due_date ASC, created_at DESC',
    priority_desc: "CASE priority WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC, created_at DESC",
    title_asc: 'LOWER(title) ASC, created_at DESC',
  };

  function list(filters = {}) {
    const clauses = [];
    const params = [];

    if (filters.q) {
      const pattern = `%${escapeLike(filters.q)}%`;
      clauses.push("(title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern);
    }

    if (filters.status === 'active') {
      clauses.push('completed = 0');
    } else if (filters.status === 'completed') {
      clauses.push('completed = 1');
    }

    if (filters.priority && ['low', 'medium', 'high'].includes(filters.priority)) {
      clauses.push('priority = ?');
      params.push(filters.priority);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const orderSql = SORT_CLAUSES[filters.sort] || SORT_CLAUSES.newest;
    const page = Number.isInteger(filters.page) && filters.page >= 1 ? filters.page : 1;
    const limit = Number.isInteger(filters.limit) && filters.limit >= 1 ? Math.min(filters.limit, 100) : 50;
    const offset = (page - 1) * limit;

    const countRow = db.prepare(`SELECT COUNT(*) AS total FROM todos ${whereSql}`).get(...params);
    const total = Number(countRow?.total || 0);

    const rows = db
      .prepare(`SELECT * FROM todos ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`)
      .all(...params, limit, offset);

    return {
      items: rows.map(mapRow),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  function getStats() {
    const row = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END), 0) AS completed,
          COALESCE(SUM(CASE WHEN completed = 0 THEN 1 ELSE 0 END), 0) AS pending,
          COALESCE(SUM(CASE WHEN priority = 'high' THEN 1 ELSE 0 END), 0) AS high_count,
          COALESCE(SUM(CASE WHEN priority = 'medium' THEN 1 ELSE 0 END), 0) AS medium_count,
          COALESCE(SUM(CASE WHEN priority = 'low' THEN 1 ELSE 0 END), 0) AS low_count
        FROM todos
      `)
      .get();

    return {
      total: Number(row.total || 0),
      completed: Number(row.completed || 0),
      pending: Number(row.pending || 0),
      highPriority: Number(row.high_count || 0),
      byPriority: {
        low: Number(row.low_count || 0),
        medium: Number(row.medium_count || 0),
        high: Number(row.high_count || 0),
      },
    };
  }

  function getById(id) {
    const row = db.prepare('SELECT * FROM todos WHERE id = ?').get(id);
    return mapRow(row);
  }

  function create(data) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const tagsJson = JSON.stringify(data.tags || []);

    db.prepare(`
      INSERT INTO todos (
        id, title, description, priority, due_date, completed, tags, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.title,
      data.description ?? '',
      data.priority ?? 'medium',
      data.dueDate ?? null,
      data.completed ? 1 : 0,
      tagsJson,
      now,
      now
    );

    return getById(id);
  }

  function update(id, fields) {
    const existing = getById(id);
    if (!existing) return null;

    const nextTitle = fields.title !== undefined ? fields.title : existing.title;
    const nextDesc = fields.description !== undefined ? fields.description : existing.description;
    const nextPriority = fields.priority !== undefined ? fields.priority : existing.priority;
    const nextDueDate = fields.dueDate !== undefined ? fields.dueDate : existing.dueDate;
    const nextCompleted = fields.completed !== undefined ? (fields.completed ? 1 : 0) : (existing.completed ? 1 : 0);
    const nextTags = fields.tags !== undefined ? JSON.stringify(fields.tags) : JSON.stringify(existing.tags);
    const updatedAt = new Date().toISOString();

    db.prepare(`
      UPDATE todos
      SET title = ?, description = ?, priority = ?, due_date = ?, completed = ?, tags = ?, updated_at = ?
      WHERE id = ?
    `).run(nextTitle, nextDesc, nextPriority, nextDueDate, nextCompleted, nextTags, updatedAt, id);

    return getById(id);
  }

  function toggle(id) {
    const existing = getById(id);
    if (!existing) return null;

    const nextCompleted = existing.completed ? 0 : 1;
    const updatedAt = new Date().toISOString();

    db.prepare('UPDATE todos SET completed = ?, updated_at = ? WHERE id = ?').run(
      nextCompleted,
      updatedAt,
      id
    );

    return getById(id);
  }

  function remove(id) {
    const result = db.prepare('DELETE FROM todos WHERE id = ?').run(id);
    return Number(result.changes || 0) > 0;
  }

  function close() {
    db.close();
  }

  return {
    dbPath,
    list,
    getStats,
    getById,
    create,
    update,
    toggle,
    remove,
    close,
  };
}

module.exports = {
  createTodoStore,
};

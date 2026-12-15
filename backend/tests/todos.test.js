const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { createApp } = require('../server');

async function startTestServer(options = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ziptrrip-todo-test-'));
  const dbPath = path.join(tmpDir, 'todos.db');
  const app = createApp({
    dbPath,
    seedJsonPath: options.seedJsonPath ?? null,
    rateLimit: options.rateLimit,
  });

  const server = await new Promise((resolve, reject) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    srv.on('error', reject);
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function cleanup() {
    await new Promise((resolve) => server.close(resolve));
    app.locals.store.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return { app, baseUrl, tmpDir, cleanup };
}

test('GET /api/health returns healthy status and security headers', async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'healthy');
    assert.equal(body.database, 'sqlite');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('content-security-policy'), "default-src 'self'");
    assert.equal(res.headers.get('x-powered-by'), null);
  } finally {
    await ctx.cleanup();
  }
});

test('SQLite store performs one-time import from todos.json when DB is empty', async () => {
  const seedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ziptrrip-seed-'));
  const seedFile = path.join(seedDir, 'todos.json');
  fs.writeFileSync(
    seedFile,
    JSON.stringify([
      {
        id: 'seed-1',
        title: 'Seeded Task',
        description: 'Imported from JSON',
        priority: 'high',
        completed: false,
      },
    ])
  );

  const ctx = await startTestServer({ seedJsonPath: seedFile });
  try {
    const res = await fetch(`${ctx.baseUrl}/api/todos`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.total, 1);
    assert.equal(data.items[0].id, 'seed-1');
    assert.equal(data.items[0].title, 'Seeded Task');
  } finally {
    await ctx.cleanup();
    fs.rmSync(seedDir, { recursive: true, force: true });
  }
});

test('Full CRUD lifecycle works cleanly with SQLite persistence', async () => {
  const ctx = await startTestServer();
  try {
    // Create
    const createRes = await fetch(`${ctx.baseUrl}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '  Ship SQLite backend  ',
        description: 'Migrate away from JSON writes',
        priority: 'high',
        dueDate: '2026-12-31',
        tags: ['backend', 'security'],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.title, 'Ship SQLite backend');
    assert.equal(created.priority, 'high');
    assert.equal(created.completed, false);
    assert.deepEqual(created.tags, ['backend', 'security']);
    assert.ok(created.id);

    // Get by ID
    const getRes = await fetch(`${ctx.baseUrl}/api/todos/${created.id}`);
    assert.equal(getRes.status, 200);
    const fetched = await getRes.json();
    assert.equal(fetched.id, created.id);

    // Update
    const putRes = await fetch(`${ctx.baseUrl}/api/todos/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Ship hardened SQLite backend',
        priority: 'medium',
      }),
    });
    assert.equal(putRes.status, 200);
    const updated = await putRes.json();
    assert.equal(updated.title, 'Ship hardened SQLite backend');
    assert.equal(updated.priority, 'medium');

    // Toggle
    const toggleRes = await fetch(`${ctx.baseUrl}/api/todos/${created.id}/toggle`, {
      method: 'PATCH',
    });
    assert.equal(toggleRes.status, 200);
    const toggled = await toggleRes.json();
    assert.equal(toggled.completed, true);

    // Delete
    const delRes = await fetch(`${ctx.baseUrl}/api/todos/${created.id}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);

    const afterDelRes = await fetch(`${ctx.baseUrl}/api/todos/${created.id}`);
    assert.equal(afterDelRes.status, 404);
  } finally {
    await ctx.cleanup();
  }
});

test('Mass-assignment attempts (isAdmin / id injection) are rejected with 400', async () => {
  const ctx = await startTestServer();
  try {
    const postInjection = await fetch(`${ctx.baseUrl}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Legit title',
        isAdmin: true,
        id: 'forced-id',
      }),
    });
    assert.equal(postInjection.status, 400);
    const postErr = await postInjection.json();
    assert.equal(postErr.error.code, 'MASS_ASSIGNMENT_REJECTED');

    // Create valid todo first, then try mass-assignment on PUT
    const createRes = await fetch(`${ctx.baseUrl}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Safe todo' }),
    });
    const created = await createRes.json();

    const putInjection = await fetch(`${ctx.baseUrl}/api/todos/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Updated',
        id: 'hijacked-id',
        isAdmin: true,
      }),
    });
    assert.equal(putInjection.status, 400);
    const putErr = await putInjection.json();
    assert.equal(putErr.error.code, 'MASS_ASSIGNMENT_REJECTED');

    // Verify record unchanged
    const checkRes = await fetch(`${ctx.baseUrl}/api/todos/${created.id}`);
    const checkTodo = await checkRes.json();
    assert.equal(checkTodo.title, 'Safe todo');
    assert.equal(checkTodo.isAdmin, undefined);
  } finally {
    await ctx.cleanup();
  }
});

test('Validation errors return 400 and missing IDs return 404', async () => {
  const ctx = await startTestServer();
  try {
    // Empty title
    const emptyTitle = await fetch(`${ctx.baseUrl}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal(emptyTitle.status, 400);

    // Title > 140 chars
    const longTitle = await fetch(`${ctx.baseUrl}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'a'.repeat(141) }),
    });
    assert.equal(longTitle.status, 400);

    // Invalid priority
    const badPriority = await fetch(`${ctx.baseUrl}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Task', priority: 'urgent' }),
    });
    assert.equal(badPriority.status, 400);

    // Invalid calendar date
    const badDate = await fetch(`${ctx.baseUrl}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Task', dueDate: '2026-02-31' }),
    });
    assert.equal(badDate.status, 400);

    // Non-boolean completed
    const badCompleted = await fetch(`${ctx.baseUrl}/api/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Task', completed: 'yes' }),
    });
    assert.equal(badCompleted.status, 400);

    // Missing ID -> 404 across endpoints
    const missingId = 'nonexistent-id-123';
    for (const method of ['GET', 'DELETE']) {
      const res = await fetch(`${ctx.baseUrl}/api/todos/${missingId}`, { method });
      assert.equal(res.status, 404);
    }
    const missingPut = await fetch(`${ctx.baseUrl}/api/todos/${missingId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated' }),
    });
    assert.equal(missingPut.status, 404);

    const missingToggle = await fetch(`${ctx.baseUrl}/api/todos/${missingId}/toggle`, {
      method: 'PATCH',
    });
    assert.equal(missingToggle.status, 404);
  } finally {
    await ctx.cleanup();
  }
});

test('Search, filter, sort, pagination, and /api/todos/stats work accurately', async () => {
  const ctx = await startTestServer();
  try {
    const items = [
      { title: 'Alpha audit', description: 'Check security headers', priority: 'high', completed: false },
      { title: 'Beta docs', description: 'Write API reference', priority: 'low', completed: true },
      { title: 'Gamma deploy', description: 'Security Docker check', priority: 'high', completed: true },
      { title: 'Delta test', description: 'Run node test suite', priority: 'medium', completed: false },
    ];

    for (const item of items) {
      const res = await fetch(`${ctx.baseUrl}/api/todos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });
      assert.equal(res.status, 201);
    }

    // Search + status filter
    const searchRes = await fetch(`${ctx.baseUrl}/api/todos?q=security&status=active`);
    assert.equal(searchRes.status, 200);
    const searchBody = await searchRes.json();
    assert.equal(searchBody.total, 1);
    assert.equal(searchBody.items[0].title, 'Alpha audit');

    // Priority filter + sort + pagination
    const pageRes = await fetch(`${ctx.baseUrl}/api/todos?sort=title_asc&page=1&limit=2`);
    assert.equal(pageRes.status, 200);
    const pageBody = await pageRes.json();
    assert.equal(pageBody.total, 4);
    assert.equal(pageBody.totalPages, 2);
    assert.equal(pageBody.items.length, 2);
    assert.equal(pageBody.items[0].title, 'Alpha audit');
    assert.equal(pageBody.items[1].title, 'Beta docs');

    // Stats endpoint
    const statsRes = await fetch(`${ctx.baseUrl}/api/todos/stats`);
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();
    assert.equal(stats.total, 4);
    assert.equal(stats.completed, 2);
    assert.equal(stats.pending, 2);
    assert.equal(stats.highPriority, 2);
    assert.deepEqual(stats.byPriority, { low: 1, medium: 1, high: 2 });
  } finally {
    await ctx.cleanup();
  }
});

test('Sliding-window rate limiter enforces 429 with Retry-After', async () => {
  const ctx = await startTestServer({
    rateLimit: { maxRequests: 3, windowMs: 30_000 },
  });
  try {
    for (let i = 0; i < 3; i += 1) {
      const okRes = await fetch(`${ctx.baseUrl}/api/todos`);
      assert.equal(okRes.status, 200);
    }

    const limitedRes = await fetch(`${ctx.baseUrl}/api/todos`);
    assert.equal(limitedRes.status, 429);
    assert.ok(Number(limitedRes.headers.get('retry-after')) >= 1);
    const body = await limitedRes.json();
    assert.equal(body.error.code, 'RATE_LIMIT_EXCEEDED');
  } finally {
    await ctx.cleanup();
  }
});

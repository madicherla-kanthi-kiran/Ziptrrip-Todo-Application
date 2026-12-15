/**
 * Modular API client for Ziptrrip Todo backend.
 * Uses REACT_APP_API_URL (defaulting to http://localhost:5000/api).
 */

const RAW_BASE_URL =
  process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');
const TODOS_ENDPOINT = `${API_BASE_URL}/todos`;

export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {number} status
   * @param {unknown} [details]
   */
  constructor(message, status = 0, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

/**
 * Extract a human-readable error message from common backend error payloads.
 * @param {unknown} payload
 * @param {string} fallback
 * @returns {string}
 */
export function extractErrorMessage(payload, fallback = 'Request failed') {
  if (!payload) return fallback;
  if (typeof payload === 'string') return payload.trim() || fallback;

  if (typeof payload === 'object') {
    if (typeof payload.error === 'string' && payload.error.trim()) {
      return payload.error.trim();
    }
    if (typeof payload.message === 'string' && payload.message.trim()) {
      return payload.message.trim();
    }
    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      const messages = payload.errors
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item.msg === 'string') return item.msg;
          if (item && typeof item.message === 'string') return item.message;
          return null;
        })
        .filter(Boolean);
      if (messages.length > 0) return messages.join(', ');
    }
    if (payload.error && typeof payload.error === 'object') {
      if (typeof payload.error.message === 'string' && payload.error.message.trim()) {
        return payload.error.message.trim();
      }
    }
  }

  return fallback;
}

/**
 * Perform a JSON HTTP request with unified error handling.
 * @template T
 * @param {string} url
 * @param {RequestInit} [options]
 * @returns {Promise<T>}
 */
async function requestJson(url, options = {}) {
  const headers = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      'Unable to reach the server. Please verify the API is running.',
      0,
      err
    );
  }

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get('content-type') || '';
  let payload = null;

  try {
    if (contentType.includes('application/json')) {
      payload = await response.json();
    } else {
      const text = await response.text();
      payload = text ? text : null;
    }
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const fallback = `Request failed with status ${response.status}`;
    throw new ApiError(
      extractErrorMessage(payload, fallback),
      response.status,
      payload
    );
  }

  return payload;
}

/**
 * Normalize either a legacy Todo[] response or a paginated { items, total } response.
 * @param {unknown} data
 */
export function normalizeTodosResponse(data) {
  if (Array.isArray(data)) {
    return {
      items: data,
      total: data.length,
      page: 1,
      limit: data.length || 0,
    };
  }

  if (data && typeof data === 'object') {
    const rawItems = Array.isArray(data.items)
      ? data.items
      : Array.isArray(data.todos)
      ? data.todos
      : Array.isArray(data.data)
      ? data.data
      : [];

    const total =
      typeof data.total === 'number' && Number.isFinite(data.total)
        ? data.total
        : rawItems.length;

    return {
      items: rawItems,
      total,
      page: typeof data.page === 'number' ? data.page : 1,
      limit: typeof data.limit === 'number' ? data.limit : rawItems.length,
    };
  }

  return { items: [], total: 0, page: 1, limit: 0 };
}

/**
 * Normalize stats payload from GET /api/todos/stats.
 * @param {unknown} data
 */
export function normalizeStatsResponse(data) {
  if (!data || typeof data !== 'object') return null;

  const total = Number(data.total ?? 0);
  const completed = Number(data.completed ?? 0);
  const pending = Number(
    data.pending ?? data.active ?? Math.max(0, total - completed)
  );
  const highPriority = Number(
    data.highPriority ?? data.high ?? data.byPriority?.high ?? 0
  );

  if (
    [total, completed, pending, highPriority].some((val) => !Number.isFinite(val))
  ) {
    return null;
  }

  return { total, completed, pending, highPriority };
}

/**
 * Compute fallback summary stats from a todo list.
 * @param {Array<object>} todos
 */
export function computeStatsFromTodos(todos = []) {
  return todos.reduce(
    (acc, todo) => {
      acc.total += 1;
      if (todo.completed) {
        acc.completed += 1;
      } else {
        acc.pending += 1;
      }
      if (todo.priority === 'high') {
        acc.highPriority += 1;
      }
      return acc;
    },
    { total: 0, completed: 0, pending: 0, highPriority: 0 }
  );
}

/**
 * Fetch todos (supports optional query params and both array & { items, total } responses).
 * @param {{ status?: string, priority?: string, search?: string, sort?: string, page?: number, limit?: number }} [params]
 * @param {AbortSignal} [signal]
 */
export async function fetchTodos(params = {}, signal) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      query.set(key, String(value));
    }
  });

  const qs = query.toString();
  const url = qs ? `${TODOS_ENDPOINT}?${qs}` : TODOS_ENDPOINT;
  const data = await requestJson(url, { signal });
  return normalizeTodosResponse(data);
}

/**
 * Fetch aggregate todo statistics from /api/todos/stats.
 * @param {AbortSignal} [signal]
 */
export async function fetchTodoStats(signal) {
  const data = await requestJson(`${TODOS_ENDPOINT}/stats`, { signal });
  return normalizeStatsResponse(data);
}

/**
 * Fetch a single todo by ID.
 * @param {string} id
 * @param {AbortSignal} [signal]
 */
export async function fetchTodoById(id, signal) {
  if (!id) {
    throw new ApiError('Todo ID is required.', 400);
  }
  return requestJson(`${TODOS_ENDPOINT}/${encodeURIComponent(id)}`, { signal });
}

/**
 * Create a new todo.
 * @param {{ title: string, description?: string, priority?: 'low'|'medium'|'high', dueDate?: string|null }} payload
 */
export async function createTodo(payload) {
  const body = {
    title: String(payload.title || '').trim(),
    description: payload.description ? String(payload.description).trim() : '',
    priority: payload.priority || 'medium',
    dueDate: payload.dueDate ? String(payload.dueDate) : null,
  };

  return requestJson(TODOS_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/**
 * Update an existing todo.
 * @param {string} id
 * @param {Partial<{ title: string, description: string, priority: string, dueDate: string|null, completed: boolean }>} payload
 */
export async function updateTodo(id, payload) {
  if (!id) {
    throw new ApiError('Todo ID is required.', 400);
  }

  const body = { ...payload };
  if (typeof body.title === 'string') {
    body.title = body.title.trim();
  }
  if (typeof body.description === 'string') {
    body.description = body.description.trim();
  }
  if (body.dueDate === '') {
    body.dueDate = null;
  }

  return requestJson(`${TODOS_ENDPOINT}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

/**
 * Toggle completion status of a todo.
 * @param {string} id
 */
export async function toggleTodoStatus(id) {
  if (!id) {
    throw new ApiError('Todo ID is required.', 400);
  }

  return requestJson(`${TODOS_ENDPOINT}/${encodeURIComponent(id)}/toggle`, {
    method: 'PATCH',
  });
}

/**
 * Delete a todo by ID.
 * @param {string} id
 */
export async function deleteTodoById(id) {
  if (!id) {
    throw new ApiError('Todo ID is required.', 400);
  }

  return requestJson(`${TODOS_ENDPOINT}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

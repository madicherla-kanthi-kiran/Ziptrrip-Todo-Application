/**
 * Shared validation, formatting, and sorting helpers for Todo UI components.
 */

export const TITLE_MAX_LENGTH = 120;
export const DESCRIPTION_MAX_LENGTH = 500;

export const PRIORITY_OPTIONS = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

export const PRIORITY_WEIGHT = {
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Validate todo form inputs before API submission.
 * @param {{ title?: string, description?: string, priority?: string, dueDate?: string }} values
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateTodoInput(values) {
  const errors = {};
  const trimmedTitle = String(values.title || '').trim();
  const description = String(values.description || '');

  if (!trimmedTitle) {
    errors.title = 'Please enter a task title.';
  } else if (trimmedTitle.length > TITLE_MAX_LENGTH) {
    errors.title = `Title must be ${TITLE_MAX_LENGTH} characters or fewer.`;
  }

  if (description.length > DESCRIPTION_MAX_LENGTH) {
    errors.description = `Description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`;
  }

  if (values.priority && !['low', 'medium', 'high'].includes(values.priority)) {
    errors.priority = 'Select a valid priority level.';
  }

  if (values.dueDate) {
    const parsed = new Date(values.dueDate);
    if (Number.isNaN(parsed.getTime())) {
      errors.dueDate = 'Enter a valid due date.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Normalize priority value to one of 'high' | 'medium' | 'low'.
 * @param {string} [priority]
 * @returns {'high'|'medium'|'low'}
 */
export function normalizePriority(priority) {
  const value = String(priority || '').toLowerCase();
  if (value === 'high' || value === 'medium' || value === 'low') {
    return value;
  }
  return 'medium';
}

/**
 * Parse a date string (YYYY-MM-DD or ISO) into local YYYY-MM-DD date value for <input type="date">.
 * @param {string|null|undefined} value
 * @returns {string}
 */
export function toDateInputValue(value) {
  if (!value) return '';
  const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

/**
 * Format a due date string and determine urgency status.
 * @param {string|null|undefined} dueDate
 * @param {boolean} [completed=false]
 * @returns {{ label: string, status: 'none'|'overdue'|'today'|'upcoming' }}
 */
export function formatDueDate(dueDate, completed = false) {
  if (!dueDate) {
    return { label: '', status: 'none' };
  }

  const datePart = toDateInputValue(dueDate);
  if (!datePart) {
    return { label: String(dueDate), status: 'upcoming' };
  }

  const [year, month, day] = datePart.split('-').map(Number);
  const dueLocal = new Date(year, month - 1, day);
  const now = new Date();
  const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const diffDays = Math.round(
    (dueLocal.getTime() - todayLocal.getTime()) / (1000 * 60 * 60 * 24)
  );

  const formatted = dueLocal.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: dueLocal.getFullYear() !== todayLocal.getFullYear() ? 'numeric' : undefined,
  });

  if (completed) {
    return { label: `Due ${formatted}`, status: 'upcoming' };
  }
  if (diffDays < 0) {
    return { label: `Overdue · ${formatted}`, status: 'overdue' };
  }
  if (diffDays === 0) {
    return { label: 'Due today', status: 'today' };
  }
  if (diffDays === 1) {
    return { label: 'Due tomorrow', status: 'upcoming' };
  }
  return { label: `Due ${formatted}`, status: 'upcoming' };
}

/**
 * Format timestamp into readable local date/time.
 * @param {string|undefined|null} value
 * @returns {string}
 */
export function formatTimestamp(value) {
  if (!value) return 'Unknown';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/**
 * Filter and sort todos consistently client-side so UI stays responsive regardless of backend pagination/query support.
 * @param {Array<object>} todos
 * @param {{ status?: string, priority?: string, search?: string, sort?: string }} options
 */
export function filterAndSortTodos(todos, options = {}) {
  const {
    status = 'all',
    priority = 'all',
    search = '',
    sort = 'newest',
  } = options;

  const query = search.trim().toLowerCase();

  const filtered = todos.filter((todo) => {
    if (status === 'active' && todo.completed) return false;
    if (status === 'completed' && !todo.completed) return false;

    const todoPriority = normalizePriority(todo.priority);
    if (priority !== 'all' && todoPriority !== priority) return false;

    if (query) {
      const titleMatch = String(todo.title || '').toLowerCase().includes(query);
      const descMatch = String(todo.description || '').toLowerCase().includes(query);
      if (!titleMatch && !descMatch) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sort) {
      case 'oldest': {
        return (
          new Date(a.createdAt || 0).getTime() -
          new Date(b.createdAt || 0).getTime()
        );
      }
      case 'due_asc': {
        const aTime = a.dueDate
          ? new Date(toDateInputValue(a.dueDate) || a.dueDate).getTime()
          : Number.POSITIVE_INFINITY;
        const bTime = b.dueDate
          ? new Date(toDateInputValue(b.dueDate) || b.dueDate).getTime()
          : Number.POSITIVE_INFINITY;
        if (aTime !== bTime) return aTime - bTime;
        return (
          (PRIORITY_WEIGHT[normalizePriority(b.priority)] || 0) -
          (PRIORITY_WEIGHT[normalizePriority(a.priority)] || 0)
        );
      }
      case 'priority_desc': {
        const diff =
          (PRIORITY_WEIGHT[normalizePriority(b.priority)] || 0) -
          (PRIORITY_WEIGHT[normalizePriority(a.priority)] || 0);
        if (diff !== 0) return diff;
        return (
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime()
        );
      }
      case 'title_asc': {
        return String(a.title || '').localeCompare(String(b.title || ''), undefined, {
          sensitivity: 'base',
        });
      }
      case 'newest':
      default: {
        return (
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime()
        );
      }
    }
  });
}

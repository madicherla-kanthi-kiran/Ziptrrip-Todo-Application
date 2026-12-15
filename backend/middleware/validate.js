const { HttpError } = require('./security');

const ALLOWED_TODO_FIELDS = new Set([
  'title',
  'description',
  'priority',
  'dueDate',
  'completed',
  'tags',
]);

const VALID_PRIORITIES = new Set(['low', 'medium', 'high']);
const VALID_STATUSES = new Set(['all', 'active', 'completed']);
const VALID_SORTS = new Set(['newest', 'oldest', 'due_asc', 'priority_desc', 'title_asc']);
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const ISO_DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  if (ISO_DATE_ONLY_PATTERN.test(trimmed)) {
    const [year, month, day] = trimmed.split('-').map(Number);
    const dt = new Date(Date.UTC(year, month - 1, day));
    return (
      dt.getUTCFullYear() === year &&
      dt.getUTCMonth() === month - 1 &&
      dt.getUTCDate() === day
    );
  }

  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed);
}

function validateTodoId(id) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    throw new HttpError(400, 'INVALID_ID', 'Invalid todo ID format.');
  }
  return id;
}

function validateTodoPayload(body, { isUpdate = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object.');
  }

  const unknownFields = Object.keys(body).filter((key) => !ALLOWED_TODO_FIELDS.has(key));
  if (unknownFields.length > 0) {
    throw new HttpError(
      400,
      'MASS_ASSIGNMENT_REJECTED',
      `Unexpected field(s) are not allowed: ${unknownFields.join(', ')}`,
      { unknownFields }
    );
  }

  const clean = {};

  if (!isUpdate || body.title !== undefined) {
    if (typeof body.title !== 'string') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Title is required and must be a string.');
    }
    const trimmedTitle = body.title.trim();
    if (trimmedTitle.length < 1 || trimmedTitle.length > 140) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Title must be between 1 and 140 characters.');
    }
    clean.title = trimmedTitle;
  }

  if (body.description !== undefined) {
    if (typeof body.description !== 'string') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Description must be a string.');
    }
    const trimmedDesc = body.description.trim();
    if (trimmedDesc.length > 2000) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Description must not exceed 2000 characters.');
    }
    clean.description = trimmedDesc;
  } else if (!isUpdate) {
    clean.description = '';
  }

  if (body.priority !== undefined) {
    if (typeof body.priority !== 'string' || !VALID_PRIORITIES.has(body.priority)) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Priority must be one of: low, medium, high.');
    }
    clean.priority = body.priority;
  } else if (!isUpdate) {
    clean.priority = 'medium';
  }

  if (body.dueDate !== undefined) {
    if (body.dueDate === null || body.dueDate === '') {
      clean.dueDate = null;
    } else if (isValidIsoDate(body.dueDate)) {
      clean.dueDate = body.dueDate.trim();
    } else {
      throw new HttpError(400, 'VALIDATION_ERROR', 'dueDate must be a valid ISO date string or null.');
    }
  } else if (!isUpdate) {
    clean.dueDate = null;
  }

  if (body.completed !== undefined) {
    if (typeof body.completed !== 'boolean') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'completed must be a boolean.');
    }
    clean.completed = body.completed;
  } else if (!isUpdate) {
    clean.completed = false;
  }

  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) || body.tags.length > 20) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'tags must be an array of up to 20 strings.');
    }
    const cleanedTags = [];
    for (const tag of body.tags) {
      if (typeof tag !== 'string' || !tag.trim() || tag.trim().length > 32) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Each tag must be a non-empty string up to 32 characters.');
      }
      cleanedTags.push(tag.trim());
    }
    clean.tags = cleanedTags;
  } else if (!isUpdate) {
    clean.tags = [];
  }

  if (isUpdate && Object.keys(clean).length === 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'At least one updatable field must be provided.');
  }

  return clean;
}

function validateListQuery(query = {}) {
  const rawQ = query.q !== undefined ? query.q : query.search;
  let q = '';
  if (rawQ !== undefined) {
    if (typeof rawQ !== 'string') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Search query must be a string.');
    }
    q = rawQ.trim().slice(0, 100);
  }

  const status = query.status !== undefined ? String(query.status) : 'all';
  if (!VALID_STATUSES.has(status)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'status must be one of: all, active, completed.');
  }

  const priority = query.priority !== undefined ? String(query.priority) : 'all';
  if (priority !== 'all' && !VALID_PRIORITIES.has(priority)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'priority must be one of: all, low, medium, high.');
  }

  const sort = query.sort !== undefined ? String(query.sort) : 'newest';
  if (!VALID_SORTS.has(sort)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid sort option.');
  }

  let page = 1;
  if (query.page !== undefined) {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'page must be a positive integer.');
    }
    page = parsedPage;
  }

  let limit = 50;
  if (query.limit !== undefined) {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'limit must be an integer between 1 and 100.');
    }
    limit = parsedLimit;
  }

  return { q, status, priority, sort, page, limit };
}

module.exports = {
  ALLOWED_TODO_FIELDS,
  validateTodoId,
  validateTodoPayload,
  validateListQuery,
};

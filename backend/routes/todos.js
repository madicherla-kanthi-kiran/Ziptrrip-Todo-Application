const express = require('express');
const { HttpError } = require('../middleware/security');
const {
  validateListQuery,
  validateTodoId,
  validateTodoPayload,
} = require('../middleware/validate');

function createTodosRouter(store) {
  const router = express.Router();

  // GET /api/todos — search, filter, sort, and paginate todos
  router.get('/', (req, res, next) => {
    try {
      const filters = validateListQuery(req.query);
      const result = store.list(filters);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/todos/stats — aggregate summary statistics (must precede /:id)
  router.get('/stats', (_req, res, next) => {
    try {
      const stats = store.getStats();
      res.json(stats);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/todos/:id — fetch single todo
  router.get('/:id', (req, res, next) => {
    try {
      const id = validateTodoId(req.params.id);
      const todo = store.getById(id);
      if (!todo) {
        throw new HttpError(404, 'TODO_NOT_FOUND', 'Todo not found.');
      }
      res.json(todo);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/todos — create a todo
  router.post('/', (req, res, next) => {
    try {
      const clean = validateTodoPayload(req.body, { isUpdate: false });
      const created = store.create(clean);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  // PUT /api/todos/:id — update allowlisted todo fields
  router.put('/:id', (req, res, next) => {
    try {
      const id = validateTodoId(req.params.id);
      const clean = validateTodoPayload(req.body, { isUpdate: true });
      const updated = store.update(id, clean);
      if (!updated) {
        throw new HttpError(404, 'TODO_NOT_FOUND', 'Todo not found.');
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // PATCH /api/todos/:id/toggle — toggle completion status
  router.patch('/:id/toggle', (req, res, next) => {
    try {
      const id = validateTodoId(req.params.id);
      const updated = store.toggle(id);
      if (!updated) {
        throw new HttpError(404, 'TODO_NOT_FOUND', 'Todo not found.');
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // DELETE /api/todos/:id — delete a todo
  router.delete('/:id', (req, res, next) => {
    try {
      const id = validateTodoId(req.params.id);
      const deleted = store.remove(id);
      if (!deleted) {
        throw new HttpError(404, 'TODO_NOT_FOUND', 'Todo not found.');
      }
      res.json({ message: 'Todo deleted successfully' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = createTodosRouter;

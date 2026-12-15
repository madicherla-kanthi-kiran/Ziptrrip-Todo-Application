import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  deleteTodoById,
  fetchTodoById,
  toggleTodoStatus,
  updateTodo,
} from '../api/todos';
import {
  DESCRIPTION_MAX_LENGTH,
  formatDueDate,
  formatTimestamp,
  normalizePriority,
  PRIORITY_OPTIONS,
  TITLE_MAX_LENGTH,
  toDateInputValue,
  validateTodoInput,
} from '../utils/todoHelpers';

const PRIORITY_LABELS = {
  high: 'High Priority',
  medium: 'Medium Priority',
  low: 'Low Priority',
};

export default function TodoDetail() {
  const [searchParams] = useSearchParams();
  const id = searchParams.get('id');
  const navigate = useNavigate();

  const [todo, setTodo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPriority, setEditPriority] = useState('medium');
  const [editDueDate, setEditDueDate] = useState('');
  const [editCompleted, setEditCompleted] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const syncFormState = useCallback((item) => {
    setEditTitle(item.title || '');
    setEditDesc(item.description || '');
    setEditPriority(normalizePriority(item.priority));
    setEditDueDate(toDateInputValue(item.dueDate));
    setEditCompleted(Boolean(item.completed));
    setFieldErrors({});
  }, []);

  const loadTodo = useCallback(async () => {
    if (!id) {
      setLoading(false);
      setLoadError('No task ID was provided in the URL.');
      return;
    }

    setLoading(true);
    setLoadError('');

    try {
      const data = await fetchTodoById(id);
      setTodo(data);
      syncFormState(data);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load task details.');
    } finally {
      setLoading(false);
    }
  }, [id, syncFormState]);

  useEffect(() => {
    loadTodo();
  }, [loadTodo]);

  async function handleSave(e) {
    e.preventDefault();
    const validation = validateTodoInput({
      title: editTitle,
      description: editDesc,
      priority: editPriority,
      dueDate: editDueDate,
    });

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setActionError('');
    setSaving(true);

    try {
      const updated = await updateTodo(id, {
        title: editTitle.trim(),
        description: editDesc.trim(),
        priority: editPriority,
        dueDate: editDueDate || null,
        completed: editCompleted,
      });
      const nextTodo =
        updated && typeof updated === 'object'
          ? updated
          : {
              ...todo,
              title: editTitle.trim(),
              description: editDesc.trim(),
              priority: editPriority,
              dueDate: editDueDate || null,
              completed: editCompleted,
            };
      setTodo(nextTodo);
      syncFormState(nextTodo);
      setEditing(false);
    } catch (err) {
      setActionError(err?.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle() {
    if (!todo) return;
    setActionError('');
    setSaving(true);
    try {
      const updated = await toggleTodoStatus(todo.id);
      const nextTodo =
        updated && typeof updated === 'object'
          ? updated
          : { ...todo, completed: !todo.completed };
      setTodo(nextTodo);
      syncFormState(nextTodo);
    } catch (err) {
      setActionError(err?.message || 'Failed to update task status.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!todo) return;
    setActionError('');
    setSaving(true);
    try {
      await deleteTodoById(todo.id);
      navigate('/', { replace: true });
    } catch (err) {
      setActionError(err?.message || 'Failed to delete task.');
      setSaving(false);
    }
  }

  function handleCancelEdit() {
    if (todo) {
      syncFormState(todo);
    }
    setActionError('');
    setEditing(false);
  }

  const priority = normalizePriority(todo?.priority);
  const due = formatDueDate(todo?.dueDate, Boolean(todo?.completed));

  return (
    <div>
      <div className="detail-nav">
        <Link to="/" className="btn btn--secondary btn--sm">
          ← Back to Tasks
        </Link>
      </div>

      {/* 1. Loading State */}
      {loading && (
        <div
          className="card"
          role="status"
          aria-busy="true"
          aria-label="Loading task details"
        >
          <div
            className="skeleton"
            style={{ height: 28, width: '55%', marginBottom: 16 }}
          />
          <div
            className="skeleton"
            style={{ height: 72, width: '100%', marginBottom: 16 }}
          />
          <div className="skeleton" style={{ height: 56, width: '100%' }} />
        </div>
      )}

      {/* 2. Error / Empty State */}
      {!loading && (loadError || !todo) && (
        <section className="card">
          <div className="state-panel" role="alert">
            <h1 className="state-title">Task not available</h1>
            <p className="state-description">
              {loadError || 'This task could not be found.'}
            </p>
            <div className="detail-actions" style={{ justifyContent: 'center' }}>
              <Link to="/" className="btn btn--primary">
                Return to Task List
              </Link>
              {id && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={loadTodo}
                >
                  Retry
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 3. Success State */}
      {!loading && todo && (
        <section className="card" aria-labelledby="detail-heading">
          {actionError && (
            <div className="alert alert--error" role="alert">
              <div className="alert-content">
                <strong>Update failed</strong>
                <span>{actionError}</span>
              </div>
            </div>
          )}

          {editing ? (
            <form className="todo-form" onSubmit={handleSave} noValidate>
              <h1 id="detail-heading" className="card-title">
                Edit Task
              </h1>

              <div className="form-field">
                <div className="form-label-row">
                  <label htmlFor="edit-title-input" className="form-label">
                    Title <span aria-hidden="true">*</span>
                  </label>
                  <span
                    className={`char-count${
                      editTitle.trim().length > TITLE_MAX_LENGTH
                        ? ' char-count--warn'
                        : ''
                    }`}
                  >
                    {editTitle.length}/{TITLE_MAX_LENGTH}
                  </span>
                </div>
                <input
                  id="edit-title-input"
                  type="text"
                  className={`input${fieldErrors.title ? ' input--error' : ''}`}
                  value={editTitle}
                  onChange={(e) => {
                    setEditTitle(e.target.value);
                    if (fieldErrors.title) {
                      setFieldErrors((prev) => ({ ...prev, title: undefined }));
                    }
                  }}
                  aria-required="true"
                  aria-invalid={Boolean(fieldErrors.title)}
                  disabled={saving}
                />
                {fieldErrors.title && (
                  <p className="field-error" role="alert">
                    {fieldErrors.title}
                  </p>
                )}
              </div>

              <div className="form-field">
                <div className="form-label-row">
                  <label htmlFor="edit-desc-input" className="form-label">
                    Description
                  </label>
                  <span
                    className={`char-count${
                      editDesc.length > DESCRIPTION_MAX_LENGTH
                        ? ' char-count--warn'
                        : ''
                    }`}
                  >
                    {editDesc.length}/{DESCRIPTION_MAX_LENGTH}
                  </span>
                </div>
                <textarea
                  id="edit-desc-input"
                  className={`textarea${
                    fieldErrors.description ? ' textarea--error' : ''
                  }`}
                  rows={4}
                  value={editDesc}
                  onChange={(e) => {
                    setEditDesc(e.target.value);
                    if (fieldErrors.description) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        description: undefined,
                      }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.description)}
                  disabled={saving}
                />
                {fieldErrors.description && (
                  <p className="field-error" role="alert">
                    {fieldErrors.description}
                  </p>
                )}
              </div>

              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="edit-priority-select" className="form-label">
                    Priority
                  </label>
                  <select
                    id="edit-priority-select"
                    className="select"
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value)}
                    disabled={saving}
                  >
                    {PRIORITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} Priority
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="edit-due-input" className="form-label">
                    Due Date
                  </label>
                  <input
                    id="edit-due-input"
                    type="date"
                    className="input"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                    disabled={saving}
                  />
                </div>
              </div>

              <label className="checkbox-field">
                <input
                  type="checkbox"
                  className="todo-checkbox"
                  style={{ marginTop: 0 }}
                  checked={editCompleted}
                  onChange={(e) => setEditCompleted(e.target.checked)}
                  disabled={saving}
                />
                Mark task as completed
              </label>

              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={handleCancelEdit}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          ) : (
            <div>
              <div className="detail-header">
                <h1
                  id="detail-heading"
                  className={`detail-title${
                    todo.completed ? ' detail-title--completed' : ''
                  }`}
                >
                  {todo.title}
                </h1>

                <div className="detail-badges">
                  <span className={`badge badge--${priority}`}>
                    <span className="badge-dot" aria-hidden="true" />
                    {PRIORITY_LABELS[priority]}
                  </span>
                  <span
                    className={`badge ${
                      todo.completed ? 'badge--completed' : 'badge--pending'
                    }`}
                  >
                    {todo.completed ? 'Completed' : 'Pending'}
                  </span>
                </div>
              </div>

              <p
                className={`detail-description${
                  !todo.description ? ' detail-description--empty' : ''
                }`}
              >
                {todo.description || 'No description provided for this task.'}
              </p>

              <div className="detail-meta-grid">
                <div>
                  <span className="meta-item-label">Due Date</span>
                  <span
                    className={`meta-item-value${
                      due.status === 'overdue'
                        ? ' due-tag--overdue'
                        : due.status === 'today'
                        ? ' due-tag--today'
                        : ''
                    }`}
                  >
                    {due.status === 'none' ? 'No due date' : due.label}
                  </span>
                </div>

                <div>
                  <span className="meta-item-label">Created</span>
                  <span className="meta-item-value">
                    {formatTimestamp(todo.createdAt)}
                  </span>
                </div>

                {todo.updatedAt && (
                  <div>
                    <span className="meta-item-label">Last Updated</span>
                    <span className="meta-item-value">
                      {formatTimestamp(todo.updatedAt)}
                    </span>
                  </div>
                )}
              </div>

              <div className="detail-actions">
                <div className="detail-actions-left">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => setEditing(true)}
                    disabled={saving}
                  >
                    Edit Task
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={handleToggle}
                    disabled={saving}
                  >
                    {todo.completed ? 'Mark as Active' : 'Mark as Completed'}
                  </button>
                </div>

                <div className="detail-actions-right">
                  {confirmingDelete ? (
                    <div
                      className="confirm-group"
                      role="group"
                      aria-label="Confirm delete"
                    >
                      <button
                        type="button"
                        className="btn btn--danger-solid"
                        onClick={handleDelete}
                        disabled={saving}
                      >
                        {saving ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={() => setConfirmingDelete(false)}
                        disabled={saving}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--danger"
                      onClick={() => setConfirmingDelete(true)}
                      disabled={saving}
                    >
                      Delete Task
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

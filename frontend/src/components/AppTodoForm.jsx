import React, { useState } from 'react';
import {
  DESCRIPTION_MAX_LENGTH,
  PRIORITY_OPTIONS,
  TITLE_MAX_LENGTH,
  validateTodoInput,
} from '../utils/todoHelpers';

/**
 * Form component for creating a new todo item with inline validation.
 * @param {{ onCreate: (payload: { title: string, description: string, priority: string, dueDate: string }) => Promise<void> }} props
 */
export default function AppTodoForm({ onCreate }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function clearFieldError(name) {
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
    if (submitError) {
      setSubmitError('');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const validation = validateTodoInput({
      title,
      description,
      priority,
      dueDate,
    });

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setSubmitError('');
    setSubmitting(true);

    try {
      await onCreate({
        title: title.trim(),
        description: description.trim(),
        priority,
        dueDate,
      });
      setTitle('');
      setDescription('');
      setPriority('medium');
      setDueDate('');
    } catch (err) {
      setSubmitError(
        err?.message || 'Could not create task. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card" aria-labelledby="add-todo-heading">
      <div className="card-header">
        <h2 id="add-todo-heading" className="card-title">
          Add New Task
        </h2>
      </div>

      {submitError && (
        <div className="alert alert--error" role="alert">
          <div className="alert-content">
            <strong>Unable to add task</strong>
            <span>{submitError}</span>
          </div>
        </div>
      )}

      <form className="todo-form" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <div className="form-label-row">
            <label htmlFor="todo-title-input" className="form-label">
              Title <span aria-hidden="true">*</span>
            </label>
            <span
              className={`char-count${
                title.trim().length > TITLE_MAX_LENGTH ? ' char-count--warn' : ''
              }`}
            >
              {title.length}/{TITLE_MAX_LENGTH}
            </span>
          </div>
          <input
            id="todo-title-input"
            type="text"
            className={`input${fieldErrors.title ? ' input--error' : ''}`}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              clearFieldError('title');
            }}
            placeholder="e.g., Finalize Q3 sprint roadmap"
            maxLength={TITLE_MAX_LENGTH + 20}
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby={fieldErrors.title ? 'todo-title-error' : undefined}
            disabled={submitting}
          />
          {fieldErrors.title && (
            <p id="todo-title-error" className="field-error" role="alert">
              {fieldErrors.title}
            </p>
          )}
        </div>

        <div className="form-field">
          <div className="form-label-row">
            <label htmlFor="todo-desc-input" className="form-label">
              Description
            </label>
            <span
              className={`char-count${
                description.length > DESCRIPTION_MAX_LENGTH
                  ? ' char-count--warn'
                  : ''
              }`}
            >
              {description.length}/{DESCRIPTION_MAX_LENGTH}
            </span>
          </div>
          <textarea
            id="todo-desc-input"
            className={`textarea${
              fieldErrors.description ? ' textarea--error' : ''
            }`}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              clearFieldError('description');
            }}
            placeholder="Optional context, checklist notes, or links..."
            rows={2}
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby={
              fieldErrors.description ? 'todo-desc-error' : undefined
            }
            disabled={submitting}
          />
          {fieldErrors.description && (
            <p id="todo-desc-error" className="field-error" role="alert">
              {fieldErrors.description}
            </p>
          )}
        </div>

        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="todo-priority-select" className="form-label">
              Priority
            </label>
            <select
              id="todo-priority-select"
              className={`select${fieldErrors.priority ? ' select--error' : ''}`}
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                clearFieldError('priority');
              }}
              aria-invalid={Boolean(fieldErrors.priority)}
              disabled={submitting}
            >
              {PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} Priority
                </option>
              ))}
            </select>
            {fieldErrors.priority && (
              <p className="field-error" role="alert">
                {fieldErrors.priority}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="todo-due-input" className="form-label">
              Due Date
            </label>
            <input
              id="todo-due-input"
              type="date"
              className={`input${fieldErrors.dueDate ? ' input--error' : ''}`}
              value={dueDate}
              onChange={(e) => {
                setDueDate(e.target.value);
                clearFieldError('dueDate');
              }}
              aria-invalid={Boolean(fieldErrors.dueDate)}
              disabled={submitting}
            />
            {fieldErrors.dueDate && (
              <p className="field-error" role="alert">
                {fieldErrors.dueDate}
              </p>
            )}
          </div>
        </div>

        <div className="form-actions">
          <button
            type="submit"
            className="btn btn--primary"
            disabled={submitting}
          >
            {submitting ? 'Adding task...' : 'Add Task'}
          </button>
        </div>
      </form>
    </section>
  );
}

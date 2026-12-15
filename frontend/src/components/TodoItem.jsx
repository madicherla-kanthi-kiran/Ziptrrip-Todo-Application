import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDueDate, normalizePriority } from '../utils/todoHelpers';

const PRIORITY_LABELS = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

/**
 * Single todo list item with accessible completion toggle, priority badge,
 * due date indicator, detail link, and two-step inline delete confirmation.
 */
export default function TodoItem({ todo, onToggle, onDelete, isBusy = false }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const priority = normalizePriority(todo.priority);
  const due = formatDueDate(todo.dueDate, Boolean(todo.completed));
  const detailUrl = `/todo?id=${encodeURIComponent(todo.id)}`;

  function handleKeyDownConfirm(e) {
    if (e.key === 'Escape') {
      setConfirmingDelete(false);
    }
  }

  return (
    <li
      className={`todo-item${todo.completed ? ' todo-item--completed' : ''}`}
    >
      <div className="todo-item-main">
        <input
          type="checkbox"
          className="todo-checkbox"
          checked={Boolean(todo.completed)}
          onChange={() => onToggle(todo.id)}
          disabled={isBusy}
          aria-label={`Mark "${todo.title}" as ${
            todo.completed ? 'active' : 'completed'
          }`}
        />

        <div className="todo-content">
          <Link
            to={detailUrl}
            className={`todo-title-link${
              todo.completed ? ' todo-title-link--completed' : ''
            }`}
          >
            {todo.title}
          </Link>

          {todo.description && (
            <p className="todo-desc-preview">{todo.description}</p>
          )}

          <div className="todo-meta">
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

            {due.status !== 'none' && (
              <span
                className={`due-tag${
                  due.status === 'overdue'
                    ? ' due-tag--overdue'
                    : due.status === 'today'
                    ? ' due-tag--today'
                    : ''
                }`}
              >
                {due.label}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="todo-actions" onKeyDown={handleKeyDownConfirm}>
        <Link to={detailUrl} className="btn btn--secondary btn--sm">
          Details
        </Link>

        {confirmingDelete ? (
          <div className="confirm-group" role="group" aria-label="Confirm delete">
            <button
              type="button"
              className="btn btn--danger-solid btn--sm"
              onClick={() => {
                setConfirmingDelete(false);
                onDelete(todo.id);
              }}
              disabled={isBusy}
            >
              Confirm
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setConfirmingDelete(false)}
              disabled={isBusy}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn--danger btn--sm"
            onClick={() => setConfirmingDelete(true)}
            disabled={isBusy}
            aria-label={`Delete "${todo.title}"`}
          >
            Delete
          </button>
        )}
      </div>
    </li>
  );
}

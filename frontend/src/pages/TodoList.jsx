import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  computeStatsFromTodos,
  createTodo,
  deleteTodoById,
  fetchTodos,
  fetchTodoStats,
  toggleTodoStatus,
} from '../api/todos';
import AppTodoForm from '../components/AppTodoForm';
import TodoItem from '../components/TodoItem';
import { filterAndSortTodos, PRIORITY_OPTIONS } from '../utils/todoHelpers';

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'due_asc', label: 'Due Date (Soonest)' },
  { value: 'priority_desc', label: 'Priority (High → Low)' },
  { value: 'title_asc', label: 'Title (A → Z)' },
];

const DEFAULT_PAGE_SIZE = 50;

export default function TodoList() {
  const [todos, setTodos] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [stats, setStats] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyIds, setBusyIds] = useState(() => new Set());

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');

  const loadData = useCallback(
    async ({ targetPage = page, silent = false } = {}) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError('');

      const [listResult, statsResult] = await Promise.allSettled([
        fetchTodos({ page: targetPage, limit: DEFAULT_PAGE_SIZE }),
        fetchTodoStats(),
      ]);

      if (listResult.status === 'fulfilled') {
        const { items, total } = listResult.value;
        setTodos(items);
        setTotalCount(total);

        if (statsResult.status === 'fulfilled' && statsResult.value) {
          setStats(statsResult.value);
        } else {
          setStats(computeStatsFromTodos(items));
        }
      } else {
        const err = listResult.reason;
        setLoadError(
          err?.message || 'Unable to load todos. Please try again.'
        );
      }

      setLoading(false);
      setRefreshing(false);
    },
    [page]
  );

  useEffect(() => {
    loadData({ targetPage: page });
  }, [page, loadData]);

  const effectiveStats = useMemo(
    () => stats || computeStatsFromTodos(todos),
    [stats, todos]
  );

  const completionPercent = useMemo(() => {
    if (!effectiveStats.total) return 0;
    return Math.round((effectiveStats.completed / effectiveStats.total) * 100);
  }, [effectiveStats]);

  const visibleTodos = useMemo(
    () =>
      filterAndSortTodos(todos, {
        status: statusFilter,
        priority: priorityFilter,
        search,
        sort: sortBy,
      }),
    [todos, statusFilter, priorityFilter, search, sortBy]
  );

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all';

  function resetFilters() {
    setSearch('');
    setStatusFilter('all');
    setPriorityFilter('all');
    setSortBy('newest');
  }

  function setItemBusy(id, busy) {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function handleCreateTodo(payload) {
    setActionError('');
    await createTodo(payload);
    if (page !== 1) {
      setPage(1);
    } else {
      await loadData({ targetPage: 1, silent: true });
    }
  }

  async function handleToggleTodo(id) {
    setActionError('');
    setItemBusy(id, true);
    try {
      const updated = await toggleTodoStatus(id);
      setTodos((prev) =>
        prev.map((item) =>
          item.id === id
            ? updated && typeof updated === 'object'
              ? updated
              : { ...item, completed: !item.completed }
            : item
        )
      );
      try {
        const freshStats = await fetchTodoStats();
        if (freshStats) setStats(freshStats);
      } catch {
        setStats((prev) => {
          const nextTodos = todos.map((item) =>
            item.id === id ? { ...item, completed: !item.completed } : item
          );
          return prev ? computeStatsFromTodos(nextTodos) : null;
        });
      }
    } catch (err) {
      setActionError(err?.message || 'Failed to update task status.');
    } finally {
      setItemBusy(id, false);
    }
  }

  async function handleDeleteTodo(id) {
    setActionError('');
    setItemBusy(id, true);
    try {
      await deleteTodoById(id);
      await loadData({ targetPage: page, silent: true });
    } catch (err) {
      setActionError(err?.message || 'Failed to delete task.');
    } finally {
      setItemBusy(id, false);
    }
  }

  const totalPages =
    totalCount > DEFAULT_PAGE_SIZE
      ? Math.ceil(totalCount / DEFAULT_PAGE_SIZE)
      : 1;

  return (
    <div>
      <header className="page-intro">
        <h1 className="page-title">Task Workspace</h1>
        <p className="page-subtitle">
          Track priorities, upcoming deadlines, and daily progress.
        </p>
      </header>

      {/* Summary Statistics */}
      <section aria-label="Task statistics" className="stats-grid">
        {loading ? (
          <>
            <div className="skeleton skeleton-stat" aria-hidden="true" />
            <div className="skeleton skeleton-stat" aria-hidden="true" />
            <div className="skeleton skeleton-stat" aria-hidden="true" />
            <div className="skeleton skeleton-stat" aria-hidden="true" />
          </>
        ) : (
          <>
            <div className="stat-card stat-card--total">
              <span className="stat-label">Total</span>
              <span className="stat-value">{effectiveStats.total}</span>
              <span className="stat-hint">All tracked tasks</span>
            </div>

            <div className="stat-card stat-card--completed">
              <span className="stat-label">Completed</span>
              <span className="stat-value">{effectiveStats.completed}</span>
              <span className="stat-hint">{completionPercent}% done</span>
            </div>

            <div className="stat-card stat-card--pending">
              <span className="stat-label">Pending</span>
              <span className="stat-value">{effectiveStats.pending}</span>
              <span className="stat-hint">Remaining active</span>
            </div>

            <div className="stat-card stat-card--high">
              <span className="stat-label">High Priority</span>
              <span className="stat-value">{effectiveStats.highPriority}</span>
              <span className="stat-hint">Urgent attention</span>
            </div>
          </>
        )}
      </section>

      {/* Add Todo Form */}
      <AppTodoForm onCreate={handleCreateTodo} />

      {/* Action / Refresh Errors */}
      {actionError && (
        <div className="alert alert--error" role="alert">
          <div className="alert-content">
            <strong>Action failed</strong>
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setActionError('')}
          >
            Dismiss
          </button>
        </div>
      )}

      {loadError && todos.length > 0 && (
        <div className="alert alert--error" role="alert">
          <div className="alert-content">
            <strong>Could not refresh tasks</strong>
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => loadData({ targetPage: page, silent: true })}
          >
            Retry
          </button>
        </div>
      )}

      {/* Todo List & Filters */}
      <section className="card" aria-labelledby="todo-list-heading">
        <div className="card-header">
          <h2 id="todo-list-heading" className="card-title">
            Tasks
          </h2>
          {refreshing && (
            <span className="results-meta" role="status">
              Refreshing...
            </span>
          )}
        </div>

        <div className="toolbar">
          <div className="toolbar-top">
            <div className="search-wrapper">
              <label htmlFor="todo-search-input" className="sr-only">
                Search tasks
              </label>
              <input
                id="todo-search-input"
                type="search"
                className="input search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by title or description..."
              />
              {search && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                >
                  Clear
                </button>
              )}
            </div>

            <div>
              <label htmlFor="priority-filter-select" className="sr-only">
                Filter by priority
              </label>
              <select
                id="priority-filter-select"
                className="select"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                aria-label="Filter by priority"
              >
                <option value="all">All Priorities</option>
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} Priority
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sort-select" className="sr-only">
                Sort tasks
              </label>
              <select
                id="sort-select"
                className="select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort tasks"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="toolbar-bottom">
            <div
              className="filter-tabs"
              role="group"
              aria-label="Filter by completion status"
            >
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  className={`filter-tab${
                    statusFilter === tab.value ? ' filter-tab--active' : ''
                  }`}
                  onClick={() => setStatusFilter(tab.value)}
                  aria-pressed={statusFilter === tab.value}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className="results-meta">
              Showing {visibleTodos.length} of {todos.length}
              {totalCount > todos.length ? ` (${totalCount} total)` : ''} tasks
            </span>
          </div>
        </div>

        {/* 1. Loading State */}
        {loading && (
          <div
            className="todo-list"
            role="status"
            aria-busy="true"
            aria-label="Loading tasks"
          >
            <div className="skeleton skeleton-row" />
            <div className="skeleton skeleton-row" />
            <div className="skeleton skeleton-row" />
          </div>
        )}

        {/* 2. Initial Error State */}
        {!loading && loadError && todos.length === 0 && (
          <div className="state-panel" role="alert">
            <h3 className="state-title">Unable to load tasks</h3>
            <p className="state-description">{loadError}</p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => loadData({ targetPage: page })}
            >
              Retry
            </button>
          </div>
        )}

        {/* 3. Empty States */}
        {!loading && !loadError && todos.length === 0 && (
          <div className="state-panel">
            <h3 className="state-title">No tasks yet</h3>
            <p className="state-description">
              Use the form above to add your first task, set a priority, and
              assign a due date.
            </p>
          </div>
        )}

        {!loading && todos.length > 0 && visibleTodos.length === 0 && (
          <div className="state-panel">
            <h3 className="state-title">No matching tasks</h3>
            <p className="state-description">
              {hasActiveFilters
                ? 'Try clearing your search query or adjusting the status and priority filters.'
                : 'No tasks found for this view.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={resetFilters}
              >
                Reset Filters
              </button>
            )}
          </div>
        )}

        {/* 4. Success State */}
        {!loading && visibleTodos.length > 0 && (
          <ul className="todo-list">
            {visibleTodos.map((todo) => (
              <TodoItem
                key={todo.id}
                todo={todo}
                onToggle={handleToggleTodo}
                onDelete={handleDeleteTodo}
                isBusy={busyIds.has(todo.id)}
              />
            ))}
          </ul>
        )}

        {/* Pagination if backend returns paginated subset */}
        {!loading && totalPages > 1 && (
          <nav className="pagination-bar" aria-label="Task pagination">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              Previous
            </button>
            <span className="results-meta">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              Next
            </button>
          </nav>
        )}
      </section>
    </div>
  );
}

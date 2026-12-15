import React, { useEffect, useState } from 'react';
import {
  BrowserRouter as Router,
  Link,
  Route,
  Routes,
} from 'react-router-dom';
import TodoDetail from './pages/TodoDetail';
import TodoList from './pages/TodoList';
import './styles/app.css';

const THEME_KEY = 'ziptrrip_theme';
const THEME_CYCLE = ['system', 'light', 'dark'];

function getInitialTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

function NotFoundPage() {
  return (
    <section className="card">
      <div className="state-panel">
        <h1 className="state-title">Page not found</h1>
        <p className="state-description">
          The page you requested does not exist.
        </p>
        <Link to="/" className="btn btn--primary">
          Go to Tasks
        </Link>
      </div>
    </section>
  );
}

function App() {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', theme);
    }
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  function cycleTheme() {
    setTheme((prev) => {
      const idx = THEME_CYCLE.indexOf(prev);
      return THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    });
  }

  const themeLabel =
    theme === 'system'
      ? 'Theme: Auto'
      : theme === 'dark'
      ? 'Theme: Dark'
      : 'Theme: Light';

  return (
    <Router>
      <div className="app-shell">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>

        <header className="app-header">
          <div className="app-header-inner">
            <Link to="/" className="brand-link">
              <span className="brand-badge" aria-hidden="true">
                Z
              </span>
              <span>Ziptrrip Todo</span>
            </Link>

            <button
              type="button"
              className="theme-toggle"
              onClick={cycleTheme}
              aria-label={`Switch color theme (currently ${theme})`}
            >
              {themeLabel}
            </button>
          </div>
        </header>

        <main id="main-content" className="app-main">
          <Routes>
            <Route path="/" element={<TodoList />} />
            <Route path="/todo" element={<TodoDetail />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;

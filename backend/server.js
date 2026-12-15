const express = require('express');
const { createTodoStore } = require('./db/sqlite');
const { createRateLimiter } = require('./middleware/rateLimit');
const {
  createCorsMiddleware,
  errorHandler,
  notFoundHandler,
  securityHeaders,
} = require('./middleware/security');
const createTodosRouter = require('./routes/todos');

function createApp(options = {}) {
  const app = express();
  app.disable('x-powered-by');

  const store = options.store || createTodoStore({
    dbPath: options.dbPath,
    seedJsonPath: options.seedJsonPath,
  });

  const rateLimiter = createRateLimiter(options.rateLimit);

  app.locals.store = store;
  app.locals.rateLimiter = rateLimiter;

  app.use(securityHeaders);
  app.use(createCorsMiddleware());
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', rateLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'healthy',
      database: 'sqlite',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/todos', createTodosRouter(store));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

if (require.main === module) {
  const port = Number.parseInt(process.env.PORT || '5000', 10) || 5000;
  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`Ziptrrip Todo API running on http://localhost:${port}`);
  });

  const shutdown = () => {
    server.close(() => {
      app.locals.store.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createApp };

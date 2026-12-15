function createRateLimiter(options = {}) {
  const maxRequests = Math.max(
    1,
    Number.isFinite(options.maxRequests)
      ? options.maxRequests
      : Number.parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '120', 10) || 120
  );
  const windowMs = Math.max(
    1000,
    Number.isFinite(options.windowMs)
      ? options.windowMs
      : Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10) || 60000
  );

  const hits = new Map();

  function middleware(req, res, next) {
    if (req.path === '/api/health') {
      return next();
    }

    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;

    let timestamps = hits.get(key);
    if (!timestamps) {
      timestamps = [];
      hits.set(key, timestamps);
    }

    while (timestamps.length > 0 && timestamps[0] <= cutoff) {
      timestamps.shift();
    }

    if (timestamps.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please retry later.',
        },
      });
    }

    timestamps.push(now);
    return next();
  }

  middleware.reset = () => hits.clear();

  return middleware;
}

module.exports = {
  createRateLimiter,
};

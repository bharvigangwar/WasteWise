/**
 * Rate Limiting Middleware
 * In-memory sliding window rate limiter designed for zero external dependencies.
 * Automatically tracks request counts per IP address and prunes stale windows.
 */

/**
 * createRateLimiter generates an Express middleware enforcing request rate limits per IP.
 * 
 * @param {Object} options
 * @param {number} options.windowMs - Time window in milliseconds
 * @param {number} options.max - Maximum requests allowed per IP within the window
 * @param {string} options.message - Error message returned when limit is exceeded
 * @returns {Function} Express middleware function
 */
const createRateLimiter = ({ windowMs = 15 * 60 * 1000, max = 30, message = 'Too many requests. Please try again later.' }) => {
  const hits = new Map();

  // Periodic cleanup of expired records every 5 minutes to prevent memory leak
  const interval = setInterval(() => {
    const now = Date.now();
    for (const [ip, record] of hits.entries()) {
      if (now - record.startTime > windowMs) {
        hits.delete(ip);
      }
    }
  }, 5 * 60 * 1000);

  // Prevent cleanup timer from keeping the process alive when exiting
  if (interval.unref) {
    interval.unref();
  }

  return (req, res, next) => {
    const clientIp = req.ip || req.connection.remoteAddress || 'unknown';
    const now = Date.now();

    let record = hits.get(clientIp);

    if (!record || now - record.startTime > windowMs) {
      // First hit in this window
      record = { count: 1, startTime: now };
      hits.set(clientIp, record);
    } else {
      record.count += 1;
    }

    // Set standard rate limit headers
    const remaining = Math.max(0, max - record.count);
    const resetTime = Math.ceil((record.startTime + windowMs - now) / 1000);

    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', resetTime);

    if (record.count > max) {
      res.setHeader('Retry-After', resetTime);
      return res.status(429).json({
        success: false,
        message,
      });
    }

    next();
  };
};

/**
 * authLimiter restricts authentication attempts (login & register).
 * Max 30 attempts per 15 minutes.
 */
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts from this IP. Please try again after 15 minutes.',
});

/**
 * uploadLimiter restricts image upload submissions.
 * Max 15 submissions per 15 minutes.
 */
const uploadLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Upload rate limit reached. Please wait a few minutes before submitting more waste photos.',
});

module.exports = {
  authLimiter,
  uploadLimiter,
};

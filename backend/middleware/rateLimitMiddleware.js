/**
 * rateLimitMiddleware.js - Lightweight sliding-window login rate limiter
 * Tracks failed login attempts per IP + normalized identifier.
 * Note: In-memory store is per-process; for multi-instance deployments, use a shared store (e.g., Redis).
 */

const createLoginRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  maxAttempts = Number(process.env.LOGIN_RATE_LIMIT_MAX || 15),
} = {}) => {
  const attempts = new Map(); // key -> { count, resetAt }

  const getKey = (req) => {
    const ip = req.ip || req.connection?.remoteAddress || 'unknown';
    const rawId = req.body?.enrollmentNumber || req.body?.email || req.body?.identifier || '';
    const normId = String(rawId).trim().toLowerCase();
    return `${ip}:${normId}`;
  };

  const middleware = (req, res, next) => {
    const key = getKey(req);
    const now = Date.now();
    const record = attempts.get(key);

    if (record && record.resetAt > now && record.count >= maxAttempts) {
      return res.status(429).json({
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many failed login attempts. Please try again later.',
      });
    }

    if (record && record.resetAt <= now) {
      attempts.delete(key);
    }

    // Attach helper to record failure or clear on success
    req.recordLoginFailure = () => {
      const curr = attempts.get(key);
      if (!curr || curr.resetAt <= Date.now()) {
        attempts.set(key, { count: 1, resetAt: Date.now() + windowMs });
      } else {
        curr.count += 1;
      }
    };
    req.clearLoginFailures = () => {
      attempts.delete(key);
    };

    next();
  };

  middleware.clearAll = () => attempts.clear();
  return middleware;
};

const loginRateLimiter = createLoginRateLimiter();

module.exports = { loginRateLimiter, createLoginRateLimiter };

// Simple in-memory per-IP rate limiter for the public auth endpoints.
// Suitable for a single-instance deployment; with multiple instances,
// move these counters to Redis or a shared store.

function createRateLimiter({
  windowMs = 10 * 60 * 1000,
  max = 5,
  message = "Too many requests. Please try again later."
} = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();

    // Opportunistic cleanup so the map cannot grow unbounded.
    if (hits.size > 10000) {
      for (const [key, entry] of hits) {
        if (now >= entry.resetAt) hits.delete(key);
      }
    }

    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const key = `${ip}:${req.path}`;

    let entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    if (entry.count > max) {
      res.setHeader(
        "Retry-After",
        Math.ceil((entry.resetAt - now) / 1000)
      );
      return res.status(429).json({ message });
    }

    return next();
  };
}

module.exports = { createRateLimiter };

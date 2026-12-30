const limits = new Map();
const MAX_ENTRIES = 10000;

function rateLimit(
  key,
  limit,
  windowMs,
  response,
  { consume = true, respond = true } = {},
) {
  if (
    typeof key !== 'string' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    !Number.isFinite(windowMs) ||
    windowMs < 1
  ) {
    throw new TypeError('Konfigurasi rate limit tidak valid.');
  }

  const now = Date.now();
  for (const [entryKey, entry] of limits) {
    if (entry.resetAt <= now) {
      limits.delete(entryKey);
    }
  }

  let entry = limits.get(key);
  if (
    !entry ||
    entry.resetAt <= now ||
    entry.limit !== limit ||
    entry.windowMs !== windowMs
  ) {
    if (limits.size >= MAX_ENTRIES) {
      limits.delete(limits.keys().next().value);
    }
    entry = { count: 0, resetAt: now + windowMs, limit, windowMs };
    limits.set(key, entry);
  }

  if (entry.count >= limit) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    if (respond && response) {
      response.set('Retry-After', String(retryAfter));
      response.status(429).json({
        error: 'Terlalu banyak percobaan. Silakan coba lagi nanti.',
      });
    }
    return false;
  }

  if (consume) {
    entry.count += 1;
  }
  return true;
}

function resetRateLimits() {
  limits.clear();
}

module.exports = { rateLimit, resetRateLimits };

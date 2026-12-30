const config = require('./config');

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: https:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function buildSecurityHeaders({ nodeEnv = config.nodeEnv } = {}) {
  const headers = {
    'Content-Security-Policy': CONTENT_SECURITY_POLICY,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  };

  if (nodeEnv === 'production') {
    headers['Strict-Transport-Security'] =
      'max-age=31536000; includeSubDomains';
  }

  return headers;
}

function securityHeaders(options = {}) {
  const headers = buildSecurityHeaders(options);

  return function applySecurityHeaders(req, res, next) {
    for (const [name, value] of Object.entries(headers)) {
      res.setHeader(name, value);
    }
    next();
  };
}

function normalizeOrigin(rawValue) {
  if (typeof rawValue !== 'string' || rawValue.trim() === '') {
    return null;
  }

  try {
    const parsed = new URL(rawValue);
    if (parsed.origin === 'null') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function getAllowedOrigins({
  nodeEnv = config.nodeEnv,
  appBaseUrl = config.appBaseUrl,
  corsOrigins = config.corsOrigins,
} = {}) {
  const allowedOrigins = new Set();
  const baseOrigin = normalizeOrigin(appBaseUrl);
  if (baseOrigin) {
    allowedOrigins.add(baseOrigin);
  }

  if (nodeEnv !== 'production') {
    for (const candidate of corsOrigins) {
      const origin = normalizeOrigin(candidate);
      if (origin) {
        allowedOrigins.add(origin);
      }
    }
  }

  return allowedOrigins;
}

function originCheck(options = {}) {
  const allowedOrigins = getAllowedOrigins(options);

  return function verifyRequestOrigin(req, res, next) {
    if (SAFE_METHODS.has(req.method)) {
      return next();
    }

    const originHeader = req.get('origin');
    const refererHeader = req.get('referer');
    const rawOrigin = originHeader || refererHeader;

    // Non-browser clients (mis. curl/skrip internal) tidak mengirim Origin/Referer.
    if (!rawOrigin) {
      return next();
    }

    const requestOrigin = normalizeOrigin(rawOrigin);
    if (!requestOrigin || !allowedOrigins.has(requestOrigin)) {
      return res.status(403).json({
        error: 'Permintaan lintas-origin ditolak.',
      });
    }

    return next();
  };
}

module.exports = {
  CONTENT_SECURITY_POLICY,
  buildSecurityHeaders,
  securityHeaders,
  getAllowedOrigins,
  originCheck,
};

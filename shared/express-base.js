const fs = require('fs');
const path = require('path');

/**
 * Applies configurable CORS headers. Supports '*' or comma-separated allowed origins.
 */
function applyCors(app, rawOrigins = process.env.CORS_ORIGIN || '*') {
  const allowedList = String(rawOrigins)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use((req, res, next) => {
    const reqOrigin = req.headers.origin;
    if (!allowedList.length || allowedList.includes('*')) {
      res.header('Access-Control-Allow-Origin', '*');
    } else if (reqOrigin && allowedList.includes(reqOrigin)) {
      res.header('Access-Control-Allow-Origin', reqOrigin);
      res.header('Vary', 'Origin');
    } else {
      res.header('Access-Control-Allow-Origin', allowedList[0]);
      res.header('Vary', 'Origin');
    }
    res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Webhook-Signature, X-Tenant-Id');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
}

/**
 * In-memory sliding-window rate limiter middleware with periodic cleanup.
 */
function createRateLimiter({ windowMs = 60_000, max = 300, message = 'Too many requests. Please try again shortly.' } = {}) {
  const hits = new Map();
  const timer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [k, entry] of hits.entries()) {
      if (entry.resetAt <= cutoff) hits.delete(k);
    }
  }, Math.max(30_000, windowMs));
  if (typeof timer.unref === 'function') timer.unref();

  return (req, res, next) => {
    if (req.path === '/health') return next();
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || req.socket?.remoteAddress || 'local';
    const key = `${ip}:${req.baseUrl || ''}`;
    const now = Date.now();
    let bucket = hits.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      hits.set(key, bucket);
    }
    bucket.count += 1;
    const remaining = Math.max(0, max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));
    if (bucket.count > max) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      return res.status(429).json({ error: message });
    }
    next();
  };
}

/**
 * Creates shared JWT authentication, role enforcement, and parent/student row-scoping helpers.
 */
function createAuthHelpers(jwt, jwtSecret) {
  function extractUser(req) {
    const header = req.headers['authorization'];
    const qTok = req.query && req.query.token ? String(req.query.token) : '';
    const raw = header ? (header.startsWith('Bearer ') ? header.slice(7).trim() : header.trim()) : qTok;
    if (!raw) return null;
    try {
      return jwt.verify(raw, jwtSecret);
    } catch {
      return null;
    }
  }

  function requireRole(allowedRoles = []) {
    return (req, res, next) => {
      const authHeader = req.headers['authorization'];
      const qTok = req.query && req.query.token ? String(req.query.token) : '';
      if (!authHeader && !qTok) return res.status(401).json({ error: 'Authorization token required' });
      const raw = authHeader ? (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim()) : qTok;
      jwt.verify(raw, jwtSecret, (err, decoded) => {
        if (err) return res.status(403).json({ error: 'Invalid or expired token' });
        if (allowedRoles.length && !allowedRoles.includes(decoded.role)) {
          return res.status(403).json({ error: `Access denied. Required role: ${allowedRoles.join(' or ')}` });
        }
        req.user = decoded;
        next();
      });
    };
  }

  function resolveStudentScope(req, res, requestedStudentId, entityLabel = 'record') {
    const decoded = extractUser(req);
    if (!decoded) return { restricted: false, studentId: requestedStudentId || null };
    req.user = decoded;
    if (decoded.role === 'Parent' || decoded.role === 'Student') {
      const allowed = Array.isArray(decoded.linkedStudentIds) && decoded.linkedStudentIds.length
        ? decoded.linkedStudentIds
        : (decoded.linkedStudentId ? [decoded.linkedStudentId] : [decoded.username]);
      if (requestedStudentId && !allowed.includes(requestedStudentId)) {
        res.status(403).json({ error: `Access denied: cannot view another student ${entityLabel}` });
        return null;
      }
      return { restricted: true, allowedIds: requestedStudentId ? [requestedStudentId] : allowed };
    }
    return { restricted: false, studentId: requestedStudentId || null };
  }

  return { extractUser, requireRole, resolveStudentScope };
}

function resolveTenantId(req) {
  const fromJwt = req?.user?.tenantId;
  const fromHeader = req?.headers?.['x-tenant-id'];
  const fromQuery = req?.query?.tenantId;
  const val = fromJwt || fromHeader || fromQuery || 'TS-WARANGAL-01';
  return String(val).trim() || 'TS-WARANGAL-01';
}

module.exports = {
  applyCors,
  createRateLimiter,
  createAuthHelpers,
  resolveTenantId
};

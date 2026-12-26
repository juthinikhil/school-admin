const crypto = require('crypto');
const path = require('path');

let _cachedJwt = null;
function getJwtLib() {
  if (_cachedJwt) return _cachedJwt;
  try {
    _cachedJwt = require(path.resolve(process.cwd(), 'node_modules/jsonwebtoken'));
  } catch {
    try {
      _cachedJwt = require('jsonwebtoken');
    } catch {
      _cachedJwt = null;
    }
  }
  return _cachedJwt;
}

const IDENTITY_URL = (process.env.IDENTITY_URL || process.env.AUTH_URL || 'http://identity-access-service:4000').replace(/\/$/, '');

async function verifyRemoteRevocation(decoded) {
  if (!decoded || (!decoded.jti && !decoded.username)) return false;
  if (process.env.DISABLE_REMOTE_REVOCATION_CHECK === 'true') return false;
  try {
    const qs = new URLSearchParams({
      jti: String(decoded.jti || ''),
      username: String(decoded.username || ''),
      iat: String(decoded.iat || 0)
    });
    const res = await fetch(`${IDENTITY_URL}/internal/token-check?${qs.toString()}`, {
      signal: AbortSignal.timeout(1500)
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.revoked);
  } catch {
    return false;
  }
}

function extractRawToken(req) {
  const header = req.headers['authorization'];
  const isSseStream = req.path && String(req.path).endsWith('/events/stream');
  const qTok = isSseStream && req.query && req.query.token ? String(req.query.token) : '';
  if (!header && !qTok) return null;
  return header ? (header.startsWith('Bearer ') ? header.slice(7).trim() : header.trim()) : qTok;
}

function escapePromLabel(val) {
  return String(val ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

/**
 * Request IDs, structured JSON access logs, security context (revocation + tenant guard), and /metrics.
 */
function applyObservability(app, serviceName) {
  const requestCounts = new Map();
  const durations = [];

  app.use((req, res, next) => {
    req.id = req.headers['x-request-id'] || crypto.randomUUID();
    res.setHeader('X-Request-Id', req.id);
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      const route = req.route ? `${req.baseUrl || ''}${req.route.path}` : (res.statusCode === 404 ? 'unmatched' : req.path);
      const key = `${req.method}|${route}|${res.statusCode}`;
      requestCounts.set(key, (requestCounts.get(key) || 0) + 1);
      durations.push(ms);
      if (durations.length > 1000) durations.shift();
      if (req.path !== '/health' && req.path !== '/metrics' && req.path !== '/internal/token-check') {
        console.log(JSON.stringify({
          ts: new Date().toISOString(),
          level: res.statusCode >= 500 ? 'error' : 'info',
          service: serviceName,
          reqId: req.id,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          ms: Math.round(ms)
        }));
      }
    });
    next();
  });

  // Global token revocation & cross-tenant enforcement across all services
  app.use(async (req, res, next) => {
    if (req.path === '/health' || req.path === '/metrics' || req.path === '/internal/token-check') {
      return next();
    }
    const headerTenant = req.headers['x-tenant-id'] ? String(req.headers['x-tenant-id']).trim() : '';
    const queryTenant = req.query && req.query.tenantId ? String(req.query.tenantId).trim() : '';
    const requestedTenant = headerTenant || queryTenant;

    const raw = extractRawToken(req);
    const secret = process.env.JWT_SECRET;
    const jwtLib = getJwtLib();

    if (raw && secret && jwtLib) {
      try {
        const decoded = jwtLib.verify(raw, secret);
        let revoked = false;
        if (typeof app.locals.checkTokenRevoked === 'function') {
          revoked = Boolean(app.locals.checkTokenRevoked(decoded));
        } else if (serviceName !== 'identity-access-service') {
          revoked = await verifyRemoteRevocation(decoded);
        }
        if (revoked) {
          return res.status(401).json({ error: 'Session has been logged out or revoked. Please sign in again.' });
        }
        const userTenant = String(decoded.tenantId || 'TS-WARANGAL-01').trim() || 'TS-WARANGAL-01';
        const isGlobalAdmin = decoded.role === 'Principal' || decoded.role === 'Admin';
        if (requestedTenant && requestedTenant !== userTenant && !isGlobalAdmin) {
          return res.status(403).json({ error: 'Access denied: cross-tenant request blocked' });
        }
        req.verifiedUser = decoded;
        req.tenantId = (isGlobalAdmin && requestedTenant) ? requestedTenant : userTenant;
        return next();
      } catch {
        // Invalid/expired token is left to route-level requireRole/authenticateToken so public routes keep working
      }
    }

    req.tenantId = requestedTenant || 'TS-WARANGAL-01';
    next();
  });

  app.get('/metrics', (_req, res) => {
    let out = '# TYPE http_requests_total counter\n';
    for (const [key, n] of requestCounts) {
      const [method, route, status] = key.split('|');
      out += `http_requests_total{service="${escapePromLabel(serviceName)}",method="${escapePromLabel(method)}",route="${escapePromLabel(route)}",status="${escapePromLabel(status)}"} ${n}\n`;
    }
    const sorted = [...durations].sort((a, b) => a - b);
    const q = (p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0);
    out += '# TYPE http_request_duration_ms summary\n';
    out += `http_request_duration_ms{service="${serviceName}",quantile="0.5"} ${q(0.5).toFixed(1)}\n`;
    out += `http_request_duration_ms{service="${serviceName}",quantile="0.95"} ${q(0.95).toFixed(1)}\n`;
    out += `http_request_duration_ms_count{service="${serviceName}"} ${sorted.length}\n`;
    res.type('text/plain; version=0.0.4').send(out);
  });
}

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
      res.header('Vary', 'Origin');
    }
    res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Webhook-Signature, X-Tenant-Id, X-Request-Id');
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
    if (req.path === '/health' || req.path === '/internal/token-check') return next();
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
    if (req && req.verifiedUser) return req.verifiedUser;
    const raw = extractRawToken(req);
    if (!raw) return null;
    try {
      return jwt.verify(raw, jwtSecret);
    } catch {
      return null;
    }
  }

  // 'Admin' is a group-level super-role: it satisfies every role gate across all
  // services (it inherits Principal/Teacher/Accountant/Staff capabilities).
  function roleSatisfies(role, allowedRoles) {
    if (role === 'Admin') return true;
    return !Array.isArray(allowedRoles) || !allowedRoles.length || allowedRoles.includes(role);
  }

  function requireRole(allowedRoles = []) {
    return (req, res, next) => {
      if (req.verifiedUser) {
        if (!roleSatisfies(req.verifiedUser.role, allowedRoles)) {
          return res.status(403).json({ error: `Access denied. Required role: ${allowedRoles.join(' or ')}` });
        }
        req.user = req.verifiedUser;
        return next();
      }
      const raw = extractRawToken(req);
      if (!raw) return res.status(401).json({ error: 'Authorization token required' });
      jwt.verify(raw, jwtSecret, (err, decoded) => {
        if (err) return res.status(403).json({ error: 'Invalid or expired token' });
        if (!roleSatisfies(decoded.role, allowedRoles)) {
          return res.status(403).json({ error: `Access denied. Required role: ${allowedRoles.join(' or ')}` });
        }
        req.user = decoded;
        next();
      });
    };
  }

  function resolveStudentScope(req, res, requestedStudentId, entityLabel = 'record') {
    const decoded = extractUser(req);
    if (!decoded) {
      res.status(401).json({ error: 'Authorization token required' });
      return null;
    }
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
  if (req && req.tenantId) return req.tenantId;
  const fromJwt = req?.user?.tenantId;
  const fromHeader = req?.headers?.['x-tenant-id'];
  const fromQuery = req?.query?.tenantId;
  const val = fromJwt || fromHeader || fromQuery || 'TS-WARANGAL-01';
  return String(val).trim() || 'TS-WARANGAL-01';
}

module.exports = {
  applyCors,
  applyObservability,
  createRateLimiter,
  createAuthHelpers,
  resolveTenantId
};

import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import express from 'express';
import jwt from 'jsonwebtoken';
import pino from 'pino';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers
} from '@whiskeysockets/baileys';

const require = createRequire(import.meta.url);
const sharedPath = fs.existsSync('./shared/express-base.js')
  ? './shared/express-base.js'
  : '../shared/express-base.js';
const {
  applyCors,
  applyObservability,
  createRateLimiter,
  createAuthHelpers,
  resolveTenantId
} = require(sharedPath);

const PORT = Number(process.env.PORT || 4009);
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'school-os-enterprise-dev-jwt-secret') {
  throw new Error('JWT_SECRET must be set to a strong secret - refusing to start with missing/dev-default secret');
}

const AUTH_DIR = path.resolve(process.env.AUTH_DIR || '/data/auth');
const WHATSAPP_INTERNAL_SECRET = process.env.WHATSAPP_INTERNAL_SECRET || '';
const TENANT_RE = /^[A-Za-z0-9_-]{1,64}$/;
const QR_TTL_MS = 55_000;
const RATE_LIMIT_PER_MIN = 20;
const RATE_LIMIT_PER_DAY = 250;
const MIN_SEND_DELAY_MS = 1500;
const MAX_SEND_DELAY_MS = 3000;
const MAX_TEXT_LENGTH = 4096;
const VERSION_CACHE_TTL_MS = 6 * 60 * 60_000;

// Keep level at 'warn' and redact sensitive fields so Signal keys/message contents are never logged.
const logger = pino({
  level: 'warn',
  redact: ['creds', 'keys', 'msg', 'message', 'text', 'qr', 'auth']
});

const app = express();
const { requireRole } = createAuthHelpers(jwt, JWT_SECRET);

applyCors(app);
applyObservability(app, 'whatsapp-bridge-service');
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 240) }));
app.use(express.json({ limit: '64kb' }));

/** @type {Map<string, any>} */
const sessions = new Map();
let cachedWaVersion = null;
let cachedWaVersionAt = 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function logEvent(event, extra = {}) {
  console.log(JSON.stringify({
    ts: new Date().toISOString(),
    level: 'info',
    service: 'whatsapp-bridge-service',
    event,
    ...extra
  }));
}

function sanitizeTenantId(raw) {
  const val = String(raw ?? '').trim();
  if (!TENANT_RE.test(val)) return null;
  const resolved = path.resolve(AUTH_DIR, val);
  if (!resolved.startsWith(AUTH_DIR + path.sep)) return null;
  return val;
}

function normalizeJid(raw) {
  const digits = String(raw ?? '').replace(/[^0-9]/g, '');
  if (digits.length < 10 || digits.length > 15) return null;
  let e164 = digits;
  if (digits.length === 10) {
    e164 = `91${digits}`;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    e164 = `91${digits.slice(1)}`;
  }
  return `${e164}@s.whatsapp.net`;
}

function hasValidInternalSecret(req) {
  if (!WHATSAPP_INTERNAL_SECRET) return false;
  const provided = String(req.headers['x-internal-secret'] || '');
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(WHATSAPP_INTERNAL_SECRET, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function requireInternalOrAdmin(req, res, next) {
  if (hasValidInternalSecret(req)) {
    req.isInternalCall = true;
    return next();
  }
  return requireRole(['Admin', 'Principal'])(req, res, next);
}

function getOrCreateSession(tenantId) {
  let session = sessions.get(tenantId);
  if (!session) {
    session = {
      tenantId,
      sock: null,
      state: 'disconnected',
      qr: null,
      qrExpiresAt: null,
      qrTimer: null,
      pairedPhone: null,
      pairedName: null,
      lastError: null,
      lastConnectedAt: null,
      reconnectAttempts: 0,
      reconnectTimer: null,
      starting: false,
      manualStop: false,
      credsChain: Promise.resolve(),
      sendChain: Promise.resolve(),
      minuteTimestamps: [],
      dayKey: '',
      dayCount: 0,
      lastSendAt: 0,
      generation: 0
    };
    sessions.set(tenantId, session);
  }
  return session;
}

function formatStatus(tenantId, session = sessions.get(tenantId)) {
  if (!session) {
    return {
      tenantId,
      state: 'disconnected',
      qr: null,
      qrExpiresAt: null,
      pairedPhone: null,
      pairedName: null,
      lastError: null,
      lastConnectedAt: null
    };
  }
  const qrExpired = session.qrExpiresAt && Date.parse(session.qrExpiresAt) <= Date.now();
  return {
    tenantId: session.tenantId,
    state: session.state,
    qr: qrExpired ? null : session.qr,
    qrExpiresAt: qrExpired ? null : session.qrExpiresAt,
    pairedPhone: session.pairedPhone,
    pairedName: session.pairedName,
    lastError: session.lastError,
    lastConnectedAt: session.lastConnectedAt
  };
}

function clearQr(session) {
  if (session.qrTimer) {
    clearTimeout(session.qrTimer);
    session.qrTimer = null;
  }
  session.qr = null;
  session.qrExpiresAt = null;
}

function clearReconnectTimer(session) {
  if (session.reconnectTimer) {
    clearTimeout(session.reconnectTimer);
    session.reconnectTimer = null;
  }
}

function setQr(session, qr) {
  clearQr(session);
  session.qr = qr;
  session.qrExpiresAt = new Date(Date.now() + QR_TTL_MS).toISOString();
  session.state = 'qr_ready';
  session.lastError = null;
  session.qrTimer = setTimeout(() => {
    if (session.state === 'qr_ready') {
      session.qr = null;
      session.qrExpiresAt = null;
    }
    session.qrTimer = null;
  }, QR_TTL_MS);
  if (typeof session.qrTimer.unref === 'function') session.qrTimer.unref();
}

async function wipeTenantAuth(tenantId) {
  const dir = path.resolve(AUTH_DIR, tenantId);
  if (!dir.startsWith(AUTH_DIR + path.sep)) return;
  await fsp.rm(dir, { recursive: true, force: true });
}

async function getBaileysVersion() {
  if (cachedWaVersion && Date.now() - cachedWaVersionAt < VERSION_CACHE_TTL_MS) {
    return cachedWaVersion;
  }
  try {
    const { version } = await fetchLatestBaileysVersion();
    if (Array.isArray(version) && version.length >= 2) {
      cachedWaVersion = version;
      cachedWaVersionAt = Date.now();
      return version;
    }
  } catch (err) {
    logger.warn({ err: err?.message }, 'fetchLatestBaileysVersion failed; using bundled version');
  }
  return undefined;
}

function enqueueSaveCreds(session, gen, saveCreds) {
  session.credsChain = session.credsChain
    .then(async () => {
      if (session.generation !== gen || session.manualStop) return;
      await saveCreds();
    })
    .catch((err) => {
      logger.warn({ tenantId: session.tenantId, err: err?.message }, 'Failed to persist credentials');
    });
}

function pruneAndCheckRateLimit(session) {
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  if (session.dayKey !== today) {
    session.dayKey = today;
    session.dayCount = 0;
  }
  const cutoff = now - 60_000;
  while (session.minuteTimestamps.length > 0 && session.minuteTimestamps[0] <= cutoff) {
    session.minuteTimestamps.shift();
  }
  if (session.minuteTimestamps.length >= RATE_LIMIT_PER_MIN) {
    return { allowed: false, error: `Per-minute send limit reached (${RATE_LIMIT_PER_MIN}/min).` };
  }
  if (session.dayCount >= RATE_LIMIT_PER_DAY) {
    return { allowed: false, error: `Daily send limit reached (${RATE_LIMIT_PER_DAY}/day).` };
  }
  return { allowed: true };
}

function recordSendQuota(session) {
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  if (session.dayKey !== today) {
    session.dayKey = today;
    session.dayCount = 0;
  }
  session.minuteTimestamps.push(now);
  session.dayCount += 1;
}

function scheduleReconnect(session, gen, statusCode) {
  clearReconnectTimer(session);
  const isRestartRequired = statusCode === DisconnectReason.restartRequired;
  const baseDelay = isRestartRequired
    ? 1000
    : Math.min(60_000, 1500 * Math.pow(2, session.reconnectAttempts));
  const jitter = Math.floor(Math.random() * 500);
  if (!isRestartRequired) {
    session.reconnectAttempts += 1;
  }
  session.reconnectTimer = setTimeout(() => {
    session.reconnectTimer = null;
    if (session.generation !== gen || session.manualStop) return;
    startSession(session.tenantId).catch((err) => {
      logger.warn({ tenantId: session.tenantId, err: err?.message }, 'Reconnect attempt failed');
    });
  }, baseDelay + jitter);
  if (typeof session.reconnectTimer.unref === 'function') session.reconnectTimer.unref();
}

async function startSession(tenantId) {
  const session = getOrCreateSession(tenantId);
  if (
    session.starting ||
    session.state === 'connected' ||
    session.state === 'qr_ready' ||
    (session.state === 'connecting' && session.sock)
  ) {
    return formatStatus(tenantId, session);
  }

  clearReconnectTimer(session);
  session.manualStop = false;
  session.starting = true;
  session.state = 'connecting';
  session.lastError = null;
  const gen = ++session.generation;

  try {
    // Wait for any prior cred flush or wipe to finish before opening auth files.
    await session.credsChain;
    if (session.generation !== gen || session.manualStop) {
      return formatStatus(tenantId, session);
    }

    const tenantAuthDir = path.resolve(AUTH_DIR, tenantId);
    if (!tenantAuthDir.startsWith(AUTH_DIR + path.sep)) {
      throw new Error('Invalid tenant auth directory');
    }
    await fsp.mkdir(tenantAuthDir, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(tenantAuthDir);
    const version = await getBaileysVersion();
    if (session.generation !== gen || session.manualStop) {
      return formatStatus(tenantId, session);
    }

    const sockConfig = {
      auth: state,
      logger,
      browser: Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false,
      syncFullHistory: false
    };
    if (version) sockConfig.version = version;

    const sock = makeWASocket(sockConfig);
    session.sock = sock;

    sock.ev.on('creds.update', () => {
      enqueueSaveCreds(session, gen, saveCreds);
    });

    sock.ev.on('connection.update', (update) => {
      if (session.generation !== gen) return;
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        setQr(session, qr);
      }

      if (connection === 'connecting' && session.state !== 'qr_ready') {
        session.state = 'connecting';
      }

      if (connection === 'open') {
        clearQr(session);
        clearReconnectTimer(session);
        session.state = 'connected';
        session.reconnectAttempts = 0;
        session.lastError = null;
        session.lastConnectedAt = new Date().toISOString();
        const rawId = sock.user?.id || '';
        const digits = rawId.split(':')[0].split('@')[0].replace(/[^0-9]/g, '');
        session.pairedPhone = digits ? `+${digits}` : null;
        session.pairedName = sock.user?.name || sock.user?.verifiedName || null;
        logEvent('session_connected', { tenantId });
      }

      if (connection === 'close') {
        clearQr(session);
        session.sock = null;
        if (session.manualStop) {
          return;
        }
        const statusCode =
          lastDisconnect?.error?.output?.statusCode ??
          lastDisconnect?.error?.data?.statusCode ??
          null;
        const isTerminal =
          statusCode === DisconnectReason.loggedOut ||
          statusCode === 401 ||
          statusCode === 403 ||
          statusCode === DisconnectReason.badSession;

        if (isTerminal) {
          session.generation += 1;
          session.state = 'logged_out';
          session.pairedPhone = null;
          session.pairedName = null;
          session.reconnectAttempts = 0;
          session.lastError =
            statusCode === DisconnectReason.badSession
              ? 'WhatsApp session invalidated. Please scan a new QR code.'
              : 'WhatsApp session logged out. Please scan a new QR code.';
          logEvent('session_logged_out', { tenantId, statusCode });
          session.credsChain = session.credsChain
            .then(() => wipeTenantAuth(tenantId))
            .catch((err) => {
              logger.warn({ tenantId, err: err?.message }, 'Failed to wipe auth state');
            });
        } else {
          session.state = 'connecting';
          session.lastError = `Connection closed (${statusCode ?? 'transient'}). Reconnecting.`;
          logEvent('session_reconnecting', { tenantId, statusCode, attempt: session.reconnectAttempts + 1 });
          scheduleReconnect(session, gen, statusCode);
        }
      }
    });
  } catch (err) {
    if (session.generation === gen && !session.manualStop) {
      session.sock = null;
      session.state = 'disconnected';
      session.lastError = err?.message || 'Failed to start WhatsApp session';
      logger.warn({ tenantId, err: session.lastError }, 'startSession failed');
    }
  } finally {
    if (session.generation === gen) {
      session.starting = false;
    }
  }

  return formatStatus(tenantId, session);
}

app.get('/health', (_req, res) => {
  const connectedTenants = [];
  for (const s of sessions.values()) {
    if (s.state === 'connected') connectedTenants.push(s.tenantId);
  }
  res.json({
    status: 'ok',
    service: 'whatsapp-bridge-service',
    activeSessions: sessions.size,
    connectedTenants
  });
});

app.get('/status', requireRole(['Admin', 'Principal']), (req, res) => {
  const safeTenantId = sanitizeTenantId(resolveTenantId(req));
  if (!safeTenantId) {
    return res.status(400).json({ error: 'Invalid tenantId format' });
  }
  res.json(formatStatus(safeTenantId));
});

app.post('/start', requireRole(['Admin', 'Principal']), async (req, res) => {
  const safeTenantId = sanitizeTenantId(resolveTenantId(req));
  if (!safeTenantId) {
    return res.status(400).json({ error: 'Invalid tenantId format' });
  }
  const status = await startSession(safeTenantId);
  res.json(status);
});

app.post('/logout', requireRole(['Admin', 'Principal']), async (req, res) => {
  const safeTenantId = sanitizeTenantId(resolveTenantId(req));
  if (!safeTenantId) {
    return res.status(400).json({ error: 'Invalid tenantId format' });
  }
  const session = getOrCreateSession(safeTenantId);
  session.manualStop = true;
  session.starting = false;
  session.generation += 1;
  clearReconnectTimer(session);
  clearQr(session);

  const oldSock = session.sock;
  session.sock = null;
  if (oldSock) {
    await oldSock.logout().catch(() => {});
    try {
      oldSock.end?.(undefined);
    } catch {
      // ignore close errors during logout
    }
  }

  await session.credsChain;
  await wipeTenantAuth(safeTenantId).catch((err) => {
    logger.warn({ tenantId: safeTenantId, err: err?.message }, 'Auth cleanup failed during logout');
  });

  session.state = 'logged_out';
  session.pairedPhone = null;
  session.pairedName = null;
  session.lastError = null;
  session.lastConnectedAt = null;
  session.reconnectAttempts = 0;
  logEvent('session_logout_complete', { tenantId: safeTenantId });
  res.json(formatStatus(safeTenantId, session));
});

app.post('/internal/send', requireInternalOrAdmin, async (req, res) => {
  const { tenantId: bodyTenantId, to, text } = req.body || {};
  const rawTenant =
    bodyTenantId !== undefined && bodyTenantId !== '' ? bodyTenantId : resolveTenantId(req);
  const safeTenantId = sanitizeTenantId(rawTenant);
  if (!safeTenantId) {
    return res.status(400).json({ sent: false, error: 'Invalid tenantId format' });
  }

  // Prevent non-Principal authenticated callers from sending on another tenant's session.
  if (!req.isInternalCall && req.user && req.user.role !== 'Principal' && req.user.role !== 'Admin') {
    const userTenant = String(req.user.tenantId || 'TS-WARANGAL-01').trim();
    if (safeTenantId !== userTenant) {
      return res.status(403).json({ sent: false, error: 'Access denied: cross-tenant send blocked' });
    }
  }

  const jid = normalizeJid(to);
  if (!jid) {
    return res.status(400).json({ sent: false, error: 'Invalid destination phone number' });
  }

  const cleanText = typeof text === 'string' ? text.trim() : '';
  if (!cleanText || cleanText.length > MAX_TEXT_LENGTH) {
    return res.status(400).json({
      sent: false,
      error: `text must be a non-empty string up to ${MAX_TEXT_LENGTH} characters`
    });
  }

  const session = sessions.get(safeTenantId);
  if (!session || session.state !== 'connected' || !session.sock) {
    return res.status(503).json({
      sent: false,
      state: session?.state || 'disconnected',
      error: 'WhatsApp session is not connected for this tenant. Scan QR in Admin Console to pair.'
    });
  }

  const preCheck = pruneAndCheckRateLimit(session);
  if (!preCheck.allowed) {
    return res.status(429).json({ sent: false, error: preCheck.error });
  }

  // Serialize sends per tenant with 1.5s-3s jittered spacing and hard rate-limit enforcement.
  let taskResult;
  const runTask = async () => {
    if (session.state !== 'connected' || !session.sock) {
      return {
        httpStatus: 503,
        payload: {
          sent: false,
          state: session.state,
          error: 'WhatsApp session disconnected before message send.'
        }
      };
    }

    const elapsed = Date.now() - session.lastSendAt;
    const targetDelay =
      MIN_SEND_DELAY_MS + Math.floor(Math.random() * (MAX_SEND_DELAY_MS - MIN_SEND_DELAY_MS + 1));
    if (session.lastSendAt > 0 && elapsed < targetDelay) {
      await sleep(targetDelay - elapsed);
    }

    if (session.state !== 'connected' || !session.sock) {
      return {
        httpStatus: 503,
        payload: {
          sent: false,
          state: session.state,
          error: 'WhatsApp session disconnected while queued.'
        }
      };
    }

    const quota = pruneAndCheckRateLimit(session);
    if (!quota.allowed) {
      return { httpStatus: 429, payload: { sent: false, error: quota.error } };
    }

    recordSendQuota(session);
    session.lastSendAt = Date.now();
    try {
      const sentMsg = await session.sock.sendMessage(jid, { text: cleanText });
      return {
        httpStatus: 200,
        payload: {
          sent: true,
          messageId: sentMsg?.key?.id || null,
          jid
        }
      };
    } catch (err) {
      logger.warn({ tenantId: safeTenantId, err: err?.message }, 'sendMessage failed');
      return {
        httpStatus: 502,
        payload: {
          sent: false,
          error: err?.message || 'Failed to send WhatsApp message'
        }
      };
    }
  };

  const pending = session.sendChain.then(runTask, runTask);
  session.sendChain = pending.then(() => undefined, () => undefined);
  taskResult = await pending;
  return res.status(taskResult.httpStatus).json(taskResult.payload);
});

app.use((err, _req, res, _next) => {
  logger.warn({ err: err?.message }, 'Unhandled route error');
  res.status(500).json({ error: 'Internal server error' });
});

async function autoResumeSessions() {
  await fsp.mkdir(AUTH_DIR, { recursive: true });
  const entries = await fsp.readdir(AUTH_DIR, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const safeTenant = sanitizeTenantId(entry.name);
    if (!safeTenant) continue;
    const credsPath = path.join(AUTH_DIR, safeTenant, 'creds.json');
    if (fs.existsSync(credsPath)) {
      logEvent('auto_resume_session', { tenantId: safeTenant });
      startSession(safeTenant).catch((err) => {
        logger.warn({ tenantId: safeTenant, err: err?.message }, 'Auto-resume failed');
      });
    }
  }
}

const server = app.listen(PORT, '0.0.0.0', () => {
  logEvent('service_started', { port: PORT, authDir: AUTH_DIR });
  autoResumeSessions().catch((err) => {
    logger.warn({ err: err?.message }, 'Startup auto-resume scan failed');
  });
});

function shutdown() {
  for (const session of sessions.values()) {
    session.manualStop = true;
    session.generation += 1;
    clearReconnectTimer(session);
    clearQr(session);
    try {
      session.sock?.end?.(undefined);
    } catch {
      // ignore close errors on shutdown
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import express from 'express';
import jwt from 'jsonwebtoken';
import pino from 'pino';
import { Resvg } from '@resvg/resvg-js';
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
const AI_ASSISTANT_URL = (process.env.AI_ASSISTANT_URL || 'http://ai-copilot-gateway:5002').replace(/\/$/, '');
const ENABLE_WHATSAPP_COMMANDS = process.env.ENABLE_WHATSAPP_COMMANDS === 'true';
const BOT_COOLDOWN_MS = 5_000;
const senderCooldowns = new Map();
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
app.use(express.json({ limit: '512kb' }));

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cleanLine(str, maxLen = 120) {
  return String(str ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, maxLen);
}

function wrapTextExact(text, maxChars = 44, maxLines = 3) {
  const words = cleanLine(text, 800).split(' ').filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = '';
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxChars) {
      cur = next;
      continue;
    }
    if (cur) lines.push(cur);
    if (lines.length >= maxLines - 1) {
      const rem = [w, ...words.slice(i + 1)].join(' ');
      lines.push(rem.length > maxChars ? `${rem.slice(0, Math.max(1, maxChars - 1))}…` : rem);
      return lines;
    }
    cur = w.length > maxChars ? `${w.slice(0, Math.max(1, maxChars - 1))}…` : w;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function hexLuminance(hex) {
  const clean = hex.slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function liftHexForDark(hex) {
  const lum = hexLuminance(hex);
  if (lum >= 0.22) return hex;
  const clean = hex.slice(1);
  const blend = lum < 0.05 ? 0.62 : 0.45;
  const ch = (i) => {
    const v = parseInt(clean.slice(i, i + 2), 16);
    return Math.min(255, Math.round(v + (235 - v) * blend)).toString(16).padStart(2, '0');
  };
  return `#${ch(0)}${ch(2)}${ch(4)}`.toUpperCase();
}

function pickInkOnHex(hex) {
  return hexLuminance(hex) > 0.42 ? '#101820' : '#F7FAFC';
}

function renderEnquiryCardPng(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('cardData must be an object');
  }
  const isDark = raw.themeMode === 'dark';
  const rawAccent = HEX_COLOR_RE.test(String(raw.accentHex || '').trim())
    ? String(raw.accentHex).trim().toUpperCase()
    : '#3C5A78';
  const accent = isDark ? liftHexForDark(rawAccent) : rawAccent;
  const accentInk = pickInkOnHex(accent);

  const pal = isDark
    ? { bg: '#0F141A', card: '#1A212B', well: '#121821', border: '#2D3A49', ink: '#EDF2F7', muted: '#9FB0C2' }
    : { bg: '#E9EEF2', card: '#FFFFFF', well: '#F4F7FA', border: '#CFD9E2', ink: '#1C2630', muted: '#5C6B79' };

  const schoolName = cleanLine(raw.schoolName || 'Jananvarta School OS', 60);
  const badge = cleanLine(raw.badge || 'HOMEPAGE LEAD', 24).toUpperCase();
  const titleLines = wrapTextExact(raw.title || 'New Website Enquiry', 34, 2);
  const subtitle = cleanLine(raw.subtitle || '', 84);
  const footerNote = cleanLine(raw.footerNote || 'Sent automatically from Jananvarta School OS.', 88);
  const timestamp = cleanLine(
    raw.timestamp || `${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} IST`,
    44
  );

  const stats = Array.isArray(raw.stats)
    ? raw.stats.slice(0, 3).map((s) => ({
        label: cleanLine(s?.label || '', 20).toUpperCase(),
        value: cleanLine(s?.value ?? '0', 12)
      }))
    : [];

  const fields = Array.isArray(raw.fields)
    ? raw.fields.slice(0, 8).map((f) => ({
        label: cleanLine(f?.label || '', 20).toUpperCase(),
        value: cleanLine(f?.value || '—', 32)
      }))
    : [];

  const noteLines = raw.notes ? wrapTextExact(raw.notes, 72, 3) : [];

  const W = 1080;
  const PAD = 42;
  const CARD_X = PAD;
  const CARD_Y = 38;
  const CARD_W = W - PAD * 2;
  const INNER_X = CARD_X + 38;
  const INNER_W = CARD_W - 76;

  let y = CARD_Y + 40;
  const badgeW = Math.max(132, badge.length * 10 + 34);
  const headerTopY = y;
  y += 40; // badge
  const titleStartY = y + 26;
  y += titleLines.length * 42 + 6;
  const subtitleY = subtitle ? y + 18 : y;
  if (subtitle) y += 34;
  y += 18;

  // Stats strip
  const statsY = y;
  if (stats.length > 0) {
    y += 96 + 22;
  }

  // Detail grid (2 cols)
  const fieldRows = Math.ceil(fields.length / 2);
  const fieldsY = y;
  const FIELD_H = 74;
  const FIELD_GAP = 14;
  if (fieldRows > 0) {
    y += fieldRows * FIELD_H + (fieldRows - 1) * FIELD_GAP + 22;
  }

  // Notes well
  const notesY = y;
  const notesH = noteLines.length > 0 ? 34 + noteLines.length * 28 + 20 : 0;
  if (notesH > 0) {
    y += notesH + 22;
  }

  // Footer
  const footerLineY = y + 6;
  const footerTextY = y + 36;
  const CARD_H = (footerTextY + 26) - CARD_Y;
  const H = CARD_Y + CARD_H + 38;

  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  parts.push(`<rect width="${W}" height="${H}" fill="${pal.bg}"/>`);
  // Main card with top accent bar
  parts.push(`<rect x="${CARD_X}" y="${CARD_Y}" width="${CARD_W}" height="${CARD_H}" rx="22" fill="${pal.card}" stroke="${pal.border}" stroke-width="2"/>`);
  parts.push(`<clipPath id="cardTop"><rect x="${CARD_X}" y="${CARD_Y}" width="${CARD_W}" height="12" rx="6"/></clipPath>`);
  parts.push(`<rect x="${CARD_X}" y="${CARD_Y}" width="${CARD_W}" height="10" fill="${accent}" clip-path="url(#cardTop)"/>`);

  // Header badge + school name + timestamp
  parts.push(`<rect x="${INNER_X}" y="${headerTopY}" width="${badgeW}" height="30" rx="15" fill="${accent}"/>`);
  parts.push(`<text x="${INNER_X + badgeW / 2}" y="${headerTopY + 20}" text-anchor="middle" font-family="DejaVu Sans" font-size="13" font-weight="700" fill="${accentInk}" letter-spacing="1">${escapeXml(badge)}</text>`);
  parts.push(`<text x="${INNER_X + INNER_W}" y="${headerTopY + 20}" text-anchor="end" font-family="DejaVu Sans" font-size="15" font-weight="600" fill="${pal.muted}">${escapeXml(schoolName)}</text>`);

  // Title lines
  titleLines.forEach((line, idx) => {
    parts.push(`<text x="${INNER_X}" y="${titleStartY + idx * 42}" font-family="DejaVu Sans" font-size="34" font-weight="700" fill="${pal.ink}">${escapeXml(line)}</text>`);
  });

  if (subtitle) {
    parts.push(`<text x="${INNER_X}" y="${subtitleY}" font-family="DejaVu Sans" font-size="18" fill="${pal.muted}">${escapeXml(subtitle)}</text>`);
  }

  // Stats strip
  if (stats.length > 0) {
    const gap = 16;
    const sw = (INNER_W - gap * (stats.length - 1)) / stats.length;
    stats.forEach((st, idx) => {
      const sx = INNER_X + idx * (sw + gap);
      parts.push(`<rect x="${sx}" y="${statsY}" width="${sw}" height="96" rx="14" fill="${pal.well}" stroke="${pal.border}" stroke-width="1.5"/>`);
      parts.push(`<text x="${sx + 20}" y="${statsY + 32}" font-family="DejaVu Sans" font-size="13" font-weight="700" fill="${pal.muted}" letter-spacing="0.8">${escapeXml(st.label)}</text>`);
      parts.push(`<text x="${sx + 20}" y="${statsY + 74}" font-family="DejaVu Sans" font-size="36" font-weight="700" fill="${idx === 0 ? accent : pal.ink}">${escapeXml(st.value)}</text>`);
    });
  }

  // Fields grid
  if (fields.length > 0) {
    const fw = (INNER_W - FIELD_GAP) / 2;
    fields.forEach((f, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const fx = INNER_X + col * (fw + FIELD_GAP);
      const fy = fieldsY + row * (FIELD_H + FIELD_GAP);
      parts.push(`<rect x="${fx}" y="${fy}" width="${fw}" height="${FIELD_H}" rx="12" fill="${pal.well}" stroke="${pal.border}" stroke-width="1.2"/>`);
      parts.push(`<text x="${fx + 18}" y="${fy + 25}" font-family="DejaVu Sans" font-size="12" font-weight="700" fill="${pal.muted}" letter-spacing="0.7">${escapeXml(f.label)}</text>`);
      parts.push(`<text x="${fx + 18}" y="${fy + 53}" font-family="DejaVu Sans" font-size="20" font-weight="600" fill="${pal.ink}">${escapeXml(f.value)}</text>`);
    });
  }

  // Notes well
  if (noteLines.length > 0) {
    parts.push(`<rect x="${INNER_X}" y="${notesY}" width="${INNER_W}" height="${notesH}" rx="12" fill="${pal.well}" stroke="${pal.border}" stroke-width="1.2"/>`);
    parts.push(`<rect x="${INNER_X}" y="${notesY}" width="6" height="${notesH}" rx="3" fill="${accent}"/>`);
    parts.push(`<text x="${INNER_X + 22}" y="${notesY + 26}" font-family="DejaVu Sans" font-size="12" font-weight="700" fill="${pal.muted}" letter-spacing="0.8">NOTES</text>`);
    noteLines.forEach((line, idx) => {
      parts.push(`<text x="${INNER_X + 22}" y="${notesY + 54 + idx * 28}" font-family="DejaVu Sans" font-size="18" fill="${pal.ink}">${escapeXml(line)}</text>`);
    });
  }

  // Footer
  parts.push(`<line x1="${INNER_X}" y1="${footerLineY}" x2="${INNER_X + INNER_W}" y2="${footerLineY}" stroke="${pal.border}" stroke-width="1.2"/>`);
  parts.push(`<text x="${INNER_X}" y="${footerTextY}" font-family="DejaVu Sans" font-size="14" fill="${pal.muted}">${escapeXml(footerNote)}</text>`);
  parts.push(`<text x="${INNER_X + INNER_W}" y="${footerTextY}" text-anchor="end" font-family="DejaVu Sans" font-size="13" font-weight="600" fill="${pal.muted}">${escapeXml(timestamp)}</text>`);
  parts.push(`</svg>`);

  const resvg = new Resvg(parts.join(''), {
    fitTo: { mode: 'width', value: W },
    font: { loadSystemFonts: true, defaultFontFamily: 'DejaVu Sans' }
  });
  return resvg.render().asPng();
}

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

function parseWhatsappCommand(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!/^[#!/]/.test(trimmed)) return null;
  let body = trimmed.slice(1).trim();
  if (!body) return null;
  let lang = 'en';
  if (/^te\s+/i.test(body)) {
    lang = 'te';
    body = body.replace(/^te\s+/i, '').trim();
  }
  const [cmdRaw, ...restParts] = body.split(/\s+/);
  const cmd = (cmdRaw || '').toLowerCase();
  const rest = restParts.join(' ').trim();
  const intentMap = {
    help: 'help',
    menu: 'help',
    circular: 'parent_circular',
    notice: 'parent_circular',
    fee: 'fee_reminder',
    fees: 'fee_reminder',
    lesson: 'lesson_plan',
    quiz: 'question_paper',
    paper: 'question_paper',
    revision: 'revision_checklist',
    attendance: 'attendance_help'
  };
  const intent = intentMap[cmd];
  if (!intent) return null;
  return {
    intent,
    lang,
    topic: intent === 'fee_reminder' ? undefined : rest || undefined,
    amount: intent === 'fee_reminder' ? rest || undefined : undefined,
    prompt: trimmed
  };
}

function formatBotHelp(lang) {
  if (lang === 'te') {
    return (
      'జనన్‌వార్త స్కూల్ అసిస్టెంట్ కమాండ్‌లు:\n' +
      '• #te circular <విషయం>\n' +
      '• #te fees <మొత్తం>\n' +
      '• #te lesson <పాఠం>\n' +
      '• #te quiz <అధ్యాయం>\n' +
      '• #te revision <అధ్యాయం>\n' +
      '• #te attendance'
    );
  }
  return (
    'Jananvarta School Assistant commands:\n' +
    '• #circular <topic>\n' +
    '• #fees <amount>\n' +
    '• #lesson <topic>\n' +
    '• #quiz <chapters>\n' +
    '• #revision <chapters>\n' +
    '• #attendance\n' +
    '(Prefix with "#te " for Telugu)'
  );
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

    sock.ev.on('messages.upsert', async (event) => {
      if (!ENABLE_WHATSAPP_COMMANDS || !WHATSAPP_INTERNAL_SECRET) return;
      if (event?.type !== 'notify' || !Array.isArray(event?.messages)) return;
      for (const msg of event.messages) {
        try {
          if (!msg?.key || msg.key.fromMe) continue;
          const remoteJid = String(msg.key.remoteJid || '');
          if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast' || remoteJid.endsWith('@newsletter')) {
            continue;
          }
          const text =
            msg.message?.conversation ||
            msg.message?.extendedTextMessage?.text ||
            '';
          const parsed = parseWhatsappCommand(text);
          if (!parsed) continue;

          const now = Date.now();
          const lastAt = senderCooldowns.get(remoteJid) || 0;
          if (now - lastAt < BOT_COOLDOWN_MS) continue;
          senderCooldowns.set(remoteJid, now);

          let replyText = '';
          if (parsed.intent === 'help') {
            replyText = formatBotHelp(parsed.lang);
          } else {
            const resp = await fetch(`${AI_ASSISTANT_URL}/internal/assistant/query`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-internal-secret': WHATSAPP_INTERNAL_SECRET
              },
              body: JSON.stringify({ ...parsed, tenantId }),
              signal: AbortSignal.timeout(8000)
            });
            if (!resp.ok) continue;
            const data = await resp.json();
            const shortTpl = Array.isArray(data.templates)
              ? data.templates.find((t) => t.id === 'whatsapp')?.text
              : '';
            replyText = String(shortTpl || data.body || '').trim().slice(0, 1500);
          }
          if (!replyText) continue;
          await sock.sendMessage(remoteJid, { text: replyText }, { quoted: msg });
          logEvent('command_replied', { tenantId, intent: parsed.intent, lang: parsed.lang });
        } catch (err) {
          logger.warn({ tenantId, err: err?.message }, 'Failed to process WhatsApp command');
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
    connectedTenants,
    commandsEnabled: ENABLE_WHATSAPP_COMMANDS
  });
});

app.get('/status', requireRole(['Admin', 'Principal']), (req, res) => {
  const safeTenantId = sanitizeTenantId(resolveTenantId(req));
  if (!safeTenantId) {
    return res.status(400).json({ error: 'Invalid tenantId format' });
  }
  res.json({ ...formatStatus(safeTenantId), commandsEnabled: ENABLE_WHATSAPP_COMMANDS });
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

app.post('/internal/render-card', requireInternalOrAdmin, async (req, res) => {
  try {
    const png = renderEnquiryCardPng(req.body?.cardData || req.body);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(png);
  } catch (err) {
    return res.status(400).json({ error: err?.message || 'Failed to render card PNG' });
  }
});

app.post('/internal/send', requireInternalOrAdmin, async (req, res) => {
  const { tenantId: bodyTenantId, to, text, cardData } = req.body || {};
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
      let msgPayload = { text: cleanText };
      let mediaType = 'text';
      if (cardData && typeof cardData === 'object' && !Array.isArray(cardData)) {
        try {
          const pngBuffer = renderEnquiryCardPng(cardData);
          msgPayload = { image: pngBuffer, caption: cleanText, mimetype: 'image/png' };
          mediaType = 'image_card';
        } catch (renderErr) {
          logger.warn({ tenantId: safeTenantId, err: renderErr?.message }, 'Card PNG render failed; falling back to text');
        }
      }
      const sentMsg = await session.sock.sendMessage(jid, msgPayload);
      return {
        httpStatus: 200,
        payload: {
          sent: true,
          mediaType,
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

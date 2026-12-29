const fs = require('fs');
const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const { applyCors, applyObservability, createRateLimiter, createAuthHelpers, resolveTenantId } = require(
  fs.existsSync('./shared/express-base.js') ? './shared/express-base.js' : '../shared/express-base.js'
);

const app = express();
const PORT = process.env.PORT || 4006;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'school-os-enterprise-dev-jwt-secret') {
  throw new Error('JWT_SECRET must be set to a strong secret - refusing to start with missing/dev-default secret');
}
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/admissions_db';
const AUTH_URL = process.env.AUTH_URL || 'http://identity-access-service:4000';
const BILLING_URL = process.env.BILLING_URL || 'http://finance-billing-service:4003';
const NOTIFY_URL = process.env.NOTIFY_URL || 'http://alerts-notification-service:4007';
const PUBLIC_APP_URL = (process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
const WHATSAPP_BRIDGE_URL = (process.env.WHATSAPP_BRIDGE_URL || 'http://whatsapp-bridge-service:4009').replace(/\/$/, '');
const WHATSAPP_INTERNAL_SECRET = process.env.WHATSAPP_INTERNAL_SECRET || '';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_WA_PROVIDERS = ['wa_link', 'meta_cloud', 'webhook', 'baileys_qr'];
const VALID_WA_ALERT_FORMATS = ['text', 'image_card'];
const VALID_WA_CARD_THEMES = ['match', 'light', 'dark'];
const VALID_EMAIL_CARD_THEMES = ['light', 'dark'];
const DEFAULT_EMAIL_SUBJECT_TEMPLATE = 'New Enquiry [{{applicationNo}}] — {{guardianName}} · {{brandName}}';
const DEFAULT_EMAIL_CARD_TITLE = 'New Website Enquiry';
const DEFAULT_EMAIL_FOOTER_NOTE = 'Sent automatically from your Jananvarta School OS Enquiry Console.';
const DEFAULT_WA_OWNER_TEMPLATE = [
  '*{{brandName}} — New Enquiry* [{{applicationNo}}]',
  '*Name:* {{guardianName}}',
  '*Phone:* {{guardianPhone}}',
  '*School / Student:* {{studentName}}',
  '*Source:* {{source}}',
  '*Notes:* {{notes}}',
  '*Reply:* {{replyLink}}'
].join('\n');

const publicEnquiryRateLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  max: 10,
  message: 'Too many enquiries submitted. Please try again later or message us on WhatsApp.'
});

const VALID_STAGES = ['Enquiry', 'Document Check', 'Assessment', 'Offered', 'Enrolled', 'Waitlisted', 'Declined'];
const pool = new Pool({ connectionString: DATABASE_URL });
const { requireRole } = createAuthHelpers(jwt, JWT_SECRET);

applyCors(app);
applyObservability(app, 'admissions-crm-service');
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 400) }));

app.use(express.json());

async function initDb(retries = 10) {
  while (retries > 0) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS admission_enquiries (
          id SERIAL PRIMARY KEY,
          application_no TEXT UNIQUE NOT NULL,
          student_name TEXT NOT NULL,
          target_grade TEXT NOT NULL,
          guardian_name TEXT NOT NULL,
          guardian_phone TEXT NOT NULL,
          guardian_email TEXT DEFAULT '',
          previous_school TEXT DEFAULT '',
          stage TEXT NOT NULL DEFAULT 'Enquiry' CHECK (stage IN ('Enquiry', 'Document Check', 'Assessment', 'Offered', 'Enrolled', 'Waitlisted', 'Declined')),
          concession_pct NUMERIC(5,2) DEFAULT 0,
          assigned_student_id TEXT DEFAULT '',
          notes TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS admission_assessments (
          id SERIAL PRIMARY KEY,
          enquiry_id INTEGER NOT NULL REFERENCES admission_enquiries(id) ON DELETE CASCADE,
          evaluator TEXT NOT NULL,
          test_score NUMERIC(5,2) NOT NULL,
          readiness_rating TEXT DEFAULT 'Recommended',
          remarks TEXT DEFAULT '',
          evaluated_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS admissions_audit_logs (
          id SERIAL PRIMARY KEY,
          actor TEXT NOT NULL,
          action TEXT NOT NULL,
          details TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS enrollment_sagas (
          enquiry_id INTEGER PRIMARY KEY REFERENCES admission_enquiries(id) ON DELETE CASCADE,
          student_id TEXT NOT NULL,
          username TEXT NOT NULL,
          auth_user_id INTEGER,
          invoice_id TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          last_error TEXT DEFAULT '',
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_adm_stage ON admission_enquiries(stage);
        ALTER TABLE admission_enquiries ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
        ALTER TABLE admission_enquiries ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'Walk-in';

        CREATE TABLE IF NOT EXISTS enquiry_whatsapp_config (
          tenant_id TEXT PRIMARY KEY,
          enabled BOOLEAN NOT NULL DEFAULT TRUE,
          display_phone TEXT NOT NULL DEFAULT '+91 70368 88559',
          whatsapp_number TEXT NOT NULL DEFAULT '+917036888559',
          contact_email TEXT NOT NULL DEFAULT 'juthi.rao.97@gmail.com',
          support_hours TEXT NOT NULL DEFAULT 'Mon–Sat · 9:00 AM – 7:00 PM IST',
          provider TEXT NOT NULL DEFAULT 'wa_link',
          phone_number_id TEXT NOT NULL DEFAULT '',
          access_token TEXT NOT NULL DEFAULT '',
          webhook_url TEXT NOT NULL DEFAULT '',
          webhook_verify_token TEXT NOT NULL DEFAULT '',
          welcome_template TEXT NOT NULL DEFAULT 'Namaste {{guardianName}}! Thank you for enquiring about Jananvarta School OS for {{studentName}}. We will reach out shortly.',
          auto_notify_owner BOOLEAN NOT NULL DEFAULT TRUE,
          auto_notify_email BOOLEAN NOT NULL DEFAULT TRUE,
          auto_notify_visitor_email BOOLEAN NOT NULL DEFAULT TRUE,
          email_subject_template TEXT NOT NULL DEFAULT 'New Enquiry [{{applicationNo}}] — {{guardianName}} · {{brandName}}',
          email_card_title TEXT NOT NULL DEFAULT 'New Website Enquiry',
          email_card_theme TEXT NOT NULL DEFAULT 'light',
          email_footer_note TEXT NOT NULL DEFAULT 'Sent automatically from your Jananvarta School OS Enquiry Console.',
          wa_alert_format TEXT NOT NULL DEFAULT 'image_card',
          wa_owner_template TEXT NOT NULL DEFAULT E'*{{brandName}} — New Enquiry* [{{applicationNo}}]\n*Name:* {{guardianName}}\n*Phone:* {{guardianPhone}}\n*School / Student:* {{studentName}}\n*Source:* {{source}}\n*Notes:* {{notes}}\n*Reply:* {{replyLink}}',
          wa_card_theme TEXT NOT NULL DEFAULT 'match',
          updated_by TEXT NOT NULL DEFAULT 'system',
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        ALTER TABLE enquiry_whatsapp_config ADD COLUMN IF NOT EXISTS auto_notify_email BOOLEAN NOT NULL DEFAULT TRUE;
        ALTER TABLE enquiry_whatsapp_config ADD COLUMN IF NOT EXISTS auto_notify_visitor_email BOOLEAN NOT NULL DEFAULT TRUE;
        ALTER TABLE enquiry_whatsapp_config ADD COLUMN IF NOT EXISTS email_subject_template TEXT NOT NULL DEFAULT 'New Enquiry [{{applicationNo}}] — {{guardianName}} · {{brandName}}';
        ALTER TABLE enquiry_whatsapp_config ADD COLUMN IF NOT EXISTS email_card_title TEXT NOT NULL DEFAULT 'New Website Enquiry';
        ALTER TABLE enquiry_whatsapp_config ADD COLUMN IF NOT EXISTS email_card_theme TEXT NOT NULL DEFAULT 'light';
        ALTER TABLE enquiry_whatsapp_config ADD COLUMN IF NOT EXISTS email_footer_note TEXT NOT NULL DEFAULT 'Sent automatically from your Jananvarta School OS Enquiry Console.';
        ALTER TABLE enquiry_whatsapp_config ADD COLUMN IF NOT EXISTS wa_alert_format TEXT NOT NULL DEFAULT 'image_card';
        ALTER TABLE enquiry_whatsapp_config ADD COLUMN IF NOT EXISTS wa_owner_template TEXT NOT NULL DEFAULT E'*{{brandName}} — New Enquiry* [{{applicationNo}}]\n*Name:* {{guardianName}}\n*Phone:* {{guardianPhone}}\n*School / Student:* {{studentName}}\n*Source:* {{source}}\n*Notes:* {{notes}}\n*Reply:* {{replyLink}}';
        ALTER TABLE enquiry_whatsapp_config ADD COLUMN IF NOT EXISTS wa_card_theme TEXT NOT NULL DEFAULT 'match';
        INSERT INTO enquiry_whatsapp_config (tenant_id)
        VALUES ('TS-WARANGAL-01')
        ON CONFLICT (tenant_id) DO NOTHING;
      `);
      console.log('Admissions DB schema ready');
      return;
    } catch (err) {
      retries -= 1;
      console.error(`Admissions DB init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to connect to admissions_db');
}

function getOptionalUser(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return null;
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

async function logAudit(actor, action, details) {
  try {
    await pool.query(
      'INSERT INTO admissions_audit_logs (actor, action, details) VALUES ($1, $2, $3)',
      [actor || 'system', action, details]
    );
  } catch {}
}

function mintInternalToken(role = 'Principal', username = 'admissions-crm-service', tenantId = 'TS-WARANGAL-01') {
  return jwt.sign({ jti: crypto.randomUUID(), id: 0, username, fullName: 'Admissions Orchestrator', role, tenantId }, JWT_SECRET, { expiresIn: '2m' });
}

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'admissions-crm-service', db: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', service: 'admissions-crm-service', error: err.message });
  }
});

async function getEnquiryWaConfig(tenantId) {
  const r = await pool.query('SELECT * FROM enquiry_whatsapp_config WHERE tenant_id = $1', [tenantId]);
  if (r.rows.length > 0) return r.rows[0];
  return {
    tenant_id: tenantId,
    enabled: true,
    display_phone: '+91 70368 88559',
    whatsapp_number: '+917036888559',
    contact_email: 'juthi.rao.97@gmail.com',
    support_hours: 'Mon–Sat · 9:00 AM – 7:00 PM IST',
    provider: 'wa_link',
    phone_number_id: '',
    access_token: '',
    webhook_url: '',
    webhook_verify_token: '',
    welcome_template: 'Namaste {{guardianName}}! Thank you for enquiring about Jananvarta School OS for {{studentName}}. We will reach out shortly.',
    auto_notify_owner: true,
    auto_notify_email: true,
    auto_notify_visitor_email: true,
    email_subject_template: DEFAULT_EMAIL_SUBJECT_TEMPLATE,
    email_card_title: DEFAULT_EMAIL_CARD_TITLE,
    email_card_theme: 'light',
    email_footer_note: DEFAULT_EMAIL_FOOTER_NOTE,
    wa_alert_format: 'image_card',
    wa_owner_template: DEFAULT_WA_OWNER_TEMPLATE,
    wa_card_theme: 'match',
    updated_by: 'system',
    updated_at: null
  };
}

function sanitizeEnquiryWaConfig(row, includeAdmin = false) {
  const digits = String(row.whatsapp_number || '+917036888559').replace(/[^0-9]/g, '');
  const base = {
    enabled: Boolean(row.enabled),
    displayPhone: row.display_phone || '+91 70368 88559',
    whatsappNumber: row.whatsapp_number || '+917036888559',
    whatsappLink: `https://wa.me/${digits}`,
    contactEmail: row.contact_email || 'juthi.rao.97@gmail.com',
    supportHours: row.support_hours || 'Mon–Sat · 9:00 AM – 7:00 PM IST',
    provider: row.provider || 'wa_link',
    welcomeTemplate: row.welcome_template || ''
  };
  if (!includeAdmin) return base;
  return {
    ...base,
    tenantId: row.tenant_id,
    phoneNumberId: row.phone_number_id || '',
    hasAccessToken: Boolean(row.access_token),
    accessTokenHint: row.access_token ? `••••${String(row.access_token).slice(-4)}` : '',
    webhookUrl: row.webhook_url || '',
    hasVerifyToken: Boolean(row.webhook_verify_token),
    autoNotifyOwner: Boolean(row.auto_notify_owner),
    autoNotifyEmail: row.auto_notify_email !== false,
    autoNotifyVisitorEmail: row.auto_notify_visitor_email !== false,
    emailSubjectTemplate: row.email_subject_template || DEFAULT_EMAIL_SUBJECT_TEMPLATE,
    emailCardTitle: row.email_card_title || DEFAULT_EMAIL_CARD_TITLE,
    emailCardTheme: row.email_card_theme === 'dark' ? 'dark' : 'light',
    emailFooterNote: row.email_footer_note || DEFAULT_EMAIL_FOOTER_NOTE,
    waAlertFormat: row.wa_alert_format === 'text' ? 'text' : 'image_card',
    waOwnerTemplate: row.wa_owner_template || DEFAULT_WA_OWNER_TEMPLATE,
    waCardTheme: VALID_WA_CARD_THEMES.includes(row.wa_card_theme) ? row.wa_card_theme : 'match',
    updatedBy: row.updated_by || 'system',
    updatedAt: row.updated_at || null
  };
}

function isBlockedIp(ip) {
  const clean = String(ip || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;
  if (clean.startsWith('::ffff:')) {
    return isBlockedIp(clean.slice(7));
  }
  const family = net.isIP(clean);
  if (family === 4) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (family === 6) {
    if (clean === '::1' || clean === '::') return true;
    if (clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('ff')) return true;
    return false;
  }
  return true;
}

async function validateWebhookUrl(rawUrl, checkDns = false) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, error: 'Webhook URL is not a valid URL' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Webhook URL must use https://' };
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return { ok: false, error: 'Webhook URL cannot target localhost or internal hosts' };
  }
  if (net.isIP(hostname) && isBlockedIp(hostname)) {
    return { ok: false, error: 'Webhook URL cannot target private, loopback, or metadata IPs' };
  }
  if (checkDns && !net.isIP(hostname)) {
    try {
      const addrs = await dns.lookup(hostname, { all: true });
      if (!addrs.length || addrs.some((a) => isBlockedIp(a.address))) {
        return { ok: false, error: 'Webhook hostname resolves to a blocked IP address' };
      }
    } catch {
      return { ok: false, error: 'Webhook hostname could not be resolved' };
    }
  }
  return { ok: true, url: parsed.toString() };
}

function buildEnquiryWhatsappPayload({ cfg, enquiry, tenantInfo, stats }) {
  const siteSettings = tenantInfo?.siteSettings && typeof tenantInfo.siteSettings === 'object' ? tenantInfo.siteSettings : {};
  const brandName = String(
    siteSettings.homepage?.brandName || tenantInfo?.schoolName || 'Jananvarta School OS'
  ).trim() || 'Jananvarta School OS';
  const rawAccent = String(
    siteSettings.theme?.accentHex || siteSettings.homepage?.customAccentHex || tenantInfo?.accentColor || ''
  ).trim();
  const accentHex = HEX_COLOR_RE.test(rawAccent) ? rawAccent : '#1B4332';
  const emailTheme = cfg?.email_card_theme === 'dark' ? 'dark' : 'light';
  const waThemeSetting = VALID_WA_CARD_THEMES.includes(cfg?.wa_card_theme) ? cfg.wa_card_theme : 'match';
  const themeMode = waThemeSetting === 'match' ? emailTheme : waThemeSetting;
  const sourceLabel = String(enquiry.source || 'Homepage').trim();
  const visitorWaDigits = normalizeWaDigits(enquiry.guardianPhone || '');
  const replyLink = visitorWaDigits.length >= 10 ? `https://wa.me/${visitorWaDigits}` : '—';

  const vars = {
    guardianName: String(enquiry.guardianName || '').trim(),
    studentName: String(enquiry.studentName || '').trim(),
    applicationNo: String(enquiry.applicationNo || '').trim(),
    guardianPhone: String(enquiry.guardianPhone || '').trim(),
    guardianEmail: String(enquiry.guardianEmail || '').trim(),
    source: sourceLabel,
    notes: String(enquiry.notes || '—').trim(),
    brandName,
    replyLink
  };

  const tpl = String(cfg?.wa_owner_template || DEFAULT_WA_OWNER_TEMPLATE);
  const text = replaceEnquiryPlaceholders(tpl, vars).trim().slice(0, 1024)
    || `${brandName} — New Enquiry [${vars.applicationNo}]\nName: ${vars.guardianName}\nPhone: ${vars.guardianPhone}\nReply: ${replyLink}`;

  const title = replaceEnquiryPlaceholders(cfg?.email_card_title || DEFAULT_EMAIL_CARD_TITLE, vars)
    .replace(/[\r\n]+/g, ' ').trim().slice(0, 120) || DEFAULT_EMAIL_CARD_TITLE;
  const footerNote = replaceEnquiryPlaceholders(cfg?.email_footer_note || DEFAULT_EMAIL_FOOTER_NOTE, vars)
    .replace(/[\r\n]+/g, ' ').trim().slice(0, 160);

  const cardData = {
    schoolName: brandName,
    accentHex,
    themeMode,
    badge: vars.applicationNo === 'TEST-WA' ? 'Test Check' : sourceLabel,
    title,
    subtitle: `Submitted via ${sourceLabel} · Ref ${vars.applicationNo || '—'}`,
    stats: [
      { label: 'Total Leads', value: String(stats?.total ?? 0) },
      { label: 'Web Leads', value: String(stats?.homepage ?? 0) },
      { label: 'Pending', value: String(stats?.pending ?? 0) }
    ],
    fields: [
      { label: 'Guardian / Contact', value: vars.guardianName || '—' },
      { label: 'School / Student', value: vars.studentName || '—' },
      { label: 'Phone', value: vars.guardianPhone || '—' },
      { label: 'Email', value: vars.guardianEmail || 'Not provided' },
      { label: 'Class / Scope', value: String(enquiry.targetGrade || '—').trim() },
      { label: 'Stage', value: String(enquiry.stage || 'Enquiry').trim() }
    ],
    notes: enquiry.notes ? String(enquiry.notes).trim().slice(0, 500) : '',
    footerNote
  };

  return { text, cardData };
}

async function dispatchOwnerWhatsapp(cfg, enquiry, tenantInfo = null, stats = null) {
  if (!cfg.enabled || !cfg.auto_notify_owner) return { sent: false, reason: 'disabled' };
  const tenantId = cfg.tenant_id || 'TS-WARANGAL-01';
  const resolvedTenant = tenantInfo || await fetchTenantBranding(tenantId);
  const resolvedStats = stats || await fetchEnquiryStats(tenantId);
  const { text, cardData } = buildEnquiryWhatsappPayload({ cfg, enquiry, tenantInfo: resolvedTenant, stats: resolvedStats });
  const wantImageCard = cfg.wa_alert_format !== 'text';
  const toDigits = String(cfg.whatsapp_number || '').replace(/[^0-9]/g, '');
  try {
    if (cfg.provider === 'baileys_qr' && toDigits) {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mintInternalToken('Principal', 'admissions-crm-service', tenantId)}`
      };
      if (WHATSAPP_INTERNAL_SECRET) headers['X-Internal-Secret'] = WHATSAPP_INTERNAL_SECRET;
      const r = await fetch(`${WHATSAPP_BRIDGE_URL}/internal/send`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          tenantId,
          to: toDigits,
          text,
          ...(wantImageCard ? { cardData } : {})
        }),
        signal: AbortSignal.timeout(12000)
      });
      const body = await r.json().catch(() => ({}));
      return {
        sent: Boolean(r.ok && body.sent),
        provider: 'baileys_qr',
        mediaType: body.mediaType || (wantImageCard ? 'image_card' : 'text'),
        status: body.state || r.status,
        messageId: body.messageId || undefined,
        error: (!r.ok || !body.sent) ? (body.error || `HTTP ${r.status}`) : undefined
      };
    }
    if (cfg.provider === 'meta_cloud' && cfg.phone_number_id && cfg.access_token && toDigits) {
      const r = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(cfg.phone_number_id)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toDigits,
          type: 'text',
          text: { body: text }
        }),
        signal: AbortSignal.timeout(8000)
      });
      return { sent: r.ok, provider: 'meta_cloud', status: r.status };
    }
    if (cfg.provider === 'webhook' && cfg.webhook_url) {
      const check = await validateWebhookUrl(cfg.webhook_url, true);
      if (!check.ok) {
        return { sent: false, provider: 'webhook', error: check.error };
      }
      const r = await fetch(check.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'new_enquiry', enquiry, text, cardData }),
        redirect: 'manual',
        signal: AbortSignal.timeout(8000)
      });
      return { sent: r.ok, provider: 'webhook', status: r.status };
    }
    return { sent: false, provider: 'wa_link', reason: 'deep_link_mode' };
  } catch (err) {
    return { sent: false, error: err.message };
  }
}

function replaceEnquiryPlaceholders(template, vars = {}) {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
    if (Object.prototype.hasOwnProperty.call(vars, key) && vars[key] !== undefined && vars[key] !== null) {
      return String(vars[key]);
    }
    return '';
  });
}

function normalizeWaDigits(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

async function fetchTenantBranding(tenantId = 'TS-WARANGAL-01') {
  try {
    const r = await fetch(`${AUTH_URL}/tenants/current`, {
      headers: { 'X-Tenant-Id': tenantId },
      signal: AbortSignal.timeout(3000)
    });
    if (r.ok) {
      const data = await r.json().catch(() => ({}));
      if (data?.tenant) return data.tenant;
    }
  } catch {}
  return {
    id: tenantId,
    schoolName: 'Jananvarta School OS',
    accentColor: '#1b4332',
    siteSettings: {}
  };
}

async function fetchEnquiryStats(tenantId = 'TS-WARANGAL-01') {
  try {
    const r = await pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE COALESCE(source, 'Walk-in') = 'Homepage')::int AS homepage,
         COUNT(*) FILTER (WHERE stage IN ('Enquiry', 'Document Check', 'Assessment', 'Waitlisted'))::int AS pending
       FROM admission_enquiries
       WHERE COALESCE(tenant_id, 'TS-WARANGAL-01') = $1`,
      [tenantId]
    );
    const row = r.rows[0] || {};
    return {
      total: Number(row.total || 0),
      homepage: Number(row.homepage || 0),
      pending: Number(row.pending || 0)
    };
  } catch {
    return { total: 0, homepage: 0, pending: 0 };
  }
}

function buildEnquiryDashboardEmail({ cfg, enquiry, tenantInfo, stats, isVisitor = false }) {
  const siteSettings = tenantInfo?.siteSettings && typeof tenantInfo.siteSettings === 'object' ? tenantInfo.siteSettings : {};
  const brandName = String(
    siteSettings.homepage?.brandName || tenantInfo?.schoolName || 'Jananvarta School OS'
  ).trim() || 'Jananvarta School OS';
  const rawAccent = String(
    siteSettings.theme?.accentHex || siteSettings.homepage?.customAccentHex || tenantInfo?.accentColor || ''
  ).trim();
  const accentHex = HEX_COLOR_RE.test(rawAccent) ? rawAccent : '#1b4332';
  const themeMode = cfg?.email_card_theme === 'dark' ? 'dark' : 'light';
  const supportHours = String(cfg?.support_hours || 'Mon–Sat · 9:00 AM – 7:00 PM IST').trim();
  const displayPhone = String(cfg?.display_phone || '+91 70368 88559').trim();
  const supportEmail = String(cfg?.contact_email || 'juthi.rao.97@gmail.com').trim();
  const sourceLabel = String(enquiry.source || 'Homepage').trim();

  const vars = {
    guardianName: String(enquiry.guardianName || '').trim(),
    studentName: String(enquiry.studentName || '').trim(),
    applicationNo: String(enquiry.applicationNo || '').trim(),
    guardianPhone: String(enquiry.guardianPhone || '').trim(),
    guardianEmail: String(enquiry.guardianEmail || '').trim(),
    source: sourceLabel,
    notes: String(enquiry.notes || '—').trim(),
    brandName,
    supportHours
  };

  const subjectTpl = isVisitor
    ? `Enquiry Received [{{applicationNo}}] — {{brandName}}`
    : (cfg?.email_subject_template || DEFAULT_EMAIL_SUBJECT_TEMPLATE);
  const subject = replaceEnquiryPlaceholders(subjectTpl, vars).replace(/[\r\n]+/g, ' ').trim().slice(0, 200)
    || `Enquiry [${vars.applicationNo}] — ${brandName}`;

  const title = isVisitor
    ? 'Enquiry Received'
    : (replaceEnquiryPlaceholders(cfg?.email_card_title || DEFAULT_EMAIL_CARD_TITLE, vars).replace(/[\r\n]+/g, ' ').trim().slice(0, 120) || DEFAULT_EMAIL_CARD_TITLE);

  const subtitle = isVisitor
    ? `Thank you for reaching out, ${vars.guardianName || 'Guest'}. We have received your enquiry and our team will contact you shortly.`
    : `Submitted via ${sourceLabel} · Reference ${vars.applicationNo || '—'}`;

  const badge = isVisitor
    ? 'Received'
    : (vars.applicationNo === 'TEST-WA' ? 'Test Check' : sourceLabel);

  const footerNote = replaceEnquiryPlaceholders(
    cfg?.email_footer_note || DEFAULT_EMAIL_FOOTER_NOTE,
    vars
  ).replace(/[\r\n]+/g, ' ').trim().slice(0, 240);

  const fields = isVisitor
    ? [
        { label: 'Reference No', value: vars.applicationNo || '—' },
        { label: 'Name', value: vars.guardianName || '—' },
        { label: 'School / Student', value: vars.studentName || '—' },
        { label: 'Support Phone', value: displayPhone },
        { label: 'Support Email', value: supportEmail },
        { label: 'Support Hours', value: supportHours }
      ]
    : [
        { label: 'Reference No', value: vars.applicationNo || '—' },
        { label: 'Guardian / Contact', value: vars.guardianName || '—' },
        { label: 'School / Student', value: vars.studentName || '—' },
        { label: 'Class / Scope', value: String(enquiry.targetGrade || '—').trim() },
        { label: 'Phone', value: vars.guardianPhone || '—' },
        { label: 'Email', value: vars.guardianEmail || 'Not provided' },
        { label: 'Source', value: sourceLabel },
        { label: 'Stage', value: String(enquiry.stage || 'Enquiry').trim() }
      ];

  const ctaButtons = [];
  if (isVisitor) {
    const schoolWaDigits = normalizeWaDigits(cfg?.whatsapp_number || '+917036888559');
    const schoolTel = displayPhone.replace(/[^0-9+]/g, '');
    if (schoolWaDigits.length >= 10) {
      ctaButtons.push({ label: 'Message on WhatsApp ↗', href: `https://wa.me/${schoolWaDigits}`, variant: 'primary' });
    }
    if (schoolTel) {
      ctaButtons.push({ label: 'Call Support', href: `tel:${schoolTel}`, variant: 'secondary' });
    }
  } else {
    const visitorWaDigits = normalizeWaDigits(enquiry.guardianPhone || '');
    const visitorTel = String(enquiry.guardianPhone || '').replace(/[^0-9+]/g, '');
    if (visitorWaDigits.length >= 10) {
      ctaButtons.push({ label: 'Reply on WhatsApp ↗', href: `https://wa.me/${visitorWaDigits}`, variant: 'primary' });
    }
    if (visitorTel) {
      ctaButtons.push({ label: 'Call Visitor', href: `tel:${visitorTel}`, variant: 'secondary' });
    }
    if (/^https?:\/\//i.test(PUBLIC_APP_URL)) {
      ctaButtons.push({ label: 'Open Admin Inbox →', href: `${PUBLIC_APP_URL}/admin?tab=enquiry`, variant: 'secondary' });
    }
  }

  const templateData = {
    subject,
    title,
    schoolName: brandName,
    accentHex,
    themeMode,
    subtitle,
    badge,
    fields,
    notes: enquiry.notes ? String(enquiry.notes).trim().slice(0, 1200) : '',
    stats: isVisitor
      ? []
      : [
          { label: 'Total Enquiries', value: String(stats?.total ?? 0) },
          { label: 'Homepage Leads', value: String(stats?.homepage ?? 0) },
          { label: 'Pending Review', value: String(stats?.pending ?? 0) }
        ],
    ctaButtons,
    footerNote
  };

  return templateData;
}

async function dispatchVisitorAckEmail(cfg, enquiry, tenantId = 'TS-WARANGAL-01') {
  const to = String(enquiry.guardianEmail || '').trim();
  if (!cfg?.enabled || cfg.auto_notify_visitor_email === false || !EMAIL_RE.test(to)) {
    return { sent: false, reason: 'disabled_or_no_email' };
  }
  const tenantInfo = await fetchTenantBranding(tenantId);
  const templateData = buildEnquiryDashboardEmail({ cfg, enquiry, tenantInfo, stats: null, isVisitor: true });
  const waDigits = normalizeWaDigits(cfg.whatsapp_number || '+917036888559');
  const waLink = waDigits ? `https://wa.me/${waDigits}` : '';
  const displayPhone = cfg.display_phone || '+91 70368 88559';
  const supportEmail = cfg.contact_email || 'juthi.rao.97@gmail.com';
  const supportHours = cfg.support_hours || 'Mon–Sat · 9:00 AM – 7:00 PM IST';
  const lines = [
    `Namaste ${enquiry.guardianName},`,
    '',
    `Thank you for reaching out to ${templateData.schoolName}. We have received your enquiry and our team will contact you shortly.`,
    '',
    `Reference No: ${enquiry.applicationNo}`,
    `Name: ${enquiry.guardianName}`,
    `School / Student: ${enquiry.studentName}`,
    '',
    `Support Phone: ${displayPhone}`,
    `Support Email: ${supportEmail}`,
    `Support Hours: ${supportHours}`,
    waLink ? `WhatsApp: ${waLink}` : '',
    '',
    'Warm regards,',
    `${templateData.schoolName} Team`
  ].filter((l, i, arr) => !(l === '' && arr[i - 1] === ''));
  const message = lines.join('\n');

  try {
    const internalJwt = mintInternalToken('Principal', 'admissions-crm-service', tenantId);
    const resp = await fetch(`${NOTIFY_URL}/channels/send-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${internalJwt}`,
        'X-Tenant-Id': tenantId
      },
      body: JSON.stringify({
        to,
        toName: enquiry.guardianName,
        subject: templateData.subject,
        title: templateData.title,
        message,
        eventKey: 'enquiry_visitor_ack',
        templateData
      }),
      signal: AbortSignal.timeout(8000)
    });
    const body = await resp.json().catch(() => ({}));
    const delivery = body.delivery || {};
    const status = delivery.status || body.status || resp.status;
    return {
      sent: Boolean(resp.ok && status === 'sent'),
      status,
      error: !resp.ok ? (body.error || `HTTP ${resp.status}`) : (delivery.errorMessage || undefined)
    };
  } catch (err) {
    return { sent: false, error: err.message };
  }
}

async function dispatchOwnerNotifications(cfg, enquiry, tenantId = 'TS-WARANGAL-01') {
  const [tenantInfo, stats] = await Promise.all([
    fetchTenantBranding(tenantId),
    fetchEnquiryStats(tenantId)
  ]);
  const whatsappDispatch = await dispatchOwnerWhatsapp(cfg, enquiry, tenantInfo, stats);
  const wantEmail = Boolean(cfg.enabled && cfg.auto_notify_email !== false && cfg.contact_email && String(cfg.contact_email).includes('@'));
  const wantCentralWa = Boolean(cfg.enabled && cfg.auto_notify_owner && !whatsappDispatch.sent);
  const channels = ['in_app'];
  if (wantEmail) channels.push('email');
  if (wantCentralWa) channels.push('whatsapp');

  const emailTemplate = wantEmail
    ? buildEnquiryDashboardEmail({ cfg, enquiry, tenantInfo, stats, isVisitor: false })
    : null;

  const visitorDigits = normalizeWaDigits(enquiry.guardianPhone || '');
  const replyLink = visitorDigits.length >= 10 ? `https://wa.me/${visitorDigits}` : '';
  const summaryLines = [
    `Reference: ${enquiry.applicationNo}`,
    `Name: ${enquiry.guardianName}`,
    `Phone: ${enquiry.guardianPhone}`,
    `School / Student: ${enquiry.studentName}`,
    `Source: ${enquiry.source || 'Homepage'}`,
    `Notes: ${enquiry.notes || '—'}`,
    replyLink ? `Reply on WhatsApp: ${replyLink}` : ''
  ].filter(Boolean);

  let inAppAlert = { sent: false };
  let emailDispatch = { sent: false, reason: wantEmail ? 'pending' : 'disabled' };
  let centralWaDispatch = null;

  try {
    const internalJwt = mintInternalToken('Principal', 'admissions-crm-service', tenantId);
    const resp = await fetch(`${NOTIFY_URL}/notifications/publish`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${internalJwt}`,
        'X-Tenant-Id': tenantId
      },
      body: JSON.stringify({
        title: `New Homepage Enquiry: ${enquiry.guardianName} (${enquiry.applicationNo})`,
        message: summaryLines.join('\n'),
        category: 'Enquiry',
        severity: 'good',
        targetRole: 'Admin',
        linkHref: '/admin?tab=enquiry',
        recipientEmail: wantEmail ? String(cfg.contact_email).trim() : '',
        recipientPhone: wantCentralWa ? String(cfg.whatsapp_number || '').trim() : '',
        channels,
        tenantId,
        ...(emailTemplate ? { emailTemplate } : {})
      }),
      signal: AbortSignal.timeout(8000)
    });
    const body = await resp.json().catch(() => ({}));
    if (resp.ok) {
      inAppAlert = { sent: true, id: body.id };
      const deliveries = Array.isArray(body.deliveries) ? body.deliveries : [];
      const emailDel = deliveries.find((d) => d.channel === 'email');
      const waDel = deliveries.find((d) => d.channel === 'whatsapp');
      if (emailDel) {
        emailDispatch = {
          sent: emailDel.status === 'sent',
          status: emailDel.status,
          provider: emailDel.provider,
          recipient: emailDel.recipient,
          error: emailDel.errorMessage || undefined
        };
      } else if (wantEmail) {
        emailDispatch = { sent: false, status: 'skipped', reason: 'channel_disabled_or_no_recipient' };
      }
      if (waDel) {
        centralWaDispatch = {
          sent: waDel.status === 'sent',
          status: waDel.status,
          provider: waDel.provider,
          recipient: waDel.recipient,
          error: waDel.errorMessage || undefined
        };
      }
    } else {
      emailDispatch = { sent: false, error: body.error || `HTTP ${resp.status}` };
    }
  } catch (err) {
    emailDispatch = { sent: false, error: err.message };
  }

  return {
    whatsappDispatch: whatsappDispatch.sent ? whatsappDispatch : (centralWaDispatch || whatsappDispatch),
    emailDispatch,
    inAppAlert
  };
}

app.get('/enquiry-config', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const cfg = await getEnquiryWaConfig(tenantId);
    const actor = getOptionalUser(req);
    const isAdmin = actor && ['Admin', 'Principal', 'Staff'].includes(actor.role);
    res.json({ config: sanitizeEnquiryWaConfig(cfg, Boolean(isAdmin)) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load enquiry config', details: err.message });
  }
});

app.put('/enquiry-config', requireRole(['Admin', 'Principal']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const prev = await getEnquiryWaConfig(tenantId);
    const {
      enabled = prev.enabled,
      displayPhone = prev.display_phone,
      whatsappNumber = prev.whatsapp_number,
      contactEmail = prev.contact_email,
      supportHours = prev.support_hours,
      provider = prev.provider,
      phoneNumberId = prev.phone_number_id,
      accessToken,
      webhookUrl = prev.webhook_url,
      webhookVerifyToken,
      welcomeTemplate = prev.welcome_template,
      autoNotifyOwner = prev.auto_notify_owner,
      autoNotifyEmail = prev.auto_notify_email !== false,
      autoNotifyVisitorEmail = prev.auto_notify_visitor_email !== false,
      emailSubjectTemplate = prev.email_subject_template || DEFAULT_EMAIL_SUBJECT_TEMPLATE,
      emailCardTitle = prev.email_card_title || DEFAULT_EMAIL_CARD_TITLE,
      emailCardTheme = prev.email_card_theme || 'light',
      emailFooterNote = prev.email_footer_note || DEFAULT_EMAIL_FOOTER_NOTE,
      waAlertFormat = prev.wa_alert_format || 'image_card',
      waOwnerTemplate = prev.wa_owner_template || DEFAULT_WA_OWNER_TEMPLATE,
      waCardTheme = prev.wa_card_theme || 'match'
    } = req.body || {};
    const validProvider = VALID_WA_PROVIDERS.includes(provider) ? provider : 'wa_link';
    const rawCardTheme = String(emailCardTheme ?? 'light').trim().toLowerCase();
    if (!VALID_EMAIL_CARD_THEMES.includes(rawCardTheme)) {
      return res.status(400).json({ error: "emailCardTheme must be 'light' or 'dark'" });
    }
    const rawWaFormat = String(waAlertFormat ?? 'image_card').trim().toLowerCase();
    if (!VALID_WA_ALERT_FORMATS.includes(rawWaFormat)) {
      return res.status(400).json({ error: "waAlertFormat must be 'text' or 'image_card'" });
    }
    const rawWaCardTheme = String(waCardTheme ?? 'match').trim().toLowerCase();
    if (!VALID_WA_CARD_THEMES.includes(rawWaCardTheme)) {
      return res.status(400).json({ error: "waCardTheme must be 'match', 'light', or 'dark'" });
    }
    const cleanEmailSubject = String(emailSubjectTemplate || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200) || DEFAULT_EMAIL_SUBJECT_TEMPLATE;
    const cleanEmailCardTitle = String(emailCardTitle || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 120) || DEFAULT_EMAIL_CARD_TITLE;
    const cleanEmailFooterNote = String(emailFooterNote || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 240) || DEFAULT_EMAIL_FOOTER_NOTE;
    const cleanWaOwnerTemplate = String(waOwnerTemplate || '').trim().slice(0, 1024) || DEFAULT_WA_OWNER_TEMPLATE;
    const cleanWebhookUrl = String(webhookUrl || '').trim();
    if (cleanWebhookUrl && (validProvider === 'webhook' || webhookUrl !== prev.webhook_url)) {
      const check = await validateWebhookUrl(cleanWebhookUrl, false);
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }
    }
    const nextToken = typeof accessToken === 'string' && accessToken.trim() ? accessToken.trim() : (prev.access_token || '');
    const nextVerify = typeof webhookVerifyToken === 'string' && webhookVerifyToken.trim() ? webhookVerifyToken.trim() : (prev.webhook_verify_token || '');
    const r = await pool.query(
      `INSERT INTO enquiry_whatsapp_config
         (tenant_id, enabled, display_phone, whatsapp_number, contact_email, support_hours, provider,
          phone_number_id, access_token, webhook_url, webhook_verify_token, welcome_template,
          auto_notify_owner, auto_notify_email, auto_notify_visitor_email,
          email_subject_template, email_card_title, email_card_theme, email_footer_note,
          wa_alert_format, wa_owner_template, wa_card_theme,
          updated_by, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,NOW())
       ON CONFLICT (tenant_id) DO UPDATE SET
         enabled = EXCLUDED.enabled,
         display_phone = EXCLUDED.display_phone,
         whatsapp_number = EXCLUDED.whatsapp_number,
         contact_email = EXCLUDED.contact_email,
         support_hours = EXCLUDED.support_hours,
         provider = EXCLUDED.provider,
         phone_number_id = EXCLUDED.phone_number_id,
         access_token = EXCLUDED.access_token,
         webhook_url = EXCLUDED.webhook_url,
         webhook_verify_token = EXCLUDED.webhook_verify_token,
         welcome_template = EXCLUDED.welcome_template,
         auto_notify_owner = EXCLUDED.auto_notify_owner,
         auto_notify_email = EXCLUDED.auto_notify_email,
         auto_notify_visitor_email = EXCLUDED.auto_notify_visitor_email,
         email_subject_template = EXCLUDED.email_subject_template,
         email_card_title = EXCLUDED.email_card_title,
         email_card_theme = EXCLUDED.email_card_theme,
         email_footer_note = EXCLUDED.email_footer_note,
         wa_alert_format = EXCLUDED.wa_alert_format,
         wa_owner_template = EXCLUDED.wa_owner_template,
         wa_card_theme = EXCLUDED.wa_card_theme,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING *`,
      [
        tenantId,
        Boolean(enabled),
        String(displayPhone || '').trim() || '+91 70368 88559',
        String(whatsappNumber || '').trim() || '+917036888559',
        String(contactEmail || '').trim() || 'juthi.rao.97@gmail.com',
        String(supportHours || '').trim() || 'Mon–Sat · 9:00 AM – 7:00 PM IST',
        validProvider,
        String(phoneNumberId || '').trim(),
        nextToken,
        cleanWebhookUrl,
        nextVerify,
        String(welcomeTemplate || '').trim(),
        Boolean(autoNotifyOwner),
        Boolean(autoNotifyEmail),
        Boolean(autoNotifyVisitorEmail),
        cleanEmailSubject,
        cleanEmailCardTitle,
        rawCardTheme,
        cleanEmailFooterNote,
        rawWaFormat,
        cleanWaOwnerTemplate,
        rawWaCardTheme,
        req.user.username
      ]
    );
    await logAudit(req.user.username, 'UPDATE_ENQUIRY_WHATSAPP_CONFIG', `provider=${validProvider}, phone=${whatsappNumber}`);
    res.json({ config: sanitizeEnquiryWaConfig(r.rows[0], true) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save enquiry WhatsApp config', details: err.message });
  }
});

app.post('/enquiry-config/card-preview', requireRole(['Admin', 'Principal']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const [stored, tenantInfo, stats] = await Promise.all([
      getEnquiryWaConfig(tenantId),
      fetchTenantBranding(tenantId),
      fetchEnquiryStats(tenantId)
    ]);
    const body = req.body || {};
    const draftCfg = {
      ...stored,
      email_card_title: typeof body.emailCardTitle === 'string' && body.emailCardTitle.trim() ? body.emailCardTitle : stored.email_card_title,
      email_card_theme: body.emailCardTheme === 'dark' || body.emailCardTheme === 'light' ? body.emailCardTheme : stored.email_card_theme,
      email_footer_note: typeof body.emailFooterNote === 'string' && body.emailFooterNote.trim() ? body.emailFooterNote : stored.email_footer_note,
      wa_card_theme: VALID_WA_CARD_THEMES.includes(body.waCardTheme) ? body.waCardTheme : stored.wa_card_theme,
      wa_owner_template: typeof body.waOwnerTemplate === 'string' && body.waOwnerTemplate.trim() ? body.waOwnerTemplate : stored.wa_owner_template
    };
    const sample = {
      applicationNo: 'ADM-2026-104',
      guardianName: 'Smt. Kavitha Rao',
      guardianPhone: '+91 98490 12345',
      guardianEmail: 'kavitha.rao@example.com',
      studentName: 'Aarav Rao',
      targetGrade: 'Class 6 · Hostel',
      stage: 'Enquiry',
      source: 'Homepage',
      notes: 'Interested in Class 6 hostel admission and morning bus pickup from Hanamkonda.'
    };
    const { cardData } = buildEnquiryWhatsappPayload({ cfg: draftCfg, enquiry: sample, tenantInfo, stats });
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${mintInternalToken('Principal', 'admissions-crm-service', tenantId)}`
    };
    if (WHATSAPP_INTERNAL_SECRET) headers['X-Internal-Secret'] = WHATSAPP_INTERNAL_SECRET;
    const r = await fetch(`${WHATSAPP_BRIDGE_URL}/internal/render-card`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ cardData }),
      signal: AbortSignal.timeout(8000)
    });
    if (!r.ok) {
      const errBody = await r.json().catch(() => ({}));
      return res.status(502).json({ error: errBody.error || `Card renderer returned HTTP ${r.status}` });
    }
    const pngBuf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(pngBuf);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to generate card preview', details: err.message });
  }
});

app.post('/enquiry-config/test', requireRole(['Admin', 'Principal']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const cfg = await getEnquiryWaConfig(tenantId);
    const sample = {
      applicationNo: 'TEST-WA',
      guardianName: 'Test Visitor',
      guardianPhone: cfg.whatsapp_number,
      guardianEmail: cfg.contact_email,
      studentName: 'Demo School Check',
      targetGrade: 'School OS Enquiry',
      stage: 'Enquiry',
      source: 'Admin Console Test',
      notes: 'Themed dashboard card email and WhatsApp enquiry integration check.'
    };
    const dispatched = await dispatchOwnerNotifications({ ...cfg, enabled: true, auto_notify_owner: true, auto_notify_email: true }, sample, tenantId);
    const emailNote = dispatched.emailDispatch?.sent
      ? `Email sent live to ${cfg.contact_email}`
      : `Email ${dispatched.emailDispatch?.status || 'pending'} (${dispatched.emailDispatch?.error || 'configure SMTP in /communication?tab=alerts'})`;
    const waNote = dispatched.whatsappDispatch?.sent
      ? `WhatsApp ${dispatched.whatsappDispatch.mediaType === 'image_card' ? 'PNG dashboard card' : 'text alert'} sent live via ${dispatched.whatsappDispatch.provider || cfg.provider}`
      : cfg.provider === 'baileys_qr'
      ? `WhatsApp QR session not connected (${dispatched.whatsappDispatch?.error || 'scan the QR code in Admin Console to pair your phone'})`
      : cfg.provider === 'wa_link'
      ? `WhatsApp deep link ready (wa.me/${String(cfg.whatsapp_number || '').replace(/[^0-9]/g, '')}); configure QR pairing, Meta Cloud API, or Webhook for auto-push`
      : `WhatsApp ${dispatched.whatsappDispatch?.status || 'sandbox'} (${dispatched.whatsappDispatch?.error || 'add live credentials'})`;
    return res.json({
      ok: Boolean(dispatched.inAppAlert?.sent),
      provider: cfg.provider,
      emailDispatch: dispatched.emailDispatch,
      whatsappDispatch: dispatched.whatsappDispatch,
      inAppAlert: dispatched.inAppAlert,
      message: `In-app bell alert sent! ${emailNote}. ${waNote}.`
    });
  } catch (err) {
    res.json({ ok: false, message: err.message });
  }
});

app.get('/enquiries', requireRole(['Principal', 'Staff', 'Teacher', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { stage, targetGrade, q } = req.query;
    const clauses = [`COALESCE(tenant_id, 'TS-WARANGAL-01') = $1`];
    const params = [tenantId];
    if (stage && VALID_STAGES.includes(stage)) {
      params.push(stage);
      clauses.push(`stage = $${params.length}`);
    }
    if (targetGrade) {
      params.push(targetGrade);
      clauses.push(`target_grade = $${params.length}`);
    }
    if (q && String(q).trim()) {
      params.push(`%${String(q).trim()}%`);
      clauses.push(`(student_name ILIKE $${params.length} OR guardian_name ILIKE $${params.length} OR application_no ILIKE $${params.length})`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, application_no AS "applicationNo", student_name AS "studentName", target_grade AS "targetGrade",
              guardian_name AS "guardianName", guardian_phone AS "guardianPhone", guardian_email AS "guardianEmail",
              previous_school AS "previousSchool", COALESCE(source, 'Walk-in') AS source, stage, concession_pct::float AS "concessionPct",
              assigned_student_id AS "assignedStudentId", notes, created_at AS "createdAt", updated_at AS "updatedAt"
       FROM admission_enquiries ${where} ORDER BY id DESC`,
      params
    );

    const allRes = await pool.query(`SELECT stage, COUNT(*)::int AS cnt FROM admission_enquiries WHERE COALESCE(tenant_id, 'TS-WARANGAL-01') = $1 GROUP BY stage`, [tenantId]);
    const summary = { total: 0, enquiry: 0, docCheck: 0, assessment: 0, offered: 0, enrolled: 0, waitlisted: 0 };
    for (const row of allRes.rows) {
      summary.total += row.cnt;
      if (row.stage === 'Enquiry') summary.enquiry = row.cnt;
      if (row.stage === 'Document Check') summary.docCheck = row.cnt;
      if (row.stage === 'Assessment') summary.assessment = row.cnt;
      if (row.stage === 'Offered') summary.offered = row.cnt;
      if (row.stage === 'Enrolled') summary.enrolled = row.cnt;
      if (row.stage === 'Waitlisted') summary.waitlisted = row.cnt;
    }

    res.json({ enquiries: result.rows, summary });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load admission enquiries', details: err.message });
  }
});

app.post('/enquiries', publicEnquiryRateLimiter, async (req, res) => {
  try {
    const actor = getOptionalUser(req);
    const isPrivilegedActor = Boolean(actor && ['Admin', 'Principal', 'Staff'].includes(actor.role));
    const {
      studentName,
      targetGrade,
      guardianName,
      guardianPhone,
      guardianEmail = '',
      previousSchool = '',
      concessionPct = 0,
      source = '',
      notes = '',
      website = '',
      company_url = ''
    } = req.body || {};

    if (!actor && (String(website || '').trim() !== '' || String(company_url || '').trim() !== '')) {
      const fakeAppNo = `ADM-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
      return res.status(201).json({
        id: 0,
        applicationNo: fakeAppNo,
        studentName: String(studentName || '').trim(),
        targetGrade: String(targetGrade || '').trim(),
        stage: 'Enquiry',
        createdAt: new Date().toISOString(),
        visitorEmailSent: false
      });
    }

    const cleanStudentName = String(studentName || '').trim();
    const cleanTargetGrade = String(targetGrade || '').trim();
    const cleanGuardianName = String(guardianName || '').trim();
    const cleanGuardianPhone = String(guardianPhone || '').trim();
    const cleanGuardianEmail = String(guardianEmail || '').trim();
    const cleanPreviousSchool = String(previousSchool || '').trim();
    const cleanNotes = String(notes || '').trim();

    if (!cleanStudentName || !cleanTargetGrade || !cleanGuardianName || !cleanGuardianPhone) {
      return res.status(400).json({ error: 'studentName, targetGrade, guardianName, and guardianPhone are required' });
    }
    if (cleanGuardianEmail && !EMAIL_RE.test(cleanGuardianEmail)) {
      return res.status(400).json({ error: 'Invalid guardianEmail format' });
    }

    const cleanSource = ['Homepage', 'Walk-in', 'Phone', 'WhatsApp', 'Referral'].includes(source)
      ? source
      : (actor ? 'Walk-in' : 'Homepage');
    const safeConcession = actor && ['Admin', 'Principal', 'Staff', 'Accountant'].includes(actor.role)
      ? Math.max(0, Math.min(100, Number(concessionPct) || 0))
      : 0;
    const tenantId = resolveTenantId(req);
    const appNo = `ADM-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
    const result = await pool.query(
      `INSERT INTO admission_enquiries (application_no, student_name, target_grade, guardian_name, guardian_phone, guardian_email, previous_school, source, stage, concession_pct, notes, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Enquiry', $9, $10, $11)
       RETURNING id, application_no AS "applicationNo", student_name AS "studentName", target_grade AS "targetGrade",
                 guardian_name AS "guardianName", guardian_phone AS "guardianPhone", guardian_email AS "guardianEmail",
                 source, stage, concession_pct::float AS "concessionPct", notes, created_at AS "createdAt"`,
      [appNo, cleanStudentName, cleanTargetGrade, cleanGuardianName, cleanGuardianPhone, cleanGuardianEmail, cleanPreviousSchool, cleanSource, safeConcession, cleanNotes, tenantId]
    );
    const created = result.rows[0];
    await logAudit(actor?.username || cleanGuardianName, 'CREATE_ENQUIRY', `${appNo} [${cleanSource}] for ${cleanStudentName} (${cleanTargetGrade})`);
    const cfg = await getEnquiryWaConfig(tenantId).catch(() => null);
    const shouldSendVisitorEmail = Boolean(
      cfg &&
      cleanSource === 'Homepage' &&
      cfg.enabled &&
      cfg.auto_notify_visitor_email !== false &&
      cleanGuardianEmail
    );

    if (!isPrivilegedActor) {
      if (cfg && cleanSource === 'Homepage') {
        dispatchOwnerNotifications(cfg, created, tenantId).catch((err) => {
          console.error('Async owner notification dispatch failed:', err.message);
        });
      } else if (cfg) {
        dispatchOwnerWhatsapp(cfg, created).catch((err) => {
          console.error('Async owner WhatsApp dispatch failed:', err.message);
        });
      }
      if (shouldSendVisitorEmail) {
        dispatchVisitorAckEmail(cfg, created, tenantId).catch((err) => {
          console.error('Async visitor ack email failed:', err.message);
        });
      }
      return res.status(201).json({
        id: created.id,
        applicationNo: created.applicationNo,
        studentName: created.studentName,
        targetGrade: created.targetGrade,
        stage: created.stage,
        createdAt: created.createdAt,
        visitorEmailSent: Boolean(shouldSendVisitorEmail)
      });
    }

    let dispatchResult = { whatsappDispatch: { sent: false }, emailDispatch: { sent: false }, inAppAlert: { sent: false } };
    if (cfg && cleanSource === 'Homepage') {
      dispatchResult = await dispatchOwnerNotifications(cfg, created, tenantId);
    } else if (cfg) {
      dispatchResult.whatsappDispatch = await dispatchOwnerWhatsapp(cfg, created);
    }
    let visitorEmailDispatch = { sent: false, reason: 'disabled_or_not_homepage' };
    if (shouldSendVisitorEmail) {
      visitorEmailDispatch = await dispatchVisitorAckEmail(cfg, created, tenantId);
    }
    return res.status(201).json({
      ...created,
      ...dispatchResult,
      visitorEmailSent: Boolean(visitorEmailDispatch.sent),
      visitorEmailDispatch
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit enquiry', details: err.message });
  }
});

app.patch('/enquiries/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const { stage, concessionPct, notes } = req.body || {};
    if (stage && !VALID_STAGES.includes(stage)) {
      return res.status(400).json({ error: `stage must be one of: ${VALID_STAGES.join(', ')}` });
    }
    const result = await pool.query(
      `UPDATE admission_enquiries
       SET stage = COALESCE($1, stage),
           concession_pct = COALESCE($2, concession_pct),
           notes = COALESCE($3, notes),
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, application_no AS "applicationNo", student_name AS "studentName", target_grade AS "targetGrade",
                 stage, concession_pct::float AS "concessionPct", assigned_student_id AS "assignedStudentId", notes`,
      [stage || null, concessionPct !== undefined ? Number(concessionPct) : null, notes !== undefined ? notes : null, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Enquiry not found' });
    await logAudit(req.user.username, 'UPDATE_STAGE', `Enquiry #${req.params.id} -> ${result.rows[0].stage}`);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update enquiry', details: err.message });
  }
});

app.delete('/enquiries/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM admission_enquiries WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Enquiry not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete enquiry', details: err.message });
  }
});

app.get('/assessments', requireRole(['Principal', 'Teacher', 'Staff']), async (req, res) => {
  try {
    const { enquiryId } = req.query;
    const where = enquiryId ? 'WHERE a.enquiry_id = $1' : '';
    const params = enquiryId ? [enquiryId] : [];
    const result = await pool.query(
      `SELECT a.id, a.enquiry_id AS "enquiryId", e.application_no AS "applicationNo", e.student_name AS "studentName",
              a.evaluator, a.test_score::float AS "testScore", a.readiness_rating AS "readinessRating",
              a.remarks, a.evaluated_at AS "evaluatedAt"
       FROM admission_assessments a
       JOIN admission_enquiries e ON e.id = a.enquiry_id
       ${where} ORDER BY a.id DESC`,
      params
    );
    res.json({ assessments: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load assessments', details: err.message });
  }
});

app.post('/assessments', requireRole(['Principal', 'Teacher', 'Staff']), async (req, res) => {
  try {
    const { enquiryId, testScore, readinessRating = 'Recommended', remarks = '' } = req.body || {};
    if (!enquiryId || testScore === undefined) {
      return res.status(400).json({ error: 'enquiryId and testScore are required' });
    }
    const score = Number(testScore);
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      return res.status(400).json({ error: 'testScore must be a number between 0 and 100' });
    }
    const ins = await pool.query(
      `INSERT INTO admission_assessments (enquiry_id, evaluator, test_score, readiness_rating, remarks)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, enquiry_id AS "enquiryId", evaluator, test_score::float AS "testScore", readiness_rating AS "readinessRating", remarks, evaluated_at AS "evaluatedAt"`,
      [enquiryId, req.user.fullName || req.user.username, score, readinessRating, remarks]
    );
    await pool.query(
      `UPDATE admission_enquiries SET stage = CASE WHEN stage IN ('Enquiry', 'Document Check') THEN 'Assessment' ELSE stage END, updated_at = NOW() WHERE id = $1`,
      [enquiryId]
    );
    await logAudit(req.user.username, 'SCORE_ASSESSMENT', `Enquiry #${enquiryId} scored ${score}% (${readinessRating})`);
    res.status(201).json(ins.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save assessment', details: err.message });
  }
});

// Cross-service orchestrator: Admit applicant -> Auth student account -> Billing Term 1 receipt -> Notify
app.post('/enquiries/:id/enroll', requireRole(['Principal', 'Staff']), async (req, res) => {
  const enquiryId = Number(req.params.id);
  if (!Number.isInteger(enquiryId) || enquiryId <= 0) {
    return res.status(400).json({ error: 'Invalid enquiry id' });
  }
  const client = await pool.connect();
  try {
    // Serialize concurrent enrollments of the same enquiry across the saga.
    await client.query('SELECT pg_advisory_lock($1)', [enquiryId]);
    const enqRes = await client.query('SELECT * FROM admission_enquiries WHERE id = $1', [enquiryId]);
    if (enqRes.rows.length === 0) return res.status(404).json({ error: 'Enquiry not found' });
    const enq = enqRes.rows[0];
    if (enq.stage === 'Enrolled' && enq.assigned_student_id) {
      return res.status(409).json({ error: 'Applicant already enrolled', studentId: enq.assigned_student_id });
    }

    const gradeNum = (enq.target_grade.match(/\d+/) || ['5'])[0];
    const suffix = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 90)}`;
    const baseUser = enq.student_name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'student';

    await client.query(
      `INSERT INTO enrollment_sagas (enquiry_id, student_id, username, status)
       VALUES ($1, $2, $3, 'pending') ON CONFLICT (enquiry_id) DO NOTHING`,
      [enq.id, `STU-${gradeNum}${suffix}`, `${baseUser}.${suffix}`]
    );
    const saga = (await client.query('SELECT * FROM enrollment_sagas WHERE enquiry_id = $1', [enq.id])).rows[0];
    if (saga.status === 'completed') {
      return res.status(200).json({ replayed: true, studentId: saga.student_id, username: saga.username, invoiceId: saga.invoice_id });
    }
    if (saga.status === 'failed_manual') {
      return res.status(409).json({ error: 'Enrollment needs manual review', details: saga.error_message });
    }
    const studentId = saga.student_id;
    const username = saga.username;
    const tenantId = resolveTenantId(req);
    const internalJwt = mintInternalToken('Principal', req.user.username, tenantId);
    const setSaga = (status, extra = {}) => client.query(
      `UPDATE enrollment_sagas
       SET status = $1, auth_user_id = COALESCE($2, auth_user_id), invoice_id = COALESCE($3, invoice_id),
           error_message = $4, updated_at = NOW()
       WHERE enquiry_id = $5`,
      [status, extra.authUserId ?? null, extra.invoiceId ?? null, extra.error ?? '', enq.id]
    );

    // Step 1: student login (skipped if a previous attempt already created it)
    let authResult = null;
    if (!saga.auth_user_id) {
      try {
        const authRes = await fetch(`${AUTH_URL}/register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${internalJwt}`,
            'X-Tenant-Id': tenantId
          },
          body: JSON.stringify({
            username,
            password: 'password123',
            fullName: enq.student_name,
            role: 'Student',
            grade: enq.target_grade,
            linkedStudentId: studentId,
            guardianPhone: enq.guardian_phone,
            email: enq.guardian_email || `${username}@schoolos-enterprise.edu`,
            tenantId
          })
        });
        authResult = await authRes.json().catch(() => ({}));
        if (!authRes.ok && authRes.status !== 409) {
          await setSaga('failed', { error: authResult?.error || 'register failed' });
          return res.status(502).json({ error: authResult?.error || 'Failed to create student login account' });
        }
        await setSaga('auth_done', { authUserId: authResult?.user?.id ?? null });
      } catch (e) {
        await setSaga('failed', { error: e.message });
        return res.status(502).json({ error: 'Auth service unreachable during enrollment', details: e.message });
      }
    }

    // Step 2: Term 1 invoice — failure compensates by removing the login created in step 1
    let billingResult = null;
    if (!saga.invoice_id) {
      const baseFee = Number(gradeNum) <= 5 ? 12500 : Number(gradeNum) <= 8 ? 14500 : 16500;
      const concession = Number(enq.concession_pct || 0);
      const netAmount = Math.max(1000, Math.round(baseFee * (1 - concession / 100)));
      try {
        const billRes = await fetch(`${BILLING_URL}/invoices`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${internalJwt}` },
          body: JSON.stringify({
            studentId,
            studentName: enq.student_name,
            term: `Admission + Term 1 (${enq.target_grade}${concession ? `, ${concession}% scholarship` : ''})`,
            amount: netAmount,
            status: 'Pending'
          })
        });
        billingResult = await billRes.json().catch(() => ({}));
        if (!billRes.ok) throw new Error(billingResult?.error || `billing HTTP ${billRes.status}`);
      } catch (e) {
        const uid = saga.auth_user_id || authResult?.user?.id;
        let compensated = true;
        if (uid) {
          try {
            const del = await fetch(`${AUTH_URL}/users/${uid}`, { method: 'DELETE', headers: { Authorization: `Bearer ${internalJwt}` } });
            compensated = del.ok;
          } catch { compensated = false; }
        }
        await setSaga(compensated ? 'failed' : 'failed_manual', {
          error: `billing failed: ${e.message}; compensation ${compensated ? 'ok' : 'FAILED - manual cleanup needed'}`
        });
        if (compensated) {
          // The login was removed — a retry must re-register, not skip step 1.
          await client.query('UPDATE enrollment_sagas SET auth_user_id = NULL WHERE enquiry_id = $1', [enq.id]);
        }
        return res.status(502).json({ error: 'Enrollment rolled back: invoice creation failed', details: e.message, compensated });
      }
      await setSaga('auth_done', { invoiceId: billingResult?.id ?? null });
    }

    // Step 3: welcome alert — best-effort, outside the saga guarantee
    await fetch(`${NOTIFY_URL}/notifications/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${internalJwt}` },
      body: JSON.stringify({
        title: `New Admission Enrolled: ${enq.student_name}`,
        message: `${enq.student_name} admitted to ${enq.target_grade} (${studentId}). Term 1 fee receipt issued.`,
        category: 'Admissions',
        severity: 'good',
        targetRole: 'All',
        studentId,
        recipientEmail: enq.guardian_email || '',
        recipientPhone: enq.guardian_phone || '',
        channels: ['in_app', 'email', 'whatsapp', 'sms'],
        linkHref: `/student-profile?id=${encodeURIComponent(studentId)}`
      })
    }).catch(() => {});

    const updated = await client.query(
      `UPDATE admission_enquiries
       SET stage = 'Enrolled', assigned_student_id = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, application_no AS "applicationNo", student_name AS "studentName", target_grade AS "targetGrade",
                 stage, assigned_student_id AS "assignedStudentId"`,
      [studentId, enq.id]
    );
    await setSaga('completed', { invoiceId: billingResult?.id ?? saga.invoice_id });
    await logAudit(req.user.username, 'ENROLL_STUDENT', `Enrolled ${enq.student_name} as ${studentId} (@${username})`);

    res.status(201).json({
      enquiry: updated.rows[0],
      studentId,
      username,
      feeReceipt: billingResult,
      authStatus: authResult?.user ? 'created' : saga.auth_user_id ? 'existing' : 'checked'
    });
  } catch (err) {
    res.status(500).json({ error: 'Enrollment workflow failed', details: err.message });
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [Number(req.params.id)]).catch(() => {});
    client.release();
  }
});

app.get('/audit', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, actor, action, details, created_at AS "createdAt" FROM admissions_audit_logs ORDER BY id DESC LIMIT 50'
    );
    res.json({ logs: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load admissions audit', details: err.message });
  }
});

app.use((err, req, res, next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initDb()
  .then(() => app.listen(PORT, '0.0.0.0', () => console.log(`Admissions Service on 0.0.0.0:${PORT}`)))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

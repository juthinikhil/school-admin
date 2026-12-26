const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const { Pool } = require('pg');
const { createClient } = require('redis');
const { applyCors, applyObservability, createRateLimiter, createAuthHelpers, resolveTenantId } = require(
  fs.existsSync('./shared/express-base.js') ? './shared/express-base.js' : '../shared/express-base.js'
);

const app = express();
const PORT = process.env.PORT || 4007;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'school-os-enterprise-dev-jwt-secret') {
  throw new Error('JWT_SECRET must be set to a strong secret - refusing to start with missing/dev-default secret');
}
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/notify_db';
const REDIS_URL = process.env.REDIS_URL || 'redis://redis-event-cache:6379';
const AUTH_URL = process.env.AUTH_URL || 'http://identity-access-service:4000';
const CHANNEL = 'school_events';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const pool = new Pool({ connectionString: DATABASE_URL });
const pubClient = createClient({ url: REDIS_URL });
const subClient = pubClient.duplicate();
// duplicate() does not inherit listeners — without these, a Redis socket error
// throws an unhandled 'error' event and crashes the process (seen 2026-12-11).
pubClient.on('error', (err) => console.error('Redis pub error:', err.message));
subClient.on('error', (err) => console.error('Redis sub error:', err.message));

const sseClients = new Set();
const { extractUser, requireRole } = createAuthHelpers(jwt, JWT_SECRET);

applyCors(app);
applyObservability(app, 'alerts-notification-service');
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 400) }));

app.use(express.json());

function fanoutEvent(payload) {
  const json = JSON.stringify(payload);
  const eventTenant = payload.tenantId || 'TS-WARANGAL-01';
  for (const client of sseClients) {
    if (client.res.writableEnded || client.res.destroyed) {
      sseClients.delete(client);
      continue;
    }
    const tenantMatch = !client.tenantId || client.tenantId === eventTenant || client.role === 'Principal' || client.role === 'Admin';
    const roleMatch = !payload.targetRole || payload.targetRole === 'All' || payload.targetRole === client.role;
    const userMatch = !payload.targetUsername || payload.targetUsername === client.username;
    if (tenantMatch && roleMatch && userMatch) {
      try {
        client.res.write(`event: school_alert\ndata: ${json}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }
}

function defaultChannelConfigs() {
  return {
    email: {
      enabled: true,
      provider: 'smtp',
      config: {
        host: process.env.SMTP_HOST || '',
        port: Number(process.env.SMTP_PORT || 587),
        secure: String(process.env.SMTP_SECURE || 'false') === 'true',
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || '',
        from: process.env.SMTP_FROM || 'School OS Enterprise <noreply@schoolos-enterprise.edu>'
      }
    },
    whatsapp: {
      enabled: true,
      provider: process.env.WHATSAPP_WEBHOOK_URL ? 'webhook' : 'meta-cloud-api',
      config: {
        phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
        accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
        apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
        templateName: process.env.WHATSAPP_TEMPLATE_NAME || '',
        templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
        webhookUrl: process.env.WHATSAPP_WEBHOOK_URL || ''
      }
    },
    sms: {
      enabled: true,
      provider: process.env.SMS_PROVIDER || 'msg91',
      config: {
        apiKey: process.env.SMS_API_KEY || '',
        senderId: process.env.SMS_SENDER_ID || 'SCHLOS',
        dltTeId: process.env.SMS_DLT_TE_ID || '',
        flowId: process.env.SMS_FLOW_ID || '',
        webhookUrl: process.env.SMS_WEBHOOK_URL || ''
      }
    }
  };
}

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  return `+${digits}`;
}

function sanitizePublicConfig(channel, row) {
  const cfg = row.config || {};
  if (channel === 'email') {
    return {
      channel,
      enabled: row.enabled,
      provider: row.provider,
      configured: Boolean(cfg.host && cfg.user && cfg.pass),
      config: {
        host: cfg.host || '',
        port: cfg.port || 587,
        secure: Boolean(cfg.secure),
        user: cfg.user || '',
        from: cfg.from || '',
        hasPass: Boolean(cfg.pass)
      },
      updatedAt: row.updatedAt
    };
  }
  if (channel === 'whatsapp') {
    return {
      channel,
      enabled: row.enabled,
      provider: row.provider,
      configured: Boolean((cfg.phoneNumberId && cfg.accessToken) || cfg.webhookUrl),
      config: {
        phoneNumberId: cfg.phoneNumberId || '',
        apiVersion: cfg.apiVersion || 'v21.0',
        templateName: cfg.templateName || '',
        templateLang: cfg.templateLang || 'en',
        webhookUrl: cfg.webhookUrl || '',
        hasAccessToken: Boolean(cfg.accessToken)
      },
      updatedAt: row.updatedAt
    };
  }
  return {
    channel,
    enabled: row.enabled,
    provider: row.provider,
    configured: Boolean(cfg.apiKey || cfg.webhookUrl),
    config: {
      senderId: cfg.senderId || 'SCHLOS',
      dltTeId: cfg.dltTeId || '',
      flowId: cfg.flowId || '',
      webhookUrl: cfg.webhookUrl || '',
      hasApiKey: Boolean(cfg.apiKey)
    },
    updatedAt: row.updatedAt
  };
}

async function getChannelConfigMap(tenantId = 'TS-WARANGAL-01') {
  const effectiveTenant = String(tenantId || 'TS-WARANGAL-01').trim() || 'TS-WARANGAL-01';
  const res = await pool.query(
    `SELECT tenant_id AS "tenantId", channel, enabled, provider, config_json AS config, updated_at AS "updatedAt"
     FROM channel_settings
     WHERE tenant_id IN ($1, 'TS-WARANGAL-01')
     ORDER BY CASE WHEN tenant_id = $1 THEN 1 ELSE 0 END ASC`,
    [effectiveTenant]
  );
  const map = {};
  for (const r of res.rows) {
    map[r.channel] = r;
  }
  return map;
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderTemplate(body, vars = {}) {
  const safeVars = vars && typeof vars === 'object' ? vars : {};
  return String(body ?? '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    if (Object.prototype.hasOwnProperty.call(safeVars, key) && safeVars[key] !== undefined && safeVars[key] !== null) {
      return String(safeVars[key]);
    }
    return match;
  });
}

function renderTemplateEscapedHtml(body, vars = {}) {
  const safeVars = vars && typeof vars === 'object' ? vars : {};
  const escaped = String(body ?? '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}|([^{}]+|\{|\})/g, (match, key) => {
    if (key) {
      if (Object.prototype.hasOwnProperty.call(safeVars, key) && safeVars[key] !== undefined && safeVars[key] !== null) {
        return escapeHtml(safeVars[key]);
      }
      return escapeHtml(match);
    }
    return escapeHtml(match);
  });
  return escaped.replace(/\r?\n/g, '<br>');
}

function validateAccentHex(raw, fallback = '#1b4332') {
  const clean = String(raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean : fallback;
}

function validateEmailHref(raw) {
  const clean = String(raw || '').trim();
  if (!clean || clean.length > 500) return '';
  return /^(https?:\/\/|mailto:|tel:)/i.test(clean) ? clean : '';
}

function pickContrastText(hex) {
  const clean = validateAccentHex(hex, '#1b4332').slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#111827' : '#ffffff';
}

function sanitizeEmailTemplateData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const fields = Array.isArray(raw.fields)
    ? raw.fields
        .slice(0, 20)
        .map((f) => ({
          label: String(f?.label ?? '').trim().slice(0, 80),
          value: String(f?.value ?? '').trim().slice(0, 500),
          href: validateEmailHref(f?.href)
        }))
        .filter((f) => f.label || f.value)
    : [];
  const stats = Array.isArray(raw.stats)
    ? raw.stats
        .slice(0, 4)
        .map((s) => ({
          label: String(s?.label ?? '').trim().slice(0, 60),
          value: String(s?.value ?? '').trim().slice(0, 40)
        }))
        .filter((s) => s.label || s.value)
    : [];
  const ctaButtons = Array.isArray(raw.ctaButtons)
    ? raw.ctaButtons
        .slice(0, 4)
        .map((b) => ({
          label: String(b?.label ?? '').trim().slice(0, 80),
          href: validateEmailHref(b?.href),
          variant: b?.variant === 'secondary' ? 'secondary' : 'primary'
        }))
        .filter((b) => b.label && b.href)
    : [];
  return {
    subject: raw.subject !== undefined ? String(raw.subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 220) : '',
    title: raw.title !== undefined ? String(raw.title || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 160) : '',
    schoolName: raw.schoolName !== undefined ? String(raw.schoolName || '').trim().slice(0, 120) : '',
    accentHex: validateAccentHex(raw.accentHex, ''),
    themeMode: String(raw.themeMode || 'light').toLowerCase() === 'dark' ? 'dark' : 'light',
    subtitle: raw.subtitle !== undefined ? String(raw.subtitle || '').trim().slice(0, 220) : '',
    badge: raw.badge !== undefined ? String(raw.badge || '').trim().slice(0, 40) : '',
    fields,
    notes: raw.notes !== undefined ? String(raw.notes || '').trim().slice(0, 2000) : '',
    stats,
    ctaButtons,
    footerNote: raw.footerNote !== undefined ? String(raw.footerNote || '').trim().slice(0, 260) : '',
    introText: raw.introText !== undefined ? String(raw.introText || '').trim().slice(0, 1000) : ''
  };
}

function buildEmailHtml({
  title,
  bodyHtml,
  bodyText,
  schoolName = 'School OS Enterprise',
  accentHex = '',
  themeMode = 'light',
  subtitle = '',
  badge = '',
  fields = null,
  notes = '',
  stats = null,
  ctaButtons = null,
  footerNote = ''
}) {
  const safeTitle = escapeHtml(title || '');
  const safeSchool = escapeHtml(schoolName || 'School OS Enterprise');
  const safeFooter = footerNote ? escapeHtml(footerNote) : `Sent by ${safeSchool} &middot; Official School Communication`;

  if (Array.isArray(fields) && fields.length > 0) {
    const isDark = String(themeMode || 'light').toLowerCase() === 'dark';
    const palette = isDark
      ? {
          outerBg: '#0F141A',
          cardBg: '#1A212B',
          cardBorder: '#2B3544',
          tileBg: '#141A22',
          tileBorder: '#26303E',
          wellBg: '#121820',
          textPrimary: '#EEF2F6',
          textSecondary: '#B4C0CE',
          textMuted: '#8A98A8',
          footerBg: '#141A22',
          divider: '#26303E'
        }
      : {
          outerBg: '#E9EEF2',
          cardBg: '#FFFFFF',
          cardBorder: '#D5DDE5',
          tileBg: '#F4F7FA',
          tileBorder: '#DDE4EC',
          wellBg: '#F0F4F8',
          textPrimary: '#121921',
          textSecondary: '#475569',
          textMuted: '#64748B',
          footerBg: '#F4F7FA',
          divider: '#E2E8F0'
        };
    const accent = validateAccentHex(accentHex, isDark ? '#3B82F6' : '#1B4332');
    const onAccent = pickContrastText(accent);
    const fontStack = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

    const badgeHtml = badge
      ? `<td align="right" valign="top" style="padding-left:12px;">
           <span style="display:inline-block;padding:5px 11px;border-radius:999px;background:${accent};color:${onAccent};font-size:11px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;white-space:nowrap;">${escapeHtml(badge)}</span>
         </td>`
      : '';

    const subtitleHtml = subtitle
      ? `<div style="margin-top:6px;font-size:13px;line-height:1.5;color:${palette.textSecondary};">${escapeHtml(subtitle)}</div>`
      : '';

    const introHtml = bodyHtml != null && String(bodyHtml).trim()
      ? `<div style="margin:0 0 18px;font-size:14px;line-height:1.6;color:${palette.textSecondary};">${bodyHtml}</div>`
      : (bodyText && String(bodyText).trim()
        ? `<div style="margin:0 0 18px;font-size:14px;line-height:1.6;color:${palette.textSecondary};">${escapeHtml(bodyText).replace(/\r?\n/g, '<br>')}</div>`
        : '');

    const cleanStats = Array.isArray(stats) ? stats.filter((s) => s && (s.label || s.value)).slice(0, 4) : [];
    const statsHtml = cleanStats.length
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;border-collapse:separate;border-spacing:8px 0;">
           <tr>
             ${cleanStats.map((s) => `
               <td width="${Math.floor(100 / cleanStats.length)}%" valign="top" style="background:${palette.tileBg};border:1px solid ${palette.tileBorder};border-radius:10px;padding:12px 10px;text-align:center;">
                 <div style="font-size:20px;font-weight:700;color:${accent};line-height:1.2;">${escapeHtml(s.value ?? '0')}</div>
                 <div style="margin-top:4px;font-size:10px;font-weight:600;letter-spacing:0.5px;text-transform:uppercase;color:${palette.textMuted};">${escapeHtml(s.label ?? '')}</div>
               </td>`).join('')}
           </tr>
         </table>`
      : '';

    const fieldRows = [];
    for (let i = 0; i < fields.length; i += 2) {
      const left = fields[i];
      const right = fields[i + 1];
      const renderFieldCell = (f, colspan = 1) => {
        const safeHref = validateEmailHref(f?.href);
        const valueHtml = safeHref
          ? `<a href="${escapeHtml(safeHref)}" style="color:${accent};text-decoration:none;font-weight:600;">${escapeHtml(f?.value ?? '—')}</a>`
          : escapeHtml(f?.value ?? '—');
        return `<td${colspan > 1 ? ` colspan="${colspan}"` : ''} width="${colspan > 1 ? '100%' : '50%'}" valign="top" style="background:${palette.tileBg};border:1px solid ${palette.tileBorder};border-radius:10px;padding:11px 14px;">
          <div style="font-size:10px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;color:${palette.textMuted};margin-bottom:4px;">${escapeHtml(f?.label ?? '')}</div>
          <div style="font-size:13px;font-weight:600;line-height:1.4;color:${palette.textPrimary};word-break:break-word;">${valueHtml}</div>
        </td>`;
      };
      if (right) {
        fieldRows.push(`<tr>${renderFieldCell(left)}${renderFieldCell(right)}</tr>`);
      } else {
        fieldRows.push(`<tr>${renderFieldCell(left, 2)}</tr>`);
      }
    }
    const fieldsGridHtml = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;border-collapse:separate;border-spacing:8px;">
      ${fieldRows.join('')}
    </table>`;

    const notesHtml = notes && String(notes).trim()
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px;">
           <tr>
             <td style="background:${palette.wellBg};border:1px solid ${palette.tileBorder};border-left:3px solid ${accent};border-radius:8px;padding:12px 16px;">
               <div style="font-size:10px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;color:${palette.textMuted};margin-bottom:6px;">Notes / Message</div>
               <div style="font-size:13px;line-height:1.6;color:${palette.textSecondary};word-break:break-word;">${escapeHtml(notes).replace(/\r?\n/g, '<br>')}</div>
             </td>
           </tr>
         </table>`
      : '';

    const validButtons = Array.isArray(ctaButtons)
      ? ctaButtons
          .map((b) => ({
            label: String(b?.label ?? '').trim(),
            href: validateEmailHref(b?.href),
            variant: b?.variant === 'secondary' ? 'secondary' : 'primary'
          }))
          .filter((b) => b.label && b.href)
      : [];
    const buttonsHtml = validButtons.length
      ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:4px 0 4px;">
           <tr>
             ${validButtons.map((b, idx) => {
               const btnStyle = b.variant === 'secondary'
                 ? `background:${palette.tileBg};color:${palette.textPrimary};border:1px solid ${palette.cardBorder};`
                 : `background:${accent};color:${onAccent};border:1px solid ${accent};`;
               const padLeft = idx === 0 ? '0' : '8px';
               return `<td style="padding-left:${padLeft};padding-bottom:8px;">
                 <a href="${escapeHtml(b.href)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 16px;border-radius:8px;font-size:13px;font-weight:600;line-height:1.2;text-decoration:none;${btnStyle}">${escapeHtml(b.label)}</a>
               </td>`;
             }).join('')}
           </tr>
         </table>`
      : '';

    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:28px 12px;background:${palette.outerBg};font-family:${fontStack};color:${palette.textPrimary};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:${palette.cardBg};border:1px solid ${palette.cardBorder};border-radius:14px;overflow:hidden;">
    <tr>
      <td style="height:4px;background:${accent};font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr>
      <td style="padding:22px 24px 18px;border-bottom:1px solid ${palette.divider};">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td valign="top">
              <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${accent};">${safeSchool}</div>
              <h1 style="margin:6px 0 0;font-size:21px;font-weight:700;line-height:1.3;font-family:${fontStack};color:${palette.textPrimary};">${safeTitle}</h1>
              ${subtitleHtml}
            </td>
            ${badgeHtml}
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 20px 18px;">
        ${introHtml}
        ${statsHtml}
        ${fieldsGridHtml}
        ${notesHtml}
        ${buttonsHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;background:${palette.footerBg};border-top:1px solid ${palette.divider};font-size:12px;line-height:1.5;color:${palette.textMuted};">
        ${safeFooter}
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  const contentHtml = bodyHtml != null ? bodyHtml : escapeHtml(bodyText || '').replace(/\r?\n/g, '<br>');
  const headerAccent = validateAccentHex(accentHex, '#1b4332');
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f3edde;font-family:Georgia,'Times New Roman',serif;color:#1f2933;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#fffdf7;border:1px solid #d9cfb8;border-radius:6px;overflow:hidden;">
    <tr>
      <td style="background:${headerAccent};padding:20px 28px;color:#f3edde;">
        <div style="font-size:12px;letter-spacing:1.2px;text-transform:uppercase;opacity:0.85;">${safeSchool}</div>
        <h1 style="margin:6px 0 0;font-size:20px;font-weight:normal;font-family:Georgia,'Times New Roman',serif;color:#ffffff;">${safeTitle}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;font-size:15px;line-height:1.65;color:#24302a;">
        ${contentHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:14px 28px;background:#f3edde;border-top:1px solid #e2d8c3;font-size:12px;color:#4f5d55;">
        ${safeFooter}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function defaultEventRouting() {
  return [
    ['attendance_absent', ['in_app', 'whatsapp', 'sms'], true],
    ['fee_due', ['in_app', 'email', 'whatsapp'], true],
    ['fee_receipt', ['in_app', 'email', 'whatsapp'], true],
    ['hall_ticket', ['in_app', 'email', 'whatsapp'], true],
    ['bus_delay', ['in_app', 'whatsapp', 'sms'], true],
    ['hostel_outpass', ['in_app', 'whatsapp', 'sms'], true],
    ['notice', ['in_app', 'email'], true],
    ['ptm', ['in_app', 'email', 'whatsapp'], true],
    ['principal_digest', ['in_app', 'email'], true]
  ];
}

function defaultTemplates() {
  return [
    // attendance_absent (en + te)
    ['attendance_absent', 'email', 'en', 'Attendance Absent (Email)', 'Absence Alert: {{studentName}} ({{date}})', 'Namaste Guardian,\n\n{{studentName}} of Class {{className}} was marked absent on {{date}} at {{schoolName}}.\n\nIf this was planned, please inform the class teacher through the parent portal.\n\nRegards,\n{{schoolName}}', '', ''],
    ['attendance_absent', 'whatsapp', 'en', 'Attendance Absent (WhatsApp)', '', '*Absence Alert — {{schoolName}}*\nNamaste Guardian, {{studentName}} (Class {{className}}) was marked absent on {{date}}. Please update the class teacher if leave was planned.', 'attendance_absent_en', ''],
    ['attendance_absent', 'sms', 'en', 'Attendance Absent (SMS)', '', '{{schoolName}}: {{studentName}} (Class {{className}}) was marked absent on {{date}}. Contact class teacher if planned.', '', ''],
    ['attendance_absent', 'email', 'te', 'Attendance Absent (Telugu Email)', 'హాజరు సమాచారం: {{studentName}} ({{date}})', 'నమస్కారం తల్లిదండ్రులు,\n\n{{schoolName}} లో {{className}} తరగతి విద్యార్థి {{studentName}} తేదీ {{date}} న హాజరు కాలేదు.\n\nముందస్తు సెలవు అయితే దయచేసి తరగతి ఉపాధ్యాయులకు తెలియజేయండి.\n\nఇట్లు,\n{{schoolName}}', '', ''],
    ['attendance_absent', 'whatsapp', 'te', 'Attendance Absent (Telugu WhatsApp)', '', '*హాజరు సమాచారం — {{schoolName}}*\nనమస్కారం, {{className}} తరగతి {{studentName}} తేదీ {{date}} న హాజరు కాలేదు. దయచేసి తరగతి ఉపాధ్యాయులకు తెలియజేయండి.', 'attendance_absent_te', ''],
    ['attendance_absent', 'sms', 'te', 'Attendance Absent (Telugu SMS)', '', '{{schoolName}}: {{studentName}} ({{className}}) {{date}} న హాజరు కాలేదు. దయచేసి ఉపాధ్యాయులను సంప్రదించండి.', '', ''],
    // fee_due (en + te)
    ['fee_due', 'email', 'en', 'Fee Due Reminder (Email)', 'Term Fee Reminder: {{studentName}} — Rs. {{amount}}', 'Namaste Guardian,\n\nA friendly reminder that term fee of Rs. {{amount}} is pending for {{studentName}} (Class {{className}}) at {{schoolName}} as of {{date}}.\n\nYou may pay directly via UPI: {{upiId}} or through the school accounts desk.\n\nThank you,\n{{schoolName}}', '', ''],
    ['fee_due', 'whatsapp', 'en', 'Fee Due Reminder (WhatsApp)', '', '*Fee Reminder — {{schoolName}}*\nRs. {{amount}} term fee is due for {{studentName}} (Class {{className}}) as of {{date}}.\nPay via UPI: {{upiId}}', 'fee_due_en', ''],
    ['fee_due', 'sms', 'en', 'Fee Due Reminder (SMS)', '', '{{schoolName}}: Fee of Rs.{{amount}} due for {{studentName}} ({{className}}) on {{date}}. Pay via UPI {{upiId}}.', '', ''],
    ['fee_due', 'email', 'te', 'Fee Due Reminder (Telugu Email)', 'ఫీజు రిమైండర్: {{studentName}} — రూ. {{amount}}', 'నమస్కారం తల్లిదండ్రులు,\n\n{{schoolName}} లో {{className}} తరగతి {{studentName}} కోసం రూ. {{amount}} ఫీజు పెండింగ్ లో ఉంది (తేదీ: {{date}}).\n\nUPI ద్వారా చెల్లించండి: {{upiId}}\n\nధన్యవాదాలు,\n{{schoolName}}', '', ''],
    ['fee_due', 'whatsapp', 'te', 'Fee Due Reminder (Telugu WhatsApp)', '', '*ఫీజు రిమైండర్ — {{schoolName}}*\n{{studentName}} ({{className}}) ఫీజు రూ. {{amount}} పెండింగ్ లో ఉంది. UPI: {{upiId}} ద్వారా చెల్లించవచ్చు.', 'fee_due_te', ''],
    ['fee_due', 'sms', 'te', 'Fee Due Reminder (Telugu SMS)', '', '{{schoolName}}: {{studentName}} ({{className}}) ఫీజు రూ.{{amount}} బాకీ ఉంది. UPI: {{upiId}}.', '', ''],
    // fee_receipt
    ['fee_receipt', 'email', 'en', 'Fee Receipt (Email)', 'Fee Receipt {{receiptNo}}: {{studentName}} — Rs. {{amount}}', 'Namaste Guardian,\n\nWe have received Rs. {{amount}} towards fees for {{studentName}} (Class {{className}}) on {{date}}.\n\nReceipt No: {{receiptNo}}\nUPI Ref: {{upiId}}\n\nThank you for your prompt payment.\n{{schoolName}}', '', ''],
    ['fee_receipt', 'whatsapp', 'en', 'Fee Receipt (WhatsApp)', '', '*Fee Receipt — {{schoolName}}*\nReceived Rs. {{amount}} for {{studentName}} (Class {{className}}) on {{date}}. Receipt No: {{receiptNo}}.', 'fee_receipt_en', ''],
    ['fee_receipt', 'sms', 'en', 'Fee Receipt (SMS)', '', '{{schoolName}}: Received Rs.{{amount}} for {{studentName}} ({{className}}) on {{date}}. Receipt: {{receiptNo}}.', '', ''],
    // hall_ticket
    ['hall_ticket', 'email', 'en', 'Hall Ticket Issued (Email)', 'Exam Hall Ticket Ready: {{studentName}} — {{examName}}', 'Namaste Guardian,\n\nThe hall ticket for {{examName}} is now ready for {{studentName}} (Class {{className}}). Examination begins on {{date}}.\n\nPlease download and verify student details from the portal before the exam day.\n\nRegards,\n{{schoolName}}', '', ''],
    ['hall_ticket', 'whatsapp', 'en', 'Hall Ticket Issued (WhatsApp)', '', '*Hall Ticket Ready — {{schoolName}}*\n{{studentName}} (Class {{className}}) hall ticket for {{examName}} starting {{date}} is available on the portal.', 'hall_ticket_en', ''],
    ['hall_ticket', 'sms', 'en', 'Hall Ticket Issued (SMS)', '', '{{schoolName}}: Hall ticket ready for {{studentName}} ({{className}}) - {{examName}} from {{date}}. Download on portal.', '', ''],
    // bus_delay
    ['bus_delay', 'email', 'en', 'School Bus Delay (Email)', 'Transport Update: Route {{route}} delayed', 'Namaste Guardian,\n\nSchool bus on Route {{route}} (Stop: {{stop}}) is running late by approximately {{delayMins}} minutes on {{date}} due to traffic conditions.\n\nThank you for your patience.\n{{schoolName}} Transport Desk', '', ''],
    ['bus_delay', 'whatsapp', 'en', 'School Bus Delay (WhatsApp)', '', '*Bus Alert — {{schoolName}}*\nRoute {{route}} (Stop: {{stop}}) is delayed by ~{{delayMins}} mins on {{date}}. Please wait safely at the stop.', 'bus_delay_en', ''],
    ['bus_delay', 'sms', 'en', 'School Bus Delay (SMS)', '', '{{schoolName}}: Bus Route {{route}} (stop {{stop}}) delayed by {{delayMins}} mins on {{date}}.', '', ''],
    // hostel_outpass
    ['hostel_outpass', 'email', 'en', 'Hostel Outpass (Email)', 'Hostel Outpass Update: {{studentName}} ({{date}})', 'Namaste Guardian,\n\nHostel outpass OTP for {{studentName}} (Class {{className}}) on {{date}} is {{otp}}.\n\nPlease share this OTP only with authorized school hostel staff.\n\nRegards,\n{{schoolName}} Hostel Warden', '', ''],
    ['hostel_outpass', 'whatsapp', 'en', 'Hostel Outpass (WhatsApp)', '', '*Hostel Outpass — {{schoolName}}*\nStudent: {{studentName}} (Class {{className}})\nDate: {{date}}\nApproval OTP: {{otp}}\nDo not share with unauthorized persons.', 'hostel_outpass_en', ''],
    ['hostel_outpass', 'sms', 'en', 'Hostel Outpass (SMS)', '', '{{schoolName}} Hostel: Outpass OTP for {{studentName}} ({{date}}) is {{otp}}. Share only with warden.', '', ''],
    // notice
    ['notice', 'email', 'en', 'School Notice (Email)', '[{{schoolName}}] Notice: {{title}}', 'Namaste,\n\n{{message}}\n\nDate: {{date}}\n\nRegards,\n{{schoolName}}', '', ''],
    ['notice', 'whatsapp', 'en', 'School Notice (WhatsApp)', '', '*Notice — {{schoolName}}*\n*{{title}}*\n{{message}}', 'school_notice_en', ''],
    ['notice', 'sms', 'en', 'School Notice (SMS)', '', '{{schoolName}} Notice: {{title}} - {{message}}', '', ''],
    // ptm
    ['ptm', 'email', 'en', 'PTM Reminder (Email)', 'PTM Reminder: {{studentName}} — {{date}}', 'Namaste Guardian,\n\nThis is a reminder for the Parent-Teacher Meeting for {{studentName}} (Class {{className}}) scheduled on {{date}} at {{slotTime}} at {{schoolName}}.\n\nWe look forward to meeting you.\n\nRegards,\n{{schoolName}}', '', ''],
    ['ptm', 'whatsapp', 'en', 'PTM Reminder (WhatsApp)', '', '*PTM Reminder — {{schoolName}}*\nParent-Teacher Meeting for {{studentName}} (Class {{className}}) is on {{date}} at {{slotTime}}. Please carry the student diary.', 'ptm_reminder_en', ''],
    ['ptm', 'sms', 'en', 'PTM Reminder (SMS)', '', '{{schoolName}}: PTM for {{studentName}} ({{className}}) on {{date}} at {{slotTime}}. Kindly attend.', '', ''],
    // principal_digest
    ['principal_digest', 'email', 'en', 'Principal Morning Digest (Email)', 'Morning Digest — {{schoolName}} ({{date}})', 'Good morning Leadership,\n\nHere is the daily operational digest for {{schoolName}} on {{date}}:\n{{message}}\n\nPlease review the dashboard for attendance, pending fees, and active alerts.\n\nRegards,\n{{schoolName}}', '', ''],
    ['principal_digest', 'whatsapp', 'en', 'Principal Morning Digest (WhatsApp)', '', '*Morning Digest — {{schoolName}} ({{date}})*\n{{message}}', 'principal_digest_en', ''],
    ['principal_digest', 'sms', 'en', 'Principal Morning Digest (SMS)', '', '{{schoolName}} Digest ({{date}}): {{message}}', '', '']
  ];
}

async function getConsentMap(tenantId, studentId) {
  if (!studentId) return {};
  const res = await pool.query(
    `SELECT channel, opted_in AS "optedIn", lang, guardian_phone AS "guardianPhone", email
     FROM comms_consent
     WHERE tenant_id = $1 AND student_id = $2`,
    [tenantId || 'TS-WARANGAL-01', String(studentId).trim()]
  );
  const map = {};
  for (const r of res.rows) {
    map[r.channel] = { optedIn: Boolean(r.optedIn), lang: r.lang || 'en', guardianPhone: r.guardianPhone || '', email: r.email || '' };
  }
  return map;
}

async function getRouting(tenantId, eventKey) {
  if (!eventKey) return { channels: ['in_app', 'email', 'whatsapp', 'sms'], enabled: true };
  const res = await pool.query(
    `SELECT channels, enabled FROM event_routing WHERE tenant_id = $1 AND event_key = $2`,
    [tenantId || 'TS-WARANGAL-01', String(eventKey).trim()]
  );
  if (res.rows.length > 0) {
    return {
      channels: Array.isArray(res.rows[0].channels) ? res.rows[0].channels : ['in_app'],
      enabled: Boolean(res.rows[0].enabled)
    };
  }
  const def = defaultEventRouting().find(([k]) => k === eventKey);
  if (def) return { channels: def[1], enabled: def[2] };
  return { channels: ['in_app', 'email', 'whatsapp', 'sms'], enabled: true };
}

async function getTemplate(tenantId, eventKey, channel, lang = 'en') {
  const effectiveTenant = tenantId || 'TS-WARANGAL-01';
  const effectiveLang = lang || 'en';
  const res = await pool.query(
    `SELECT event_key, channel, lang, name, body, subject, wa_template_name, dlt_template_id
     FROM message_templates
     WHERE event_key = $1 AND channel = $2
       AND tenant_id IN ($3, 'TS-WARANGAL-01')
       AND lang IN ($4, 'en')
     ORDER BY (tenant_id = $3) DESC, (lang = $4) DESC
     LIMIT 1`,
    [eventKey, channel, effectiveTenant, effectiveLang]
  );
  return res.rows[0] || null;
}

async function resolveRecipients({
  targetRole,
  targetUsername,
  studentId,
  recipientEmail,
  recipientPhone,
  channels = ['email', 'whatsapp', 'sms']
}) {
  const chSet = new Set((Array.isArray(channels) ? channels : []).map((c) => String(c).toLowerCase()));
  const needEmail = chSet.has('email');
  const needPhone = chSet.has('whatsapp') || chSet.has('sms');

  const emails = new Map();
  const phones = new Map();

  if (needEmail && recipientEmail && String(recipientEmail).includes('@')) {
    emails.set(String(recipientEmail).trim(), 'Guardian');
  }
  if (needPhone && recipientPhone) {
    const norm = normalizePhone(recipientPhone);
    if (norm) phones.set(norm, 'Guardian');
  }

  const lookupEmail = needEmail && emails.size === 0;
  const lookupPhone = needPhone && phones.size === 0;

  if (lookupEmail || lookupPhone) {
    const qs = new URLSearchParams();
    if (studentId) qs.set('studentId', String(studentId).trim());
    if (targetUsername) qs.set('username', String(targetUsername).trim());
    if (!studentId && !targetUsername && targetRole && targetRole !== 'All') {
      qs.set('role', String(targetRole).trim());
    }
    if ([...qs.keys()].length > 0) {
      try {
        const internalJwt = jwt.sign(
          { username: 'alerts-notification-service', role: 'Principal', tenantId: 'TS-WARANGAL-01', jti: crypto.randomUUID() },
          JWT_SECRET,
          { expiresIn: '5m' }
        );
        const resp = await fetch(`${AUTH_URL}/contacts?${qs.toString()}`, {
          headers: { Authorization: `Bearer ${internalJwt}` },
          signal: AbortSignal.timeout(5000)
        });
        if (resp.ok) {
          const data = await resp.json();
          for (const c of data.contacts || []) {
            if (lookupEmail && c.email && String(c.email).includes('@')) {
              emails.set(String(c.email).trim(), c.fullName || c.username);
            }
            if (lookupPhone) {
              const norm = normalizePhone(c.guardianPhone);
              if (norm) {
                phones.set(norm, c.fullName || c.username);
              }
            }
          }
        } else {
          console.warn(`Contact resolution failed: HTTP ${resp.status}`);
        }
      } catch (err) {
        console.warn('Contact resolution error:', err.message);
      }
    }
  }

  return {
    emails: [...emails.entries()].map(([address, name]) => ({ address, name })).slice(0, 20),
    phones: [...phones.entries()].map(([number, name]) => ({ number, name })).slice(0, 20)
  };
}

async function recordDelivery(entry) {
  const eventKey = entry.eventKey ? String(entry.eventKey).trim() : '';
  const lang = entry.lang ? String(entry.lang).trim() : 'en';
  if (entry.deliveryId) {
    const upd = await pool.query(
      `UPDATE notification_deliveries
       SET status = $1, provider = $2, provider_ref = $3, error_message = $4, payload_preview = $5,
           event_key = CASE WHEN $7 <> '' THEN $7 ELSE event_key END,
           lang = CASE WHEN $8 <> '' THEN $8 ELSE lang END,
           attempts = attempts + 1,
           next_retry_at = CASE WHEN $1 = 'failed' AND attempts + 1 < 5
             THEN NOW() + (INTERVAL '60 seconds' * POWER(2, attempts)) ELSE NULL END
       WHERE id = $6
       RETURNING id, notification_id AS "notificationId", channel, recipient, recipient_name AS "recipientName",
                 status, provider, provider_ref AS "providerRef", error_message AS "errorMessage",
                 payload_preview AS "payloadPreview", event_key AS "eventKey", lang, created_at AS "createdAt"`,
      [
        entry.status,
        entry.provider || '',
        entry.providerRef || '',
        entry.errorMessage || '',
        String(entry.payloadPreview || '').slice(0, 240),
        entry.deliveryId,
        eventKey,
        entry.lang ? lang : ''
      ]
    );
    return upd.rows[0];
  }
  const res = await pool.query(
    `INSERT INTO notification_deliveries
       (notification_id, channel, recipient, recipient_name, status, provider, provider_ref, error_message, payload_preview, event_key, lang, attempts, next_retry_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1, CASE WHEN $5 = 'failed' THEN NOW() + INTERVAL '60 seconds' ELSE NULL END)
     RETURNING id, notification_id AS "notificationId", channel, recipient, recipient_name AS "recipientName",
               status, provider, provider_ref AS "providerRef", error_message AS "errorMessage",
               payload_preview AS "payloadPreview", event_key AS "eventKey", lang, created_at AS "createdAt"`,
    [
      entry.notificationId || null,
      entry.channel,
      entry.recipient,
      entry.recipientName || '',
      entry.status,
      entry.provider || '',
      entry.providerRef || '',
      entry.errorMessage || '',
      String(entry.payloadPreview || '').slice(0, 240),
      eventKey,
      lang
    ]
  );
  return res.rows[0];
}

async function dispatchEmail(cfgRow, recipient, title, message, notificationId, deliveryId = null, options = {}) {
  const cfg = cfgRow?.config || {};
  const opts = options && typeof options === 'object' ? options : {};
  const eventKey = opts.eventKey || '';
  const lang = opts.lang || 'en';
  const subject = String(opts.subject || `[School OS Enterprise] ${title}`).replace(/[\r\n]+/g, ' ').trim();
  const textBody = opts.text || `${title}\n\n${message}\n\n— School OS Enterprise`;
  const preview = `${subject || title}: ${message}`;
  if (!cfgRow?.enabled) {
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'email',
      recipient: recipient.address,
      recipientName: recipient.name,
      status: 'skipped',
      provider: cfgRow?.provider || 'smtp',
      errorMessage: 'Email channel disabled',
      payloadPreview: preview,
      eventKey,
      lang
    });
  }
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'email',
      recipient: recipient.address,
      recipientName: recipient.name,
      status: 'sandbox',
      provider: 'smtp',
      providerRef: `sandbox-email-${Date.now()}`,
      payloadPreview: preview,
      eventKey,
      lang
    });
  }
  try {
    const transporter = getMailTransporter(cfg);
    const mailPayload = {
      from: cfg.from || cfg.user,
      to: recipient.address,
      subject,
      text: textBody,
      html: opts.html || buildEmailHtml({ title: title || subject, bodyText: message || opts.text || '' })
    };
    const info = await transporter.sendMail(mailPayload);
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'email',
      recipient: recipient.address,
      recipientName: recipient.name,
      status: 'sent',
      provider: 'smtp',
      providerRef: info.messageId || 'smtp-ok',
      payloadPreview: preview,
      eventKey,
      lang
    });
  } catch (err) {
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'email',
      recipient: recipient.address,
      recipientName: recipient.name,
      status: 'failed',
      provider: 'smtp',
      errorMessage: err.message,
      payloadPreview: preview,
      eventKey,
      lang
    });
  }
}

async function dispatchWhatsApp(cfgRow, recipient, title, message, notificationId, deliveryId = null, options = {}) {
  const cfg = cfgRow?.config || {};
  const opts = options && typeof options === 'object' ? options : {};
  const eventKey = opts.eventKey || '';
  const lang = opts.lang || 'en';
  const provider = cfgRow?.provider || 'meta-cloud-api';
  const textBody = opts.rawBody || `*${title}*\n${message}\n— School OS Enterprise`;
  if (!cfgRow?.enabled) {
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'whatsapp',
      recipient: recipient.number,
      recipientName: recipient.name,
      status: 'skipped',
      provider,
      errorMessage: 'WhatsApp channel disabled',
      payloadPreview: textBody,
      eventKey,
      lang
    });
  }
  if (provider === 'webhook' && cfg.webhookUrl) {
    try {
      const r = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({ to: recipient.number, name: recipient.name, title, message, text: textBody })
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return recordDelivery({
      deliveryId,
        notificationId,
        channel: 'whatsapp',
        recipient: recipient.number,
        recipientName: recipient.name,
        status: 'sent',
        provider: 'whatsapp-webhook',
        providerRef: `webhook-${Date.now()}`,
        payloadPreview: textBody,
        eventKey,
        lang
      });
    } catch (err) {
      return recordDelivery({
      deliveryId,
        notificationId,
        channel: 'whatsapp',
        recipient: recipient.number,
        recipientName: recipient.name,
        status: 'failed',
        provider: 'whatsapp-webhook',
        errorMessage: err.message,
        payloadPreview: textBody,
        eventKey,
        lang
      });
    }
  }
  if (!cfg.phoneNumberId || !cfg.accessToken) {
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'whatsapp',
      recipient: recipient.number,
      recipientName: recipient.name,
      status: 'sandbox',
      provider: 'meta-cloud-api',
      providerRef: `sandbox-wa-${Date.now()}`,
      payloadPreview: textBody,
      eventKey,
      lang
    });
  }
  try {
    const version = cfg.apiVersion || 'v21.0';
    const toDigits = recipient.number.replace(/[^0-9]/g, '');
    const tplName = opts.waTemplateName || cfg.templateName;
    const tplLang = opts.lang || cfg.templateLang || 'en';
    const waPayload = tplName
      ? {
          messaging_product: 'whatsapp',
          to: toDigits,
          type: 'template',
          template: {
            name: tplName,
            language: { code: tplLang },
            components: [{ type: 'body', parameters: [{ type: 'text', text: (opts.rawBody || `${title}: ${message}`).slice(0, 500) }] }]
          }
        }
      : {
          messaging_product: 'whatsapp',
          to: toDigits,
          type: 'text',
          text: { preview_url: false, body: textBody }
        };
    const r = await fetch(`https://graph.facebook.com/${version}/${cfg.phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.accessToken}`
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify(waPayload)
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body?.error?.message || `Meta API HTTP ${r.status}`);
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'whatsapp',
      recipient: recipient.number,
      recipientName: recipient.name,
      status: 'sent',
      provider: 'meta-cloud-api',
      providerRef: body?.messages?.[0]?.id || 'meta-ok',
      payloadPreview: textBody,
      eventKey,
      lang
    });
  } catch (err) {
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'whatsapp',
      recipient: recipient.number,
      recipientName: recipient.name,
      status: 'failed',
      provider: 'meta-cloud-api',
      errorMessage: err.message,
      payloadPreview: textBody,
      eventKey,
      lang
    });
  }
}

async function dispatchSms(cfgRow, recipient, title, message, notificationId, deliveryId = null, options = {}) {
  const cfg = cfgRow?.config || {};
  const opts = options && typeof options === 'object' ? options : {};
  const eventKey = opts.eventKey || '';
  const lang = opts.lang || 'en';
  const provider = cfgRow?.provider || 'msg91';
  const smsText = (opts.rawBody || `[School OS] ${title}: ${message}`).slice(0, 320);
  const dltId = opts.dltTemplateId || cfg.dltTeId || '';
  if (!cfgRow?.enabled) {
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'sms',
      recipient: recipient.number,
      recipientName: recipient.name,
      status: 'skipped',
      provider,
      errorMessage: 'SMS channel disabled',
      payloadPreview: smsText,
      eventKey,
      lang
    });
  }
  if (!cfg.apiKey && !cfg.webhookUrl) {
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'sms',
      recipient: recipient.number,
      recipientName: recipient.name,
      status: 'sandbox',
      provider,
      providerRef: `sandbox-sms-${Date.now()}`,
      payloadPreview: smsText,
      eventKey,
      lang
    });
  }
  try {
    if (provider === 'webhook' && cfg.webhookUrl) {
      const r = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({ to: recipient.number, message: smsText, senderId: cfg.senderId, dltTeId: dltId })
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return recordDelivery({
      deliveryId,
        notificationId,
        channel: 'sms',
        recipient: recipient.number,
        recipientName: recipient.name,
        status: 'sent',
        provider: 'sms-webhook',
        providerRef: `webhook-${Date.now()}`,
        payloadPreview: smsText,
        eventKey,
        lang
      });
    }
    if (provider === 'fast2sms') {
      const num10 = recipient.number.replace(/[^0-9]/g, '').slice(-10);
      const r = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: cfg.apiKey,
          'Content-Type': 'application/json'
        },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          route: dltId ? 'dlt' : 'q',
          sender_id: cfg.senderId || 'SCHLOS',
          message: dltId || smsText,
          variables_values: dltId ? `${title}|${message}`.slice(0, 120) : undefined,
          numbers: num10
        })
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || body.return === false) throw new Error(body.message || `Fast2SMS HTTP ${r.status}`);
      return recordDelivery({
      deliveryId,
        notificationId,
        channel: 'sms',
        recipient: recipient.number,
        recipientName: recipient.name,
        status: 'sent',
        provider: 'fast2sms',
        providerRef: body.request_id || 'fast2sms-ok',
        payloadPreview: smsText,
        eventKey,
        lang
      });
    }
    // MSG91 Flow / v5 API
    const mobile = recipient.number.replace(/[^0-9]/g, '');
    const r = await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST',
      headers: {
        authkey: cfg.apiKey,
        'Content-Type': 'application/json'
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        template_id: cfg.flowId || dltId || '',
        sender: cfg.senderId || 'SCHLOS',
        short_url: '0',
        mobiles: mobile,
        VAR1: title,
        VAR2: message
      })
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok || body.type === 'error') throw new Error(body.message || `MSG91 HTTP ${r.status}`);
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'sms',
      recipient: recipient.number,
      recipientName: recipient.name,
      status: 'sent',
      provider: 'msg91',
      providerRef: body.request_id || 'msg91-ok',
      payloadPreview: smsText,
      eventKey,
      lang
    });
  } catch (err) {
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'sms',
      recipient: recipient.number,
      recipientName: recipient.name,
      status: 'failed',
      provider,
      errorMessage: err.message,
      payloadPreview: smsText,
      eventKey,
      lang
    });
  }
}

async function dispatchMultiChannel({
  notificationId,
  channels = [],
  title,
  message,
  targetRole,
  targetUsername,
  studentId,
  recipientEmail,
  recipientPhone,
  eventKey = '',
  tenantId = 'TS-WARANGAL-01',
  vars = null,
  emailTemplate = null
}) {
  let cleanChannels = [...new Set((Array.isArray(channels) ? channels : []).map((c) => String(c).toLowerCase()))]
    .filter((c) => ['email', 'whatsapp', 'sms'].includes(c));
  if (cleanChannels.length === 0) return [];

  const cleanEventKey = eventKey ? String(eventKey).trim() : '';
  const effectiveTenant = tenantId ? String(tenantId).trim() : 'TS-WARANGAL-01';
  const safeEmailTpl = sanitizeEmailTemplateData(emailTemplate);

  if (cleanEventKey) {
    const routing = await getRouting(effectiveTenant, cleanEventKey);
    if (!routing.enabled) return [];
    const allowedExternal = new Set(
      (routing.channels || [])
        .map((c) => String(c).toLowerCase())
        .filter((c) => ['email', 'whatsapp', 'sms'].includes(c))
    );
    cleanChannels = cleanChannels.filter((c) => allowedExternal.has(c));
    if (cleanChannels.length === 0) return [];
  }

  const [cfgMap, recips, consentMap] = await Promise.all([
    getChannelConfigMap(effectiveTenant),
    resolveRecipients({ targetRole, targetUsername, studentId, recipientEmail, recipientPhone, channels: cleanChannels }),
    cleanEventKey && studentId ? getConsentMap(effectiveTenant, studentId) : Promise.resolve({})
  ]);

  const baseVars = cleanEventKey
    ? {
        title,
        message,
        schoolName: (vars && vars.schoolName) || 'School OS Enterprise',
        date: new Date().toISOString().slice(0, 10),
        ...(vars && typeof vars === 'object' ? vars : {})
      }
    : null;

  const deliveries = [];
  if (cleanChannels.includes('email')) {
    const hasCardTpl = Boolean(safeEmailTpl && safeEmailTpl.fields.length > 0);
    for (const r of recips.emails) {
      if (cleanEventKey) {
        const consent = consentMap.email;
        if (consent && consent.optedIn === false) {
          deliveries.push(await recordDelivery({
            notificationId,
            channel: 'email',
            recipient: r.address,
            recipientName: r.name,
            status: 'skipped',
            provider: cfgMap.email?.provider || 'smtp',
            errorMessage: 'Opted out',
            payloadPreview: `${title}: ${message}`,
            eventKey: cleanEventKey,
            lang: consent.lang || 'en'
          }));
          continue;
        }
        const preferredLang = (consent && consent.lang) || (baseVars && baseVars.lang) || 'en';
        const tpl = await getTemplate(effectiveTenant, cleanEventKey, 'email', preferredLang);
        const renderedSubject = (hasCardTpl && safeEmailTpl.subject)
          ? safeEmailTpl.subject
          : (tpl && tpl.subject ? renderTemplate(tpl.subject, baseVars) : `[School OS Enterprise] ${title}`);
        const renderedBody = tpl ? renderTemplate(tpl.body, baseVars) : message;
        const bodyHtml = tpl
          ? renderTemplateEscapedHtml(tpl.body, baseVars)
          : escapeHtml(message).replace(/\r?\n/g, '<br>');
        const html = hasCardTpl
          ? buildEmailHtml({
              title: safeEmailTpl.title || renderedSubject,
              bodyText: safeEmailTpl.introText || '',
              schoolName: safeEmailTpl.schoolName || baseVars.schoolName,
              accentHex: safeEmailTpl.accentHex,
              themeMode: safeEmailTpl.themeMode,
              subtitle: safeEmailTpl.subtitle,
              badge: safeEmailTpl.badge,
              fields: safeEmailTpl.fields,
              notes: safeEmailTpl.notes,
              stats: safeEmailTpl.stats,
              ctaButtons: safeEmailTpl.ctaButtons,
              footerNote: safeEmailTpl.footerNote
            })
          : buildEmailHtml({ title: renderedSubject, bodyHtml, schoolName: baseVars.schoolName });
        deliveries.push(await dispatchEmail(cfgMap.email, r, title, renderedBody, notificationId, null, {
          subject: renderedSubject,
          text: renderedBody,
          html,
          eventKey: cleanEventKey,
          lang: tpl?.lang || preferredLang
        }));
      } else if (hasCardTpl) {
        const cardTitle = safeEmailTpl.title || title;
        const cardSubject = safeEmailTpl.subject || `[${safeEmailTpl.schoolName || 'School OS Enterprise'}] ${cardTitle}`;
        const html = buildEmailHtml({
          title: cardTitle,
          bodyText: safeEmailTpl.introText || '',
          schoolName: safeEmailTpl.schoolName || 'School OS Enterprise',
          accentHex: safeEmailTpl.accentHex,
          themeMode: safeEmailTpl.themeMode,
          subtitle: safeEmailTpl.subtitle,
          badge: safeEmailTpl.badge,
          fields: safeEmailTpl.fields,
          notes: safeEmailTpl.notes,
          stats: safeEmailTpl.stats,
          ctaButtons: safeEmailTpl.ctaButtons,
          footerNote: safeEmailTpl.footerNote
        });
        deliveries.push(await dispatchEmail(cfgMap.email, r, cardTitle, message, notificationId, null, {
          subject: cardSubject,
          text: message,
          html
        }));
      } else {
        deliveries.push(await dispatchEmail(cfgMap.email, r, title, message, notificationId));
      }
    }
  }
  if (cleanChannels.includes('whatsapp')) {
    for (const r of recips.phones) {
      if (cleanEventKey) {
        const consent = consentMap.whatsapp;
        if (consent && consent.optedIn === false) {
          deliveries.push(await recordDelivery({
            notificationId,
            channel: 'whatsapp',
            recipient: r.number,
            recipientName: r.name,
            status: 'skipped',
            provider: cfgMap.whatsapp?.provider || 'meta-cloud-api',
            errorMessage: 'Opted out',
            payloadPreview: `${title}: ${message}`,
            eventKey: cleanEventKey,
            lang: consent.lang || 'en'
          }));
          continue;
        }
        const preferredLang = (consent && consent.lang) || (baseVars && baseVars.lang) || 'en';
        const tpl = await getTemplate(effectiveTenant, cleanEventKey, 'whatsapp', preferredLang);
        const renderedBody = tpl ? renderTemplate(tpl.body, baseVars) : undefined;
        deliveries.push(await dispatchWhatsApp(cfgMap.whatsapp, r, title, message, notificationId, null, {
          rawBody: renderedBody,
          waTemplateName: tpl?.wa_template_name || '',
          eventKey: cleanEventKey,
          lang: tpl?.lang || preferredLang
        }));
      } else {
        deliveries.push(await dispatchWhatsApp(cfgMap.whatsapp, r, title, message, notificationId));
      }
    }
  }
  if (cleanChannels.includes('sms')) {
    for (const r of recips.phones) {
      if (cleanEventKey) {
        const consent = consentMap.sms;
        if (consent && consent.optedIn === false) {
          deliveries.push(await recordDelivery({
            notificationId,
            channel: 'sms',
            recipient: r.number,
            recipientName: r.name,
            status: 'skipped',
            provider: cfgMap.sms?.provider || 'msg91',
            errorMessage: 'Opted out',
            payloadPreview: `${title}: ${message}`,
            eventKey: cleanEventKey,
            lang: consent.lang || 'en'
          }));
          continue;
        }
        const preferredLang = (consent && consent.lang) || (baseVars && baseVars.lang) || 'en';
        const tpl = await getTemplate(effectiveTenant, cleanEventKey, 'sms', preferredLang);
        const renderedBody = tpl ? renderTemplate(tpl.body, baseVars) : undefined;
        deliveries.push(await dispatchSms(cfgMap.sms, r, title, message, notificationId, null, {
          rawBody: renderedBody,
          dltTemplateId: tpl?.dlt_template_id || '',
          eventKey: cleanEventKey,
          lang: tpl?.lang || preferredLang
        }));
      } else {
        deliveries.push(await dispatchSms(cfgMap.sms, r, title, message, notificationId));
      }
    }
  }
  return deliveries;
}

async function initConnections(retries = 10) {
  while (retries > 0) {
    try {
      if (!pubClient.isOpen) await pubClient.connect();
      if (!subClient.isOpen) await subClient.connect();
      await subClient.subscribe(CHANNEL, (msg) => {
        try {
          fanoutEvent(JSON.parse(msg));
        } catch {}
      });
      await pool.query(`
        CREATE TABLE IF NOT EXISTS notifications (
          id SERIAL PRIMARY KEY,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          category TEXT DEFAULT 'General',
          severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'good', 'warn', 'bad')),
          target_role TEXT DEFAULT 'All',
          target_username TEXT DEFAULT '',
          link_href TEXT DEFAULT '/overview',
          is_read BOOLEAN DEFAULT FALSE,
          created_by TEXT DEFAULT 'system',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_notify_target ON notifications(target_role, is_read);

        CREATE TABLE IF NOT EXISTS notification_deliveries (
          id SERIAL PRIMARY KEY,
          notification_id INT REFERENCES notifications(id) ON DELETE SET NULL,
          channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'sms')),
          recipient TEXT NOT NULL,
          recipient_name TEXT DEFAULT '',
          status TEXT NOT NULL CHECK (status IN ('sent', 'sandbox', 'failed', 'skipped')),
          provider TEXT DEFAULT '',
          provider_ref TEXT DEFAULT '',
          error_message TEXT DEFAULT '',
          payload_preview TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_deliveries_created ON notification_deliveries(created_at DESC);

        CREATE TABLE IF NOT EXISTS channel_settings (
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
          channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'sms')),
          enabled BOOLEAN DEFAULT TRUE,
          provider TEXT NOT NULL,
          config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_by TEXT DEFAULT 'system',
          updated_at TIMESTAMPTZ DEFAULT NOW(),
          PRIMARY KEY (tenant_id, channel)
        );
        ALTER TABLE channel_settings ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
        DO $$
        DECLARE
          pk_name text;
          pk_cols text[];
        BEGIN
          SELECT c.conname,
                 ARRAY(
                   SELECT a.attname::text
                   FROM unnest(c.conkey) WITH ORDINALITY AS u(attnum, ord)
                   JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = u.attnum
                   ORDER BY u.ord
                 )
            INTO pk_name, pk_cols
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
          WHERE t.relname = 'channel_settings'
            AND n.nspname = current_schema()
            AND c.contype = 'p'
          LIMIT 1;

          IF pk_name IS NOT NULL AND pk_cols <> ARRAY['tenant_id', 'channel'] THEN
            EXECUTE format('ALTER TABLE channel_settings DROP CONSTRAINT %I', pk_name);
            pk_name := NULL;
          END IF;

          IF pk_name IS NULL THEN
            ALTER TABLE channel_settings ADD PRIMARY KEY (tenant_id, channel);
          END IF;
        END $$;

        CREATE TABLE IF NOT EXISTS alert_automation_rules (
          rule_key TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          description TEXT DEFAULT '',
          enabled BOOLEAN DEFAULT TRUE,
          schedule_time TEXT DEFAULT '09:45',
          channels JSONB NOT NULL DEFAULT '["in_app","whatsapp","sms"]'::jsonb,
          last_run_at TIMESTAMPTZ,
          updated_by TEXT DEFAULT 'system',
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        ALTER TABLE notifications ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
        ALTER TABLE notification_deliveries ADD COLUMN IF NOT EXISTS attempts INT NOT NULL DEFAULT 1;
        ALTER TABLE notification_deliveries ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ;
        ALTER TABLE notification_deliveries ADD COLUMN IF NOT EXISTS event_key TEXT DEFAULT '';
        ALTER TABLE notification_deliveries ADD COLUMN IF NOT EXISTS lang TEXT DEFAULT 'en';
        CREATE INDEX IF NOT EXISTS idx_deliveries_retry ON notification_deliveries(status, next_retry_at) WHERE status = 'failed';
        CREATE INDEX IF NOT EXISTS idx_deliveries_event ON notification_deliveries(event_key);

        CREATE TABLE IF NOT EXISTS message_templates (
          id SERIAL PRIMARY KEY,
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
          event_key TEXT NOT NULL,
          channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'sms')),
          lang TEXT NOT NULL DEFAULT 'en',
          name TEXT NOT NULL,
          body TEXT NOT NULL,
          subject TEXT DEFAULT '',
          wa_template_name TEXT DEFAULT '',
          dlt_template_id TEXT DEFAULT '',
          updated_by TEXT DEFAULT 'system',
          updated_at TIMESTAMPTZ DEFAULT NOW(),
          UNIQUE(tenant_id, event_key, channel, lang)
        );
        CREATE INDEX IF NOT EXISTS idx_templates_tenant_event ON message_templates(tenant_id, event_key);

        CREATE TABLE IF NOT EXISTS comms_consent (
          id SERIAL PRIMARY KEY,
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
          student_id TEXT NOT NULL,
          guardian_phone TEXT DEFAULT '',
          email TEXT DEFAULT '',
          channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'sms')),
          opted_in BOOLEAN NOT NULL DEFAULT TRUE,
          lang TEXT NOT NULL DEFAULT 'en',
          updated_by TEXT DEFAULT 'system',
          updated_at TIMESTAMPTZ DEFAULT NOW(),
          UNIQUE(tenant_id, student_id, channel)
        );
        CREATE INDEX IF NOT EXISTS idx_consent_tenant_student ON comms_consent(tenant_id, student_id);

        CREATE TABLE IF NOT EXISTS event_routing (
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
          event_key TEXT NOT NULL,
          channels JSONB NOT NULL DEFAULT '["in_app"]'::jsonb,
          enabled BOOLEAN NOT NULL DEFAULT TRUE,
          updated_by TEXT DEFAULT 'system',
          updated_at TIMESTAMPTZ DEFAULT NOW(),
          PRIMARY KEY(tenant_id, event_key)
        );
      `);

      const defaultRules = [
        ['daily_absence_digest', 'Morning Absence Parent Alert', 'Notify parents when a student is marked absent during morning roll-call', true, '09:45', ['in_app', 'whatsapp', 'sms']],
        ['fee_due_reminder', 'Term Fee Due Reminder', 'Send friendly UPI fee reminder for pending term receipts', true, '10:30', ['in_app', 'email', 'whatsapp']],
        ['ptm_reminder', 'PTM Slot Reminder', 'Remind parents and class teachers 1 day before booked PTM slots', false, '16:00', ['in_app', 'email']],
        ['principal_morning_digest', 'Principal Morning Digest', 'Daily summary of attendance, pending fees, and active alerts for school leadership', true, '08:00', ['in_app', 'email']]
      ];
      for (const [k, label, desc, enabled, sched, chs] of defaultRules) {
        await pool.query(
          `INSERT INTO alert_automation_rules (rule_key, label, description, enabled, schedule_time, channels)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb)
           ON CONFLICT (rule_key) DO NOTHING`,
          [k, label, desc, enabled, sched, JSON.stringify(chs)]
        );
      }

      for (const [eventKey, chs, enabled] of defaultEventRouting()) {
        await pool.query(
          `INSERT INTO event_routing (tenant_id, event_key, channels, enabled)
           VALUES ('TS-WARANGAL-01', $1, $2::jsonb, $3)
           ON CONFLICT (tenant_id, event_key) DO NOTHING`,
          [eventKey, JSON.stringify(chs), enabled]
        );
      }

      for (const [eventKey, channel, lang, name, subject, body, waName, dltId] of defaultTemplates()) {
        await pool.query(
          `INSERT INTO message_templates (tenant_id, event_key, channel, lang, name, subject, body, wa_template_name, dlt_template_id)
           VALUES ('TS-WARANGAL-01', $1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (tenant_id, event_key, channel, lang) DO NOTHING`,
          [eventKey, channel, lang, name, subject, body, waName, dltId]
        );
      }

      const defaults = defaultChannelConfigs();
      for (const [ch, def] of Object.entries(defaults)) {
        await pool.query(
          `INSERT INTO channel_settings (tenant_id, channel, enabled, provider, config_json)
           VALUES ('TS-WARANGAL-01', $1, $2, $3, $4::jsonb)
           ON CONFLICT (tenant_id, channel) DO NOTHING`,
          [ch, def.enabled, def.provider, JSON.stringify(def.config)]
        );
      }

      console.log('Notification DB, Redis Pub/Sub & Multi-Channel Dispatcher ready');
      return;
    } catch (err) {
      retries -= 1;
      console.error(`Notification init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to initialize alerts-notification-service');
}

let _retryInFlight = false;
async function retryFailedDeliveries() {
  if (_retryInFlight) return;
  _retryInFlight = true;
  try {
    const due = await pool.query(
      `SELECT d.id, d.channel, d.recipient, d.recipient_name, d.notification_id, d.event_key, d.lang, n.title, n.message,
              COALESCE(n.tenant_id, 'TS-WARANGAL-01') AS tenant_id
       FROM notification_deliveries d
       JOIN notifications n ON n.id = d.notification_id
       WHERE d.status = 'failed' AND d.attempts < 5 AND d.next_retry_at <= NOW()
       ORDER BY d.next_retry_at LIMIT 20`
    );
    if (!due.rows.length) return;
    const cfgCache = new Map();
    for (const d of due.rows) {
      const tId = d.tenant_id || 'TS-WARANGAL-01';
      if (!cfgCache.has(tId)) cfgCache.set(tId, await getChannelConfigMap(tId));
      const cfgMap = cfgCache.get(tId);
      const recipient = d.channel === 'email'
        ? { address: d.recipient, name: d.recipient_name }
        : { number: d.recipient, name: d.recipient_name };
      const fn = d.channel === 'email' ? dispatchEmail : d.channel === 'whatsapp' ? dispatchWhatsApp : dispatchSms;
      try {
        await fn(cfgMap[d.channel], recipient, d.title, d.message, d.notification_id, d.id, {
          eventKey: d.event_key || '',
          lang: d.lang || 'en'
        });
      } catch (e) {
        await pool.query(
          `UPDATE notification_deliveries SET attempts = attempts + 1, error_message = $1,
           next_retry_at = CASE WHEN attempts + 1 < 5 THEN NOW() + (INTERVAL '60 seconds' * POWER(2, attempts)) ELSE NULL END
           WHERE id = $2`,
          [e.message, d.id]
        );
      }
    }
    console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'info', service: 'alerts-notification-service', msg: 'delivery retry pass', retried: due.rows.length }));
  } catch (e) {
    console.error('Delivery retry worker error:', e.message);
  } finally {
    _retryInFlight = false;
  }
}

const RULE_EVENT_MAP = {
  daily_absence_digest: { eventKey: 'attendance_absent', targetRole: 'Parent' },
  fee_due_reminder: { eventKey: 'fee_due', targetRole: 'Parent' },
  ptm_reminder: { eventKey: 'ptm', targetRole: 'Parent' },
  principal_morning_digest: { eventKey: 'principal_digest', targetRole: 'Principal' }
};

let _automationInFlight = false;
async function runDueAutomation() {
  if (_automationInFlight) return;
  _automationInFlight = true;
  try {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const due = await pool.query(
      `SELECT rule_key, label, description, channels
       FROM alert_automation_rules
       WHERE enabled = TRUE
         AND schedule_time = $1
         AND (last_run_at IS NULL OR last_run_at::date < CURRENT_DATE)`,
      [hhmm]
    );
    if (!due.rows.length) return;
    const today = now.toISOString().slice(0, 10);
    for (const rule of due.rows) {
      const claimed = await pool.query(
        `UPDATE alert_automation_rules
         SET last_run_at = NOW(), updated_at = NOW()
         WHERE rule_key = $1 AND (last_run_at IS NULL OR last_run_at::date < CURRENT_DATE)
         RETURNING rule_key, label, description, channels`,
        [rule.rule_key]
      );
      if (!claimed.rows.length) continue;
      const meta = RULE_EVENT_MAP[rule.rule_key] || { eventKey: 'notice', targetRole: 'All' };
      const title = rule.label;
      const message = `${rule.description || rule.label} (${today}).`;
      const tenantId = 'TS-WARANGAL-01';
      const ins = await pool.query(
        `INSERT INTO notifications (title, message, category, severity, target_role, link_href, created_by, tenant_id)
         VALUES ($1, $2, 'Automation', 'info', $3, '/overview', 'scheduler', $4)
         RETURNING id, title, message, category, severity, target_role AS "targetRole",
                   link_href AS "linkHref", is_read AS "isRead", created_by AS "createdBy", created_at AS "createdAt"`,
        [title, message, meta.targetRole, tenantId]
      );
      const item = ins.rows[0];
      if (pubClient.isOpen) await pubClient.publish(CHANNEL, JSON.stringify(item));
      const externalChannels = (Array.isArray(rule.channels) ? rule.channels : [])
        .map((c) => String(c).toLowerCase())
        .filter((c) => c !== 'in_app');
      const deliveries = await dispatchMultiChannel({
        notificationId: item.id,
        channels: externalChannels,
        title,
        message,
        targetRole: meta.targetRole,
        eventKey: meta.eventKey,
        tenantId,
        vars: { title, message, date: today, schoolName: 'School OS Enterprise' }
      });
      console.log(JSON.stringify({
        ts: new Date().toISOString(),
        level: 'info',
        service: 'alerts-notification-service',
        msg: 'automation rule fired',
        ruleKey: rule.rule_key,
        eventKey: meta.eventKey,
        targetRole: meta.targetRole,
        scheduleTime: hhmm,
        deliveries: deliveries.length
      }));
    }
  } catch (e) {
    console.log(JSON.stringify({
      ts: new Date().toISOString(),
      level: 'error',
      service: 'alerts-notification-service',
      msg: 'automation scheduler error',
      error: e.message
    }));
  } finally {
    _automationInFlight = false;
  }
}

let _mailCacheKey = '';
let _mailTransporter = null;
function getMailTransporter(cfg) {
  const key = JSON.stringify([cfg.host, Number(cfg.port || 587), Boolean(cfg.secure), cfg.user, cfg.pass]);
  if (_mailTransporter && _mailCacheKey === key) return _mailTransporter;
  if (_mailTransporter) {
    const oldTransporter = _mailTransporter;
    if (typeof oldTransporter.close === 'function') {
      try {
        oldTransporter.close();
      } catch {}
    }
  }
  _mailCacheKey = key;
  _mailTransporter = nodemailer.createTransport({
    pool: true,
    host: cfg.host,
    port: Number(cfg.port || 587),
    secure: Boolean(cfg.secure),
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  });
  return _mailTransporter;
}

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    const pong = pubClient.isOpen ? await pubClient.ping() : 'down';
    const cfgMap = await getChannelConfigMap();
    res.json({
      status: 'ok',
      service: 'alerts-notification-service',
      db: 'connected',
      redis: pong === 'PONG' ? 'connected' : pong,
      sseClients: sseClients.size,
      channels: {
        email: sanitizePublicConfig('email', cfgMap.email || { enabled: false, provider: 'smtp', config: {} }).configured ? 'live' : 'sandbox',
        whatsapp: sanitizePublicConfig('whatsapp', cfgMap.whatsapp || { enabled: false, provider: 'meta-cloud-api', config: {} }).configured ? 'live' : 'sandbox',
        sms: sanitizePublicConfig('sms', cfgMap.sms || { enabled: false, provider: 'msg91', config: {} }).configured ? 'live' : 'sandbox'
      }
    });
  } catch (err) {
    res.status(500).json({ status: 'error', service: 'alerts-notification-service', error: err.message });
  }
});

app.get('/notifications', requireRole([]), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const decoded = req.user;
    const clauses = [`COALESCE(tenant_id, 'TS-WARANGAL-01') = $1`];
    const params = [tenantId];

    params.push(decoded.role);
    params.push(decoded.username);
    clauses.push(`(target_role = 'All' OR target_role = $2) AND (COALESCE(target_username,'') = '' OR target_username = $3)`);
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, title, message, category, severity, target_role AS "targetRole", target_username AS "targetUsername",
              link_href AS "linkHref", is_read AS "isRead", created_by AS "createdBy", created_at AS "createdAt"
       FROM notifications ${where} ORDER BY id DESC LIMIT 40`,
      params
    );
    const unreadCount = result.rows.filter((r) => !r.isRead).length;
    res.json({ notifications: result.rows, unreadCount });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load notifications', details: err.message });
  }
});

app.post('/notifications/publish', requireRole(['Principal', 'Teacher', 'Staff', 'Accountant', 'Parent']), async (req, res) => {
  try {
    const {
      title,
      message,
      category = 'General',
      severity = 'info',
      targetRole = 'All',
      targetUsername = '',
      linkHref = '/overview',
      channels = ['in_app'],
      studentId = '',
      recipientEmail = '',
      recipientPhone = '',
      eventKey = '',
      vars = null,
      emailTemplate = null,
      tenantId: bodyTenantId = ''
    } = req.body || {};
    if (!title || !message) return res.status(400).json({ error: 'title and message are required' });
    const cleanSev = ['info', 'good', 'warn', 'bad'].includes(severity) ? severity : 'info';
    const tenantId = (bodyTenantId && (req.user.role === 'Principal' || req.user.role === 'Admin'))
      ? String(bodyTenantId).trim()
      : resolveTenantId(req);

    const result = await pool.query(
      `INSERT INTO notifications (title, message, category, severity, target_role, target_username, link_href, is_read, created_by, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, $8, $9)
       RETURNING id, title, message, category, severity, target_role AS "targetRole", target_username AS "targetUsername",
                 link_href AS "linkHref", is_read AS "isRead", created_by AS "createdBy", created_at AS "createdAt"`,
      [title.trim(), message.trim(), category.trim(), cleanSev, targetRole, targetUsername, linkHref, req.user.username, tenantId]
    );
    const row = result.rows[0];
    if (pubClient.isOpen) await pubClient.publish(CHANNEL, JSON.stringify(row));

    const deliveries = await dispatchMultiChannel({
      notificationId: row.id,
      channels,
      title: row.title,
      message: row.message,
      targetRole,
      targetUsername,
      studentId,
      recipientEmail,
      recipientPhone,
      eventKey: eventKey ? String(eventKey).trim() : '',
      tenantId,
      vars: vars && typeof vars === 'object' ? vars : null,
      emailTemplate: emailTemplate && typeof emailTemplate === 'object' ? emailTemplate : null
    });

    res.status(201).json({ ...row, deliveries });
  } catch (err) {
    res.status(500).json({ error: 'Failed to publish notification', details: err.message });
  }
});

app.get('/deliveries', requireRole(['Principal', 'Teacher', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const [rowsRes, sumRes] = await Promise.all([
      pool.query(
        `SELECT id, notification_id AS "notificationId", channel, recipient, recipient_name AS "recipientName",
                status, provider, provider_ref AS "providerRef", error_message AS "errorMessage",
                payload_preview AS "payloadPreview", event_key AS "eventKey", lang, created_at AS "createdAt"
         FROM notification_deliveries ORDER BY id DESC LIMIT 80`
      ),
      pool.query(
        `SELECT status, COUNT(*)::int AS count FROM notification_deliveries GROUP BY status`
      )
    ]);
    const summary = { sent: 0, sandbox: 0, failed: 0, skipped: 0 };
    for (const r of sumRes.rows) summary[r.status] = r.count;
    res.json({ deliveries: rowsRes.rows, summary });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load deliveries', details: err.message });
  }
});

app.get('/deliveries/analytics', requireRole(['Principal', 'Teacher', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const [statusRes, channelRes, dailyRes] = await Promise.all([
      pool.query(
        `SELECT d.status, COUNT(*)::int AS count
         FROM notification_deliveries d
         LEFT JOIN notifications n ON n.id = d.notification_id
         WHERE COALESCE(n.tenant_id, 'TS-WARANGAL-01') = $1
         GROUP BY d.status`,
        [tenantId]
      ),
      pool.query(
        `SELECT d.channel,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE d.status = 'sent')::int AS sent,
                COUNT(*) FILTER (WHERE d.status = 'sandbox')::int AS sandbox,
                COUNT(*) FILTER (WHERE d.status = 'failed')::int AS failed,
                COUNT(*) FILTER (WHERE d.status = 'skipped')::int AS skipped
         FROM notification_deliveries d
         LEFT JOIN notifications n ON n.id = d.notification_id
         WHERE COALESCE(n.tenant_id, 'TS-WARANGAL-01') = $1
         GROUP BY d.channel
         ORDER BY d.channel ASC`,
        [tenantId]
      ),
      pool.query(
        `SELECT to_char(d.created_at::date, 'YYYY-MM-DD') AS day,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE d.status = 'sent')::int AS sent,
                COUNT(*) FILTER (WHERE d.status = 'sandbox')::int AS sandbox,
                COUNT(*) FILTER (WHERE d.status = 'failed')::int AS failed,
                COUNT(*) FILTER (WHERE d.status = 'skipped')::int AS skipped
         FROM notification_deliveries d
         LEFT JOIN notifications n ON n.id = d.notification_id
         WHERE COALESCE(n.tenant_id, 'TS-WARANGAL-01') = $1
           AND d.created_at >= (CURRENT_DATE - INTERVAL '6 days')
         GROUP BY d.created_at::date
         ORDER BY d.created_at::date ASC`,
        [tenantId]
      )
    ]);
    const byStatus = { sent: 0, sandbox: 0, failed: 0, skipped: 0 };
    let total = 0;
    for (const r of statusRes.rows) {
      byStatus[r.status] = r.count;
      total += r.count;
    }
    const successRate = total > 0 ? Math.round(((byStatus.sent + byStatus.sandbox) / total) * 1000) / 10 : 0;
    res.json({ total, byStatus, byChannel: channelRes.rows, last7Days: dailyRes.rows, successRate });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load delivery analytics', details: err.message });
  }
});

app.get('/templates', requireRole(['Principal', 'Teacher', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const clauses = ['tenant_id = $1'];
    const params = [tenantId];
    if (req.query.eventKey) {
      params.push(String(req.query.eventKey).trim());
      clauses.push(`event_key = $${params.length}`);
    }
    if (req.query.channel) {
      params.push(String(req.query.channel).trim().toLowerCase());
      clauses.push(`channel = $${params.length}`);
    }
    const r = await pool.query(
      `SELECT id, tenant_id AS "tenantId", event_key AS "eventKey", channel, lang, name, body, subject,
              wa_template_name AS "waTemplateName", dlt_template_id AS "dltTemplateId",
              updated_by AS "updatedBy", updated_at AS "updatedAt"
       FROM message_templates
       WHERE ${clauses.join(' AND ')}
       ORDER BY event_key ASC, channel ASC, lang ASC`,
      params
    );
    res.json({ templates: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load templates', details: err.message });
  }
});

app.post('/templates', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const {
      eventKey,
      channel,
      lang = 'en',
      name,
      body,
      subject = '',
      waTemplateName = '',
      dltTemplateId = ''
    } = req.body || {};
    const cleanEventKey = String(eventKey || '').trim();
    const cleanChannel = String(channel || '').trim().toLowerCase();
    const cleanLang = String(lang || 'en').trim().toLowerCase();
    const cleanName = String(name || '').trim();
    const cleanBody = String(body ?? '');
    if (!cleanEventKey || !cleanName || !cleanBody.trim()) {
      return res.status(400).json({ error: 'eventKey, name, and body are required' });
    }
    if (!['email', 'whatsapp', 'sms'].includes(cleanChannel)) {
      return res.status(400).json({ error: 'channel must be email, whatsapp, or sms' });
    }
    if (!['en', 'te', 'ur'].includes(cleanLang)) {
      return res.status(400).json({ error: 'lang must be en, te, or ur' });
    }
    const up = await pool.query(
      `INSERT INTO message_templates
         (tenant_id, event_key, channel, lang, name, body, subject, wa_template_name, dlt_template_id, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
       ON CONFLICT (tenant_id, event_key, channel, lang) DO UPDATE
       SET name = EXCLUDED.name,
           body = EXCLUDED.body,
           subject = EXCLUDED.subject,
           wa_template_name = EXCLUDED.wa_template_name,
           dlt_template_id = EXCLUDED.dlt_template_id,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
       RETURNING id, tenant_id AS "tenantId", event_key AS "eventKey", channel, lang, name, body, subject,
                 wa_template_name AS "waTemplateName", dlt_template_id AS "dltTemplateId",
                 updated_by AS "updatedBy", updated_at AS "updatedAt"`,
      [tenantId, cleanEventKey, cleanChannel, cleanLang, cleanName, cleanBody, String(subject || ''), String(waTemplateName || ''), String(dltTemplateId || ''), req.user.username]
    );
    res.status(201).json(up.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save template', details: err.message });
  }
});

app.delete('/templates/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid template id' });
    }
    const del = await pool.query(
      'DELETE FROM message_templates WHERE id = $1 AND tenant_id = $2 RETURNING id',
      [id, tenantId]
    );
    if (del.rows.length === 0) return res.status(404).json({ error: 'Template not found' });
    res.json({ deleted: true, id: del.rows[0].id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete template', details: err.message });
  }
});

app.get('/routing', requireRole(['Principal', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const r = await pool.query(
      `SELECT tenant_id AS "tenantId", event_key AS "eventKey", channels, enabled,
              updated_by AS "updatedBy", updated_at AS "updatedAt"
       FROM event_routing
       WHERE tenant_id = $1
       ORDER BY event_key ASC`,
      [tenantId]
    );
    res.json({ routing: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load event routing', details: err.message });
  }
});

app.put('/routing/:eventKey', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const eventKey = String(req.params.eventKey || '').trim();
    if (!eventKey) return res.status(400).json({ error: 'eventKey is required' });
    const { channels, enabled = true } = req.body || {};
    const validChannels = ['in_app', 'email', 'whatsapp', 'sms'];
    const cleanChannels = [...new Set((Array.isArray(channels) ? channels : []).map((c) => String(c).toLowerCase()))]
      .filter((c) => validChannels.includes(c));
    const up = await pool.query(
      `INSERT INTO event_routing (tenant_id, event_key, channels, enabled, updated_by, updated_at)
       VALUES ($1, $2, $3::jsonb, $4, $5, NOW())
       ON CONFLICT (tenant_id, event_key) DO UPDATE
       SET channels = EXCLUDED.channels,
           enabled = EXCLUDED.enabled,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
       RETURNING tenant_id AS "tenantId", event_key AS "eventKey", channels, enabled,
                 updated_by AS "updatedBy", updated_at AS "updatedAt"`,
      [tenantId, eventKey, JSON.stringify(cleanChannels), Boolean(enabled), req.user.username]
    );
    res.json(up.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update event routing', details: err.message });
  }
});

app.get('/consent', requireRole(['Principal', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const clauses = ['tenant_id = $1'];
    const params = [tenantId];
    if (req.query.studentId) {
      params.push(String(req.query.studentId).trim());
      clauses.push(`student_id = $${params.length}`);
    }
    const r = await pool.query(
      `SELECT id, tenant_id AS "tenantId", student_id AS "studentId",
              guardian_phone AS "guardianPhone", email, channel,
              opted_in AS "optedIn", lang, updated_by AS "updatedBy", updated_at AS "updatedAt"
       FROM comms_consent
       WHERE ${clauses.join(' AND ')}
       ORDER BY student_id ASC, channel ASC`,
      params
    );
    res.json({ consent: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load consent preferences', details: err.message });
  }
});

app.put('/consent', requireRole(['Principal', 'Staff', 'Parent']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const {
      studentId,
      channel,
      optedIn = true,
      lang = 'en',
      guardianPhone = '',
      email = ''
    } = req.body || {};
    const cleanStudentId = String(studentId || '').trim();
    const cleanChannel = String(channel || '').trim().toLowerCase();
    const cleanLang = String(lang || 'en').trim().toLowerCase();
    if (!cleanStudentId) return res.status(400).json({ error: 'studentId is required' });
    if (!['email', 'whatsapp', 'sms'].includes(cleanChannel)) {
      return res.status(400).json({ error: 'channel must be email, whatsapp, or sms' });
    }
    if (!['en', 'te', 'ur'].includes(cleanLang)) {
      return res.status(400).json({ error: 'lang must be en, te, or ur' });
    }
    if (req.user.role === 'Parent') {
      const linked = Array.isArray(req.user.linkedStudentIds) && req.user.linkedStudentIds.length
        ? req.user.linkedStudentIds
        : (req.user.linkedStudentId ? [req.user.linkedStudentId] : [req.user.username]);
      if (!linked.includes(cleanStudentId)) {
        return res.status(403).json({ error: 'Access denied: cannot update consent for another student' });
      }
    }
    const up = await pool.query(
      `INSERT INTO comms_consent
         (tenant_id, student_id, guardian_phone, email, channel, opted_in, lang, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (tenant_id, student_id, channel) DO UPDATE
       SET guardian_phone = EXCLUDED.guardian_phone,
           email = EXCLUDED.email,
           opted_in = EXCLUDED.opted_in,
           lang = EXCLUDED.lang,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
       RETURNING id, tenant_id AS "tenantId", student_id AS "studentId",
                 guardian_phone AS "guardianPhone", email, channel,
                 opted_in AS "optedIn", lang, updated_by AS "updatedBy", updated_at AS "updatedAt"`,
      [tenantId, cleanStudentId, String(guardianPhone || '').trim(), String(email || '').trim(), cleanChannel, Boolean(optedIn), cleanLang, req.user.username]
    );
    res.json(up.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update consent preferences', details: err.message });
  }
});

app.get('/channels/config', requireRole(['Principal', 'Teacher', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const cfgMap = await getChannelConfigMap(tenantId);
    res.json({
      channels: {
        email: sanitizePublicConfig('email', cfgMap.email || { enabled: true, provider: 'smtp', config: {} }),
        whatsapp: sanitizePublicConfig('whatsapp', cfgMap.whatsapp || { enabled: true, provider: 'meta-cloud-api', config: {} }),
        sms: sanitizePublicConfig('sms', cfgMap.sms || { enabled: true, provider: 'msg91', config: {} })
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load channel configuration', details: err.message });
  }
});

app.put('/channels/config', requireRole(['Principal']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { channel, enabled, provider, config } = req.body || {};
    if (!['email', 'whatsapp', 'sms'].includes(channel)) {
      return res.status(400).json({ error: 'channel must be email, whatsapp, or sms' });
    }
    const existingRes = await pool.query(
      'SELECT enabled, provider, config_json AS config FROM channel_settings WHERE tenant_id = $1 AND channel = $2',
      [tenantId, channel]
    );
    const prev = existingRes.rows[0] || { enabled: true, provider: channel === 'email' ? 'smtp' : channel === 'whatsapp' ? 'meta-cloud-api' : 'msg91', config: {} };
    const nextConfig = { ...(prev.config || {}), ...(config || {}) };
    // Preserve stored secrets if client sends empty/blank value
    for (const secretKey of ['pass', 'accessToken', 'apiKey']) {
      const incoming = config && config[secretKey];
      const isBlank = secretKey === 'pass' ? !String(incoming || '').trim() : incoming === '';
      if ((!config || isBlank) && prev.config?.[secretKey]) {
        nextConfig[secretKey] = prev.config[secretKey];
      }
    }
    if (channel === 'email') {
      nextConfig.host = String(nextConfig.host || '').trim();
      nextConfig.user = String(nextConfig.user || '').trim();
      nextConfig.from = String(nextConfig.from || '').trim();
      if (nextConfig.host.toLowerCase().includes('gmail.com') && nextConfig.pass) {
        nextConfig.pass = String(nextConfig.pass).replace(/\s+/g, '');
      }
      const port = Number(nextConfig.port || 587);
      nextConfig.port = Number.isFinite(port) && port > 0 ? port : 587;
      if (nextConfig.port === 465 && config?.secure !== false) {
        nextConfig.secure = true;
      } else {
        nextConfig.secure = Boolean(nextConfig.secure);
      }
      if (!nextConfig.from && nextConfig.user && EMAIL_REGEX.test(nextConfig.user)) {
        nextConfig.from = nextConfig.user;
      }
    }
    const nextEnabled = enabled !== undefined ? Boolean(enabled) : prev.enabled;
    const nextProvider = (provider && String(provider).trim()) || prev.provider;

    const up = await pool.query(
      `INSERT INTO channel_settings (tenant_id, channel, enabled, provider, config_json, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, NOW())
       ON CONFLICT (tenant_id, channel) DO UPDATE
       SET enabled = EXCLUDED.enabled, provider = EXCLUDED.provider, config_json = EXCLUDED.config_json,
           updated_by = EXCLUDED.updated_by, updated_at = NOW()
       RETURNING tenant_id AS "tenantId", channel, enabled, provider, config_json AS config, updated_at AS "updatedAt"`,
      [tenantId, channel, nextEnabled, nextProvider, JSON.stringify(nextConfig), req.user.username]
    );
    res.json(sanitizePublicConfig(channel, up.rows[0]));
  } catch (err) {
    res.status(500).json({ error: 'Failed to update channel configuration', details: err.message });
  }
});

app.post('/channels/test', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { channel, recipient, title = 'School OS Enterprise Test Alert', message = 'Live alert channel verification from School OS Enterprise.' } = req.body || {};
    if (!['email', 'whatsapp', 'sms'].includes(channel)) {
      return res.status(400).json({ error: 'channel must be email, whatsapp, or sms' });
    }
    if (!recipient || !String(recipient).trim()) {
      return res.status(400).json({ error: 'recipient email or phone is required' });
    }
    const cleanRecipient = String(recipient).trim();
    if (channel === 'email' && !EMAIL_REGEX.test(cleanRecipient)) {
      return res.status(400).json({ error: 'Please provide a valid recipient email address' });
    }
    const cfgMap = await getChannelConfigMap(tenantId);
    let delivery;
    if (channel === 'email') {
      delivery = await dispatchEmail(cfgMap.email, { address: cleanRecipient, name: 'Test Recipient' }, title, message, null);
    } else if (channel === 'whatsapp') {
      delivery = await dispatchWhatsApp(cfgMap.whatsapp, { number: normalizePhone(cleanRecipient), name: 'Test Recipient' }, title, message, null);
    } else {
      delivery = await dispatchSms(cfgMap.sms, { number: normalizePhone(cleanRecipient), name: 'Test Recipient' }, title, message, null);
    }
    res.status(201).json({ delivery });
  } catch (err) {
    res.status(500).json({ error: 'Test dispatch failed', details: err.message });
  }
});

app.post('/channels/send-email', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { to, toName = '', subject = '', title = '', message = '', eventKey = '', templateData = null } = req.body || {};
    const cleanTo = String(to || '').trim();
    if (!EMAIL_REGEX.test(cleanTo)) {
      return res.status(400).json({ error: 'Please provide a valid recipient email address' });
    }
    const cleanMessage = String(message ?? '').trim();
    if (!cleanMessage) {
      return res.status(400).json({ error: 'message is required' });
    }
    const cleanSubject = String(subject || title || 'School OS Enterprise').replace(/[\r\n]+/g, ' ').trim() || 'School OS Enterprise';
    const cleanTitle = String(title || cleanSubject).replace(/[\r\n]+/g, ' ').trim() || 'School OS Enterprise';
    const cleanToName = String(toName || '').trim().slice(0, 120);
    const cleanEventKey = String(eventKey || '').trim().slice(0, 80);
    const safeTpl = sanitizeEmailTemplateData(templateData);

    const cfgMap = await getChannelConfigMap(tenantId);
    const html = safeTpl
      ? buildEmailHtml({
          title: safeTpl.title || cleanTitle,
          bodyText: safeTpl.fields.length ? safeTpl.introText : cleanMessage,
          schoolName: safeTpl.schoolName || 'School OS Enterprise',
          accentHex: safeTpl.accentHex,
          themeMode: safeTpl.themeMode,
          subtitle: safeTpl.subtitle,
          badge: safeTpl.badge,
          fields: safeTpl.fields,
          notes: safeTpl.notes,
          stats: safeTpl.stats,
          ctaButtons: safeTpl.ctaButtons,
          footerNote: safeTpl.footerNote
        })
      : buildEmailHtml({ title: cleanTitle, bodyText: cleanMessage });
    const delivery = await dispatchEmail(
      cfgMap.email,
      { address: cleanTo, name: cleanToName },
      cleanTitle,
      cleanMessage,
      null,
      null,
      {
        subject: cleanSubject,
        text: `${cleanTitle}\n\n${cleanMessage}\n\n— ${safeTpl?.schoolName || 'School OS Enterprise'}`,
        html,
        eventKey: cleanEventKey
      }
    );
    res.status(201).json({ delivery });
  } catch (err) {
    res.status(500).json({ error: 'Email dispatch failed', details: err.message });
  }
});

app.patch('/notifications/read-all', requireRole([]), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    await pool.query(
      `UPDATE notifications SET is_read = TRUE
       WHERE COALESCE(tenant_id, 'TS-WARANGAL-01') = $1
         AND (target_role = 'All' OR target_role = $2)
         AND (COALESCE(target_username,'') = '' OR target_username = $3)
         AND is_read = FALSE`,
      [tenantId, req.user.role, req.user.username]
    );
    res.json({ updated: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notifications read', details: err.message });
  }
});

app.patch('/notifications/:id/read', requireRole([]), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const result = await pool.query(
      `UPDATE notifications SET is_read = TRUE
       WHERE id = $1 AND COALESCE(tenant_id, 'TS-WARANGAL-01') = $2
       RETURNING id, is_read AS "isRead"`,
      [req.params.id, tenantId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Notification not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notification read', details: err.message });
  }
});

app.get('/events/stream', (req, res) => {
  const decoded = extractUser(req);
  if (!decoded) return res.status(401).json({ error: 'Token required for stream' });

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, user: decoded.username, role: decoded.role })}\n\n`);

  const client = { res, role: decoded.role, username: decoded.username, tenantId: decoded.tenantId || 'TS-WARANGAL-01' };
  sseClients.add(client);

  const timer = setInterval(() => {
    if (res.writableEnded || res.destroyed) {
      clearInterval(timer);
      sseClients.delete(client);
      return;
    }
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(timer);
      sseClients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(timer);
    sseClients.delete(client);
  });
});

app.get('/automation/rules', requireRole(['Principal', 'Staff', 'Accountant']), async (_req, res) => {
  try {
    const r = await pool.query(
      'SELECT rule_key AS "ruleKey", label, description, enabled, schedule_time AS "scheduleTime", channels, last_run_at AS "lastRunAt", updated_by AS "updatedBy" FROM alert_automation_rules ORDER BY rule_key ASC'
    );
    res.json({ rules: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load automation rules', details: err.message });
  }
});

app.put('/automation/rules/:ruleKey', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const { ruleKey } = req.params;
    const { enabled, scheduleTime, channels } = req.body || {};
    const cur = await pool.query('SELECT * FROM alert_automation_rules WHERE rule_key = $1', [ruleKey]);
    if (cur.rows.length === 0) return res.status(404).json({ error: 'Automation rule not found' });
    const row = cur.rows[0];
    const nextEnabled = typeof enabled === 'boolean' ? enabled : row.enabled;
    const nextSched = scheduleTime ? String(scheduleTime).trim() : row.schedule_time;
    const nextChannels = Array.isArray(channels) ? channels : row.channels;
    const up = await pool.query(
      `UPDATE alert_automation_rules
       SET enabled = $1, schedule_time = $2, channels = $3::jsonb, updated_by = $4, updated_at = NOW()
       WHERE rule_key = $5
       RETURNING rule_key AS "ruleKey", label, description, enabled, schedule_time AS "scheduleTime", channels, last_run_at AS "lastRunAt"`,
      [nextEnabled, nextSched, JSON.stringify(nextChannels), req.user.username, ruleKey]
    );
    res.json(up.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update automation rule', details: err.message });
  }
});

app.post('/automation/rules/:ruleKey/run', requireRole(['Principal', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const { ruleKey } = req.params;
    const cur = await pool.query('SELECT * FROM alert_automation_rules WHERE rule_key = $1', [ruleKey]);
    if (cur.rows.length === 0) return res.status(404).json({ error: 'Automation rule not found' });
    const rule = cur.rows[0];
    const up = await pool.query(
      'UPDATE alert_automation_rules SET last_run_at = NOW(), updated_by = $1, updated_at = NOW() WHERE rule_key = $2 RETURNING rule_key AS "ruleKey", label, enabled, schedule_time AS "scheduleTime", channels, last_run_at AS "lastRunAt"',
      [req.user.username, ruleKey]
    );
    const title = `Scheduled Alert: ${rule.label}`;
    const message = `${rule.description} (triggered by ${req.user.username}).`;
    const ins = await pool.query(
      'INSERT INTO notifications (title, message, category, severity, target_role, link_href, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, title, message, category, severity, target_role AS "targetRole", link_href AS "linkHref", is_read AS "isRead", created_by AS "createdBy", created_at AS "createdAt"',
      [title, message, 'Automation', 'info', 'Parent', '/overview', req.user.username]
    );
    const item = ins.rows[0];
    if (pubClient.isOpen) await pubClient.publish(CHANNEL, JSON.stringify(item));
    const deliveries = await dispatchMultiChannel({
      notificationId: item.id,
      title,
      message,
      targetRole: 'Parent',
      channels: Array.isArray(rule.channels) ? rule.channels : ['in_app']
    });
    res.status(201).json({ rule: up.rows[0], notification: item, deliveries });
  } catch (err) {
    res.status(500).json({ error: 'Failed to execute automation rule', details: err.message });
  }
});

app.use((err, req, res, next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initConnections()
  .then(() => {
    setInterval(retryFailedDeliveries, 60_000);
    setInterval(runDueAutomation, 60_000);
    app.listen(PORT, '0.0.0.0', () => console.log(`Notification Service on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

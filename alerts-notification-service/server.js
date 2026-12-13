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
  for (const client of sseClients) {
    const roleMatch = !payload.targetRole || payload.targetRole === 'All' || payload.targetRole === client.role;
    const userMatch = !payload.targetUsername || payload.targetUsername === client.username;
    if (roleMatch && userMatch) {
      client.res.write(`event: school_alert\ndata: ${json}\n\n`);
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

async function getChannelConfigMap() {
  const res = await pool.query(
    'SELECT channel, enabled, provider, config_json AS config, updated_at AS "updatedAt" FROM channel_settings'
  );
  const map = {};
  for (const r of res.rows) {
    map[r.channel] = r;
  }
  return map;
}

async function resolveRecipients({ targetRole, targetUsername, studentId, recipientEmail, recipientPhone }) {
  const emails = new Map();
  const phones = new Map();

  if (recipientEmail && String(recipientEmail).includes('@')) {
    emails.set(String(recipientEmail).trim(), 'Guardian');
  }
  if (recipientPhone) {
    const norm = normalizePhone(recipientPhone);
    if (norm) phones.set(norm, 'Guardian');
  }

  if (emails.size === 0 || phones.size === 0) {
    const qs = new URLSearchParams();
    if (studentId) qs.set('studentId', String(studentId).trim());
    if (targetUsername) qs.set('username', String(targetUsername).trim());
    if (!studentId && !targetUsername && targetRole && targetRole !== 'All') {
      qs.set('role', String(targetRole).trim());
    }
    if ([...qs.keys()].length > 0) {
      try {
        const resp = await fetch(`${AUTH_URL}/contacts?${qs.toString()}`);
        if (resp.ok) {
          const data = await resp.json();
          for (const c of data.contacts || []) {
            if (c.email && String(c.email).includes('@')) {
              emails.set(String(c.email).trim(), c.fullName || c.username);
            }
            const norm = normalizePhone(c.guardianPhone);
            if (norm) {
              phones.set(norm, c.fullName || c.username);
            }
          }
        }
      } catch {}
    }
  }

  return {
    emails: [...emails.entries()].map(([address, name]) => ({ address, name })).slice(0, 20),
    phones: [...phones.entries()].map(([number, name]) => ({ number, name })).slice(0, 20)
  };
}

async function recordDelivery(entry) {
  if (entry.deliveryId) {
    const upd = await pool.query(
      `UPDATE notification_deliveries
       SET status = $1, provider = $2, provider_ref = $3, error_message = $4, payload_preview = $5,
           attempts = attempts + 1,
           next_retry_at = CASE WHEN $1 = 'failed' AND attempts + 1 < 5
             THEN NOW() + (INTERVAL '60 seconds' * POWER(2, attempts)) ELSE NULL END
       WHERE id = $6
       RETURNING id, notification_id AS "notificationId", channel, recipient, recipient_name AS "recipientName",
                 status, provider, provider_ref AS "providerRef", error_message AS "errorMessage",
                 payload_preview AS "payloadPreview", created_at AS "createdAt"`,
      [entry.status, entry.provider || '', entry.providerRef || '', entry.errorMessage || '', String(entry.payloadPreview || '').slice(0, 240), entry.deliveryId]
    );
    return upd.rows[0];
  }
  const res = await pool.query(
    `INSERT INTO notification_deliveries
       (notification_id, channel, recipient, recipient_name, status, provider, provider_ref, error_message, payload_preview, attempts, next_retry_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 1, CASE WHEN $5 = 'failed' THEN NOW() + INTERVAL '60 seconds' ELSE NULL END)
     RETURNING id, notification_id AS "notificationId", channel, recipient, recipient_name AS "recipientName",
               status, provider, provider_ref AS "providerRef", error_message AS "errorMessage",
               payload_preview AS "payloadPreview", created_at AS "createdAt"`,
    [
      entry.notificationId || null,
      entry.channel,
      entry.recipient,
      entry.recipientName || '',
      entry.status,
      entry.provider || '',
      entry.providerRef || '',
      entry.errorMessage || '',
      String(entry.payloadPreview || '').slice(0, 240)
    ]
  );
  return res.rows[0];
}

async function dispatchEmail(cfgRow, recipient, title, message, notificationId, deliveryId = null) {
  const cfg = cfgRow?.config || {};
  const preview = `${title}: ${message}`;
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
      payloadPreview: preview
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
      payloadPreview: preview
    });
  }
  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: Number(cfg.port || 587),
      secure: Boolean(cfg.secure),
      auth: { user: cfg.user, pass: cfg.pass }
    });
    const info = await transporter.sendMail({
      from: cfg.from || cfg.user,
      to: recipient.address,
      subject: `[School OS Enterprise] ${title}`,
      text: `${title}\n\n${message}\n\n— School OS Enterprise`
    });
    return recordDelivery({
      deliveryId,
      notificationId,
      channel: 'email',
      recipient: recipient.address,
      recipientName: recipient.name,
      status: 'sent',
      provider: 'smtp',
      providerRef: info.messageId || 'smtp-ok',
      payloadPreview: preview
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
      payloadPreview: preview
    });
  }
}

async function dispatchWhatsApp(cfgRow, recipient, title, message, notificationId, deliveryId = null) {
  const cfg = cfgRow?.config || {};
  const provider = cfgRow?.provider || 'meta-cloud-api';
  const textBody = `*${title}*\n${message}\n— School OS Enterprise`;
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
      payloadPreview: textBody
    });
  }
  if (provider === 'webhook' && cfg.webhookUrl) {
    try {
      const r = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
        payloadPreview: textBody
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
        payloadPreview: textBody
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
      payloadPreview: textBody
    });
  }
  try {
    const version = cfg.apiVersion || 'v21.0';
    const toDigits = recipient.number.replace(/[^0-9]/g, '');
    const waPayload = cfg.templateName
      ? {
          messaging_product: 'whatsapp',
          to: toDigits,
          type: 'template',
          template: {
            name: cfg.templateName,
            language: { code: cfg.templateLang || 'en' },
            components: [{ type: 'body', parameters: [{ type: 'text', text: `${title}: ${message}`.slice(0, 500) }] }]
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
      payloadPreview: textBody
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
      payloadPreview: textBody
    });
  }
}

async function dispatchSms(cfgRow, recipient, title, message, notificationId, deliveryId = null) {
  const cfg = cfgRow?.config || {};
  const provider = cfgRow?.provider || 'msg91';
  const smsText = `[School OS] ${title}: ${message}`.slice(0, 320);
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
      payloadPreview: smsText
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
      payloadPreview: smsText
    });
  }
  try {
    if (provider === 'webhook' && cfg.webhookUrl) {
      const r = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: recipient.number, message: smsText, senderId: cfg.senderId, dltTeId: cfg.dltTeId })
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
        payloadPreview: smsText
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
        body: JSON.stringify({
          route: cfg.dltTeId ? 'dlt' : 'q',
          sender_id: cfg.senderId || 'SCHLOS',
          message: cfg.dltTeId || smsText,
          variables_values: cfg.dltTeId ? `${title}|${message}`.slice(0, 120) : undefined,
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
        payloadPreview: smsText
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
      body: JSON.stringify({
        template_id: cfg.flowId || cfg.dltTeId || '',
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
      payloadPreview: smsText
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
      payloadPreview: smsText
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
  recipientPhone
}) {
  const cleanChannels = [...new Set((Array.isArray(channels) ? channels : []).map((c) => String(c).toLowerCase()))]
    .filter((c) => ['email', 'whatsapp', 'sms'].includes(c));
  if (cleanChannels.length === 0) return [];

  const [cfgMap, recips] = await Promise.all([
    getChannelConfigMap(),
    resolveRecipients({ targetRole, targetUsername, studentId, recipientEmail, recipientPhone })
  ]);

  const deliveries = [];
  if (cleanChannels.includes('email')) {
    for (const r of recips.emails) {
      deliveries.push(await dispatchEmail(cfgMap.email, r, title, message, notificationId));
    }
  }
  if (cleanChannels.includes('whatsapp')) {
    for (const r of recips.phones) {
      deliveries.push(await dispatchWhatsApp(cfgMap.whatsapp, r, title, message, notificationId));
    }
  }
  if (cleanChannels.includes('sms')) {
    for (const r of recips.phones) {
      deliveries.push(await dispatchSms(cfgMap.sms, r, title, message, notificationId));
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
          channel TEXT PRIMARY KEY CHECK (channel IN ('email', 'whatsapp', 'sms')),
          enabled BOOLEAN DEFAULT TRUE,
          provider TEXT NOT NULL,
          config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_by TEXT DEFAULT 'system',
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );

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
      `);

      const defaultRules = [
        ['daily_absence_digest', 'Morning Absence Parent Alert', 'Notify parents when a student is marked absent during morning roll-call', true, '09:45', ['in_app', 'whatsapp', 'sms']],
        ['fee_due_reminder', 'Term Fee Due Reminder', 'Send friendly UPI fee reminder for pending term receipts', true, '10:30', ['in_app', 'email', 'whatsapp']],
        ['ptm_reminder', 'PTM Slot Reminder', 'Remind parents and class teachers 1 day before booked PTM slots', false, '16:00', ['in_app', 'email']]
      ];
      for (const [k, label, desc, enabled, sched, chs] of defaultRules) {
        await pool.query(
          `INSERT INTO alert_automation_rules (rule_key, label, description, enabled, schedule_time, channels)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb)
           ON CONFLICT (rule_key) DO NOTHING`,
          [k, label, desc, enabled, sched, JSON.stringify(chs)]
        );
      }

      const defaults = defaultChannelConfigs();
      for (const [ch, def] of Object.entries(defaults)) {
        await pool.query(
          `INSERT INTO channel_settings (channel, enabled, provider, config_json)
           VALUES ($1, $2, $3, $4::jsonb)
           ON CONFLICT (channel) DO NOTHING`,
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

async function retryFailedDeliveries() {
  try {
    const due = await pool.query(
      `SELECT d.id, d.channel, d.recipient, d.recipient_name, d.notification_id, n.title, n.message
       FROM notification_deliveries d
       JOIN notifications n ON n.id = d.notification_id
       WHERE d.status = 'failed' AND d.attempts < 5 AND d.next_retry_at <= NOW()
       ORDER BY d.next_retry_at LIMIT 20`
    );
    if (!due.rows.length) return;
    const cfgMap = await getChannelConfigMap();
    for (const d of due.rows) {
      const recipient = d.channel === 'email'
        ? { address: d.recipient, name: d.recipient_name }
        : { number: d.recipient, name: d.recipient_name };
      const fn = d.channel === 'email' ? dispatchEmail : d.channel === 'whatsapp' ? dispatchWhatsApp : dispatchSms;
      try {
        await fn(cfgMap[d.channel], recipient, d.title, d.message, d.notification_id, d.id);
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
  }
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

app.get('/notifications', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const decoded = extractUser(req);
    const clauses = [`COALESCE(tenant_id, 'TS-WARANGAL-01') = $1`];
    const params = [tenantId];

    if (decoded) {
      params.push(decoded.role);
      params.push(decoded.username);
      clauses.push(`(target_role = 'All' OR target_role = $2) AND (COALESCE(target_username,'') = '' OR target_username = $3)`);
    }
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
      recipientPhone = ''
    } = req.body || {};
    if (!title || !message) return res.status(400).json({ error: 'title and message are required' });
    const cleanSev = ['info', 'good', 'warn', 'bad'].includes(severity) ? severity : 'info';
    const tenantId = resolveTenantId(req);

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
      recipientPhone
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
                payload_preview AS "payloadPreview", created_at AS "createdAt"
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

app.get('/channels/config', requireRole(['Principal', 'Teacher', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const cfgMap = await getChannelConfigMap();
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
    const { channel, enabled, provider, config } = req.body || {};
    if (!['email', 'whatsapp', 'sms'].includes(channel)) {
      return res.status(400).json({ error: 'channel must be email, whatsapp, or sms' });
    }
    const existingRes = await pool.query('SELECT enabled, provider, config_json AS config FROM channel_settings WHERE channel = $1', [channel]);
    const prev = existingRes.rows[0] || { enabled: true, provider: channel === 'email' ? 'smtp' : channel === 'whatsapp' ? 'meta-cloud-api' : 'msg91', config: {} };
    const nextConfig = { ...(prev.config || {}), ...(config || {}) };
    // Preserve stored secrets if client sends empty string
    for (const secretKey of ['pass', 'accessToken', 'apiKey']) {
      if (config && config[secretKey] === '' && prev.config?.[secretKey]) {
        nextConfig[secretKey] = prev.config[secretKey];
      }
    }
    const nextEnabled = enabled !== undefined ? Boolean(enabled) : prev.enabled;
    const nextProvider = (provider && String(provider).trim()) || prev.provider;

    const up = await pool.query(
      `INSERT INTO channel_settings (channel, enabled, provider, config_json, updated_by, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, $5, NOW())
       ON CONFLICT (channel) DO UPDATE
       SET enabled = EXCLUDED.enabled, provider = EXCLUDED.provider, config_json = EXCLUDED.config_json,
           updated_by = EXCLUDED.updated_by, updated_at = NOW()
       RETURNING channel, enabled, provider, config_json AS config, updated_at AS "updatedAt"`,
      [channel, nextEnabled, nextProvider, JSON.stringify(nextConfig), req.user.username]
    );
    res.json(sanitizePublicConfig(channel, up.rows[0]));
  } catch (err) {
    res.status(500).json({ error: 'Failed to update channel configuration', details: err.message });
  }
});

app.post('/channels/test', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const { channel, recipient, title = 'School OS Enterprise Test Alert', message = 'Live alert channel verification from School OS Enterprise.' } = req.body || {};
    if (!['email', 'whatsapp', 'sms'].includes(channel)) {
      return res.status(400).json({ error: 'channel must be email, whatsapp, or sms' });
    }
    if (!recipient || !String(recipient).trim()) {
      return res.status(400).json({ error: 'recipient email or phone is required' });
    }
    const cfgMap = await getChannelConfigMap();
    let delivery;
    if (channel === 'email') {
      delivery = await dispatchEmail(cfgMap.email, { address: String(recipient).trim(), name: 'Test Recipient' }, title, message, null);
    } else if (channel === 'whatsapp') {
      delivery = await dispatchWhatsApp(cfgMap.whatsapp, { number: normalizePhone(recipient), name: 'Test Recipient' }, title, message, null);
    } else {
      delivery = await dispatchSms(cfgMap.sms, { number: normalizePhone(recipient), name: 'Test Recipient' }, title, message, null);
    }
    res.status(201).json({ delivery });
  } catch (err) {
    res.status(500).json({ error: 'Test dispatch failed', details: err.message });
  }
});

app.patch('/notifications/read-all', requireRole(null), async (req, res) => {
  try {
    await pool.query(
      `UPDATE notifications SET is_read = TRUE
       WHERE (target_role = 'All' OR target_role = $1)
         AND (COALESCE(target_username,'') = '' OR target_username = $2)
         AND is_read = FALSE`,
      [req.user.role, req.user.username]
    );
    res.json({ updated: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notifications read', details: err.message });
  }
});

app.patch('/notifications/:id/read', requireRole(null), async (req, res) => {
  try {
    const result = await pool.query(
      'UPDATE notifications SET is_read = TRUE WHERE id = $1 RETURNING id, is_read AS "isRead"',
      [req.params.id]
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

  const client = { res, role: decoded.role, username: decoded.username };
  sseClients.add(client);

  const timer = setInterval(() => {
    res.write(': keepalive\n\n');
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
    app.listen(PORT, '0.0.0.0', () => console.log(`Notification Service on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

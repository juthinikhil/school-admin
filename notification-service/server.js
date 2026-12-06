const express = require('express');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const { createClient } = require('redis');

const app = express();
const PORT = process.env.PORT || 4007;
const JWT_SECRET = process.env.JWT_SECRET || 'school-admin-secret-key';
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres:5432/notify_db';
const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const CHANNEL = 'school_events';

const pool = new Pool({ connectionString: DATABASE_URL });
const pubClient = createClient({ url: REDIS_URL });
const subClient = pubClient.duplicate();

const sseClients = new Set();

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json());

function extractUser(req) {
  const header = req.headers['authorization'];
  const qTok = req.query.token ? String(req.query.token) : '';
  const raw = header ? (header.startsWith('Bearer ') ? header.slice(7).trim() : header.trim()) : qTok;
  if (!raw) return null;
  try {
    return jwt.verify(raw, JWT_SECRET);
  } catch {
    return null;
  }
}

function requireRole(allowedRoles) {
  return (req, res, next) => {
    const decoded = extractUser(req);
    if (!decoded) return res.status(401).json({ error: 'Authorization token required' });
    if (allowedRoles && !allowedRoles.includes(decoded.role)) {
      return res.status(403).json({ error: `Access denied. Required role: ${allowedRoles.join(' or ')}` });
    }
    req.user = decoded;
    next();
  };
}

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
      `);
      console.log('Notification DB & Redis Pub/Sub ready');
      return;
    } catch (err) {
      retries -= 1;
      console.error(`Notification init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to initialize notification-service');
}

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    const pong = pubClient.isOpen ? await pubClient.ping() : 'down';
    res.json({ status: 'ok', service: 'notification-service', db: 'connected', redis: pong === 'PONG' ? 'connected' : pong, sseClients: sseClients.size });
  } catch (err) {
    res.status(500).json({ status: 'error', service: 'notification-service', error: err.message });
  }
});

app.get('/notifications', async (req, res) => {
  try {
    const decoded = extractUser(req);
    const clauses = [];
    const params = [];

    if (decoded) {
      params.push(decoded.role);
      params.push(decoded.username);
      clauses.push(`(target_role = 'All' OR target_role = $1) AND (COALESCE(target_username,'') = '' OR target_username = $2)`);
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

app.post('/notifications/publish', requireRole(['Principal', 'Teacher', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const {
      title,
      message,
      category = 'General',
      severity = 'info',
      targetRole = 'All',
      targetUsername = '',
      linkHref = '/overview'
    } = req.body || {};
    if (!title || !message) return res.status(400).json({ error: 'title and message are required' });
    const cleanSev = ['info', 'good', 'warn', 'bad'].includes(severity) ? severity : 'info';

    const result = await pool.query(
      `INSERT INTO notifications (title, message, category, severity, target_role, target_username, link_href, is_read, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, $8)
       RETURNING id, title, message, category, severity, target_role AS "targetRole", target_username AS "targetUsername",
                 link_href AS "linkHref", is_read AS "isRead", created_by AS "createdBy", created_at AS "createdAt"`,
      [title.trim(), message.trim(), category.trim(), cleanSev, targetRole, targetUsername, linkHref, req.user.username]
    );
    const row = result.rows[0];
    if (pubClient.isOpen) await pubClient.publish(CHANNEL, JSON.stringify(row));
    res.status(201).json(row);
  } catch (err) {
    res.status(500).json({ error: 'Failed to publish notification', details: err.message });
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

app.use((err, req, res, next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initConnections()
  .then(() => app.listen(PORT, '0.0.0.0', () => console.log(`Notification Service on 0.0.0.0:${PORT}`)))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

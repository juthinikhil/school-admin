const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const { applyCors, applyObservability, createRateLimiter, resolveTenantId } = require(
  fs.existsSync('./shared/express-base.js') ? './shared/express-base.js' : '../shared/express-base.js'
);

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'school-os-enterprise-dev-jwt-secret') {
  throw new Error('JWT_SECRET must be set to a strong secret - refusing to start with missing/dev-default secret');
}
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/identity_db';
const ENABLE_DEMO_MODE = String(process.env.ENABLE_DEMO_MODE ?? 'true').toLowerCase() !== 'false';
const VALID_ROLES = ['Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'];
const PUBLIC_SIGNUP_ROLES = ['Student', 'Parent'];
const USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{1,38}[a-z0-9]$/;
const FULLNAME_REGEX = /^[A-Za-z][A-Za-z\s.'-]{1,59}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizeRoleFields(role, grade, linkedStudentId) {
  if (role === 'Principal') return { grade: 'Administration', linkedStudentId: null };
  if (role === 'Accountant') return { grade: 'Accounts & Fees', linkedStudentId: null };
  if (role === 'Staff') return { grade: 'School Office & Library', linkedStudentId: null };
  if (role === 'Teacher') return { grade: grade ? String(grade).trim() : null, linkedStudentId: null };
  if (role === 'Parent') return { grade: null, linkedStudentId: linkedStudentId ? String(linkedStudentId).trim() : null };
  return { grade: grade ? String(grade).trim() : null, linkedStudentId: linkedStudentId ? String(linkedStudentId).trim() : null };
}

const pool = new Pool({ connectionString: DATABASE_URL });

const revokedJtis = new Map();
const userRevokedBefore = new Map();

function isTokenRevoked(decoded) {
  if (!decoded) return false;
  if (decoded.jti) {
    const expMs = revokedJtis.get(decoded.jti);
    if (expMs) {
      if (expMs > Date.now()) return true;
      revokedJtis.delete(decoded.jti);
    }
  }
  if (decoded.username) {
    const cutoff = userRevokedBefore.get(String(decoded.username).toLowerCase()) || 0;
    if (cutoff > 0 && Number(decoded.iat || 0) < cutoff) return true;
  }
  return false;
}

app.locals.checkTokenRevoked = isTokenRevoked;
const cleanupRevokedTimer = setInterval(() => {
  const now = Date.now();
  for (const [jti, expMs] of revokedJtis.entries()) {
    if (expMs <= now) revokedJtis.delete(jti);
  }
}, 60_000);
if (typeof cleanupRevokedTimer.unref === 'function') cleanupRevokedTimer.unref();

applyCors(app);
applyObservability(app, 'identity-access-service');
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 400) }));
const loginLimiter = createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_LOGIN_MAX || 60), message: 'Too many login attempts. Please wait a minute.' });

app.use(express.json());

const USER_SELECT = `
  id, username, full_name AS "fullName", role, email, grade,
  linked_student_id AS "linkedStudentId", admission_no AS "admissionNo",
  section, blood_group AS "bloodGroup", guardian_phone AS "guardianPhone",
  medical_notes AS "medicalNotes", qualification, homeroom_class AS "homeroomClass",
  weekly_hours AS "weeklyHours", office_hours AS "officeHours",
  COALESCE(campus_id, 'main-campus') AS "campusId",
  COALESCE(tenant_id, 'TS-WARANGAL-01') AS "tenantId",
  created_at AS "createdAt"
`;

async function initDb(retries = 10) {
  while (retries > 0) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          full_name TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff')),
          email TEXT,
          grade TEXT,
          linked_student_id TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        ALTER TABLE users ADD COLUMN IF NOT EXISTS admission_no TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS section TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS blood_group TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS guardian_phone TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS medical_notes TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS qualification TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS homeroom_class TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS weekly_hours INT DEFAULT 18;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS office_hours TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS campus_id TEXT DEFAULT 'main-campus';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS tenant_id TEXT DEFAULT 'TS-WARANGAL-01';

        CREATE TABLE IF NOT EXISTS tenants (
          id TEXT PRIMARY KEY,
          school_name TEXT NOT NULL,
          board TEXT DEFAULT 'Telangana SSC / CBSE',
          udise_code TEXT DEFAULT '36090100101',
          city TEXT DEFAULT 'Hanamkonda',
          state TEXT DEFAULT 'Telangana',
          phone TEXT DEFAULT '+91-870-2450100',
          fee_prefix TEXT DEFAULT 'RCPT',
          academic_year TEXT DEFAULT '2026-27',
          accent_color TEXT DEFAULT '#1e3a8a',
          setup_completed BOOLEAN DEFAULT FALSE,
          active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );

        INSERT INTO tenants (id, school_name, board, udise_code, city, state, phone, fee_prefix, academic_year, accent_color, setup_completed)
        VALUES
          ('TS-WARANGAL-01', 'Telangana State Model High School', 'Telangana SSC / CBSE', '36090100101', 'Hanamkonda', 'Telangana', '+91-870-2450100', 'RCPT', '2026-27', '#1e3a8a', TRUE),
          ('TS-HYD-02', 'Deccan Valley High School', 'CBSE (Classes 1-10)', '36220400219', 'Madhapur, Hyderabad', 'Telangana', '+91-40-23114400', 'DVHS', '2026-27', '#0f766e', FALSE)
        ON CONFLICT (id) DO NOTHING;

        CREATE TABLE IF NOT EXISTS otp_challenges (
          id SERIAL PRIMARY KEY,
          username TEXT NOT NULL,
          phone TEXT NOT NULL,
          code TEXT NOT NULL,
          verified BOOLEAN DEFAULT FALSE,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS auth_audit_logs (
          id SERIAL PRIMARY KEY,
          username TEXT NOT NULL,
          role TEXT NOT NULL,
          action TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
        ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'));

        CREATE TABLE IF NOT EXISTS parent_student_links (
          id SERIAL PRIMARY KEY,
          parent_username TEXT NOT NULL,
          student_id TEXT NOT NULL,
          relation TEXT DEFAULT 'Parent',
          UNIQUE(parent_username, student_id)
        );
        CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
        CREATE INDEX IF NOT EXISTS idx_users_linked_student ON users(linked_student_id);
        CREATE INDEX IF NOT EXISTS idx_parent_links ON parent_student_links(parent_username);

        CREATE TABLE IF NOT EXISTS revoked_tokens (
          jti TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_tokens(expires_at);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS token_valid_after BIGINT NOT NULL DEFAULT 0;
      `);
      const revRows = await pool.query('SELECT jti, EXTRACT(EPOCH FROM expires_at)::BIGINT AS exp FROM revoked_tokens WHERE expires_at > NOW()');
      for (const r of revRows.rows) {
        if (r.jti) revokedJtis.set(r.jti, Number(r.exp) * 1000);
      }
      const uRevRows = await pool.query('SELECT username, token_valid_after FROM users WHERE token_valid_after > 0');
      for (const r of uRevRows.rows) {
        userRevokedBefore.set(String(r.username).toLowerCase(), Number(r.token_valid_after));
      }
      console.log('Auth DB schema ready');
      return;
    } catch (err) {
      retries -= 1;
      console.error(`Auth DB init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to connect to identity_db');
}

function extractToken(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return null;
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
}

function authenticateToken(req, res, next) {
  if (req.verifiedUser) {
    req.user = req.verifiedUser;
    return next();
  }
  const token = extractToken(req);
  if (!token) return res.status(401).json({ error: 'No token provided' });
  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    if (isTokenRevoked(decoded)) {
      return res.status(401).json({ error: 'Session has been logged out or revoked. Please sign in again.' });
    }
    req.user = decoded;
    next();
  });
}

function requirePrincipal(req, res, next) {
  authenticateToken(req, res, () => {
    if (req.user.role !== 'Principal') {
      return res.status(403).json({ error: 'Principal role required' });
    }
    next();
  });
}

async function attachChildrenAndSignToken(profile) {
  let linkedStudentIds = profile.linkedStudentId ? [profile.linkedStudentId] : [];
  if (profile.role === 'Parent') {
    const linkRes = await pool.query(
      'SELECT student_id FROM parent_student_links WHERE parent_username = $1 ORDER BY id ASC',
      [profile.username]
    );
    const extras = linkRes.rows.map((r) => r.student_id);
    linkedStudentIds = [...new Set([...linkedStudentIds, ...extras])];
  }
  const enriched = {
    ...profile,
    linkedStudentIds,
    linkedStudentId: profile.linkedStudentId || linkedStudentIds[0] || null
  };
  const token = jwt.sign(
    {
      jti: crypto.randomUUID(),
      id: enriched.id,
      username: enriched.username,
      fullName: enriched.fullName,
      role: enriched.role,
      campusId: enriched.campusId || 'main-campus',
      tenantId: enriched.tenantId || 'TS-WARANGAL-01',
      linkedStudentId: enriched.linkedStudentId,
      linkedStudentIds: enriched.linkedStudentIds
    },
    JWT_SECRET,
    { expiresIn: '8h' }
  );
  return { profile: enriched, token };
}

app.get('/internal/token-check', (req, res) => {
  const jti = String(req.query.jti || '');
  const username = String(req.query.username || '').toLowerCase();
  const iat = Number(req.query.iat || 0);
  const revoked = isTokenRevoked({ jti, username, iat });
  res.json({ revoked });
});

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'identity-access-service', db: 'connected', demoMode: ENABLE_DEMO_MODE, timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ status: 'error', service: 'identity-access-service', error: err.message });
  }
});

app.post('/register', async (req, res) => {
  try {
    const {
      username, password, role, fullName, email, grade, linkedStudentId,
      admissionNo, section, bloodGroup, guardianPhone, medicalNotes,
      qualification, homeroomClass, weeklyHours, officeHours, campusId, tenantId
    } = req.body || {};

    let caller = req.verifiedUser || null;
    if (!caller) {
      const tok = extractToken(req);
      if (tok) {
        try {
          const dec = jwt.verify(tok, JWT_SECRET);
          if (!isTokenRevoked(dec)) caller = dec;
        } catch {}
      }
    }

    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: `Role must be one of: ${VALID_ROLES.join(', ')}` });
    }
    if (!PUBLIC_SIGNUP_ROLES.includes(role)) {
      if (!caller) {
        return res.status(401).json({ error: `Authentication required to register role: ${role}` });
      }
      if (caller.role !== 'Principal') {
        return res.status(403).json({ error: `Only Principal can register role: ${role}` });
      }
    }

    if (!username || typeof username !== 'string') {
      return res.status(400).json({ error: 'Valid username is required' });
    }
    const cleanUsername = username.trim().toLowerCase();
    if (!USERNAME_REGEX.test(cleanUsername)) {
      return res.status(400).json({ error: 'Username must be 3–40 chars (letters, numbers, ., _, - only; no spaces or special symbols)' });
    }
    if (!password || typeof password !== 'string' || /[\x00-\x1F\x7F]/.test(password) || password.trim().length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters without control characters' });
    }
    const displayName = (fullName && fullName.trim()) || cleanUsername;
    if (fullName && !FULLNAME_REGEX.test(fullName.trim())) {
      return res.status(400).json({ error: 'Full name may only contain letters, spaces, dots, apostrophes, and hyphens' });
    }
    if (email && String(email).trim() && !EMAIL_REGEX.test(String(email).trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }

    const effectiveTenantId = (caller && caller.role === 'Principal' && tenantId && String(tenantId).trim())
      ? String(tenantId).trim()
      : (caller?.tenantId || 'TS-WARANGAL-01');

    const passwordHash = await bcrypt.hash(password, 10);
    const normalized = normalizeRoleFields(role, grade, linkedStudentId);

    const result = await pool.query(
      `INSERT INTO users (username, password_hash, full_name, role, email, grade, linked_student_id, admission_no, section, blood_group, guardian_phone, medical_notes, qualification, homeroom_class, weekly_hours, office_hours, campus_id, tenant_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       RETURNING ${USER_SELECT}`,
      [
        cleanUsername, passwordHash, displayName, role, email ? String(email).trim() : null, normalized.grade, normalized.linkedStudentId,
        admissionNo || null, section || null, bloodGroup || null, guardianPhone || null, medicalNotes || null,
        qualification || null, homeroomClass || null, weeklyHours ? Number(weeklyHours) : 18, officeHours || null,
        (campusId && String(campusId).trim()) || 'main-campus',
        effectiveTenantId
      ]
    );

    const user = result.rows[0];
    const cleanIds = Array.isArray(req.body?.linkedStudentIds)
      ? [...new Set(req.body.linkedStudentIds.map((s) => String(s).trim()).filter(Boolean))]
      : (linkedStudentId ? [String(linkedStudentId).trim()] : []);
    if (role === 'Parent' && cleanIds.length) {
      for (const sid of cleanIds) {
        await pool.query(
          'INSERT INTO parent_student_links (parent_username, student_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [user.username, sid]
        );
      }
      if (!user.linkedStudentId) {
        await pool.query('UPDATE users SET linked_student_id = $1 WHERE id = $2', [cleanIds[0], user.id]);
        user.linkedStudentId = cleanIds[0];
      }
    }
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [user.username, user.role, 'REGISTER']);
    const signed = await attachChildrenAndSignToken(user);
    res.status(201).json({ message: 'User registered successfully', token: signed.token, user: signed.profile });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Username already exists' });
    res.status(500).json({ error: 'Registration failed', details: err.message });
  }
});

app.post('/login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'Username and password are required' });

    const cleanUsername = String(username).trim().toLowerCase();
    if (!USERNAME_REGEX.test(cleanUsername)) {
      return res.status(400).json({ error: 'Username may only contain letters, numbers, dot (.), underscore (_), or hyphen (-)' });
    }
    const result = await pool.query('SELECT * FROM users WHERE username = $1', [cleanUsername]);
    if (result.rows.length === 0) return res.status(401).json({ error: 'Invalid credentials' });

    const u = result.rows[0];
    const valid = await bcrypt.compare(password, u.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [u.username, u.role, 'LOGIN']);
    const profRes = await pool.query(`SELECT ${USER_SELECT} FROM users WHERE id = $1`, [u.id]);
    const signed = await attachChildrenAndSignToken(profRes.rows[0]);
    res.json({ token: signed.token, user: u.username, role: u.role, profile: signed.profile });
  } catch (err) {
    res.status(500).json({ error: 'Login failed', details: err.message });
  }
});

app.get('/me', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(`SELECT ${USER_SELECT} FROM users WHERE username = $1`, [req.user.username]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const signed = await attachChildrenAndSignToken(result.rows[0]);
    res.json({ user: signed.profile.username, role: signed.profile.role, profile: signed.profile });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load profile', details: err.message });
  }
});

app.post('/logout', authenticateToken, async (req, res) => {
  try {
    const jti = req.user.jti;
    const expSec = Number(req.user.exp || Math.floor(Date.now() / 1000) + 8 * 3600);
    if (jti) {
      revokedJtis.set(jti, expSec * 1000);
      await pool.query(
        `INSERT INTO revoked_tokens (jti, username, expires_at)
         VALUES ($1, $2, to_timestamp($3))
         ON CONFLICT (jti) DO NOTHING`,
        [jti, req.user.username, expSec]
      );
    }
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [req.user.username, req.user.role, 'LOGOUT']);
    res.json({ loggedOut: true });
  } catch (err) {
    res.status(500).json({ error: 'Logout failed', details: err.message });
  }
});

app.post('/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 4) {
      return res.status(400).json({ error: 'currentPassword and newPassword (min 4 chars) are required' });
    }
    const result = await pool.query(`SELECT ${USER_SELECT}, password_hash FROM users WHERE username = $1`, [req.user.username]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const row = result.rows[0];
    const valid = await bcrypt.compare(currentPassword, row.password_hash);
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });
    const nextHash = await bcrypt.hash(String(newPassword), 10);
    const nowSec = Math.floor(Date.now() / 1000);
    await pool.query('UPDATE users SET password_hash = $1, token_valid_after = $2 WHERE id = $3', [nextHash, nowSec, row.id]);
    userRevokedBefore.set(String(row.username).toLowerCase(), nowSec);
    if (req.user.jti) {
      const expSec = Number(req.user.exp || nowSec + 8 * 3600);
      revokedJtis.set(req.user.jti, expSec * 1000);
      await pool.query(
        'INSERT INTO revoked_tokens (jti, username, expires_at) VALUES ($1, $2, to_timestamp($3)) ON CONFLICT (jti) DO NOTHING',
        [req.user.jti, row.username, expSec]
      );
    }
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [req.user.username, req.user.role, 'CHANGE_OWN_PASSWORD']);
    delete row.password_hash;
    const signed = await attachChildrenAndSignToken(row);
    res.json({ updated: true, token: signed.token, message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update password', details: err.message });
  }
});

app.post('/parent-links', requirePrincipal, async (req, res) => {
  try {
    const { parentUsername, studentId, relation } = req.body || {};
    if (!parentUsername || !studentId) return res.status(400).json({ error: 'parentUsername and studentId required' });
    const result = await pool.query(
      `INSERT INTO parent_student_links (parent_username, student_id, relation)
       VALUES ($1, $2, $3) ON CONFLICT (parent_username, student_id) DO UPDATE SET relation = EXCLUDED.relation
       RETURNING id, parent_username AS "parentUsername", student_id AS "studentId", relation`,
      [parentUsername.trim().toLowerCase(), studentId.trim(), (relation && relation.trim()) || 'Parent']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to link child', details: err.message });
  }
});

app.get('/demo-accounts', async (req, res) => {
  try {
    if (!ENABLE_DEMO_MODE) {
      return res.status(403).json({ error: 'Demo directory is disabled when ENABLE_DEMO_MODE=false' });
    }
    const activeTenant = String(req.headers['x-tenant-id'] || req.query?.tenantId || 'TS-WARANGAL-01').trim();
    const result = await pool.query(
      `SELECT id, username, full_name AS "fullName", role, grade, linked_student_id AS "linkedStudentId", COALESCE(tenant_id, 'TS-WARANGAL-01') AS "tenantId"
       FROM users
       WHERE COALESCE(tenant_id, 'TS-WARANGAL-01') = $1
       ORDER BY id ASC`,
      [activeTenant]
    );
    res.json({ users: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load demo accounts', details: err.message });
  }
});

app.get('/users', authenticateToken, async (req, res) => {
  try {
    const { role, q, studentId, tenantId } = req.query;
    const clauses = [];
    const params = [];
    const activeTenant = req.user.role === 'Principal'
      ? (tenantId || req.headers['x-tenant-id'] || req.user.tenantId)
      : (req.user.tenantId || 'TS-WARANGAL-01');
    if (activeTenant && String(activeTenant).trim()) {
      params.push(String(activeTenant).trim());
      clauses.push(`COALESCE(tenant_id, 'TS-WARANGAL-01') = $${params.length}`);
    }
    if (role && VALID_ROLES.includes(role)) {
      params.push(role);
      clauses.push(`role = $${params.length}`);
    }
    if (studentId) {
      params.push(studentId);
      clauses.push(`linked_student_id = $${params.length}`);
    }
    if (q && typeof q === 'string' && q.trim()) {
      params.push(`%${q.trim().toLowerCase()}%`);
      clauses.push(`(LOWER(username) LIKE $${params.length} OR LOWER(full_name) LIKE $${params.length} OR LOWER(COALESCE(linked_student_id, '')) LIKE $${params.length} OR LOWER(COALESCE(admission_no, '')) LIKE $${params.length})`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(`SELECT ${USER_SELECT} FROM users ${where} ORDER BY id ASC`, params);
    const parentUsernames = result.rows.filter((r) => r.role === 'Parent').map((r) => r.username);
    if (parentUsernames.length) {
      const linkRes = await pool.query(
        'SELECT parent_username, student_id FROM parent_student_links WHERE parent_username = ANY($1::text[]) ORDER BY id ASC',
        [parentUsernames]
      );
      const linkMap = new Map();
      for (const lr of linkRes.rows) {
        if (!linkMap.has(lr.parent_username)) linkMap.set(lr.parent_username, []);
        linkMap.get(lr.parent_username).push(lr.student_id);
      }
      for (const u of result.rows) {
        if (u.role === 'Parent') {
          const base = u.linkedStudentId ? [u.linkedStudentId] : [];
          u.linkedStudentIds = [...new Set([...base, ...(linkMap.get(u.username) || [])])];
        }
      }
    }
    const isPrivileged = ['Principal', 'Teacher', 'Staff', 'Accountant'].includes(req.user.role);
    const allowedSelfIds = new Set([
      req.user.username,
      ...(Array.isArray(req.user.linkedStudentIds) ? req.user.linkedStudentIds : []),
      ...(req.user.linkedStudentId ? [req.user.linkedStudentId] : [])
    ]);
    const sanitized = isPrivileged
      ? result.rows
      : result.rows.map((u) => {
          if (allowedSelfIds.has(u.username) || (u.linkedStudentId && allowedSelfIds.has(u.linkedStudentId))) {
            return u;
          }
          return {
            id: u.id,
            username: u.username,
            fullName: u.fullName,
            role: u.role,
            grade: u.grade,
            section: u.section,
            officeHours: u.officeHours,
            campusId: u.campusId,
            tenantId: u.tenantId
          };
        });
    res.json({ users: sanitized });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users', details: err.message });
  }
});

app.get('/contacts', authenticateToken, async (req, res) => {
  try {
    const { studentId, username, role } = req.query;
    const isRestricted = req.user.role === 'Student' || req.user.role === 'Parent';
    const allowedIds = Array.isArray(req.user.linkedStudentIds) && req.user.linkedStudentIds.length
      ? req.user.linkedStudentIds
      : (req.user.linkedStudentId ? [req.user.linkedStudentId] : [req.user.username]);
    if (isRestricted && studentId && !allowedIds.includes(String(studentId).trim())) {
      return res.status(403).json({ error: 'Access denied: cannot view contacts for another student' });
    }
    const activeTenant = resolveTenantId(req);
    const contacts = [];
    const seen = new Set();
    const pushRows = (rows) => {
      for (const r of rows) {
        if (seen.has(r.username)) continue;
        seen.add(r.username);
        contacts.push(r);
      }
    };

    if (username && !isRestricted) {
      const uRes = await pool.query(
        `SELECT ${USER_SELECT} FROM users WHERE username = $1 AND COALESCE(tenant_id, 'TS-WARANGAL-01') = $2`,
        [String(username).trim().toLowerCase(), activeTenant]
      );
      pushRows(uRes.rows);
    }

    const effectiveSid = studentId ? String(studentId).trim() : (isRestricted ? allowedIds[0] : '');
    if (effectiveSid) {
      const sRes = await pool.query(
        `SELECT ${USER_SELECT}
         FROM users
         WHERE COALESCE(tenant_id, 'TS-WARANGAL-01') = $2
           AND (linked_student_id = $1
            OR username IN (SELECT parent_username FROM parent_student_links WHERE student_id = $1))
         ORDER BY CASE WHEN role = 'Parent' THEN 0 ELSE 1 END, id ASC`,
        [effectiveSid, activeTenant]
      );
      pushRows(sRes.rows);
    }

    if (role && VALID_ROLES.includes(String(role)) && (!isRestricted || role === 'Teacher' || role === 'Staff')) {
      const rRes = await pool.query(
        `SELECT ${USER_SELECT} FROM users WHERE role = $1 AND COALESCE(tenant_id, 'TS-WARANGAL-01') = $2 ORDER BY id ASC LIMIT 50`,
        [String(role), activeTenant]
      );
      pushRows(rRes.rows);
    }

    res.json({ contacts });
  } catch (err) {
    res.status(500).json({ error: 'Failed to resolve contacts', details: err.message });
  }
});

app.put('/users/:id', requirePrincipal, async (req, res) => {
  try {
    const {
      fullName, email, grade, linkedStudentId, role, password,
      admissionNo, section, bloodGroup, guardianPhone, medicalNotes,
      qualification, homeroomClass, weeklyHours, officeHours, campusId
    } = req.body || {};
    if (role && !VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: `Role must be one of: ${VALID_ROLES.join(', ')}` });
    }
    if (fullName !== undefined && fullName !== null && String(fullName).trim() && !FULLNAME_REGEX.test(String(fullName).trim())) {
      return res.status(400).json({ error: 'Full name may only contain letters, spaces, dots, apostrophes, and hyphens' });
    }
    if (email !== undefined && email !== null && String(email).trim() && !EMAIL_REGEX.test(String(email).trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }
    let passwordHash = null;
    if (password !== undefined && password !== null && String(password).length > 0) {
      if (typeof password !== 'string' || /[\x00-\x1F\x7F]/.test(password) || password.trim().length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters without control characters' });
      }
      passwordHash = await bcrypt.hash(password, 10);
    }
    const result = await pool.query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           email = COALESCE($2, email),
           grade = COALESCE($3, grade),
           linked_student_id = COALESCE($4, linked_student_id),
           role = COALESCE($5, role),
           password_hash = COALESCE($6, password_hash),
           admission_no = COALESCE($7, admission_no),
           section = COALESCE($8, section),
           blood_group = COALESCE($9, blood_group),
           guardian_phone = COALESCE($10, guardian_phone),
           medical_notes = COALESCE($11, medical_notes),
           qualification = COALESCE($12, qualification),
           homeroom_class = COALESCE($13, homeroom_class),
           weekly_hours = COALESCE($14, weekly_hours),
           office_hours = COALESCE($15, office_hours),
           campus_id = COALESCE($16, campus_id)
       WHERE id = $17
       RETURNING ${USER_SELECT}`,
      [
        fullName || null, email || null, grade || null, linkedStudentId || null, role || null, passwordHash,
        admissionNo || null, section || null, bloodGroup || null, guardianPhone || null, medicalNotes || null,
        qualification || null, homeroomClass || null, weeklyHours !== undefined ? Number(weeklyHours) : null, officeHours || null,
        campusId || null,
        req.params.id
      ]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const updatedUser = result.rows[0];
    if (updatedUser.role === 'Parent' && Array.isArray(req.body?.linkedStudentIds)) {
      const cleanIds = [...new Set(req.body.linkedStudentIds.map((s) => String(s).trim()).filter(Boolean))];
      await pool.query('DELETE FROM parent_student_links WHERE parent_username = $1', [updatedUser.username]);
      for (const sid of cleanIds) {
        await pool.query(
          'INSERT INTO parent_student_links (parent_username, student_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [updatedUser.username, sid]
        );
      }
      updatedUser.linkedStudentIds = cleanIds;
    }
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [
      updatedUser.username,
      updatedUser.role,
      passwordHash ? 'UPDATE_PASSWORD' : 'UPDATE_USER'
    ]);
    res.json(updatedUser);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update user', details: err.message });
  }
});

app.post('/impersonate', requirePrincipal, async (req, res) => {
  try {
    if (!ENABLE_DEMO_MODE) {
      return res.status(403).json({ error: 'Account switching / impersonation is disabled when ENABLE_DEMO_MODE=false' });
    }
    const { username } = req.body || {};
    if (!username) return res.status(400).json({ error: 'username is required' });
    const result = await pool.query(`SELECT ${USER_SELECT} FROM users WHERE username = $1`, [username.trim().toLowerCase()]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [result.rows[0].username, result.rows[0].role, 'RETRIEVE_TOKEN']);
    const signed = await attachChildrenAndSignToken(result.rows[0]);
    res.json({ token: signed.token, user: signed.profile.username, role: signed.profile.role, profile: signed.profile });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve login token', details: err.message });
  }
});

app.delete('/users/:id', requirePrincipal, async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM users WHERE id = $1 RETURNING id, username', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const nowSec = Math.floor(Date.now() / 1000) + 1;
    userRevokedBefore.set(String(result.rows[0].username).toLowerCase(), nowSec);
    res.json({ deleted: true, user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete user', details: err.message });
  }
});

app.post('/users/promote', requirePrincipal, async (req, res) => {
  try {
    const { userIds, grade, fromGrade, toGrade, section } = req.body || {};
    const targetGrade = (grade || toGrade || '').trim();
    let result;
    if (Array.isArray(userIds) && userIds.length > 0 && targetGrade) {
      result = await pool.query(
        `UPDATE users
         SET grade = $1, section = COALESCE($2, section)
         WHERE id = ANY($3::int[]) AND role = 'Student'
         RETURNING ${USER_SELECT}`,
        [targetGrade, section ? section.trim() : null, userIds.map(Number)]
      );
    } else if (fromGrade && targetGrade) {
      result = await pool.query(
        `UPDATE users
         SET grade = $1, section = COALESCE($2, section)
         WHERE grade = $3 AND role = 'Student'
         RETURNING ${USER_SELECT}`,
        [targetGrade, section ? section.trim() : null, String(fromGrade).trim()]
      );
    } else {
      return res.status(400).json({ error: 'Either (userIds + grade) or (fromGrade + toGrade) are required' });
    }
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [
      req.user.username,
      req.user.role,
      `PROMOTE_${result.rows.length}_TO_${targetGrade}`
    ]);
    res.json({ updatedCount: result.rows.length, students: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to promote students', details: err.message });
  }
});

app.get('/audit', requirePrincipal, async (req, res) => {
  try {
    const result = await pool.query('SELECT id, username, role, action, created_at AS "createdAt" FROM auth_audit_logs ORDER BY id DESC LIMIT 50');
    res.json({ logs: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch auth audit logs', details: err.message });
  }
});

// Multi-Tenant School Management & Onboarding Configuration
const TENANT_SELECT = `id, school_name AS "schoolName", board, udise_code AS "udiseCode", city, state, phone, fee_prefix AS "feePrefix", academic_year AS "academicYear", accent_color AS "accentColor", setup_completed AS "setupCompleted", active, created_at AS "createdAt"`;

app.get('/tenants/current', async (req, res) => {
  try {
    const headerTenant = req.headers['x-tenant-id'];
    let tid = headerTenant ? String(headerTenant).trim() : 'TS-WARANGAL-01';
    const token = extractToken(req);
    if (!headerTenant && token) {
      try {
        const dec = jwt.verify(token, JWT_SECRET);
        if (dec.tenantId) tid = dec.tenantId;
      } catch {}
    }
    const r = await pool.query(`SELECT ${TENANT_SELECT} FROM tenants WHERE id = $1`, [tid]);
    if (r.rows.length === 0) {
      const fallback = await pool.query(`SELECT ${TENANT_SELECT} FROM tenants ORDER BY created_at ASC LIMIT 1`);
      return res.json({ tenant: fallback.rows[0] || null });
    }
    res.json({ tenant: r.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load active school configuration', details: err.message });
  }
});

app.get('/tenants', requirePrincipal, async (req, res) => {
  try {
    const r = await pool.query(`SELECT ${TENANT_SELECT} FROM tenants ORDER BY created_at ASC`);
    res.json({ tenants: r.rows, activeTenantId: req.user.tenantId || 'TS-WARANGAL-01' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load tenants', details: err.message });
  }
});

app.put('/tenants/current', requirePrincipal, async (req, res) => {
  try {
    const tid = String(req.headers['x-tenant-id'] || req.user.tenantId || 'TS-WARANGAL-01').trim();
    const { schoolName, board, udiseCode, city, state, phone, feePrefix, academicYear, accentColor, setupCompleted } = req.body || {};
    const r = await pool.query(
      `UPDATE tenants
       SET school_name = COALESCE($1, school_name),
           board = COALESCE($2, board),
           udise_code = COALESCE($3, udise_code),
           city = COALESCE($4, city),
           state = COALESCE($5, state),
           phone = COALESCE($6, phone),
           fee_prefix = COALESCE($7, fee_prefix),
           academic_year = COALESCE($8, academic_year),
           accent_color = COALESCE($9, accent_color),
           setup_completed = COALESCE($10, setup_completed)
       WHERE id = $11
       RETURNING ${TENANT_SELECT}`,
      [
        schoolName || null, board || null, udiseCode || null, city || null,
        state || null, phone || null, feePrefix || null, academicYear || null,
        accentColor || null, typeof setupCompleted === 'boolean' ? setupCompleted : null,
        tid
      ]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: 'Tenant school not found' });
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [req.user.username, req.user.role, `UPDATE_TENANT_${tid}`]);
    res.json({ tenant: r.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update school configuration', details: err.message });
  }
});

app.post('/tenants', requirePrincipal, async (req, res) => {
  try {
    const { id, schoolName, board, udiseCode, city, academicYear, feePrefix } = req.body || {};
    if (!id || !schoolName) return res.status(400).json({ error: 'Tenant id and schoolName are required' });
    const cleanId = String(id).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-');
    const r = await pool.query(
      `INSERT INTO tenants (id, school_name, board, udise_code, city, academic_year, fee_prefix, setup_completed)
       VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)
       RETURNING ${TENANT_SELECT}`,
      [cleanId, schoolName.trim(), board || 'Telangana SSC / CBSE', udiseCode || '36090100999', city || 'Hyderabad', academicYear || '2026-27', feePrefix || 'RCPT']
    );
    const defaultPass = await bcrypt.hash('password123', 10);
    const adminUsername = `principal.${cleanId.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    await pool.query(
      `INSERT INTO users (username, password_hash, full_name, role, email, grade, guardian_phone, campus_id, tenant_id)
       VALUES ($1, $2, $3, 'Principal', $4, 'Administration', '+91-98400-00001', 'main-campus', $5)
       ON CONFLICT (username) DO NOTHING`,
      [adminUsername, defaultPass, `Principal (${schoolName.trim()})`, `principal@${cleanId.toLowerCase()}.edu`, cleanId]
    );
    res.status(201).json({ tenant: r.rows[0], seededPrincipalUsername: adminUsername });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Tenant ID already exists' });
    res.status(500).json({ error: 'Failed to create school tenant', details: err.message });
  }
});

app.post('/tenants/preset-setup', requirePrincipal, async (req, res) => {
  try {
    const tid = String(req.headers['x-tenant-id'] || req.user.tenantId || 'TS-WARANGAL-01').trim();
    const { board = 'Telangana SSC / CBSE', academicYear = '2026-27' } = req.body || {};
    const r = await pool.query(
      `UPDATE tenants SET board = $1, academic_year = $2, setup_completed = TRUE WHERE id = $3 RETURNING ${TENANT_SELECT}`,
      [board, academicYear, tid]
    );
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [req.user.username, req.user.role, `ONBOARD_PRESET_${tid}`]);
    res.json({ tenant: r.rows[0], gradesConfigured: ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to apply preset setup', details: err.message });
  }
});

// Mobile Phone + OTP Login (Parent & Staff zero-username login)
function normalizePhoneTail(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

app.post('/otp/request', loginLimiter, async (req, res) => {
  try {
    const tail = normalizePhoneTail(req.body?.phone);
    if (tail.length < 8) return res.status(400).json({ error: 'Enter a valid mobile phone number' });
    const uRes = await pool.query(
      `SELECT ${USER_SELECT} FROM users WHERE RIGHT(REGEXP_REPLACE(COALESCE(guardian_phone, ''), '[^0-9]', '', 'g'), 10) = $1 ORDER BY CASE WHEN role = 'Parent' THEN 0 ELSE 1 END, id ASC LIMIT 1`,
      [tail]
    );
    if (uRes.rows.length === 0) return res.status(404).json({ error: 'No school account linked to this mobile number' });
    const user = uRes.rows[0];
    const code = String(crypto.randomInt(100000, 1000000));
    await pool.query(
      `INSERT INTO otp_challenges (username, phone, code, expires_at) VALUES ($1, $2, $3, NOW() + INTERVAL '5 minutes')`,
      [user.username, tail, code]
    );
    res.json({
      sent: true,
      maskedPhone: `******${tail.slice(-4)}`,
      expiresInSec: 300,
      ...(ENABLE_DEMO_MODE ? { accountName: user.fullName, role: user.role, demoOtp: code } : {})
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to request OTP', details: err.message });
  }
});

app.post('/otp/verify', loginLimiter, async (req, res) => {
  try {
    const tail = normalizePhoneTail(req.body?.phone);
    const code = String(req.body?.code || '').trim();
    if (!tail || !code) return res.status(400).json({ error: 'Phone number and 6-digit OTP code required' });
    const cRes = await pool.query(
      `SELECT id, username FROM otp_challenges
       WHERE phone = $1 AND code = $2 AND verified = FALSE AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [tail, code]
    );
    if (cRes.rows.length === 0) return res.status(401).json({ error: 'Invalid or expired OTP code' });
    await pool.query('UPDATE otp_challenges SET verified = TRUE WHERE id = $1', [cRes.rows[0].id]);
    const uRes = await pool.query(`SELECT ${USER_SELECT} FROM users WHERE username = $1`, [cRes.rows[0].username]);
    if (uRes.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const prof = uRes.rows[0];
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [prof.username, prof.role, 'OTP_LOGIN']);
    const signed = await attachChildrenAndSignToken(prof);
    res.json({ token: signed.token, user: prof.username, role: prof.role, profile: signed.profile });
  } catch (err) {
    res.status(500).json({ error: 'OTP verification failed', details: err.message });
  }
});

app.use((err, req, res, next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => console.log(`Auth Service listening on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

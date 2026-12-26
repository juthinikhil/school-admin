const fs = require('fs');
const os = require('os');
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
const ENABLE_DEMO_MODE = String(process.env.ENABLE_DEMO_MODE ?? 'false').toLowerCase() === 'true';
const VALID_ROLES = ['Admin', 'Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'];
const PUBLIC_SIGNUP_ROLES = ['Student', 'Parent'];
const USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{1,38}[a-z0-9]$/;
const FULLNAME_REGEX = /^[A-Za-z][A-Za-z\s.'-]{1,59}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizeRoleFields(role, grade, linkedStudentId) {
  if (role === 'Principal' || role === 'Admin') return { grade: 'Administration', linkedStudentId: null };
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
          slug TEXT,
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
          site_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
          active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        ALTER TABLE tenants ADD COLUMN IF NOT EXISTS slug TEXT;
        ALTER TABLE tenants ADD COLUMN IF NOT EXISTS site_settings JSONB NOT NULL DEFAULT '{}'::jsonb;
        ALTER TABLE tenants ADD COLUMN IF NOT EXISTS branch_code TEXT;
        ALTER TABLE tenants ADD COLUMN IF NOT EXISTS principal_username TEXT;
        ALTER TABLE tenants ADD COLUMN IF NOT EXISTS address TEXT;
        ALTER TABLE tenants ADD COLUMN IF NOT EXISTS setup_checklist JSONB NOT NULL DEFAULT '{}'::jsonb;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_slug ON tenants (LOWER(slug)) WHERE slug IS NOT NULL;

        INSERT INTO tenants (id, school_name, board, udise_code, city, state, phone, fee_prefix, academic_year, accent_color, setup_completed)
        VALUES
          ('TS-WARANGAL-01', 'Telangana State Model High School', 'Telangana SSC / CBSE', '36090100101', 'Hanamkonda', 'Telangana', '+91-870-2450100', 'RCPT', '2026-27', '#1e3a8a', TRUE),
          ('TS-HYD-02', 'Deccan Valley High School', 'CBSE (Classes 1-10)', '36220400219', 'Madhapur, Hyderabad', 'Telangana', '+91-40-23114400', 'DVHS', '2026-27', '#0f766e', FALSE)
        ON CONFLICT (id) DO NOTHING;
        UPDATE tenants SET principal_username = 'enterprise.principal', branch_code = 'WGL-MAIN' WHERE id = 'TS-WARANGAL-01' AND principal_username IS NULL;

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
        ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('Admin', 'Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'));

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
      // Ensure rich named demo accounts exist across all 6 school roles (idempotent)
      const DEMO_HASH = '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG'; // password123
      const extraRoleUsers = [
        ['enterprise.admin', 'Juthi Venkata Samba Shiva Rao', 'Admin', 'admin@schoolos-enterprise.edu', 'Group Administrator · All Branches', 'ADM-000', 'Management', 'O+', '+91-98400-10000', 'MBA, Education Management', 'All Campuses', 40, 'Mon–Sat 09:00–17:00'],
        ['madhavi.vp', 'Smt. Madhavi Reddy', 'Principal', 'vp@schoolos-enterprise.edu', 'Vice Principal · Academics', 'ADM-002', 'Office', 'A+', '+91-98400-10002', 'M.Sc., M.Ed.', 'All Classes', 40, 'Mon–Sat 09:00–15:30'],
        ['srinivas.director', 'Sri Srinivas Rao', 'Principal', 'director@schoolos-enterprise.edu', 'Correspondent & Chairman', 'ADM-003', 'Management', 'O+', '+91-98400-10003', 'MBA, Educational Trust', 'All Campuses', 30, 'Mon/Wed/Fri 10:00–13:00'],
        ['venkatesh.fees', 'Sri Venkatesh Goud', 'Accountant', 'fees@schoolos-enterprise.edu', 'Fee Counter & Hostel Accounts', 'FIN-002', 'Accounts Office', 'O+', '+91-98400-10021', 'B.Com., GST & UPI Ops', 'Fee Counter 2', 40, 'Mon–Sat 08:45–15:45'],
        ['srilatha.payroll', 'Smt. Srilatha Naidu', 'Accountant', 'payroll@schoolos-enterprise.edu', 'Payroll & Compliance Officer', 'FIN-003', 'Accounts Office', 'A+', '+91-98400-10022', 'M.Com., PF/ESI Specialist', 'Payroll Desk', 40, 'Mon–Sat 09:30–16:00'],
        ['prashanth.audit', 'Sri Prashanth Kulkarni', 'Accountant', 'audit@schoolos-enterprise.edu', 'Internal Auditor & Tally Lead', 'FIN-004', 'Accounts Office', 'AB+', '+91-98400-10023', 'CA Inter, Tally Prime', 'Audit Desk', 40, 'Tue–Sat 09:30–16:30'],
        ['prakash.warden', 'Sri Prakash Reddy', 'Staff', 'warden@schoolos-enterprise.edu', 'Hostel Warden · Kakatiya Block', 'STF-002', 'Residential Wing', 'O+', '+91-98400-10031', 'B.A., Residential Care', 'Kakatiya Block', 48, '24x7 Campus Duty'],
        ['ramesh.driver', 'Sri Ramesh Yadav', 'Staff', 'transport@schoolos-enterprise.edu', 'Bus Driver · Route 1 (Kazipet)', 'STF-003', 'Transport Fleet', 'B+', '+91-98400-10032', 'Heavy Badge · 12 Yrs Exp', 'Bus #1 TS-03-UA-1042', 44, '06:45–09:00 / 15:15–17:45'],
        ['kiran.gate', 'Sri Kiran Kumar', 'Staff', 'security@schoolos-enterprise.edu', 'Chief Gatekeeper & Pickup Desk', 'STF-004', 'Main Gate', 'O-', '+91-98400-10033', 'Ex-Serviceman · Safety Lead', 'Main Campus Gate', 48, 'Mon–Sat 07:30–18:00'],
        ['kavitha.nurse', 'Smt. Kavitha Rao', 'Staff', 'infirmary@schoolos-enterprise.edu', 'School Nurse · Sick Bay', 'STF-005', 'Infirmary', 'A+', '+91-98400-10034', 'B.Sc. Nursing, First Aid', 'Sick Bay Room G-04', 40, 'Mon–Sat 08:30–16:00'],
        ['swapna.admissions', 'Smt. Swapna Joshi', 'Staff', 'admissions@schoolos-enterprise.edu', 'Admissions Desk & Library', 'STF-006', 'Admissions Wing', 'B+', '+91-98400-10035', 'M.A., M.Lib.Sc.', 'Admissions & Library', 40, 'Mon–Sat 09:00–16:30']
      ];
      for (const u of extraRoleUsers) {
        await pool.query(
          `INSERT INTO users (username, password_hash, full_name, role, email, grade, admission_no, section, blood_group, guardian_phone, qualification, homeroom_class, weekly_hours, office_hours, campus_id, tenant_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'main-campus', 'TS-WARANGAL-01')
           ON CONFLICT (username) DO NOTHING`,
          [u[0], DEMO_HASH, ...u.slice(1)]
        );
      }
      await pool.query(
        `UPDATE users SET full_name = 'Juthi Venkata Samba Shiva Rao' WHERE username = 'enterprise.admin' AND full_name = 'Sri Aravind Kumar'`
      );
      await backfillTenantSlugs();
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
    if (req.user.role !== 'Principal' && req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Principal or Admin role required' });
    }
    next();
  });
}

// Group-level owner: manages branches, assigns principals, global credentials.
function requireAdmin(req, res, next) {
  authenticateToken(req, res, () => {
    if (req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Admin role required' });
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
      if (caller.role !== 'Principal' && caller.role !== 'Admin') {
        return res.status(403).json({ error: `Only Principal or Admin can register role: ${role}` });
      }
      if (role === 'Admin' && caller.role !== 'Admin') {
        return res.status(403).json({ error: 'Only an Admin can create another Admin account' });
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

    const effectiveTenantId = (caller && (caller.role === 'Principal' || caller.role === 'Admin') && tenantId && String(tenantId).trim())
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

    const identifier = String(username).trim().toLowerCase();
    const isEmail = identifier.includes('@');
    if (isEmail ? !EMAIL_REGEX.test(identifier) : !USERNAME_REGEX.test(identifier)) {
      return res.status(400).json({ error: isEmail ? 'Enter a valid email address' : 'Username may only contain letters, numbers, dot (.), underscore (_), or hyphen (-)' });
    }
    const result = await pool.query(
      `SELECT * FROM users
       WHERE LOWER(username) = $1 OR LOWER(COALESCE(email, '')) = $1
       ORDER BY CASE WHEN LOWER(username) = $1 THEN 0 ELSE 1 END
       LIMIT 1`,
      [identifier]
    );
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
    if (!currentPassword || !newPassword || String(newPassword).trim().length < 6 || /[\x00-\x1F\x7F]/.test(String(newPassword))) {
      return res.status(400).json({ error: 'currentPassword and newPassword (min 6 chars, no control characters) are required' });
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
    const activeTenant = (req.user.role === 'Principal' || req.user.role === 'Admin')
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
    const nowSec = Math.floor(Date.now() / 1000);
    const result = await pool.query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           email = COALESCE($2, email),
           grade = COALESCE($3, grade),
           linked_student_id = COALESCE($4, linked_student_id),
           role = COALESCE($5, role),
           password_hash = COALESCE($6, password_hash),
           token_valid_after = CASE WHEN $6 IS NOT NULL THEN $17 ELSE token_valid_after END,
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
       WHERE id = $18
       RETURNING ${USER_SELECT}`,
      [
        fullName || null, email || null, grade || null, linkedStudentId || null, role || null, passwordHash,
        admissionNo || null, section || null, bloodGroup || null, guardianPhone || null, medicalNotes || null,
        qualification || null, homeroomClass || null, weeklyHours !== undefined ? Number(weeklyHours) : null, officeHours || null,
        campusId || null,
        nowSec,
        req.params.id
      ]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const updatedUser = result.rows[0];
    if (passwordHash) {
      userRevokedBefore.set(String(updatedUser.username).toLowerCase(), nowSec);
    }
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

app.get('/system-metrics', requireAdmin, async (req, res) => {
  try {
    const t0 = Date.now();
    await pool.query('SELECT 1');
    const dbLatencyMs = Date.now() - t0;

    const [tenantRes, userRes] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE COALESCE(active, TRUE) = TRUE)::int AS active FROM tenants'),
      pool.query('SELECT role, COUNT(*)::int AS count FROM users GROUP BY role')
    ]);

    const roleCounts = {};
    let usersCount = 0;
    for (const row of userRes.rows) {
      roleCounts[row.role] = Number(row.count || 0);
      usersCount += Number(row.count || 0);
    }

    const cpus = os.cpus() || [];
    const cpuCount = Math.max(1, cpus.length);
    const [load1, load5, load15] = os.loadavg();
    const loadPct = Math.min(100, Math.round((load1 / cpuCount) * 100));

    const memTotalBytes = os.totalmem();
    const memFreeBytes = os.freemem();
    const memUsedBytes = Math.max(0, memTotalBytes - memFreeBytes);
    const memPct = memTotalBytes ? Math.round((memUsedBytes / memTotalBytes) * 100) : 0;

    let disk = null;
    try {
      if (typeof fs.statfsSync === 'function') {
        const s = fs.statfsSync('/');
        const block = Number(s.bsize || 0);
        const total = Number(s.blocks || 0) * block;
        const free = Number(s.bavail ?? s.bfree ?? 0) * block;
        const used = Math.max(0, total - free);
        disk = {
          totalBytes: total,
          usedBytes: used,
          freeBytes: free,
          pct: total ? Math.round((used / total) * 100) : 0
        };
      }
    } catch {}

    res.json({
      timestamp: new Date().toISOString(),
      demoMode: ENABLE_DEMO_MODE,
      nodeVersion: process.version,
      platform: `${os.platform()} ${os.arch()}`,
      hostname: os.hostname(),
      osUptimeSec: Math.round(os.uptime()),
      processUptimeSec: Math.round(process.uptime()),
      db: { connected: true, latencyMs: dbLatencyMs },
      cpu: { count: cpuCount, load1: Number(load1.toFixed(2)), load5: Number(load5.toFixed(2)), load15: Number(load15.toFixed(2)), pct: loadPct },
      memory: { totalBytes: memTotalBytes, usedBytes: memUsedBytes, freeBytes: memFreeBytes, pct: memPct },
      disk,
      tenants: tenantRes.rows[0] || { total: 0, active: 0 },
      users: { total: usersCount, byRole: roleCounts }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to collect system metrics', details: err.message });
  }
});

function slugifyTenant(input, fallback = 'school') {
  const s = String(input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s || fallback;
}

async function generateUniqueSlug(candidate, excludeTenantId = null) {
  const base = slugifyTenant(candidate, 'school');
  for (let i = 0; i < 50; i += 1) {
    const trySlug = i === 0 ? base : `${base.slice(0, 54)}-${i + 1}`;
    const q = excludeTenantId
      ? await pool.query('SELECT id FROM tenants WHERE LOWER(slug) = LOWER($1) AND id <> $2 LIMIT 1', [trySlug, excludeTenantId])
      : await pool.query('SELECT id FROM tenants WHERE LOWER(slug) = LOWER($1) LIMIT 1', [trySlug]);
    if (q.rows.length === 0) return trySlug;
  }
  return `${base.slice(0, 48)}-${Date.now().toString(36).slice(-6)}`;
}

async function backfillTenantSlugs() {
  const missing = await pool.query(`SELECT id, school_name FROM tenants WHERE slug IS NULL OR BTRIM(slug) = '' ORDER BY CASE WHEN id = 'TS-WARANGAL-01' THEN 0 ELSE 1 END, created_at ASC`);
  for (const row of missing.rows) {
    const preferred = row.id === 'TS-WARANGAL-01' ? 'jananvarta-model' : (row.school_name || row.id);
    const uniqueSlug = await generateUniqueSlug(preferred, row.id);
    await pool.query('UPDATE tenants SET slug = $1 WHERE id = $2', [uniqueSlug, row.id]);
  }
}

// Multi-Tenant School Management & Onboarding Configuration
const TENANT_SELECT = `id, slug, school_name AS "schoolName", board, udise_code AS "udiseCode", city, state, phone, fee_prefix AS "feePrefix", academic_year AS "academicYear", accent_color AS "accentColor", setup_completed AS "setupCompleted", COALESCE(site_settings, '{}'::jsonb) AS "siteSettings", branch_code AS "branchCode", principal_username AS "principalUsername", address, COALESCE(setup_checklist, '{}'::jsonb) AS "setupChecklist", active, created_at AS "createdAt"`;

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

app.get('/tenants/by-slug/:slug', async (req, res) => {
  try {
    const rawSlug = String(req.params.slug || '').trim().toLowerCase();
    if (!rawSlug || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(rawSlug)) {
      return res.status(404).json({ error: 'School not found' });
    }
    const r = await pool.query(
      `SELECT id, slug, school_name AS "schoolName", board, city, state, phone,
              academic_year AS "academicYear", accent_color AS "accentColor", address,
              COALESCE(site_settings, '{}'::jsonb) AS "siteSettings"
       FROM tenants
       WHERE LOWER(slug) = LOWER($1) AND COALESCE(active, TRUE) = TRUE
       LIMIT 1`,
      [rawSlug]
    );
    if (r.rows.length === 0) {
      return res.status(404).json({ error: 'School not found' });
    }
    const row = r.rows[0];
    const rawSite = row.siteSettings && typeof row.siteSettings === 'object' && !Array.isArray(row.siteSettings)
      ? row.siteSettings
      : {};
    const publicSiteSettings = {};
    if (rawSite.homepage && typeof rawSite.homepage === 'object' && !Array.isArray(rawSite.homepage)) {
      publicSiteSettings.homepage = rawSite.homepage;
    }
    if (rawSite.theme && typeof rawSite.theme === 'object' && !Array.isArray(rawSite.theme)) {
      publicSiteSettings.theme = rawSite.theme;
    }
    res.json({
      tenant: {
        id: row.id,
        slug: row.slug,
        schoolName: row.schoolName,
        board: row.board,
        city: row.city,
        state: row.state,
        phone: row.phone,
        academicYear: row.academicYear,
        accentColor: row.accentColor,
        address: row.address || '',
        siteSettings: publicSiteSettings
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load school', details: err.message });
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

const HOMEPAGE_CMS_ALLOWLIST = new Set([
  'showAnnouncement',
  'announcementText',
  'announcementCtaLabel',
  'announcementCtaHref',
  'brandName',
  'brandTagline',
  'logoUrl',
  'heroKicker',
  'heroKickerNo',
  'heroHeadlineLine1',
  'heroHeadlineLine2',
  'heroHeadlineEm',
  'heroSubcopy',
  'heroPrimaryCtaLabel',
  'heroPrimaryCtaHref',
  'heroSecondaryCtaLabel',
  'heroSecondaryCtaHref',
  'showTicker',
  'showSandbox',
  'showChapters',
  'showModules',
  'showScope',
  'showLiveStats',
  'showEnquiry',
  'showClosing',
  'closingKicker',
  'closingTitle',
  'closingTitleEm',
  'closingNote',
  'footerCopyright',
  'footerStatusText',
  'customAccentHex',
  'defaultTheme'
]);
const THEME_ALLOWLIST = new Set(['preset', 'accentHex', 'radius', 'defaultMode']);
const THEME_PRESET_REGEX = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const VALID_THEME_RADIUS = ['sharp', 'rounded', 'soft'];
const HEX_COLOR_REGEX = /^$|^#[0-9a-fA-F]{6}$/;
const SAFE_URL_REGEX = /^(\/|#|https?:\/\/|mailto:|tel:)/i;
const VALID_THEMES = ['light', 'dark', 'system'];
const MAX_SITE_SETTINGS_BYTES = 32 * 1024;
const MAX_CMS_STRING_LEN = 500;

app.put('/tenants/current', requirePrincipal, async (req, res) => {
  try {
    const tid = String(req.headers['x-tenant-id'] || req.user.tenantId || 'TS-WARANGAL-01').trim();
    const userTid = String(req.user.tenantId || 'TS-WARANGAL-01').trim();
    const isGlobalAdmin = req.user.role === 'Admin';
    const isPrimaryTenant = tid === 'TS-WARANGAL-01';

    if (!isGlobalAdmin && tid !== userTid) {
      return res.status(403).json({ error: 'School Admin (Principal) can only edit their own school tenant' });
    }

    const { schoolName, board, udiseCode, city, state, phone, feePrefix, academicYear, accentColor, setupCompleted, siteSettings } = req.body || {};
    const isSiteObj = Boolean(siteSettings && typeof siteSettings === 'object' && !Array.isArray(siteSettings));
    const hasHomepage = isSiteObj && Object.prototype.hasOwnProperty.call(siteSettings, 'homepage');
    const hasTheme = isSiteObj && Object.prototype.hasOwnProperty.call(siteSettings, 'theme');
    let otherSiteSettingsJson = null;
    let homepageJson = null;
    let themeJson = null;

    if (isSiteObj && Buffer.byteLength(JSON.stringify(siteSettings), 'utf8') > MAX_SITE_SETTINGS_BYTES) {
      return res.status(413).json({ error: 'siteSettings payload exceeds 32KB limit' });
    }

    if (hasHomepage) {
      if (isPrimaryTenant && !isGlobalAdmin) {
        return res.status(403).json({ error: 'Only Admin can edit the primary platform homepage' });
      }
      const rawHomepage = siteSettings.homepage;
      if (!rawHomepage || typeof rawHomepage !== 'object' || Array.isArray(rawHomepage)) {
        return res.status(400).json({ error: 'siteSettings.homepage must be an object' });
      }
      const sanitizedHomepage = {};
      for (const [key, val] of Object.entries(rawHomepage)) {
        if (!HOMEPAGE_CMS_ALLOWLIST.has(key)) continue;
        if (key.startsWith('show')) {
          if (typeof val === 'boolean') sanitizedHomepage[key] = val;
          else if (val === 'true' || val === 1) sanitizedHomepage[key] = true;
          else if (val === 'false' || val === 0) sanitizedHomepage[key] = false;
          else sanitizedHomepage[key] = Boolean(val);
        } else if (key === 'customAccentHex') {
          if (val !== null && val !== undefined && typeof val !== 'string') {
            return res.status(400).json({ error: 'Invalid customAccentHex: must be a string' });
          }
          const hex = String(val ?? '').trim();
          if (!HEX_COLOR_REGEX.test(hex)) {
            return res.status(400).json({ error: 'Invalid customAccentHex: must be empty or a 6-digit hex color (e.g. #1b4332)' });
          }
          sanitizedHomepage[key] = hex;
        } else if (key === 'defaultTheme') {
          if (typeof val !== 'string') {
            return res.status(400).json({ error: "Invalid defaultTheme: must be 'light', 'dark', or 'system'" });
          }
          const theme = val.trim().toLowerCase();
          if (!VALID_THEMES.includes(theme)) {
            return res.status(400).json({ error: "Invalid defaultTheme: must be 'light', 'dark', or 'system'" });
          }
          sanitizedHomepage[key] = theme;
        } else if (key.endsWith('Href') || key === 'logoUrl') {
          if (val !== null && val !== undefined && typeof val !== 'string') {
            return res.status(400).json({ error: `Invalid ${key}: must be a string URL` });
          }
          const url = String(val ?? '').trim();
          if (url.length > MAX_CMS_STRING_LEN) {
            return res.status(400).json({ error: `Invalid ${key}: must be <= ${MAX_CMS_STRING_LEN} characters` });
          }
          if (url && !SAFE_URL_REGEX.test(url)) {
            return res.status(400).json({ error: `Invalid ${key}: must start with /, #, http://, https://, mailto:, or tel:` });
          }
          sanitizedHomepage[key] = url;
        } else {
          sanitizedHomepage[key] = String(val ?? '').slice(0, MAX_CMS_STRING_LEN);
        }
      }
      homepageJson = JSON.stringify(sanitizedHomepage);
    }

    if (hasTheme) {
      if (isPrimaryTenant && !isGlobalAdmin) {
        return res.status(403).json({ error: 'Only Admin can edit the primary platform theme' });
      }
      const rawTheme = siteSettings.theme;
      if (!rawTheme || typeof rawTheme !== 'object' || Array.isArray(rawTheme)) {
        return res.status(400).json({ error: 'siteSettings.theme must be an object' });
      }
      const sanitizedTheme = {};
      for (const [key, val] of Object.entries(rawTheme)) {
        if (!THEME_ALLOWLIST.has(key)) continue;
        if (key === 'preset') {
          if (val !== null && val !== undefined && typeof val !== 'string') {
            return res.status(400).json({ error: 'Invalid theme.preset: must be a string' });
          }
          const preset = String(val ?? '').trim().toLowerCase();
          if (preset && !THEME_PRESET_REGEX.test(preset)) {
            return res.status(400).json({ error: 'Invalid theme.preset: use lowercase letters, digits, hyphens, or underscores' });
          }
          sanitizedTheme.preset = preset;
        } else if (key === 'accentHex') {
          if (val !== null && val !== undefined && typeof val !== 'string') {
            return res.status(400).json({ error: 'Invalid theme.accentHex: must be a string' });
          }
          const hex = String(val ?? '').trim();
          if (!HEX_COLOR_REGEX.test(hex)) {
            return res.status(400).json({ error: 'Invalid theme.accentHex: must be empty or a 6-digit hex color (e.g. #1b4332)' });
          }
          sanitizedTheme.accentHex = hex;
        } else if (key === 'radius') {
          if (typeof val !== 'string') {
            return res.status(400).json({ error: "Invalid theme.radius: must be 'sharp', 'rounded', or 'soft'" });
          }
          const radius = val.trim().toLowerCase();
          if (!VALID_THEME_RADIUS.includes(radius)) {
            return res.status(400).json({ error: "Invalid theme.radius: must be 'sharp', 'rounded', or 'soft'" });
          }
          sanitizedTheme.radius = radius;
        } else if (key === 'defaultMode') {
          if (typeof val !== 'string') {
            return res.status(400).json({ error: "Invalid theme.defaultMode: must be 'light', 'dark', or 'system'" });
          }
          const mode = val.trim().toLowerCase();
          if (!VALID_THEMES.includes(mode)) {
            return res.status(400).json({ error: "Invalid theme.defaultMode: must be 'light', 'dark', or 'system'" });
          }
          sanitizedTheme.defaultMode = mode;
        }
      }
      themeJson = JSON.stringify(sanitizedTheme);
    }

    if (isSiteObj) {
      const { homepage: _h, theme: _t, ...restSiteSettings } = siteSettings;
      otherSiteSettingsJson = Object.keys(restSiteSettings).length ? JSON.stringify(restSiteSettings) : null;
    }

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
           setup_completed = COALESCE($10, setup_completed),
           site_settings = (
             CASE
               WHEN $13::jsonb IS NULL THEN
                 CASE
                   WHEN $12::jsonb IS NULL THEN COALESCE(site_settings, '{}'::jsonb) || COALESCE($11::jsonb, '{}'::jsonb)
                   ELSE jsonb_set(
                     COALESCE(site_settings, '{}'::jsonb) || COALESCE($11::jsonb, '{}'::jsonb),
                     '{homepage}',
                     CASE
                       WHEN jsonb_typeof(site_settings->'homepage') = 'object' THEN site_settings->'homepage'
                       ELSE '{}'::jsonb
                     END || $12::jsonb,
                     true
                   )
                 END
               ELSE jsonb_set(
                 CASE
                   WHEN $12::jsonb IS NULL THEN COALESCE(site_settings, '{}'::jsonb) || COALESCE($11::jsonb, '{}'::jsonb)
                   ELSE jsonb_set(
                     COALESCE(site_settings, '{}'::jsonb) || COALESCE($11::jsonb, '{}'::jsonb),
                     '{homepage}',
                     CASE
                       WHEN jsonb_typeof(site_settings->'homepage') = 'object' THEN site_settings->'homepage'
                       ELSE '{}'::jsonb
                     END || $12::jsonb,
                     true
                   )
                 END,
                 '{theme}',
                 CASE
                   WHEN jsonb_typeof(site_settings->'theme') = 'object' THEN site_settings->'theme'
                   ELSE '{}'::jsonb
                 END || $13::jsonb,
                 true
               )
             END
           )
       WHERE id = $14
       RETURNING ${TENANT_SELECT}`,
      [
        schoolName || null, board || null, udiseCode || null, city || null,
        state || null, phone || null, feePrefix || null, academicYear || null,
        accentColor || null, typeof setupCompleted === 'boolean' ? setupCompleted : null,
        otherSiteSettingsJson,
        homepageJson,
        themeJson,
        tid
      ]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: 'Tenant school not found' });
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [req.user.username, req.user.role, `UPDATE_TENANT_${tid}`]);
    if (hasHomepage) {
      await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [req.user.username, req.user.role, `UPDATE_HOMEPAGE_CMS_${tid}`]);
    }
    if (hasTheme) {
      await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [req.user.username, req.user.role, `UPDATE_SITE_THEME_${tid}`]);
    }
    res.json({ tenant: r.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update school configuration', details: err.message });
  }
});

app.post('/tenants', requirePrincipal, async (req, res) => {
  try {
    const { id, slug, schoolName, board, udiseCode, city, academicYear, feePrefix } = req.body || {};
    if (!id || !schoolName) return res.status(400).json({ error: 'Tenant id and schoolName are required' });
    const cleanId = String(id).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-');
    const uniqueSlug = await generateUniqueSlug(slug || schoolName || cleanId);
    const r = await pool.query(
      `INSERT INTO tenants (id, slug, school_name, board, udise_code, city, academic_year, fee_prefix, setup_completed)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)
       RETURNING ${TENANT_SELECT}`,
      [cleanId, uniqueSlug, schoolName.trim(), board || 'Telangana SSC / CBSE', udiseCode || '36090100999', city || 'Hyderabad', academicYear || '2026-27', feePrefix || 'RCPT']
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

// --- Branch (tenant) administration: Admin owns all branches, Principal owns its own ---
function tenantGuard(req, res, tid) {
  // Admin may manage any branch; Principal only its own tenant.
  if (req.user.role === 'Admin') return true;
  const own = String(req.user.tenantId || 'TS-WARANGAL-01').trim();
  if (own !== String(tid).trim()) {
    res.status(403).json({ error: 'You can only manage your own school branch' });
    return false;
  }
  return true;
}

app.put('/tenants/:id', requirePrincipal, async (req, res) => {
  try {
    const tid = String(req.params.id).trim();
    if (!tenantGuard(req, res, tid)) return;
    const { schoolName, board, udiseCode, city, state, phone, feePrefix, academicYear, address, branchCode, setupChecklist, setupCompleted, active } = req.body || {};
    const checklistJson = setupChecklist && typeof setupChecklist === 'object' && !Array.isArray(setupChecklist) ? JSON.stringify(setupChecklist) : null;
    const r = await pool.query(
      `UPDATE tenants SET
         school_name = COALESCE($1, school_name), board = COALESCE($2, board), udise_code = COALESCE($3, udise_code),
         city = COALESCE($4, city), state = COALESCE($5, state), phone = COALESCE($6, phone),
         fee_prefix = COALESCE($7, fee_prefix), academic_year = COALESCE($8, academic_year),
         address = COALESCE($9, address), branch_code = COALESCE($10, branch_code),
         setup_checklist = COALESCE(setup_checklist, '{}'::jsonb) || COALESCE($11::jsonb, '{}'::jsonb),
         setup_completed = COALESCE($12, setup_completed), active = COALESCE($13, active)
       WHERE id = $14 RETURNING ${TENANT_SELECT}`,
      [schoolName || null, board || null, udiseCode || null, city || null, state || null, phone || null,
       feePrefix || null, academicYear || null, address || null, branchCode || null, checklistJson,
       typeof setupCompleted === 'boolean' ? setupCompleted : null, typeof active === 'boolean' ? active : null, tid]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: 'Branch not found' });
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1,$2,$3)', [req.user.username, req.user.role, `UPDATE_BRANCH_${tid}`]);
    res.json({ tenant: r.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update branch', details: err.message });
  }
});

app.post('/tenants/:id/assign-principal', requireAdmin, async (req, res) => {
  try {
    const tid = String(req.params.id).trim();
    const { username, fullName } = req.body || {};
    if (!username) return res.status(400).json({ error: 'username is required' });
    const clean = String(username).trim().toLowerCase();
    const t = await pool.query('SELECT id FROM tenants WHERE id = $1', [tid]);
    if (t.rows.length === 0) return res.status(404).json({ error: 'Branch not found' });
    const existing = await pool.query('SELECT id, role FROM users WHERE username = $1', [clean]);
    if (existing.rows.length) {
      await pool.query(`UPDATE users SET role = 'Principal', grade = 'Administration', tenant_id = $1 WHERE username = $2`, [tid, clean]);
    } else {
      const hash = await bcrypt.hash('password123', 10);
      await pool.query(
        `INSERT INTO users (username, password_hash, full_name, role, email, grade, campus_id, tenant_id)
         VALUES ($1,$2,$3,'Principal',$4,'Administration','main-campus',$5)`,
        [clean, hash, (fullName && String(fullName).trim()) || `Principal (${tid})`, `${clean}@schoolos-enterprise.edu`, tid]
      );
    }
    await pool.query('UPDATE tenants SET principal_username = $1 WHERE id = $2', [clean, tid]);
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1,$2,$3)', [req.user.username, req.user.role, `ASSIGN_PRINCIPAL_${tid}_${clean}`]);
    res.json({ branchId: tid, principalUsername: clean });
  } catch (err) {
    res.status(500).json({ error: 'Failed to assign principal', details: err.message });
  }
});

app.delete('/tenants/:id', requireAdmin, async (req, res) => {
  try {
    const tid = String(req.params.id).trim();
    if (tid === 'TS-WARANGAL-01') return res.status(400).json({ error: 'Cannot remove the primary demo branch' });
    if (String(req.query.hard || '') === 'true') {
      const r = await pool.query('DELETE FROM tenants WHERE id = $1 RETURNING id', [tid]);
      if (r.rows.length === 0) return res.status(404).json({ error: 'Branch not found' });
      await pool.query('DELETE FROM users WHERE tenant_id = $1', [tid]);
      await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1,$2,$3)', [req.user.username, req.user.role, `DELETE_BRANCH_${tid}`]);
      return res.json({ deleted: tid });
    }
    const r = await pool.query('UPDATE tenants SET active = FALSE WHERE id = $1 RETURNING id', [tid]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'Branch not found' });
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1,$2,$3)', [req.user.username, req.user.role, `DEACTIVATE_BRANCH_${tid}`]);
    res.json({ deactivated: tid });
  } catch (err) {
    res.status(500).json({ error: 'Failed to remove branch', details: err.message });
  }
});

app.get('/tenants/:id/setup', requirePrincipal, async (req, res) => {
  try {
    const tid = String(req.params.id).trim();
    if (!tenantGuard(req, res, tid)) return;
    const t = await pool.query(`SELECT ${TENANT_SELECT} FROM tenants WHERE id = $1`, [tid]);
    if (t.rows.length === 0) return res.status(404).json({ error: 'Branch not found' });
    const counts = await pool.query(
      `SELECT role, COUNT(*)::int AS n FROM users WHERE COALESCE(tenant_id,'TS-WARANGAL-01') = $1 GROUP BY role`,
      [tid]
    );
    const byRole = Object.fromEntries(counts.rows.map((r) => [r.role, r.n]));
    const checklist = t.rows[0].setupChecklist || {};
    const steps = [
      { key: 'identity', label: 'School identity & branding', done: Boolean(t.rows[0].schoolName && t.rows[0].udiseCode) },
      { key: 'principal', label: 'Principal assigned', done: Boolean(t.rows[0].principalUsername) },
      { key: 'teachers', label: 'Teaching staff added', done: (byRole.Teacher || 0) > 0 },
      { key: 'students', label: 'Students enrolled', done: (byRole.Student || 0) > 0 },
      { key: 'parents', label: 'Parent accounts linked', done: (byRole.Parent || 0) > 0 },
      { key: 'accounts', label: 'Accounts & office staff', done: (byRole.Accountant || 0) > 0 && (byRole.Staff || 0) > 0 },
      { key: 'channels', label: 'Alert channels configured', done: Boolean(checklist.channels) },
      { key: 'fees', label: 'Fee structure ready', done: Boolean(checklist.fees) },
      { key: 'golive', label: 'Go-live reviewed', done: Boolean(checklist.golive) }
    ];
    const completed = steps.filter((s) => s.done).length;
    res.json({ branch: t.rows[0], counts: byRole, steps, completed, total: steps.length, percent: Math.round((completed / steps.length) * 100) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute setup progress', details: err.message });
  }
});

app.put('/users/:id/role', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { role } = req.body || {};
    if (!VALID_ROLES.includes(role)) return res.status(400).json({ error: `Role must be one of: ${VALID_ROLES.join(', ')}` });
    const normalized = normalizeRoleFields(role, null, null);
    const r = await pool.query(`UPDATE users SET role = $1, grade = COALESCE($2, grade) WHERE id = $3 RETURNING ${USER_SELECT}`, [role, normalized.grade, id]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1,$2,$3)', [req.user.username, req.user.role, `CHANGE_ROLE_${id}_${role}`]);
    res.json({ user: r.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to change role', details: err.message });
  }
});

// Bulk CSV import of students / staff / parents (Principal or Admin). Supports dryRun.
function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

app.post('/users/import', requirePrincipal, async (req, res) => {
  try {
    const { csv, dryRun = false } = req.body || {};
    if (!csv || typeof csv !== 'string') return res.status(400).json({ error: 'csv text is required' });
    const tid = String(req.headers['x-tenant-id'] || req.user.tenantId || 'TS-WARANGAL-01').trim();
    const lines = csv.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return res.status(400).json({ error: 'CSV needs a header row and at least one data row' });
    const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
    const idx = (name) => header.indexOf(name);
    const col = { username: idx('username'), fullName: idx('fullname'), role: idx('role'), grade: idx('grade'), section: idx('section'), email: idx('email'), phone: idx('guardianphone'), admissionNo: idx('admissionno'), studentId: idx('linkedstudentid') };
    if (col.username < 0 || col.fullName < 0 || col.role < 0) {
      return res.status(400).json({ error: 'CSV header must include username, fullName, role (optional: grade, section, email, guardianPhone, admissionNo, linkedStudentId)' });
    }
    const hash = await bcrypt.hash('password123', 10);
    const created = [];
    const skipped = [];
    const errors = [];
    for (let li = 1; li < lines.length; li += 1) {
      const cells = parseCsvLine(lines[li]);
      const get = (c) => (c >= 0 ? (cells[c] || '').trim() : '');
      const username = get(col.username).toLowerCase();
      const fullName = get(col.fullName);
      const role = get(col.role);
      const rowLabel = `row ${li + 1} (${username || '?'})`;
      if (!USERNAME_REGEX.test(username)) { errors.push({ row: rowLabel, error: 'invalid username' }); continue; }
      if (!fullName || !FULLNAME_REGEX.test(fullName)) { errors.push({ row: rowLabel, error: 'invalid fullName' }); continue; }
      if (!VALID_ROLES.includes(role)) { errors.push({ row: rowLabel, error: `invalid role ${role}` }); continue; }
      if ((role === 'Admin' || role === 'Principal') && req.user.role !== 'Admin') { errors.push({ row: rowLabel, error: 'only Admin can import Admin/Principal' }); continue; }
      const normalized = normalizeRoleFields(role, get(col.grade), get(col.studentId));
      if (dryRun) { created.push({ username, fullName, role }); continue; }
      const ins = await pool.query(
        `INSERT INTO users (username, password_hash, full_name, role, email, grade, linked_student_id, admission_no, section, guardian_phone, campus_id, tenant_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'main-campus',$11)
         ON CONFLICT (username) DO NOTHING RETURNING ${USER_SELECT}`,
        [username, hash, fullName, role, get(col.email) || null, normalized.grade, normalized.linkedStudentId, get(col.admissionNo) || null, get(col.section) || null, get(col.phone) || null, tid]
      );
      if (ins.rows.length) created.push(ins.rows[0]);
      else skipped.push({ username, reason: 'username already exists' });
    }
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1,$2,$3)', [req.user.username, req.user.role, `CSV_IMPORT_${dryRun ? 'DRYRUN_' : ''}${created.length}`]);
    res.json({ dryRun: Boolean(dryRun), createdCount: created.length, skippedCount: skipped.length, errorCount: errors.length, created, skipped, errors });
  } catch (err) {
    res.status(500).json({ error: 'Failed to import CSV', details: err.message });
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
      `UPDATE otp_challenges
       SET verified = TRUE
       WHERE id = (
         SELECT id FROM otp_challenges
         WHERE phone = $1 AND code = $2 AND verified = FALSE AND expires_at > NOW()
         ORDER BY id DESC LIMIT 1
       ) AND verified = FALSE
       RETURNING id, username`,
      [tail, code]
    );
    if (cRes.rows.length === 0) return res.status(401).json({ error: 'Invalid or expired OTP code' });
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

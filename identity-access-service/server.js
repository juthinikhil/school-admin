const fs = require('fs');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const { applyCors, createRateLimiter } = require(
  fs.existsSync('./shared/express-base.js') ? './shared/express-base.js' : '../shared/express-base.js'
);

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'school-os-enterprise-dev-jwt-secret';
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/identity_db';
const ENABLE_DEMO_MODE = String(process.env.ENABLE_DEMO_MODE ?? 'true').toLowerCase() !== 'false';
const VALID_ROLES = ['Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'];

const pool = new Pool({ connectionString: DATABASE_URL });

applyCors(app);
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 400) }));
const loginLimiter = createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_LOGIN_MAX || 60), message: 'Too many login attempts. Please wait a minute.' });

app.use(express.json());

const USER_SELECT = `
  id, username, full_name AS "fullName", role, email, grade,
  linked_student_id AS "linkedStudentId", admission_no AS "admissionNo",
  section, blood_group AS "bloodGroup", guardian_phone AS "guardianPhone",
  medical_notes AS "medicalNotes", qualification, homeroom_class AS "homeroomClass",
  weekly_hours AS "weeklyHours", office_hours AS "officeHours",
  COALESCE(campus_id, 'main-campus') AS "campusId", created_at AS "createdAt"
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
      `);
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
  const token = extractToken(req);
  if (!token) return res.status(401).json({ error: 'No token provided' });
  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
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
      id: enriched.id,
      username: enriched.username,
      fullName: enriched.fullName,
      role: enriched.role,
      campusId: enriched.campusId || 'main-campus',
      linkedStudentId: enriched.linkedStudentId,
      linkedStudentIds: enriched.linkedStudentIds
    },
    JWT_SECRET,
    { expiresIn: '8h' }
  );
  return { profile: enriched, token };
}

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
      qualification, homeroomClass, weeklyHours, officeHours, campusId
    } = req.body || {};
    if (!username || typeof username !== 'string' || username.trim().length < 2) {
      return res.status(400).json({ error: 'Valid username is required' });
    }
    if (!password || typeof password !== 'string' || password.length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters' });
    }
    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: `Role must be one of: ${VALID_ROLES.join(', ')}` });
    }

    const cleanUsername = username.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, 10);
    const displayName = (fullName && fullName.trim()) || cleanUsername;

    const result = await pool.query(
      `INSERT INTO users (username, password_hash, full_name, role, email, grade, linked_student_id, admission_no, section, blood_group, guardian_phone, medical_notes, qualification, homeroom_class, weekly_hours, office_hours, campus_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       RETURNING ${USER_SELECT}`,
      [
        cleanUsername, passwordHash, displayName, role, email || null, grade || null, linkedStudentId || null,
        admissionNo || null, section || null, bloodGroup || null, guardianPhone || null, medicalNotes || null,
        qualification || null, homeroomClass || null, weeklyHours ? Number(weeklyHours) : 18, officeHours || null,
        (campusId && String(campusId).trim()) || 'main-campus'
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

    const cleanUsername = username.trim().toLowerCase();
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

app.post('/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 4) {
      return res.status(400).json({ error: 'currentPassword and newPassword (min 4 chars) are required' });
    }
    const result = await pool.query('SELECT id, username, role, password_hash FROM users WHERE username = $1', [req.user.username]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const valid = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });
    const nextHash = await bcrypt.hash(String(newPassword), 10);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [nextHash, result.rows[0].id]);
    await pool.query('INSERT INTO auth_audit_logs (username, role, action) VALUES ($1, $2, $3)', [req.user.username, req.user.role, 'CHANGE_OWN_PASSWORD']);
    res.json({ updated: true, message: 'Password updated successfully' });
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

app.get('/users', async (req, res) => {
  try {
    const { role, q, studentId } = req.query;
    const clauses = [];
    const params = [];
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
    res.json({ users: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users', details: err.message });
  }
});

app.get('/contacts', async (req, res) => {
  try {
    const { studentId, username, role } = req.query;
    const contacts = [];
    const seen = new Set();
    const pushRows = (rows) => {
      for (const r of rows) {
        if (seen.has(r.username)) continue;
        seen.add(r.username);
        contacts.push(r);
      }
    };

    if (username) {
      const uRes = await pool.query(
        `SELECT ${USER_SELECT} FROM users WHERE username = $1`,
        [String(username).trim().toLowerCase()]
      );
      pushRows(uRes.rows);
    }

    if (studentId) {
      const sid = String(studentId).trim();
      const sRes = await pool.query(
        `SELECT ${USER_SELECT}
         FROM users
         WHERE linked_student_id = $1
            OR username IN (SELECT parent_username FROM parent_student_links WHERE student_id = $1)
         ORDER BY CASE WHEN role = 'Parent' THEN 0 ELSE 1 END, id ASC`,
        [sid]
      );
      pushRows(sRes.rows);
    }

    if (role && VALID_ROLES.includes(String(role))) {
      const rRes = await pool.query(
        `SELECT ${USER_SELECT} FROM users WHERE role = $1 ORDER BY id ASC LIMIT 50`,
        [String(role)]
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
    let passwordHash = null;
    if (password && typeof password === 'string' && password.length >= 4) {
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

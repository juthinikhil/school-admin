const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const { createClient } = require('redis');
const { applyCors, applyObservability, createRateLimiter, createAuthHelpers, resolveTenantId } = require(
  fs.existsSync('./shared/express-base.js') ? './shared/express-base.js' : '../shared/express-base.js'
);

const app = express();
const PORT = process.env.PORT || 4002;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'school-os-enterprise-dev-jwt-secret') {
  throw new Error('JWT_SECRET must be set to a strong secret - refusing to start with missing/dev-default secret');
}
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/attendance_db';
const REDIS_URL = process.env.REDIS_URL || 'redis://redis-event-cache:6379';
const NOTIFY_URL = process.env.NOTIFY_URL || 'http://alerts-notification-service:4007';
const VALID_STATUSES = ['present', 'absent', 'late', 'excused'];

const pool = new Pool({ connectionString: DATABASE_URL });
const redisClient = createClient({ url: REDIS_URL });
redisClient.on('error', (err) => console.error('Redis error:', err.message));
const { requireRole, resolveStudentScope } = createAuthHelpers(jwt, JWT_SECRET);

applyCors(app);
applyObservability(app, 'attendance-campus-service');
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 400) }));

app.use(express.json());

async function logAudit(actor, action, details) {
  try {
    await pool.query('INSERT INTO attendance_audit_logs (actor, action, details) VALUES ($1, $2, $3)', [actor || 'system', action, details]);
  } catch {}
}

async function notifyAbsenceIfUninformed(actorUsername, row) {
  if (!row || row.status !== 'absent') return;
  try {
    const lv = await pool.query('SELECT 1 FROM leave_requests WHERE student_id = $1 AND leave_date = $2 LIMIT 1', [row.studentId, row.date]);
    if (lv.rows.length > 0) return;
    const tenantId = row.tenantId || 'TS-WARANGAL-01';
    const internalJwt = jwt.sign(
      { username: actorUsername || 'attendance-campus-service', role: 'Teacher', tenantId, jti: crypto.randomUUID() },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    fetch(`${NOTIFY_URL}/notifications/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${internalJwt}`, 'X-Tenant-Id': tenantId },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        title: `Absence Alert: ${row.studentName}`,
        message: `${row.studentName} (${row.studentId}) was marked absent in ${row.classId} on ${row.date} with no prior leave request.`,
        category: 'Attendance',
        severity: 'warn',
        targetRole: 'Parent',
        studentId: row.studentId,
        linkHref: '/attendance',
        channels: ['in_app', 'email', 'whatsapp', 'sms']
      })
    }).catch(() => {});
  } catch {}
}

async function initConnections(retries = 10) {
  while (retries > 0) {
    try {
      if (!redisClient.isOpen) await redisClient.connect();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS attendance_logs (
          id SERIAL PRIMARY KEY,
          class_id TEXT NOT NULL,
          student_id TEXT NOT NULL,
          student_name TEXT DEFAULT '',
          status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late', 'excused')),
          date TEXT NOT NULL,
          marked_by TEXT DEFAULT 'system',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS leave_requests (
          id SERIAL PRIMARY KEY,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          class_id TEXT NOT NULL,
          reason TEXT NOT NULL,
          leave_date TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
          reviewed_by TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS substitute_assignments (
          id SERIAL PRIMARY KEY,
          absent_teacher TEXT NOT NULL,
          substitute_teacher TEXT NOT NULL,
          class_id TEXT NOT NULL,
          period_label TEXT NOT NULL,
          sub_date TEXT NOT NULL,
          reason TEXT DEFAULT '',
          assigned_by TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS school_classes (
          class_id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          teacher TEXT NOT NULL,
          period TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS attendance_audit_logs (
          id SERIAL PRIMARY KEY,
          actor TEXT NOT NULL,
          action TEXT NOT NULL,
          details TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS ptm_slots (
          id SERIAL PRIMARY KEY,
          teacher_username TEXT NOT NULL,
          teacher_name TEXT NOT NULL,
          slot_date TEXT NOT NULL,
          slot_time TEXT NOT NULL,
          student_id TEXT,
          student_name TEXT,
          parent_username TEXT,
          status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Booked', 'Completed')),
          notes TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS school_holidays (
          id SERIAL PRIMARY KEY,
          holiday_date TEXT NOT NULL,
          title TEXT NOT NULL,
          category TEXT DEFAULT 'Holiday',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS transport_routes (
          id SERIAL PRIMARY KEY,
          route_name TEXT NOT NULL,
          vehicle_no TEXT NOT NULL,
          driver_name TEXT NOT NULL,
          driver_phone TEXT NOT NULL,
          stops TEXT NOT NULL,
          morning_status TEXT DEFAULT 'On Time',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS teacher_leaves (
          id SERIAL PRIMARY KEY,
          teacher_username TEXT NOT NULL,
          teacher_name TEXT NOT NULL,
          leave_date TEXT NOT NULL,
          class_id TEXT NOT NULL,
          reason TEXT NOT NULL,
          substitute_teacher TEXT DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_att_class_date ON attendance_logs(class_id, date);
        CREATE INDEX IF NOT EXISTS idx_att_student ON attendance_logs(student_id);
        ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
      `);
      console.log('Attendance DB & Redis ready');
      return;
    } catch (err) {
      retries -= 1;
      console.error(`Attendance init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to initialize attendance connections');
}

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    const pong = redisClient.isOpen ? await redisClient.ping() : 'DISCONNECTED';
    res.json({ status: 'ok', service: 'attendance-campus-service', db: 'connected', redis: pong === 'PONG' ? 'connected' : pong });
  } catch (err) {
    res.status(500).json({ status: 'error', service: 'attendance-campus-service', error: err.message });
  }
});

app.get('/attendance', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { studentId } = req.query;
    const scope = resolveStudentScope(req, res, studentId);
    if (!scope) return;
    let query = `SELECT id, class_id AS "classId", student_id AS "studentId", student_name AS "studentName", status, date, marked_by AS "markedBy", created_at AS "createdAt"
                 FROM attendance_logs WHERE COALESCE(tenant_id, 'TS-WARANGAL-01') = $1`;
    const params = [tenantId];
    if (scope.restricted) {
      params.push(scope.allowedIds);
      query += ` AND student_id = ANY($${params.length}::text[])`;
    } else if (scope.studentId) {
      params.push(scope.studentId);
      query += ` AND student_id = $${params.length}`;
    }
    query += ' ORDER BY date DESC, id DESC LIMIT 150';
    const result = await pool.query(query, params);
    const total = result.rows.length;
    const present = result.rows.filter((r) => r.status === 'present').length;
    const rate = total ? Math.round((present / total) * 100) : 100;
    res.json({ records: result.rows, summary: { total, present, rate } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load attendance summary', details: err.message });
  }
});

app.get('/attendance/:classId', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { classId } = req.params;
    const { date } = req.query;
    const cacheKey = `attendance:${tenantId}:${classId}:${date || 'all'}`;

    if (redisClient.isReady) {
      try {
        const cached = await redisClient.get(cacheKey);
        if (cached) return res.json({ classId, cached: true, records: JSON.parse(cached) });
      } catch {}
    }

    let query = `SELECT id, class_id AS "classId", student_id AS "studentId", student_name AS "studentName", status, date, marked_by AS "markedBy", created_at AS "createdAt"
                 FROM attendance_logs WHERE class_id = $1 AND COALESCE(tenant_id, 'TS-WARANGAL-01') = $2`;
    const params = [classId, tenantId];
    if (date) { query += ' AND date = $3'; params.push(date); }
    query += ' ORDER BY date DESC, id DESC';

    const result = await pool.query(query, params);
    if (redisClient.isReady) {
      try {
        await redisClient.set(cacheKey, JSON.stringify(result.rows), { EX: 60 });
      } catch {}
    }
    res.json({ classId, cached: false, records: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch attendance records', details: err.message });
  }
});

async function clearClassCache(classId, logDate, tenantId = 'TS-WARANGAL-01') {
  if (redisClient.isReady) {
    try {
      await redisClient.del(`attendance:${tenantId}:${classId}:all`);
      if (logDate) await redisClient.del(`attendance:${tenantId}:${classId}:${logDate}`);
    } catch {}
  }
}

app.post('/attendance/mark', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { classId, studentId, studentName, status, date } = req.body || {};
    if (!classId || !studentId || !status) return res.status(400).json({ error: 'classId, studentId, and status are required' });
    const cleanStatus = status.trim().toLowerCase();
    if (!VALID_STATUSES.includes(cleanStatus)) return res.status(400).json({ error: `status must be one of: ${VALID_STATUSES.join(', ')}` });

    const tenantId = resolveTenantId(req);
    const logDate = (date && date.trim()) || new Date().toISOString().split('T')[0];
    const result = await pool.query(
      `INSERT INTO attendance_logs (class_id, student_id, student_name, status, date, marked_by, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, class_id AS "classId", student_id AS "studentId", student_name AS "studentName", status, date, marked_by AS "markedBy", created_at AS "createdAt"`,
      [classId.trim(), studentId.trim(), studentName || studentId, cleanStatus, logDate, req.user.username, tenantId]
    );

    await clearClassCache(classId.trim(), logDate, tenantId);
    await logAudit(req.user.username, 'MARK', `Marked ${studentId} as ${cleanStatus} in ${classId} (${logDate})`);
    notifyAbsenceIfUninformed(req.user.username, { ...result.rows[0], tenantId });
    res.status(201).json({ message: 'Attendance recorded', log: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark attendance', details: err.message });
  }
});

app.post('/attendance/bulk', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { classId, date, entries } = req.body || {};
    if (!classId || !Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ error: 'classId and non-empty entries array are required' });
    }
    const tenantId = resolveTenantId(req);
    const logDate = (date && date.trim()) || new Date().toISOString().split('T')[0];
    const inserted = [];
    for (const item of entries) {
      const cleanStatus = String(item.status || 'present').trim().toLowerCase();
      if (!VALID_STATUSES.includes(cleanStatus)) continue;
      const r = await pool.query(
        `INSERT INTO attendance_logs (class_id, student_id, student_name, status, date, marked_by, tenant_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, class_id AS "classId", student_id AS "studentId", student_name AS "studentName", status, date, marked_by AS "markedBy"`,
        [classId.trim(), String(item.studentId).trim(), item.studentName || item.studentId, cleanStatus, logDate, req.user.username, tenantId]
      );
      inserted.push(r.rows[0]);
    }
    await clearClassCache(classId.trim(), logDate, tenantId);
    await logAudit(req.user.username, 'BULK_ROLLCALL', `Submitted ${inserted.length} roll-call entries for ${classId} (${logDate})`);
    for (const row of inserted) {
      if (row.status === 'absent') notifyAbsenceIfUninformed(req.user.username, { ...row, tenantId });
    }
    res.status(201).json({ count: inserted.length, logs: inserted });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit bulk roll-call', details: err.message });
  }
});

app.put('/attendance/:id', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { status, date } = req.body || {};
    const prev = await pool.query('SELECT status, student_id AS "studentId", class_id AS "classId" FROM attendance_logs WHERE id = $1', [req.params.id]);
    if (prev.rows.length === 0) return res.status(404).json({ error: 'Attendance log not found' });

    const cleanStatus = status ? status.trim().toLowerCase() : null;
    if (cleanStatus && !VALID_STATUSES.includes(cleanStatus)) return res.status(400).json({ error: `status must be one of: ${VALID_STATUSES.join(', ')}` });
    const result = await pool.query(
      `UPDATE attendance_logs
       SET status = COALESCE($1, status), date = COALESCE($2, date), marked_by = $3
       WHERE id = $4
       RETURNING id, class_id AS "classId", student_id AS "studentId", student_name AS "studentName", status, date, marked_by AS "markedBy", created_at AS "createdAt"`,
      [cleanStatus, date || null, req.user.username, req.params.id]
    );
    const row = result.rows[0];
    await clearClassCache(row.classId, row.date, resolveTenantId(req));
    await logAudit(req.user.username, 'OVERRIDE', `Changed ${row.studentId} (${row.classId}) ${prev.rows[0].status} -> ${row.status}`);
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update attendance log', details: err.message });
  }
});

app.delete('/attendance/:id', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM attendance_logs WHERE id = $1 RETURNING id, class_id AS "classId", date', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Attendance log not found' });
    const row = result.rows[0];
    await clearClassCache(row.classId, row.date, resolveTenantId(req));
    await logAudit(req.user.username, 'DELETE', `Deleted attendance log #${row.id} (${row.classId})`);
    res.json({ deleted: true, id: row.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete attendance log', details: err.message });
  }
});

// Principal Daily Registry Compliance Monitor (reads classes from DB)
app.get('/compliance/registry', async (req, res) => {
  try {
    const targetDate = (req.query.date && req.query.date.trim()) || new Date().toISOString().split('T')[0];
    const [classesRes, logsRes] = await Promise.all([
      pool.query('SELECT class_id AS "classId", title, teacher, period FROM school_classes ORDER BY class_id ASC'),
      pool.query(
        `SELECT class_id AS "classId", COUNT(*)::int AS "markedCount", MAX(created_at) AS "lastMarkedAt", MAX(marked_by) AS "markedBy"
         FROM attendance_logs WHERE date = $1 GROUP BY class_id`,
        [targetDate]
      )
    ]);
    const byClass = new Map(logsRes.rows.map((r) => [r.classId, r]));
    const compliance = classesRes.rows.map((c) => {
      const hit = byClass.get(c.classId);
      return {
        ...c,
        date: targetDate,
        markedCount: hit ? hit.markedCount : 0,
        lastMarkedAt: hit ? hit.lastMarkedAt : null,
        markedBy: hit ? hit.markedBy : null,
        status: hit ? 'Submitted' : 'Missing'
      };
    });
    res.json({ date: targetDate, compliance });
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute registry compliance', details: err.message });
  }
});

app.get('/compliance/uninformed-absences', async (req, res) => {
  try {
    const targetDate = req.query.date || new Date().toISOString().split('T')[0];
    const [absRes, lvRes] = await Promise.all([
      pool.query(
        `SELECT id, class_id AS "classId", student_id AS "studentId", student_name AS "studentName", date, marked_by AS "markedBy"
         FROM attendance_logs WHERE date = $1 AND status = 'absent' ORDER BY id DESC`,
        [targetDate]
      ),
      pool.query('SELECT student_id AS "studentId" FROM leave_requests WHERE leave_date = $1', [targetDate])
    ]);
    const leaveSet = new Set(lvRes.rows.map((r) => r.studentId));
    const uninformed = absRes.rows.filter((r) => !leaveSet.has(r.studentId));
    res.json({ date: targetDate, uninformed });
  } catch (err) {
    res.status(500).json({ error: 'Failed to check uninformed absences', details: err.message });
  }
});

app.get('/classes', async (req, res) => {
  try {
    const result = await pool.query('SELECT class_id AS "classId", title, teacher, period FROM school_classes ORDER BY class_id ASC');
    res.json({ classes: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch classes', details: err.message });
  }
});

// Substitute Teacher Roster
app.get('/substitutes', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, absent_teacher AS "absentTeacher", substitute_teacher AS "substituteTeacher", class_id AS "classId",
              period_label AS "periodLabel", sub_date AS "subDate", reason, assigned_by AS "assignedBy", created_at AS "createdAt"
       FROM substitute_assignments ORDER BY id DESC`
    );
    res.json({ substitutes: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch substitutes', details: err.message });
  }
});

app.post('/substitutes', requireRole(['Principal']), async (req, res) => {
  try {
    const { absentTeacher, substituteTeacher, classId, periodLabel, subDate, reason } = req.body || {};
    if (!absentTeacher || !substituteTeacher || !classId) {
      return res.status(400).json({ error: 'absentTeacher, substituteTeacher, and classId are required' });
    }
    const d = (subDate && subDate.trim()) || new Date().toISOString().split('T')[0];
    const result = await pool.query(
      `INSERT INTO substitute_assignments (absent_teacher, substitute_teacher, class_id, period_label, sub_date, reason, assigned_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, absent_teacher AS "absentTeacher", substitute_teacher AS "substituteTeacher", class_id AS "classId", period_label AS "periodLabel", sub_date AS "subDate", reason, assigned_by AS "assignedBy"`,
      [absentTeacher.trim(), substituteTeacher.trim(), classId.trim(), periodLabel || 'Period 1', d, reason || '', req.user.username]
    );
    await logAudit(req.user.username, 'SUBSTITUTE', `Assigned ${substituteTeacher} for ${absentTeacher} (${classId})`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to assign substitute', details: err.message });
  }
});

app.delete('/substitutes/:id', requireRole(['Principal']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM substitute_assignments WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Substitute record not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete substitute', details: err.message });
  }
});

app.get('/leaves', async (req, res) => {
  try {
    const { studentId } = req.query;
    const scope = resolveStudentScope(req, res, studentId);
    if (!scope) return;
    let query = `SELECT id, student_id AS "studentId", student_name AS "studentName", class_id AS "classId", reason, leave_date AS "leaveDate", status, reviewed_by AS "reviewedBy", created_at AS "createdAt"
                 FROM leave_requests`;
    const params = [];
    if (scope.restricted) {
      params.push(scope.allowedIds);
      query += ' WHERE student_id = ANY($1::text[])';
    } else if (scope.studentId) {
      params.push(scope.studentId);
      query += ' WHERE student_id = $1';
    }
    query += ' ORDER BY id DESC';
    const result = await pool.query(query, params);
    res.json({ leaves: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch leave requests', details: err.message });
  }
});

app.post('/leaves', requireRole(['Parent', 'Student', 'Teacher', 'Principal']), async (req, res) => {
  try {
    const { studentId, studentName, classId, reason, leaveDate } = req.body || {};
    if (!studentId || !classId || !reason) return res.status(400).json({ error: 'studentId, classId, and reason are required' });
    if (req.user.role === 'Parent' || req.user.role === 'Student') {
      const allowed = Array.isArray(req.user.linkedStudentIds) && req.user.linkedStudentIds.length
        ? req.user.linkedStudentIds
        : (req.user.linkedStudentId ? [req.user.linkedStudentId] : [req.user.username]);
      if (!allowed.includes(studentId.trim())) {
        return res.status(403).json({ error: 'Access denied: cannot submit leave for another student' });
      }
    }
    const d = (leaveDate && leaveDate.trim()) || new Date().toISOString().split('T')[0];
    const result = await pool.query(
      `INSERT INTO leave_requests (student_id, student_name, class_id, reason, leave_date, status)
       VALUES ($1, $2, $3, $4, $5, 'Pending')
       RETURNING id, student_id AS "studentId", student_name AS "studentName", class_id AS "classId", reason, leave_date AS "leaveDate", status, created_at AS "createdAt"`,
      [studentId.trim(), studentName || studentId, classId.trim(), reason.trim(), d]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit leave request', details: err.message });
  }
});

app.patch('/leaves/:id', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!['Pending', 'Approved', 'Rejected'].includes(status)) return res.status(400).json({ error: 'status must be Pending, Approved, or Rejected' });
    const result = await pool.query(
      `UPDATE leave_requests SET status = $1, reviewed_by = $2 WHERE id = $3
       RETURNING id, student_id AS "studentId", student_name AS "studentName", class_id AS "classId", reason, leave_date AS "leaveDate", status, reviewed_by AS "reviewedBy"`,
      [status, req.user.username, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Leave request not found' });
    await logAudit(req.user.username, 'LEAVE_REVIEW', `${status} leave #${req.params.id}`);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update leave request', details: err.message });
  }
});

app.get('/audit', async (req, res) => {
  try {
    const result = await pool.query('SELECT id, actor, action, details, created_at AS "createdAt" FROM attendance_audit_logs ORDER BY id DESC LIMIT 60');
    res.json({ logs: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch attendance audit logs', details: err.message });
  }
});

// PTM Slot Booking (Teacher creates, Parent books)
app.get('/ptm-slots', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, teacher_username AS "teacherUsername", teacher_name AS "teacherName", slot_date AS "slotDate", slot_time AS "slotTime",
              student_id AS "studentId", student_name AS "studentName", parent_username AS "parentUsername", status, notes
       FROM ptm_slots ORDER BY slot_date ASC, slot_time ASC`
    );
    res.json({ slots: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load PTM slots', details: err.message });
  }
});

app.post('/ptm-slots', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { slotDate, slotTime, notes } = req.body || {};
    if (!slotTime) return res.status(400).json({ error: 'slotTime is required' });
    const d = slotDate || new Date().toISOString().split('T')[0];
    const result = await pool.query(
      `INSERT INTO ptm_slots (teacher_username, teacher_name, slot_date, slot_time, notes, status)
       VALUES ($1, $2, $3, $4, $5, 'Available')
       RETURNING id, teacher_username AS "teacherUsername", teacher_name AS "teacherName", slot_date AS "slotDate", slot_time AS "slotTime", status, notes`,
      [req.user.username, req.user.fullName || req.user.username, d, slotTime.trim(), notes || '10-min parent meeting']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create PTM slot', details: err.message });
  }
});

app.patch('/ptm-slots/:id/book', requireRole(['Parent', 'Teacher', 'Principal']), async (req, res) => {
  try {
    const { studentId, studentName, status, notes } = req.body || {};
    const nextStatus = status && ['Available', 'Booked', 'Completed'].includes(status) ? status : 'Booked';
    if (req.user.role === 'Parent') {
      if (nextStatus !== 'Booked') {
        return res.status(403).json({ error: 'Parents can only book available PTM slots' });
      }
      const allowed = Array.isArray(req.user.linkedStudentIds) && req.user.linkedStudentIds.length
        ? req.user.linkedStudentIds
        : (req.user.linkedStudentId ? [req.user.linkedStudentId] : [req.user.username]);
      if (studentId && !allowed.includes(studentId)) {
        return res.status(403).json({ error: 'Access denied: cannot book PTM for another family student' });
      }
    }
    const result = await pool.query(
      `UPDATE ptm_slots
       SET student_id = CASE WHEN $4 = 'Available' THEN NULL ELSE COALESCE($1, student_id) END,
           student_name = CASE WHEN $4 = 'Available' THEN NULL ELSE COALESCE($2, student_name) END,
           parent_username = CASE WHEN $7 = 'Parent' THEN $3 WHEN $4 = 'Available' THEN NULL ELSE COALESCE(parent_username, $3) END,
           status = $4,
           notes = COALESCE($5, notes)
       WHERE id = $6 AND ($7 <> 'Parent' OR status = 'Available')
       RETURNING id, teacher_username AS "teacherUsername", teacher_name AS "teacherName", slot_date AS "slotDate", slot_time AS "slotTime", student_id AS "studentId", student_name AS "studentName", status, notes`,
      [studentId || null, studentName || null, req.user.username, nextStatus, notes || null, req.params.id, req.user.role]
    );
    if (result.rows.length === 0) {
      if (req.user.role === 'Parent') {
        const exists = await pool.query('SELECT id FROM ptm_slots WHERE id = $1', [req.params.id]);
        if (exists.rows.length > 0) return res.status(409).json({ error: 'PTM slot is already booked' });
      }
      return res.status(404).json({ error: 'PTM slot not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to book PTM slot', details: err.message });
  }
});

app.delete('/ptm-slots/:id', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM ptm_slots WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'PTM slot not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete PTM slot', details: err.message });
  }
});

// School Holidays & Academic Calendar
app.get('/holidays', async (req, res) => {
  try {
    const result = await pool.query('SELECT id, holiday_date AS "holidayDate", title, category FROM school_holidays ORDER BY holiday_date ASC');
    res.json({ holidays: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load holidays', details: err.message });
  }
});

app.post('/holidays', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const { holidayDate, title, category } = req.body || {};
    if (!holidayDate || !title) return res.status(400).json({ error: 'holidayDate and title are required' });
    const result = await pool.query(
      'INSERT INTO school_holidays (holiday_date, title, category) VALUES ($1, $2, $3) RETURNING id, holiday_date AS "holidayDate", title, category',
      [holidayDate.trim(), title.trim(), (category && category.trim()) || 'Holiday']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to add holiday', details: err.message });
  }
});

app.delete('/holidays/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM school_holidays WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Holiday not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete holiday', details: err.message });
  }
});

// School Bus / Transport Routes
app.get('/transport', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, route_name AS "routeName", vehicle_no AS "vehicleNo", driver_name AS "driverName", driver_phone AS "driverPhone", stops, morning_status AS "morningStatus" FROM transport_routes ORDER BY id ASC'
    );
    res.json({ routes: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load transport routes', details: err.message });
  }
});

app.post('/transport', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const { routeName, vehicleNo, driverName, driverPhone, stops, morningStatus } = req.body || {};
    if (!routeName || !vehicleNo || !driverName) return res.status(400).json({ error: 'routeName, vehicleNo, and driverName are required' });
    const result = await pool.query(
      `INSERT INTO transport_routes (route_name, vehicle_no, driver_name, driver_phone, stops, morning_status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, route_name AS "routeName", vehicle_no AS "vehicleNo", driver_name AS "driverName", driver_phone AS "driverPhone", stops, morning_status AS "morningStatus"`,
      [routeName.trim(), vehicleNo.trim(), driverName.trim(), (driverPhone || '+91-98400-00000').trim(), (stops || 'Main Gate').trim(), morningStatus || 'On Time']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to add route', details: err.message });
  }
});

app.patch('/transport/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const { routeName, vehicleNo, driverName, driverPhone, stops, morningStatus } = req.body || {};
    const sets = [];
    const params = [];
    if (routeName !== undefined) { params.push(String(routeName).trim()); sets.push(`route_name = $${params.length}`); }
    if (vehicleNo !== undefined) { params.push(String(vehicleNo).trim()); sets.push(`vehicle_no = $${params.length}`); }
    if (driverName !== undefined) { params.push(String(driverName).trim()); sets.push(`driver_name = $${params.length}`); }
    if (driverPhone !== undefined) { params.push(String(driverPhone).trim()); sets.push(`driver_phone = $${params.length}`); }
    if (stops !== undefined) { params.push(String(stops).trim()); sets.push(`stops = $${params.length}`); }
    if (morningStatus !== undefined) { params.push(String(morningStatus).trim()); sets.push(`morning_status = $${params.length}`); }
    if (sets.length === 0) return res.status(400).json({ error: 'Provide at least one route field to update' });
    params.push(req.params.id);
    const result = await pool.query(
      `UPDATE transport_routes SET ${sets.join(', ')} WHERE id = $${params.length}
       RETURNING id, route_name AS "routeName", vehicle_no AS "vehicleNo", driver_name AS "driverName", driver_phone AS "driverPhone", stops, morning_status AS "morningStatus"`,
      params
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Route not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update route', details: err.message });
  }
});

app.delete('/transport/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM transport_routes WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Route not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete route', details: err.message });
  }
});

// QR Gate Check-In & Teacher Leaves
app.post('/attendance/qr-checkin', requireRole(['Teacher', 'Principal', 'Staff']), async (req, res) => {
  try {
    const { studentId, studentName, classId } = req.body || {};
    if (!studentId) return res.status(400).json({ error: 'studentId is required' });
    const targetClass = (classId && classId.trim()) || 'cls9-math';
    const d = new Date().toISOString().split('T')[0];
    const result = await pool.query(
      `INSERT INTO attendance_logs (class_id, student_id, student_name, status, date, marked_by)
       VALUES ($1, $2, $3, 'present', $4, $5)
       RETURNING id, class_id AS "classId", student_id AS "studentId", student_name AS "studentName", status, date, marked_by AS "markedBy"`,
      [targetClass, studentId.trim(), studentName || studentId, d, `${req.user.username} (QR)`]
    );
    await clearClassCache(targetClass, d);
    await logAudit(req.user.username, 'QR_CHECKIN', `QR Gate check-in for ${studentId} (${targetClass})`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed QR check-in', details: err.message });
  }
});

app.get('/teacher-leaves', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, teacher_username AS "teacherUsername", teacher_name AS "teacherName", leave_date AS "leaveDate",
              class_id AS "classId", reason, substitute_teacher AS "substituteTeacher", status, created_at AS "createdAt"
       FROM teacher_leaves ORDER BY id DESC`
    );
    res.json({ leaves: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load teacher leaves', details: err.message });
  }
});

app.post('/teacher-leaves', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { leaveDate, classId, reason } = req.body || {};
    if (!classId || !reason) return res.status(400).json({ error: 'classId and reason are required' });
    const d = (leaveDate && leaveDate.trim()) || new Date().toISOString().split('T')[0];
    const result = await pool.query(
      `INSERT INTO teacher_leaves (teacher_username, teacher_name, leave_date, class_id, reason, status)
       VALUES ($1, $2, $3, $4, $5, 'Pending')
       RETURNING id, teacher_username AS "teacherUsername", teacher_name AS "teacherName", leave_date AS "leaveDate", class_id AS "classId", reason, status`,
      [req.user.username, req.user.fullName || req.user.username, d, classId.trim(), reason.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit teacher leave', details: err.message });
  }
});

app.patch('/teacher-leaves/:id', requireRole(['Principal']), async (req, res) => {
  try {
    const { status, substituteTeacher } = req.body || {};
    if (!['Pending', 'Approved', 'Rejected'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
    const result = await pool.query(
      `UPDATE teacher_leaves SET status = $1, substitute_teacher = COALESCE($2, substitute_teacher)
       WHERE id = $3
       RETURNING id, teacher_username AS "teacherUsername", teacher_name AS "teacherName", leave_date AS "leaveDate", class_id AS "classId", reason, substitute_teacher AS "substituteTeacher", status`,
      [status, substituteTeacher || null, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Teacher leave not found' });
    const row = result.rows[0];
    if (status === 'Approved' && substituteTeacher) {
      await pool.query(
        `INSERT INTO substitute_assignments (absent_teacher, substitute_teacher, class_id, period_label, sub_date, reason, assigned_by)
         VALUES ($1, $2, $3, 'Cover Period', $4, $5, $6)`,
        [row.teacherName, substituteTeacher.trim(), row.classId, row.leaveDate, row.reason, req.user.username]
      );
    }
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: 'Failed to review teacher leave', details: err.message });
  }
});

app.use((err, req, res, next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initConnections()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => console.log(`Attendance Service on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

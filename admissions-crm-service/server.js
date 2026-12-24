const fs = require('fs');
const crypto = require('crypto');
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
              previous_school AS "previousSchool", stage, concession_pct::float AS "concessionPct",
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

app.post('/enquiries', async (req, res) => {
  try {
    const actor = getOptionalUser(req);
    const {
      studentName,
      targetGrade,
      guardianName,
      guardianPhone,
      guardianEmail = '',
      previousSchool = '',
      concessionPct = 0,
      notes = ''
    } = req.body || {};
    if (!studentName || !targetGrade || !guardianName || !guardianPhone) {
      return res.status(400).json({ error: 'studentName, targetGrade, guardianName, and guardianPhone are required' });
    }
    const safeConcession = actor && ['Principal', 'Staff', 'Accountant'].includes(actor.role)
      ? Math.max(0, Math.min(100, Number(concessionPct) || 0))
      : 0;
    const tenantId = resolveTenantId(req);
    const appNo = `ADM-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
    const result = await pool.query(
      `INSERT INTO admission_enquiries (application_no, student_name, target_grade, guardian_name, guardian_phone, guardian_email, previous_school, stage, concession_pct, notes, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Enquiry', $8, $9, $10)
       RETURNING id, application_no AS "applicationNo", student_name AS "studentName", target_grade AS "targetGrade",
                 guardian_name AS "guardianName", guardian_phone AS "guardianPhone", stage, concession_pct::float AS "concessionPct", created_at AS "createdAt"`,
      [appNo, studentName.trim(), targetGrade.trim(), guardianName.trim(), guardianPhone.trim(), guardianEmail.trim(), previousSchool.trim(), safeConcession, notes.trim(), tenantId]
    );
    await logAudit(actor?.username || guardianName, 'CREATE_ENQUIRY', `${appNo} for ${studentName.trim()} (${targetGrade.trim()})`);
    res.status(201).json(result.rows[0]);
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

app.delete('/enquiries/:id', requireRole(['Principal']), async (req, res) => {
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

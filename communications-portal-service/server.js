const fs = require('fs');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const { applyCors, applyObservability, createRateLimiter, createAuthHelpers, resolveTenantId } = require(
  fs.existsSync('./shared/express-base.js') ? './shared/express-base.js' : '../shared/express-base.js'
);

const app = express();
const PORT = process.env.PORT || 4004;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'school-os-enterprise-dev-jwt-secret') {
  throw new Error('JWT_SECRET must be set to a strong secret - refusing to start with missing/dev-default secret');
}
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/comms_db';
const VALID_TARGETS = ['All', 'Parents', 'Teachers', 'Students'];

const pool = new Pool({ connectionString: DATABASE_URL });
const { requireRole, resolveStudentScope } = createAuthHelpers(jwt, JWT_SECRET);

applyCors(app);
applyObservability(app, 'communications-portal-service');
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 400) }));

app.use(express.json({ limit: '4mb' }));

async function initDb(retries = 10) {
  while (retries > 0) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS notices (
          id SERIAL PRIMARY KEY,
          title TEXT NOT NULL,
          target TEXT NOT NULL CHECK (target IN ('All', 'Parents', 'Teachers', 'Students')),
          message TEXT NOT NULL,
          author TEXT DEFAULT 'Administration',
          date TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS messages (
          id SERIAL PRIMARY KEY,
          sender_username TEXT NOT NULL,
          sender_name TEXT NOT NULL,
          sender_role TEXT NOT NULL,
          recipient_role TEXT NOT NULL,
          recipient_username TEXT DEFAULT 'all',
          subject TEXT NOT NULL,
          body TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS escalations (
          id SERIAL PRIMARY KEY,
          parent_username TEXT NOT NULL,
          parent_name TEXT NOT NULL,
          student_id TEXT NOT NULL,
          category TEXT NOT NULL CHECK (category IN ('Academics', 'Conduct', 'Fees', 'Transport', 'Safety')),
          subject TEXT NOT NULL,
          description TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Under Review', 'Resolved')),
          principal_reply TEXT DEFAULT '',
          resolved_by TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS library_books (
          id SERIAL PRIMARY KEY,
          book_code TEXT UNIQUE NOT NULL,
          title TEXT NOT NULL,
          author TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Issued')),
          issued_to_student_id TEXT,
          issued_to_name TEXT,
          due_date TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS office_certificates (
          id SERIAL PRIMARY KEY,
          cert_type TEXT NOT NULL CHECK (cert_type IN ('Admission', 'Bonafide', 'TC')),
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          class_grade TEXT NOT NULL,
          details TEXT DEFAULT '',
          status TEXT DEFAULT 'Issued',
          issued_by TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS campus_documents (
          id SERIAL PRIMARY KEY,
          title TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'Admission Doc',
          student_id TEXT DEFAULT '',
          file_name TEXT NOT NULL,
          mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
          size_bytes INT NOT NULL DEFAULT 0,
          content_base64 TEXT NOT NULL,
          uploaded_by TEXT DEFAULT 'system',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        ALTER TABLE notices ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
        ALTER TABLE messages ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
      `);
      console.log('Comms DB schema ready');
      const docCountRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM campus_documents');
      if (docCountRes.rows[0].cnt === 0) {
        const seedDocs = [
          ['Academic Calendar 2026–27 (Telangana)', 'Circular / Notice', '', 'academic-calendar-2026-27.txt', 'text/plain', 'Telangana School Academic Calendar 2026-27: Term 1 Jun-Oct, SA-1 Oct, Term 2 Nov-Apr, Annual Exams Mar-Apr.', 'Dr. Ananya Rao'],
          ['CBSE Affiliation & Safety Compliance Record', 'Compliance / Audit', '', 'cbse-affiliation-compliance.txt', 'text/plain', 'Affiliation & Fire/Building Safety Compliance Certificate valid for Academic Year 2026-27.', 'Dr. Ananya Rao'],
          ['Campus Bus Routes & GPS Safety SOP', 'Transport Policy', '', 'transport-gps-safety-sop.txt', 'text/plain', 'All 8 school buses carry RFID student attendance, GPS tracking, and first-aid supervisor contact directory.', 'Suresh Babu'],
          ['Fee Concession & Scholarship Application Form', 'Fee / Office Form', '', 'fee-concession-form.txt', 'text/plain', 'Submit parent income proof & previous year report card to Accounts Office before 15th of the quarter.', 'Meena Iyer'],
          ['Transfer & Bonafide Verification Sample — STU-1001', 'Admission Doc', 'STU-1001', 'stu-1001-bonafide-sample.txt', 'text/plain', 'Verified admission dossier & birth certificate record for Aarav Kumar (STU-1001, Class 9).', 'Suresh Babu']
        ];
        for (const [title, cat, sid, fname, mime, bodyText, by] of seedDocs) {
          const b64 = Buffer.from(bodyText, 'utf8').toString('base64');
          await pool.query(
            `INSERT INTO campus_documents (title, category, student_id, file_name, mime_type, size_bytes, content_base64, uploaded_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [title, cat, sid, fname, mime, Buffer.byteLength(bodyText, 'utf8'), b64, by]
          );
        }
      }
      return;
    } catch (err) {
      retries -= 1;
      console.error(`Comms DB init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to connect to comms_db');
}

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'communications-portal-service', db: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', service: 'communications-portal-service', error: err.message });
  }
});

app.get('/notices', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { target } = req.query;
    let query = `SELECT id, title, target, message, author, date, created_at AS "createdAt" FROM notices WHERE COALESCE(tenant_id, 'TS-WARANGAL-01') = $1`;
    const params = [tenantId];
    if (target && VALID_TARGETS.includes(target) && target !== 'All') {
      params.push(target);
      query += ` AND (target = $${params.length} OR target = 'All')`;
    } else if (target === 'All') {
      query += " AND target = 'All'";
    }
    query += ' ORDER BY id DESC';
    const result = await pool.query(query, params);
    res.json({ notices: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch notices', details: err.message });
  }
});

app.post('/notices', requireRole(['Principal', 'Teacher', 'Staff']), async (req, res) => {
  try {
    const { title, target, message } = req.body || {};
    if (!title || !message) return res.status(400).json({ error: 'title and message are required' });
    const tenantId = resolveTenantId(req);
    const cleanTarget = VALID_TARGETS.includes(target) ? target : 'All';
    const today = new Date().toISOString().split('T')[0];

    const result = await pool.query(
      `INSERT INTO notices (title, target, message, author, date, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, title, target, message, author, date, created_at AS "createdAt"`,
      [title.trim(), cleanTarget, message.trim(), req.user.fullName || req.user.username, today, tenantId]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to post notice', details: err.message });
  }
});

app.put('/notices/:id', requireRole(['Principal', 'Teacher']), async (req, res) => {
  try {
    const { title, target, message } = req.body || {};
    const cleanTarget = target && VALID_TARGETS.includes(target) ? target : null;
    const result = await pool.query(
      `UPDATE notices
       SET title = COALESCE($1, title), target = COALESCE($2, target), message = COALESCE($3, message)
       WHERE id = $4
       RETURNING id, title, target, message, author, date, created_at AS "createdAt"`,
      [title || null, cleanTarget, message || null, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Notice not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update notice', details: err.message });
  }
});

app.delete('/notices/:id', requireRole(['Principal', 'Teacher']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM notices WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Notice not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete notice', details: err.message });
  }
});

app.get('/messages', requireRole(['Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    let query = `SELECT id, sender_username AS "senderUsername", sender_name AS "senderName", sender_role AS "senderRole",
                        recipient_role AS "recipientRole", recipient_username AS "recipientUsername", subject, body, created_at AS "createdAt"
                 FROM messages WHERE COALESCE(tenant_id, 'TS-WARANGAL-01') = $1`;
    const params = [tenantId];
    if (!['Principal', 'Admin'].includes(req.user.role)) {
      params.push(req.user.username, req.user.role);
      query += ` AND (sender_username = $2 OR recipient_username = $2 OR recipient_username = 'all' OR recipient_role = $3)`;
    }
    query += ' ORDER BY id DESC LIMIT 100';
    const result = await pool.query(query, params);
    res.json({ messages: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch messages', details: err.message });
  }
});

app.post('/messages', requireRole(['Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff']), async (req, res) => {
  try {
    const { recipientRole, recipientUsername, subject, body } = req.body || {};
    if (!subject || !body) return res.status(400).json({ error: 'subject and body are required' });
    const tenantId = resolveTenantId(req);
    const result = await pool.query(
      `INSERT INTO messages (sender_username, sender_name, sender_role, recipient_role, recipient_username, subject, body, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, sender_username AS "senderUsername", sender_name AS "senderName", sender_role AS "senderRole",
                 recipient_role AS "recipientRole", recipient_username AS "recipientUsername", subject, body, created_at AS "createdAt"`,
      [req.user.username, req.user.fullName || req.user.username, req.user.role, recipientRole || 'Teacher', recipientUsername || 'all', subject.trim(), body.trim(), tenantId]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to send message', details: err.message });
  }
});

// Parent -> Principal Escalation & Grievance Desk
app.get('/escalations', async (req, res) => {
  try {
    const { studentId } = req.query;
    const scope = resolveStudentScope(req, res, studentId);
    if (!scope) return;
    let query = `SELECT id, parent_username AS "parentUsername", parent_name AS "parentName", student_id AS "studentId",
                        category, subject, description, status, principal_reply AS "principalReply", resolved_by AS "resolvedBy",
                        created_at AS "createdAt", updated_at AS "updatedAt"
                 FROM escalations`;
    const params = [];
    if (scope.restricted) { params.push(scope.allowedIds); query += ' WHERE student_id = ANY($1::text[])'; }
    else if (scope.studentId) { params.push(scope.studentId); query += ' WHERE student_id = $1'; }
    query += ' ORDER BY id DESC';
    const result = await pool.query(query, params);
    res.json({ escalations: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch escalations', details: err.message });
  }
});

app.post('/escalations', requireRole(['Parent', 'Student', 'Principal']), async (req, res) => {
  try {
    const { studentId, category, subject, description } = req.body || {};
    if (!subject || !description) return res.status(400).json({ error: 'subject and description are required' });
    const cat = ['Academics', 'Conduct', 'Fees', 'Transport', 'Safety'].includes(category) ? category : 'Academics';
    const result = await pool.query(
      `INSERT INTO escalations (parent_username, parent_name, student_id, category, subject, description, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'Open')
       RETURNING id, parent_username AS "parentUsername", parent_name AS "parentName", student_id AS "studentId", category, subject, description, status, principal_reply AS "principalReply", created_at AS "createdAt"`,
      [req.user.username, req.user.fullName || req.user.username, studentId || 'stu01', cat, subject.trim(), description.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit escalation', details: err.message });
  }
});

app.patch('/escalations/:id', requireRole(['Principal']), async (req, res) => {
  try {
    const { status, principalReply } = req.body || {};
    if (status && !['Open', 'Under Review', 'Resolved'].includes(status)) {
      return res.status(400).json({ error: 'status must be Open, Under Review, or Resolved' });
    }
    const result = await pool.query(
      `UPDATE escalations
       SET status = COALESCE($1, status),
           principal_reply = COALESCE($2, principal_reply),
           resolved_by = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, parent_username AS "parentUsername", parent_name AS "parentName", student_id AS "studentId", category, subject, description, status, principal_reply AS "principalReply", resolved_by AS "resolvedBy", updated_at AS "updatedAt"`,
      [status || null, principalReply !== undefined ? principalReply : null, req.user.fullName || req.user.username, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Escalation not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update escalation', details: err.message });
  }
});

// School Library Issue / Return Register (Staff + Principal manage; all read)
app.get('/library', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, book_code AS "bookCode", title, author, status, issued_to_student_id AS "issuedToStudentId",
              issued_to_name AS "issuedToName", due_date AS "dueDate"
       FROM library_books ORDER BY id ASC`
    );
    res.json({ books: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load library books', details: err.message });
  }
});

app.post('/library', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const { bookCode, title, author } = req.body || {};
    if (!title || !author) return res.status(400).json({ error: 'title and author are required' });
    const code = (bookCode && bookCode.trim()) || `LIB-${Date.now().toString().slice(-4)}`;
    const result = await pool.query(
      `INSERT INTO library_books (book_code, title, author, status) VALUES ($1, $2, $3, 'Available')
       RETURNING id, book_code AS "bookCode", title, author, status, issued_to_student_id AS "issuedToStudentId", issued_to_name AS "issuedToName", due_date AS "dueDate"`,
      [code, title.trim(), author.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Book code already exists' });
    res.status(500).json({ error: 'Failed to add book', details: err.message });
  }
});

app.patch('/library/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const { status, issuedToStudentId, issuedToName, dueDate } = req.body || {};
    const cleanStatus = status === 'Issued' ? 'Issued' : 'Available';
    const result = await pool.query(
      `UPDATE library_books
       SET status = $1,
           issued_to_student_id = $2,
           issued_to_name = $3,
           due_date = $4
       WHERE id = $5
       RETURNING id, book_code AS "bookCode", title, author, status, issued_to_student_id AS "issuedToStudentId", issued_to_name AS "issuedToName", due_date AS "dueDate"`,
      [
        cleanStatus,
        cleanStatus === 'Issued' ? (issuedToStudentId || null) : null,
        cleanStatus === 'Issued' ? (issuedToName || null) : null,
        cleanStatus === 'Issued' ? (dueDate || null) : null,
        req.params.id
      ]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Book not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update book', details: err.message });
  }
});

app.delete('/library/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM library_books WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Book not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete book', details: err.message });
  }
});

// Admissions, Bonafide & Transfer Certificate (TC) Office Desk
app.get('/certificates', async (req, res) => {
  try {
    const scope = resolveStudentScope(req, res, req.query.studentId, 'certificates');
    if (!scope) return;
    const clauses = [];
    const params = [];
    if (scope.restricted) {
      params.push(scope.allowedIds);
      clauses.push(`student_id = ANY($${params.length}::text[])`);
    } else if (scope.studentId) {
      params.push(scope.studentId);
      clauses.push(`student_id = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, cert_type AS "certType", student_id AS "studentId", student_name AS "studentName",
              class_grade AS "classGrade", details, status, issued_by AS "issuedBy", created_at AS "createdAt"
       FROM office_certificates ${where} ORDER BY id DESC`,
      params
    );
    res.json({ certificates: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load certificates', details: err.message });
  }
});

app.post('/certificates', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const { certType, studentId, studentName, classGrade, details } = req.body || {};
    if (!['Admission', 'Bonafide', 'TC'].includes(certType) || !studentId || !studentName) {
      return res.status(400).json({ error: 'Valid certType (Admission|Bonafide|TC), studentId, and studentName required' });
    }
    const result = await pool.query(
      `INSERT INTO office_certificates (cert_type, student_id, student_name, class_grade, details, status, issued_by)
       VALUES ($1, $2, $3, $4, $5, 'Issued', $6)
       RETURNING id, cert_type AS "certType", student_id AS "studentId", student_name AS "studentName", class_grade AS "classGrade", details, status, issued_by AS "issuedBy", created_at AS "createdAt"`,
      [certType, studentId.trim(), studentName.trim(), (classGrade || 'Class 9').trim(), (details || '').trim(), req.user.fullName || req.user.username]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to issue certificate', details: err.message });
  }
});

// Campus Document Vault (Admission records, Homework attachments, TC scans)
app.get('/documents', async (req, res) => {
  try {
    const scope = resolveStudentScope(req, res, req.query.studentId, 'documents');
    if (!scope) return;
    const category = req.query.category ? String(req.query.category).trim() : '';
    const clauses = [];
    const params = [];
    if (scope.restricted) {
      params.push(scope.allowedIds);
      clauses.push(`(student_id = '' OR student_id = ANY($${params.length}::text[]))`);
    } else if (scope.studentId) {
      params.push(scope.studentId);
      clauses.push(`student_id = $${params.length}`);
    }
    if (category) {
      params.push(category);
      clauses.push(`category = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const r = await pool.query(
      `SELECT id, title, category, student_id AS "studentId", file_name AS "fileName",
              mime_type AS "mimeType", size_bytes AS "sizeBytes", uploaded_by AS "uploadedBy", created_at AS "createdAt"
       FROM campus_documents ${where} ORDER BY id DESC LIMIT 100`,
      params
    );
    res.json({ documents: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load documents', details: err.message });
  }
});

const SAFE_MIME_ALLOWLIST = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]);

function safeMime(mime) {
  const clean = String(mime || '').trim().toLowerCase().split(';')[0];
  return SAFE_MIME_ALLOWLIST.has(clean) ? clean : 'application/octet-stream';
}

function safeDownloadName(name) {
  return String(name || 'document')
    .replace(/[\r\n"\\\/]/g, '_')
    .replace(/[^\x20-\x7E]/g, '_')
    .slice(0, 120) || 'document';
}

app.post('/documents', requireRole(['Principal', 'Teacher', 'Staff', 'Parent', 'Student']), async (req, res) => {
  try {
    const { title, category = 'Admission Doc', studentId = '', fileName, mimeType = 'application/pdf', contentBase64 } = req.body || {};
    if (!title || !fileName || !contentBase64) {
      return res.status(400).json({ error: 'title, fileName, and contentBase64 are required' });
    }
    const cleanStudentId = String(studentId || '').trim();
    if (req.user.role === 'Parent' || req.user.role === 'Student') {
      const allowed = Array.isArray(req.user.linkedStudentIds) && req.user.linkedStudentIds.length
        ? req.user.linkedStudentIds
        : (req.user.linkedStudentId ? [req.user.linkedStudentId] : [req.user.username]);
      if (!cleanStudentId || !allowed.includes(cleanStudentId)) {
        return res.status(403).json({ error: 'Access denied: cannot upload document for another student' });
      }
    }
    const rawB64 = String(contentBase64).replace(/^data:[^;]+;base64,/, '').trim();
    const buf = Buffer.from(rawB64, 'base64');
    if (!buf.length || buf.length > 2 * 1024 * 1024) {
      return res.status(400).json({ error: 'File must be non-empty and under 2 MB' });
    }
    const r = await pool.query(
      `INSERT INTO campus_documents (title, category, student_id, file_name, mime_type, size_bytes, content_base64, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, title, category, student_id AS "studentId", file_name AS "fileName", mime_type AS "mimeType", size_bytes AS "sizeBytes", uploaded_by AS "uploadedBy", created_at AS "createdAt"`,
      [String(title).trim(), String(category).trim(), cleanStudentId, safeDownloadName(fileName), safeMime(mimeType), buf.length, rawB64, req.user.fullName || req.user.username]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to upload document', details: err.message });
  }
});

app.get('/documents/:id/download', async (req, res) => {
  try {
    const scope = resolveStudentScope(req, res, undefined, 'documents');
    if (!scope) return;
    const r = await pool.query('SELECT student_id AS "studentId", file_name, mime_type, content_base64 FROM campus_documents WHERE id = $1', [req.params.id]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'Document not found' });
    const doc = r.rows[0];
    if (scope.restricted && doc.studentId && !scope.allowedIds.includes(doc.studentId)) {
      return res.status(403).json({ error: 'Access denied to student document' });
    }
    const buf = Buffer.from(doc.content_base64, 'base64');
    res.setHeader('Content-Type', safeMime(doc.mime_type));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName(doc.file_name)}"`);
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: 'Failed to download document', details: err.message });
  }
});

app.delete('/documents/:id', requireRole(['Principal', 'Staff', 'Teacher']), async (req, res) => {
  try {
    const r = await pool.query('DELETE FROM campus_documents WHERE id = $1 RETURNING id', [req.params.id]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'Document not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete document', details: err.message });
  }
});

app.use((err, req, res, next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => console.log(`Comms Service on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

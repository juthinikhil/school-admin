const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const { applyCors, applyObservability, createRateLimiter, createAuthHelpers, resolveTenantId } = require(
  fs.existsSync('./shared/express-base.js') ? './shared/express-base.js' : '../shared/express-base.js'
);

const app = express();
const PORT = process.env.PORT || 4003;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'school-os-enterprise-dev-jwt-secret') {
  throw new Error('JWT_SECRET must be set to a strong secret - refusing to start with missing/dev-default secret');
}
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/billing_db';
const NOTIFY_URL = process.env.NOTIFY_URL || 'http://alerts-notification-service:4007';
const PAYMENT_WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET || '';
const VALID_STATUSES = ['Paid', 'Pending', 'Overdue', 'Cancelled'];

const pool = new Pool({ connectionString: DATABASE_URL });
const { requireRole, resolveStudentScope } = createAuthHelpers(jwt, JWT_SECRET);

applyCors(app);
applyObservability(app, 'finance-billing-service');
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 400) }));

app.use(express.json({
  verify: (req, _res, buf) => {
    req.rawBody = buf.toString('utf8');
  }
}));

async function initDb(retries = 10) {
  while (retries > 0) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS invoices (
          id TEXT PRIMARY KEY,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          term TEXT NOT NULL,
          amount NUMERIC(10,2) NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('Paid', 'Pending', 'Overdue')),
          paid_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await pool.query('ALTER TABLE invoices ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ');
      await pool.query("ALTER TABLE invoices ADD COLUMN IF NOT EXISTS payment_mode TEXT DEFAULT ''");
      await pool.query("ALTER TABLE invoices ADD COLUMN IF NOT EXISTS payment_ref TEXT DEFAULT ''");
      await pool.query('ALTER TABLE invoices ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) DEFAULT 0');
      await pool.query('ALTER TABLE invoices ADD COLUMN IF NOT EXISTS late_fee NUMERIC(10,2) DEFAULT 0');
      await pool.query("ALTER TABLE invoices ADD COLUMN IF NOT EXISTS concession_note TEXT DEFAULT ''");
      await pool.query('ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_status_check');
      await pool.query("ALTER TABLE invoices ADD CONSTRAINT invoices_status_check CHECK (status IN ('Paid', 'Pending', 'Overdue', 'Cancelled'))");
      await pool.query(`
        CREATE TABLE IF NOT EXISTS credit_notes (
          id TEXT PRIMARY KEY,
          invoice_id TEXT NOT NULL,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          amount NUMERIC(10,2) NOT NULL,
          reason TEXT NOT NULL,
          issued_by TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS fee_structures (
          id SERIAL PRIMARY KEY,
          class_grade TEXT UNIQUE NOT NULL,
          tuition_fee NUMERIC(10,2) NOT NULL,
          transport_fee NUMERIC(10,2) DEFAULT 0,
          exam_fee NUMERIC(10,2) DEFAULT 0,
          lab_fee NUMERIC(10,2) DEFAULT 0,
          total_fee NUMERIC(10,2) NOT NULL
        );
      `);
      await pool.query('CREATE INDEX IF NOT EXISTS idx_invoices_student ON invoices(student_id)');
      await pool.query("ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'");
      console.log('Billing DB schema ready');
      return;
    } catch (err) {
      retries -= 1;
      console.error(`Billing DB init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to connect to billing_db');
}

function notifyFeeEvent(actorUsername, payload, tenantId = 'TS-WARANGAL-01') {
  const internalJwt = jwt.sign(
    { username: actorUsername || 'finance-billing-service', role: 'Accountant', tenantId, jti: crypto.randomUUID() },
    JWT_SECRET,
    { expiresIn: '5m' }
  );
  fetch(`${NOTIFY_URL}/notifications/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${internalJwt}`, 'X-Tenant-Id': tenantId },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify(payload)
  }).catch(() => {});
}

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'finance-billing-service', db: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', service: 'finance-billing-service', error: err.message });
  }
});

app.get('/invoices', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { studentId, status } = req.query;
    const scope = resolveStudentScope(req, res, studentId);
    if (!scope) return;
    const clauses = [`COALESCE(tenant_id, 'TS-WARANGAL-01') = $1`];
    const params = [tenantId];
    if (scope.restricted) {
      params.push(scope.allowedIds);
      clauses.push(`student_id = ANY($${params.length}::text[])`);
    } else if (scope.studentId) {
      params.push(scope.studentId);
      clauses.push(`student_id = $${params.length}`);
    }
    if (status && VALID_STATUSES.includes(status)) {
      params.push(status);
      clauses.push(`status = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount, status,
              COALESCE(payment_mode, '') AS "paymentMode", COALESCE(payment_ref, '') AS "paymentRef",
              COALESCE(discount_amount, 0)::float AS "discountAmount", COALESCE(late_fee, 0)::float AS "lateFee",
              COALESCE(concession_note, '') AS "concessionNote", paid_at AS "paidAt", created_at AS "createdAt"
       FROM invoices ${where} ORDER BY created_at DESC`,
      params
    );

    const summary = result.rows.reduce(
      (acc, inv) => {
        if (inv.status === 'Cancelled') return acc;
        acc.totalAmount += inv.amount;
        if (inv.status === 'Paid') acc.paidAmount += inv.amount;
        else acc.pendingAmount += inv.amount;
        return acc;
      },
      { totalAmount: 0, paidAmount: 0, pendingAmount: 0 }
    );

    res.json({ invoices: result.rows, summary });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch invoices', details: err.message });
  }
});

app.post('/invoices', requireRole(['Principal', 'Accountant']), async (req, res) => {
  try {
    const { studentId, studentName, term, amount, status, paymentMode, paymentRef, discountAmount = 0, lateFee = 0, concessionNote = '' } = req.body || {};
    if (!studentName || amount === undefined) {
      return res.status(400).json({ error: 'studentName and amount are required' });
    }
    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }
    const cleanStatus = VALID_STATUSES.includes(status) ? status : 'Pending';
    const id = `RCPT-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`;
    const sId = (studentId && studentId.trim()) || `STU-${Date.now().toString().slice(-3)}`;

    const tenantId = resolveTenantId(req);
    const result = await pool.query(
      `INSERT INTO invoices (id, student_id, student_name, term, amount, status, payment_mode, payment_ref, discount_amount, late_fee, concession_note, paid_at, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CASE WHEN $6 = 'Paid' THEN NOW() ELSE NULL END, $12)
       RETURNING id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount, status,
                 payment_mode AS "paymentMode", payment_ref AS "paymentRef", discount_amount::float AS "discountAmount",
                 late_fee::float AS "lateFee", concession_note AS "concessionNote", paid_at AS "paidAt", created_at AS "createdAt"`,
      [id, sId, studentName.trim(), (term && term.trim()) || 'Term 3 Tuition', numericAmount, cleanStatus, paymentMode || '', paymentRef || '', Number(discountAmount) || 0, Number(lateFee) || 0, concessionNote || '', tenantId]
    );
    const createdInv = result.rows[0];
    notifyFeeEvent(req.user.username, {
      title: createdInv.status === 'Paid' ? `Fee Receipt Paid: ₹${createdInv.amount}` : `New Fee Due: ₹${createdInv.amount}`,
      message: `${createdInv.studentName} (${createdInv.studentId}) — ${createdInv.term} [${createdInv.id}] is ${createdInv.status}.`,
      category: 'Finance',
      severity: createdInv.status === 'Paid' ? 'good' : 'warn',
      targetRole: 'Parent',
      studentId: createdInv.studentId,
      linkHref: '/finance',
      channels: ['in_app', 'email', 'whatsapp', 'sms']
    });
    res.status(201).json(createdInv);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create invoice', details: err.message });
  }
});

app.post('/invoices/bulk-generate', requireRole(['Principal', 'Accountant']), async (req, res) => {
  try {
    const { term = 'Term 3 Tuition', students, discountPct = 0, lateFee = 0, concessionNote = '' } = req.body || {};
    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ error: 'students array is required' });
    }
    const fsRes = await pool.query('SELECT class_grade AS "classGrade", total_fee::float AS "totalFee" FROM fee_structures');
    const structures = fsRes.rows;
    const pickFee = (grade) => {
      const numMatch = String(grade || '').match(/\d+/);
      const num = numMatch ? Number(numMatch[0]) : 5;
      const found = structures.find((s) => {
        const nums = String(s.classGrade).match(/\d+/g)?.map(Number) || [];
        return nums.length >= 2 ? num >= nums[0] && num <= nums[1] : nums.includes(num);
      });
      return found ? found.totalFee : num <= 5 ? 15000 : num <= 8 ? 16800 : 18500;
    };

    const created = [];
    for (let i = 0; i < students.length; i++) {
      const s = students[i];
      if (!s.studentId || !s.studentName) continue;
      const base = pickFee(s.grade);
      const disc = Math.round(base * (Number(discountPct) || 0) / 100);
      const finalAmt = Math.max(500, base - disc + (Number(lateFee) || 0));
      const id = `RCPT-B${Date.now().toString().slice(-4)}${i}`;
      const ins = await pool.query(
        `INSERT INTO invoices (id, student_id, student_name, term, amount, status, discount_amount, late_fee, concession_note)
         VALUES ($1, $2, $3, $4, $5, 'Pending', $6, $7, $8)
         RETURNING id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount, status`,
        [id, s.studentId.trim(), s.studentName.trim(), term.trim(), finalAmt, disc, Number(lateFee) || 0, concessionNote]
      );
      created.push(ins.rows[0]);
    }
    res.status(201).json({ count: created.length, invoices: created });
  } catch (err) {
    res.status(500).json({ error: 'Bulk generation failed', details: err.message });
  }
});

app.put('/invoices/:id', requireRole(['Principal', 'Accountant']), async (req, res) => {
  try {
    const { studentId, studentName, term, amount, status, paymentMode, paymentRef } = req.body || {};
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${VALID_STATUSES.join(', ')}` });
    }
    const numericAmount = amount !== undefined ? Number(amount) : null;
    if (numericAmount !== null && (Number.isNaN(numericAmount) || numericAmount <= 0)) {
      return res.status(400).json({ error: 'amount must be positive' });
    }
    const result = await pool.query(
      `UPDATE invoices
       SET student_id = COALESCE($1, student_id),
           student_name = COALESCE($2, student_name),
           term = COALESCE($3, term),
           amount = COALESCE($4, amount),
           status = COALESCE($5, status),
           payment_mode = COALESCE($6, payment_mode),
           payment_ref = COALESCE($7, payment_ref),
           paid_at = CASE WHEN COALESCE($5, status) = 'Paid' THEN COALESCE(paid_at, NOW()) ELSE NULL END
       WHERE id = $8
       RETURNING id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount, status, payment_mode AS "paymentMode", payment_ref AS "paymentRef", paid_at AS "paidAt", created_at AS "createdAt"`,
      [studentId || null, studentName || null, term || null, numericAmount, status || null, paymentMode || null, paymentRef || null, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Invoice not found' });
    const paidInv = result.rows[0];
    if (paidInv.status === 'Paid') {
      notifyFeeEvent(req.user.username, {
        title: `Fee Payment Confirmed: ₹${paidInv.amount}`,
        message: `Receipt ${paidInv.id} for ${paidInv.studentName} (${paidInv.term}) paid via ${paidInv.paymentMode || 'UPI'}${paidInv.paymentRef ? ` (Ref: ${paidInv.paymentRef})` : ''}.`,
        category: 'Finance',
        severity: 'good',
        targetRole: 'Parent',
        studentId: paidInv.studentId,
        linkHref: '/finance',
        channels: ['in_app', 'email', 'whatsapp', 'sms']
      });
    }
    res.json(paidInv);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update invoice', details: err.message });
  }
});

app.patch('/invoices/:id', requireRole(['Principal', 'Accountant', 'Parent']), async (req, res) => {
  try {
    const { id } = req.params;
    const { status, paymentMode, paymentRef } = req.body || {};
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${VALID_STATUSES.join(', ')}` });
    }
    if (req.user.role === 'Parent') {
      if (status !== 'Paid') {
        return res.status(403).json({ error: 'Parents can only record fee payment (Paid)' });
      }
      const allowed = Array.isArray(req.user.linkedStudentIds) && req.user.linkedStudentIds.length
        ? req.user.linkedStudentIds
        : (req.user.linkedStudentId ? [req.user.linkedStudentId] : [req.user.username]);
      const checkRes = await pool.query('SELECT student_id AS "studentId" FROM invoices WHERE id = $1', [id]);
      if (checkRes.rows.length === 0) return res.status(404).json({ error: 'Invoice not found' });
      if (!allowed.includes(checkRes.rows[0].studentId)) {
        return res.status(403).json({ error: 'Access denied: cannot pay another student invoice' });
      }
    }
    const result = await pool.query(
      `UPDATE invoices
       SET status = $1,
           payment_mode = COALESCE($2, payment_mode),
           payment_ref = COALESCE($3, payment_ref),
           paid_at = CASE WHEN $1 = 'Paid' THEN NOW() ELSE NULL END
       WHERE id = $4
       RETURNING id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount, status, payment_mode AS "paymentMode", payment_ref AS "paymentRef", paid_at AS "paidAt", created_at AS "createdAt"`,
      [status, paymentMode || (status === 'Paid' ? 'UPI' : null), paymentRef || null, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Invoice not found' });
    const paidInv = result.rows[0];
    if (paidInv.status === 'Paid') {
      notifyFeeEvent(req.user.username, {
        title: `Fee Payment Confirmed: ₹${paidInv.amount}`,
        message: `Receipt ${paidInv.id} for ${paidInv.studentName} (${paidInv.term}) paid via ${paidInv.paymentMode || 'UPI'}${paidInv.paymentRef ? ` (Ref: ${paidInv.paymentRef})` : ''}.`,
        category: 'Finance',
        severity: 'good',
        targetRole: 'Parent',
        studentId: paidInv.studentId,
        linkHref: '/finance',
        channels: ['in_app', 'email', 'whatsapp', 'sms']
      });
    }
    res.json(paidInv);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update invoice', details: err.message });
  }
});

app.delete('/invoices/:id', requireRole(['Principal', 'Accountant']), async (req, res) => {
  try {
    const check = await pool.query('SELECT id, status FROM invoices WHERE id = $1', [req.params.id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Invoice not found' });
    if (check.rows[0].status === 'Paid') {
      return res.status(409).json({ error: 'Paid fee receipts are immutable for audit compliance. Issue a Credit Note instead.' });
    }
    await pool.query('DELETE FROM invoices WHERE id = $1', [req.params.id]);
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete invoice', details: err.message });
  }
});

// Issue Credit Note / Audit Reversal for Paid or Billed Receipts
app.post('/invoices/:id/credit-note', requireRole(['Principal', 'Accountant']), async (req, res) => {
  try {
    const reason = String(req.body?.reason || '').trim();
    if (!reason) return res.status(400).json({ error: 'Audit reason is required to issue a credit note' });
    const invRes = await pool.query(
      'SELECT id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount, status FROM invoices WHERE id = $1',
      [req.params.id]
    );
    if (invRes.rows.length === 0) return res.status(404).json({ error: 'Invoice not found' });
    const inv = invRes.rows[0];
    if (inv.status === 'Cancelled') return res.status(409).json({ error: 'Receipt is already cancelled by credit note' });
    const cnId = `CN-${Date.now().toString().slice(-6)}`;
    const cnRes = await pool.query(
      `INSERT INTO credit_notes (id, invoice_id, student_id, student_name, amount, reason, issued_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, invoice_id AS "invoiceId", student_id AS "studentId", student_name AS "studentName", amount::float AS amount, reason, issued_by AS "issuedBy", created_at AS "createdAt"`,
      [cnId, inv.id, inv.studentId, inv.studentName, inv.amount, reason, req.user.fullName || req.user.username]
    );
    const updRes = await pool.query(
      `UPDATE invoices SET status = 'Cancelled', concession_note = $1 WHERE id = $2
       RETURNING id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount, status, payment_mode AS "paymentMode", payment_ref AS "paymentRef", concession_note AS "concessionNote"`,
      [`Credit Note ${cnId}: ${reason}`, inv.id]
    );
    res.status(201).json({ creditNote: cnRes.rows[0], invoice: updRes.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to issue credit note', details: err.message });
  }
});

app.get('/credit-notes', async (req, res) => {
  try {
    const scope = resolveStudentScope(req, res, req.query.studentId, 'credit notes');
    if (!scope) return;
    let query = 'SELECT id, invoice_id AS "invoiceId", student_id AS "studentId", student_name AS "studentName", amount::float AS amount, reason, issued_by AS "issuedBy", created_at AS "createdAt" FROM credit_notes';
    const params = [];
    if (scope.restricted) {
      params.push(scope.allowedIds);
      query += ' WHERE student_id = ANY($1::text[])';
    } else if (scope.studentId) {
      params.push(scope.studentId);
      query += ' WHERE student_id = $1';
    }
    query += ' ORDER BY created_at DESC';
    const r = await pool.query(query, params);
    res.json({ creditNotes: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load credit notes', details: err.message });
  }
});

// Tally / CA Accounting Ledger CSV Export
app.get('/exports/tally.csv', requireRole(['Principal', 'Accountant']), async (_req, res) => {
  try {
    const r = await pool.query(
      `SELECT id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount,
              status, COALESCE(payment_mode, '') AS "paymentMode", COALESCE(payment_ref, '') AS "paymentRef",
              COALESCE(paid_at, created_at) AS "voucherDate"
       FROM invoices ORDER BY created_at DESC`
    );
    const esc = (v) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const header = 'VoucherDate,ReceiptNo,StudentID,StudentName,LedgerGroup,FeeTerm,PaymentMode,ReferenceUTR,AmountINR,Status';
    const lines = r.rows.map((row) => [
      new Date(row.voucherDate).toISOString().slice(0, 10),
      row.id,
      row.studentId,
      row.studentName,
      'School Tuition & Fees (Direct Income)',
      row.term,
      row.paymentMode || 'Receivable',
      row.paymentRef || '',
      row.amount,
      row.status
    ].map(esc).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="tally-school-fee-ledger.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    res.status(500).json({ error: 'Failed to export Tally CSV', details: err.message });
  }
});

// Class-wise Fee Structures (INR)
app.get('/fee-structures', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, class_grade AS "classGrade", tuition_fee::float AS "tuitionFee", transport_fee::float AS "transportFee", exam_fee::float AS "examFee", lab_fee::float AS "labFee", total_fee::float AS "totalFee" FROM fee_structures ORDER BY id ASC'
    );
    res.json({ structures: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load fee structures', details: err.message });
  }
});

app.post('/fee-structures', requireRole(['Principal', 'Accountant']), async (req, res) => {
  try {
    const { classGrade, tuitionFee, transportFee, examFee, labFee } = req.body || {};
    if (!classGrade || tuitionFee === undefined) return res.status(400).json({ error: 'classGrade and tuitionFee required' });
    const t = Number(tuitionFee) || 0;
    const tr = Number(transportFee) || 0;
    const ex = Number(examFee) || 0;
    const lb = Number(labFee) || 0;
    const total = t + tr + ex + lb;
    const result = await pool.query(
      `INSERT INTO fee_structures (class_grade, tuition_fee, transport_fee, exam_fee, lab_fee, total_fee)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (class_grade) DO UPDATE
       SET tuition_fee = EXCLUDED.tuition_fee, transport_fee = EXCLUDED.transport_fee, exam_fee = EXCLUDED.exam_fee, lab_fee = EXCLUDED.lab_fee, total_fee = EXCLUDED.total_fee
       RETURNING id, class_grade AS "classGrade", tuition_fee::float AS "tuitionFee", transport_fee::float AS "transportFee", exam_fee::float AS "examFee", lab_fee::float AS "labFee", total_fee::float AS "totalFee"`,
      [classGrade.trim(), t, tr, ex, lb, total]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save fee structure', details: err.message });
  }
});

// Payment Gateway Webhook (Razorpay / UPI / PhonePe reconciliation)
app.post('/webhooks/payment', async (req, res) => {
  try {
    const sig = String(req.headers['x-webhook-signature'] || '').trim();
    let authenticated = false;

    if (PAYMENT_WEBHOOK_SECRET && sig) {
      const expected = crypto.createHmac('sha256', PAYMENT_WEBHOOK_SECRET).update(req.rawBody || JSON.stringify(req.body || {})).digest('hex');
      const sigBuf = Buffer.from(sig, 'utf8');
      const expBuf = Buffer.from(expected, 'utf8');
      if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
        authenticated = true;
      } else {
        return res.status(401).json({ error: 'Invalid webhook signature' });
      }
    } else if (req.verifiedUser && ['Principal', 'Accountant'].includes(req.verifiedUser.role)) {
      authenticated = true;
    }

    if (!authenticated) {
      return res.status(401).json({ error: 'Valid webhook signature or Accountant/Principal authorization required' });
    }
    const { invoiceId, transactionRef, paymentMode = 'UPI', status = 'Paid' } = req.body || {};
    if (!invoiceId || !transactionRef) {
      return res.status(400).json({ error: 'invoiceId and transactionRef are required' });
    }
    const nextStatus = status === 'Paid' ? 'Paid' : 'Pending';
    const result = await pool.query(
      `UPDATE invoices
       SET status = $1,
           payment_mode = $2,
           payment_ref = $3,
           paid_at = CASE WHEN $1 = 'Paid' THEN COALESCE(paid_at, NOW()) ELSE NULL END
       WHERE id = $4
       RETURNING id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount, status, payment_mode AS "paymentMode", payment_ref AS "paymentRef", paid_at AS "paidAt"`,
      [nextStatus, String(paymentMode).trim(), String(transactionRef).trim(), String(invoiceId).trim()]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Invoice not found' });
    const inv = result.rows[0];
    if (inv.status === 'Paid') {
      notifyFeeEvent('payment-webhook', {
        title: `UPI Fee Verified: ₹${inv.amount}`,
        message: `${inv.studentName} (${inv.studentId}) — ${inv.term} [${inv.id}] settled via ${inv.paymentMode} (${inv.paymentRef}).`,
        category: 'Finance',
        severity: 'good',
        targetRole: 'Parent',
        studentId: inv.studentId,
        linkHref: '/finance',
        channels: ['in_app', 'email', 'whatsapp', 'sms']
      }, resolveTenantId(req));
    }
    res.json({ verified: true, invoice: inv });
  } catch (err) {
    res.status(500).json({ error: 'Webhook verification failed', details: err.message });
  }
});

app.use((err, req, res, next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => console.log(`Billing Service on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

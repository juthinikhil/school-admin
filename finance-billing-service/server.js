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

      await pool.query(`
        CREATE TABLE IF NOT EXISTS payment_gateway_config (
          tenant_id TEXT PRIMARY KEY,
          provider TEXT NOT NULL DEFAULT 'upi_direct',
          mode TEXT NOT NULL DEFAULT 'sandbox',
          enabled BOOLEAN NOT NULL DEFAULT TRUE,
          upi_id TEXT NOT NULL DEFAULT 'jananvarta.fees@sbi',
          merchant_name TEXT NOT NULL DEFAULT 'Jananvarta School',
          key_id TEXT NOT NULL DEFAULT '',
          key_secret TEXT NOT NULL DEFAULT '',
          webhook_secret TEXT NOT NULL DEFAULT '',
          callback_url TEXT NOT NULL DEFAULT '',
          updated_by TEXT NOT NULL DEFAULT 'system',
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await pool.query(`
        INSERT INTO payment_gateway_config (tenant_id, provider, mode, enabled, upi_id, merchant_name)
        VALUES ('TS-WARANGAL-01', 'upi_direct', 'sandbox', TRUE, 'jananvarta.fees@sbi', 'Telangana State Model High School')
        ON CONFLICT (tenant_id) DO NOTHING;
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS payment_orders (
          id TEXT PRIMARY KEY,
          invoice_id TEXT NOT NULL,
          student_id TEXT NOT NULL,
          amount NUMERIC(10,2) NOT NULL,
          currency TEXT NOT NULL DEFAULT 'INR',
          provider TEXT NOT NULL,
          mode TEXT NOT NULL,
          gateway_order_id TEXT NOT NULL DEFAULT '',
          gateway_payment_id TEXT NOT NULL DEFAULT '',
          payment_method TEXT NOT NULL DEFAULT 'UPI',
          status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed', 'cancelled')),
          error_reason TEXT NOT NULL DEFAULT '',
          created_by TEXT NOT NULL DEFAULT '',
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          paid_at TIMESTAMPTZ
        );
      `);
      await pool.query('CREATE INDEX IF NOT EXISTS idx_payment_orders_invoice ON payment_orders(invoice_id)');
      await pool.query('CREATE INDEX IF NOT EXISTS idx_payment_orders_tenant ON payment_orders(tenant_id)');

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

// --- Payment Gateway Config, Orders, Verification & Checkout Portal ---
const VALID_PROVIDERS = ['upi_direct', 'razorpay', 'phonepe', 'cashfree', 'stripe'];

async function getTenantGatewayConfig(tenantId) {
  const r = await pool.query('SELECT * FROM payment_gateway_config WHERE tenant_id = $1', [tenantId]);
  if (r.rows.length > 0) return r.rows[0];
  return {
    tenant_id: tenantId,
    provider: 'upi_direct',
    mode: 'sandbox',
    enabled: true,
    upi_id: 'jananvarta.fees@sbi',
    merchant_name: 'Jananvarta School',
    key_id: '',
    key_secret: '',
    webhook_secret: '',
    callback_url: '',
    updated_by: 'system',
    updated_at: null
  };
}

function sanitizeGatewayConfig(row, includeAdminFields = false) {
  const base = {
    provider: row.provider,
    mode: row.mode,
    enabled: Boolean(row.enabled),
    upiId: row.upi_id || 'jananvarta.fees@sbi',
    merchantName: row.merchant_name || 'Jananvarta School',
    keyId: row.mode === 'sandbox' || includeAdminFields ? (row.key_id || '') : (row.provider === 'razorpay' ? (row.key_id || '') : ''),
    readyForCheckout: Boolean(row.enabled) && (
      row.provider === 'upi_direct' ||
      row.mode === 'sandbox' ||
      Boolean(row.key_id && row.key_secret)
    )
  };
  if (!includeAdminFields) return base;
  return {
    ...base,
    tenantId: row.tenant_id,
    hasSecret: Boolean(row.key_secret),
    secretHint: row.key_secret ? `••••${String(row.key_secret).slice(-4)}` : '',
    hasWebhookSecret: Boolean(row.webhook_secret),
    webhookSecretHint: row.webhook_secret ? `••••${String(row.webhook_secret).slice(-4)}` : '',
    callbackUrl: row.callback_url || '',
    webhookPath: '/api/billing/webhooks/payment',
    updatedBy: row.updated_by || 'system',
    updatedAt: row.updated_at || null
  };
}

app.get('/gateway/config', requireRole(['Admin', 'Principal', 'Accountant', 'Parent', 'Student']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const row = await getTenantGatewayConfig(tenantId);
    const isAdmin = ['Admin', 'Principal', 'Accountant'].includes(req.user.role);
    res.json({ config: sanitizeGatewayConfig(row, isAdmin) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load payment gateway config', details: err.message });
  }
});

app.put('/gateway/config', requireRole(['Admin', 'Principal', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const prev = await getTenantGatewayConfig(tenantId);
    const {
      provider = prev.provider,
      mode = prev.mode,
      enabled = prev.enabled,
      upiId = prev.upi_id,
      merchantName = prev.merchant_name,
      keyId = prev.key_id,
      keySecret,
      webhookSecret,
      callbackUrl = prev.callback_url
    } = req.body || {};

    if (!VALID_PROVIDERS.includes(provider)) {
      return res.status(400).json({ error: `Invalid provider. Use: ${VALID_PROVIDERS.join(', ')}` });
    }
    const cleanMode = mode === 'live' ? 'live' : 'sandbox';
    const nextSecret = typeof keySecret === 'string' && keySecret.trim() ? keySecret.trim() : (prev.key_secret || '');
    const nextWebhookSecret = typeof webhookSecret === 'string' && webhookSecret.trim() ? webhookSecret.trim() : (prev.webhook_secret || '');

    const r = await pool.query(
      `INSERT INTO payment_gateway_config
         (tenant_id, provider, mode, enabled, upi_id, merchant_name, key_id, key_secret, webhook_secret, callback_url, updated_by, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
       ON CONFLICT (tenant_id) DO UPDATE SET
         provider = EXCLUDED.provider,
         mode = EXCLUDED.mode,
         enabled = EXCLUDED.enabled,
         upi_id = EXCLUDED.upi_id,
         merchant_name = EXCLUDED.merchant_name,
         key_id = EXCLUDED.key_id,
         key_secret = EXCLUDED.key_secret,
         webhook_secret = EXCLUDED.webhook_secret,
         callback_url = EXCLUDED.callback_url,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING *`,
      [
        tenantId,
        provider,
        cleanMode,
        Boolean(enabled),
        String(upiId || '').trim() || 'jananvarta.fees@sbi',
        String(merchantName || '').trim() || 'Jananvarta School',
        String(keyId || '').trim(),
        nextSecret,
        nextWebhookSecret,
        String(callbackUrl || '').trim(),
        req.user.username
      ]
    );
    res.json({ config: sanitizeGatewayConfig(r.rows[0], true) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save payment gateway config', details: err.message });
  }
});

app.post('/gateway/test', requireRole(['Admin', 'Principal', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const cfg = await getTenantGatewayConfig(tenantId);
    if (!cfg.enabled) {
      return res.json({ ok: false, message: 'Payment portal is currently disabled for this campus.' });
    }
    if (cfg.provider === 'upi_direct') {
      const validUpi = /^[\w.\-]{2,}@[\w.\-]{2,}$/.test(cfg.upi_id || '');
      return res.json({
        ok: validUpi,
        provider: cfg.provider,
        mode: cfg.mode,
        message: validUpi
          ? `Direct UPI QR ready (${cfg.upi_id}).`
          : `UPI ID "${cfg.upi_id}" looks invalid (expected handle@bank).`
      });
    }
    if (cfg.mode === 'sandbox') {
      return res.json({
        ok: true,
        provider: cfg.provider,
        mode: 'sandbox',
        message: `${cfg.provider} sandbox checkout is active and ready for test payments.`
      });
    }
    if (!cfg.key_id || !cfg.key_secret) {
      return res.json({ ok: false, provider: cfg.provider, mode: 'live', message: 'Live mode requires both Key ID and Key Secret.' });
    }
    if (cfg.provider === 'razorpay') {
      const auth = Buffer.from(`${cfg.key_id}:${cfg.key_secret}`).toString('base64');
      const rpRes = await fetch('https://api.razorpay.com/v1/orders?count=1', {
        headers: { Authorization: `Basic ${auth}` }
      });
      return res.json({
        ok: rpRes.ok,
        provider: 'razorpay',
        mode: 'live',
        status: rpRes.status,
        message: rpRes.ok ? 'Razorpay live API credentials verified!' : `Razorpay returned HTTP ${rpRes.status}. Check Key ID / Secret.`
      });
    }
    return res.json({
      ok: true,
      provider: cfg.provider,
      mode: 'live',
      message: `${cfg.provider} credentials saved. Configure your webhook callback URL to /api/billing/webhooks/payment.`
    });
  } catch (err) {
    res.json({ ok: false, message: `Connectivity check failed: ${err.message}` });
  }
});

app.get('/orders', requireRole(['Admin', 'Principal', 'Accountant', 'Parent', 'Student']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const scope = resolveStudentScope(req);
    const params = [tenantId];
    let where = 'WHERE tenant_id = $1';
    if (scope.restricted) {
      params.push(scope.allowedIds);
      where += ` AND student_id = ANY($${params.length})`;
    }
    const r = await pool.query(
      `SELECT id, invoice_id AS "invoiceId", student_id AS "studentId", amount::float AS amount, currency,
              provider, mode, gateway_order_id AS "gatewayOrderId", gateway_payment_id AS "gatewayPaymentId",
              payment_method AS "paymentMethod", status, error_reason AS "errorReason",
              created_by AS "createdBy", created_at AS "createdAt", paid_at AS "paidAt"
       FROM payment_orders ${where} ORDER BY created_at DESC LIMIT 100`,
      params
    );
    res.json({ orders: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load payment orders', details: err.message });
  }
});

app.post('/orders', requireRole(['Admin', 'Principal', 'Accountant', 'Parent']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { invoiceId, paymentMethod = 'UPI' } = req.body || {};
    if (!invoiceId) return res.status(400).json({ error: 'invoiceId is required' });

    const invRes = await pool.query(
      'SELECT id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount, status FROM invoices WHERE id = $1',
      [String(invoiceId).trim()]
    );
    if (invRes.rows.length === 0) return res.status(404).json({ error: 'Invoice not found' });
    const inv = invRes.rows[0];

    const scope = resolveStudentScope(req);
    if (scope.restricted && !scope.allowedIds.includes(inv.studentId)) {
      return res.status(403).json({ error: 'Cannot initiate payment for another student' });
    }
    if (inv.status === 'Paid') return res.status(409).json({ error: 'Invoice is already paid' });
    if (inv.status === 'Cancelled') return res.status(409).json({ error: 'Cannot pay a cancelled invoice' });

    const cfg = await getTenantGatewayConfig(tenantId);
    if (!cfg.enabled) return res.status(503).json({ error: 'Online fee payment is disabled for this campus' });

    const orderId = `ORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    let gatewayOrderId = orderId;
    let checkoutPayload = {};

    if (cfg.provider === 'razorpay' && cfg.mode === 'live' && cfg.key_id && cfg.key_secret) {
      const auth = Buffer.from(`${cfg.key_id}:${cfg.key_secret}`).toString('base64');
      const rpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Math.round(Number(inv.amount) * 100),
          currency: 'INR',
          receipt: inv.id,
          notes: { studentId: inv.studentId, term: inv.term, tenantId }
        })
      });
      const rpData = await rpRes.json().catch(() => ({}));
      if (!rpRes.ok || !rpData.id) {
        return res.status(502).json({ error: rpData?.error?.description || 'Failed to create Razorpay order' });
      }
      gatewayOrderId = rpData.id;
      checkoutPayload = { keyId: cfg.key_id, orderId: gatewayOrderId, amountPaise: rpData.amount, name: cfg.merchant_name };
    }

    const upiUri = `upi://pay?pa=${encodeURIComponent(cfg.upi_id)}&pn=${encodeURIComponent(cfg.merchant_name)}&am=${Number(inv.amount).toFixed(2)}&cu=INR&tr=${encodeURIComponent(orderId)}&tn=${encodeURIComponent(`${inv.id} ${inv.term}`)}`;

    const ins = await pool.query(
      `INSERT INTO payment_orders
         (id, invoice_id, student_id, amount, currency, provider, mode, gateway_order_id, payment_method, status, created_by, tenant_id)
       VALUES ($1,$2,$3,$4,'INR',$5,$6,$7,$8,'created',$9,$10)
       RETURNING id, invoice_id AS "invoiceId", student_id AS "studentId", amount::float AS amount, currency,
                 provider, mode, gateway_order_id AS "gatewayOrderId", payment_method AS "paymentMethod", status, created_at AS "createdAt"`,
      [orderId, inv.id, inv.studentId, inv.amount, cfg.provider, cfg.mode, gatewayOrderId, String(paymentMethod || 'UPI'), req.user.username, tenantId]
    );
    res.status(201).json({
      order: ins.rows[0],
      invoice: inv,
      upiUri,
      upiId: cfg.upi_id,
      merchantName: cfg.merchant_name,
      checkout: checkoutPayload
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create payment order', details: err.message });
  }
});

app.post('/orders/verify', requireRole(['Admin', 'Principal', 'Accountant', 'Parent']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { orderId, gatewayOrderId, gatewayPaymentId, gatewaySignature, paymentMethod = 'UPI', reference } = req.body || {};
    if (!orderId) return res.status(400).json({ error: 'orderId is required' });

    const ordRes = await pool.query('SELECT * FROM payment_orders WHERE id = $1 AND tenant_id = $2', [String(orderId), tenantId]);
    if (ordRes.rows.length === 0) return res.status(404).json({ error: 'Payment order not found' });
    const ord = ordRes.rows[0];

    const scope = resolveStudentScope(req);
    if (scope.restricted && !scope.allowedIds.includes(ord.student_id)) {
      return res.status(403).json({ error: 'Cannot verify another student order' });
    }
    if (ord.status === 'paid') {
      return res.json({ verified: true, alreadyPaid: true, orderId: ord.id, invoiceId: ord.invoice_id });
    }

    const cfg = await getTenantGatewayConfig(tenantId);
    let finalRef = String(gatewayPaymentId || reference || '').trim();

    if (ord.provider === 'razorpay' && ord.mode === 'live' && cfg.key_secret) {
      if (!gatewayOrderId || !gatewayPaymentId || !gatewaySignature) {
        return res.status(400).json({ error: 'Missing Razorpay payment signature fields' });
      }
      const expected = crypto.createHmac('sha256', cfg.key_secret).update(`${gatewayOrderId}|${gatewayPaymentId}`).digest('hex');
      const a = Buffer.from(String(gatewaySignature), 'utf8');
      const b = Buffer.from(expected, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        await pool.query("UPDATE payment_orders SET status = 'failed', error_reason = 'Invalid signature' WHERE id = $1", [ord.id]);
        return res.status(400).json({ error: 'Invalid payment signature' });
      }
      finalRef = String(gatewayPaymentId);
    } else {
      if (finalRef.length < 4) {
        finalRef = `${ord.provider.toUpperCase()}-${Date.now().toString().slice(-8)}`;
      }
    }

    const client = await pool.connect();
    let updatedInvoice = null;
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE payment_orders
         SET status = 'paid', gateway_payment_id = $1, payment_method = $2, paid_at = NOW()
         WHERE id = $3`,
        [finalRef, String(paymentMethod || ord.payment_method), ord.id]
      );
      const modeLabel = ord.mode === 'sandbox' ? `${ord.provider === 'upi_direct' ? 'UPI' : `${ord.provider} (Sandbox)`}` : `${ord.provider} (${paymentMethod})`;
      const invUp = await client.query(
        `UPDATE invoices
         SET status = 'Paid', payment_mode = $1, payment_ref = $2, paid_at = COALESCE(paid_at, NOW())
         WHERE id = $3
         RETURNING id, student_id AS "studentId", student_name AS "studentName", term, amount::float AS amount, status, payment_mode AS "paymentMode", payment_ref AS "paymentRef", paid_at AS "paidAt"`,
        [modeLabel, finalRef, ord.invoice_id]
      );
      updatedInvoice = invUp.rows[0] || null;
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK');
      throw txErr;
    } finally {
      client.release();
    }

    if (updatedInvoice) {
      notifyFeeEvent(req.user.username, {
        title: `Fee Paid Online: ₹${updatedInvoice.amount}`,
        message: `${updatedInvoice.studentName} (${updatedInvoice.studentId}) — ${updatedInvoice.term} [${updatedInvoice.id}] verified via ${updatedInvoice.paymentMode} (${finalRef}).`,
        category: 'Finance',
        severity: 'good',
        targetRole: 'Parent',
        studentId: updatedInvoice.studentId,
        linkHref: '/finance',
        channels: ['in_app', 'email', 'whatsapp', 'sms']
      }, tenantId);
    }

    res.json({ verified: true, reference: finalRef, orderId: ord.id, invoice: updatedInvoice });
  } catch (err) {
    res.status(500).json({ error: 'Payment verification failed', details: err.message });
  }
});

// Payment Gateway Webhook (Razorpay / UPI / PhonePe reconciliation)
app.post('/webhooks/payment', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const tenantCfg = await getTenantGatewayConfig(tenantId).catch(() => ({ webhook_secret: '' }));
    const effectiveSecret = tenantCfg.webhook_secret || PAYMENT_WEBHOOK_SECRET;
    const sig = String(req.headers['x-webhook-signature'] || req.headers['x-razorpay-signature'] || '').trim();
    let authenticated = false;

    if (effectiveSecret && sig) {
      const expected = crypto.createHmac('sha256', effectiveSecret).update(req.rawBody || JSON.stringify(req.body || {})).digest('hex');
      const sigBuf = Buffer.from(sig, 'utf8');
      const expBuf = Buffer.from(expected, 'utf8');
      if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
        authenticated = true;
      } else {
        return res.status(401).json({ error: 'Invalid webhook signature' });
      }
    } else if (req.verifiedUser && ['Admin', 'Principal', 'Accountant'].includes(req.verifiedUser.role)) {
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

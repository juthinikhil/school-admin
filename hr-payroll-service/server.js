const express = require('express');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 4005;
const JWT_SECRET = process.env.JWT_SECRET || 'school-os-enterprise-dev-jwt-secret';
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/hr_db';
const VALID_EXP_STATUS = ['Pending', 'Approved', 'Paid', 'Rejected'];

const pool = new Pool({ connectionString: DATABASE_URL });

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json());

async function initDb(retries = 10) {
  while (retries > 0) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS salary_structures (
          id SERIAL PRIMARY KEY,
          role TEXT UNIQUE NOT NULL,
          base_salary NUMERIC(10,2) NOT NULL,
          hra NUMERIC(10,2) DEFAULT 0,
          da NUMERIC(10,2) DEFAULT 0,
          pf_deduction NUMERIC(10,2) DEFAULT 0,
          net_salary NUMERIC(10,2) NOT NULL
        );
        CREATE TABLE IF NOT EXISTS payroll_slips (
          id TEXT PRIMARY KEY,
          staff_username TEXT NOT NULL,
          staff_name TEXT NOT NULL,
          staff_role TEXT NOT NULL,
          month_label TEXT NOT NULL,
          base_salary NUMERIC(10,2) NOT NULL,
          allowances NUMERIC(10,2) DEFAULT 0,
          deductions NUMERIC(10,2) DEFAULT 0,
          net_pay NUMERIC(10,2) NOT NULL,
          status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Paid')),
          payment_mode TEXT DEFAULT '',
          payment_ref TEXT DEFAULT '',
          paid_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS school_expenses (
          id SERIAL PRIMARY KEY,
          category TEXT NOT NULL,
          title TEXT NOT NULL,
          vendor TEXT DEFAULT '',
          amount NUMERIC(10,2) NOT NULL,
          expense_date TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Paid', 'Rejected')),
          requested_by TEXT DEFAULT '',
          approved_by TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS hr_audit_logs (
          id SERIAL PRIMARY KEY,
          actor TEXT NOT NULL,
          role TEXT NOT NULL,
          action TEXT NOT NULL,
          details TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_payroll_user ON payroll_slips(staff_username);
        CREATE INDEX IF NOT EXISTS idx_payroll_month ON payroll_slips(month_label);
      `);
      console.log('HR & Payroll DB schema ready');
      return;
    } catch (err) {
      retries -= 1;
      console.error(`HR DB init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to connect to hr_db');
}

function authenticateOptional(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return null;
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

function requireRole(allowedRoles) {
  return (req, res, next) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(401).json({ error: 'Authorization token required' });
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
      if (err) return res.status(403).json({ error: 'Invalid or expired token' });
      if (!allowedRoles.includes(decoded.role)) {
        return res.status(403).json({ error: `Access denied. Required role: ${allowedRoles.join(' or ')}` });
      }
      req.user = decoded;
      next();
    });
  };
}

async function logAudit(actor, role, action, details) {
  try {
    await pool.query(
      'INSERT INTO hr_audit_logs (actor, role, action, details) VALUES ($1, $2, $3, $4)',
      [actor || 'system', role || 'System', action, details]
    );
  } catch {}
}

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'hr-payroll-service', db: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', service: 'hr-payroll-service', error: err.message });
  }
});

app.get('/salary-structures', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, role, base_salary::float AS "baseSalary", hra::float AS hra, da::float AS da,
              pf_deduction::float AS "pfDeduction", net_salary::float AS "netSalary"
       FROM salary_structures ORDER BY net_salary DESC`
    );
    res.json({ structures: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load salary structures', details: err.message });
  }
});

app.post('/salary-structures', requireRole(['Principal', 'Accountant']), async (req, res) => {
  try {
    const { role, baseSalary, hra = 0, da = 0, pfDeduction = 0 } = req.body || {};
    if (!role || baseSalary === undefined) {
      return res.status(400).json({ error: 'role and baseSalary are required' });
    }
    const base = Number(baseSalary);
    if (Number.isNaN(base) || base <= 0) {
      return res.status(400).json({ error: 'baseSalary must be a positive number' });
    }
    const net = base + (Number(hra) || 0) + (Number(da) || 0) - (Number(pfDeduction) || 0);
    const result = await pool.query(
      `INSERT INTO salary_structures (role, base_salary, hra, da, pf_deduction, net_salary)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (role) DO UPDATE
       SET base_salary = EXCLUDED.base_salary, hra = EXCLUDED.hra, da = EXCLUDED.da,
           pf_deduction = EXCLUDED.pf_deduction, net_salary = EXCLUDED.net_salary
       RETURNING id, role, base_salary::float AS "baseSalary", hra::float AS hra, da::float AS da,
                 pf_deduction::float AS "pfDeduction", net_salary::float AS "netSalary"`,
      [role.trim(), base, Number(hra), Number(da), Number(pfDeduction), net]
    );
    await logAudit(req.user.username, req.user.role, 'UPSERT_SALARY_STRUCTURE', `Updated ${role} net INR ${net}`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save salary structure', details: err.message });
  }
});

app.get('/payroll', requireRole(['Principal', 'Accountant', 'Teacher', 'Staff']), async (req, res) => {
  try {
    const decoded = req.user;
    const { month, staffUsername, status } = req.query;
    const clauses = [];
    const params = [];

    if (decoded && !['Principal', 'Accountant'].includes(decoded.role)) {
      if (staffUsername && staffUsername !== decoded.username) {
        return res.status(403).json({ error: 'Access denied: cannot view another employee payslip' });
      }
      params.push(decoded.username);
      clauses.push(`staff_username = $${params.length}`);
    } else if (staffUsername) {
      params.push(staffUsername);
      clauses.push(`staff_username = $${params.length}`);
    }

    if (month) {
      params.push(month);
      clauses.push(`month_label = $${params.length}`);
    }
    if (status && ['Pending', 'Paid'].includes(status)) {
      params.push(status);
      clauses.push(`status = $${params.length}`);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, staff_username AS "staffUsername", staff_name AS "staffName", staff_role AS "staffRole",
              month_label AS "monthLabel", base_salary::float AS "baseSalary", allowances::float AS allowances,
              deductions::float AS deductions, net_pay::float AS "netPay", status,
              COALESCE(payment_mode, '') AS "paymentMode", COALESCE(payment_ref, '') AS "paymentRef",
              paid_at AS "paidAt", created_at AS "createdAt"
       FROM payroll_slips ${where} ORDER BY created_at DESC`,
      params
    );

    const summary = result.rows.reduce(
      (acc, r) => {
        acc.totalNet += r.netPay;
        if (r.status === 'Paid') acc.paidTotal += r.netPay;
        else acc.pendingTotal += r.netPay;
        return acc;
      },
      { totalNet: 0, paidTotal: 0, pendingTotal: 0 }
    );

    res.json({ slips: result.rows, summary });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load payroll slips', details: err.message });
  }
});

app.post('/payroll/generate', requireRole(['Principal', 'Accountant']), async (req, res) => {
  try {
    const { monthLabel, staffMembers } = req.body || {};
    const month = (monthLabel && monthLabel.trim()) || '2026-12 (Dec)';
    if (!Array.isArray(staffMembers) || staffMembers.length === 0) {
      return res.status(400).json({ error: 'staffMembers array is required' });
    }
    const structRes = await pool.query('SELECT role, base_salary::float AS base, hra::float AS hra, da::float AS da, pf_deduction::float AS pf FROM salary_structures');
    const structMap = new Map(structRes.rows.map((r) => [r.role, r]));

    const created = [];
    for (const s of staffMembers) {
      const st = structMap.get(s.role) || { base: 38000, hra: 7600, da: 3800, pf: 1800 };
      const existing = await pool.query(
        'SELECT id FROM payroll_slips WHERE staff_username = $1 AND month_label = $2',
        [s.username, month]
      );
      if (existing.rows.length > 0) continue;

      const allowances = st.hra + st.da;
      const net = st.base + allowances - st.pf;
      const id = `PAY-${month.slice(0, 7).replace(/[^0-9A-Za-z]/g, '')}-${s.username.slice(0, 6).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
      const ins = await pool.query(
        `INSERT INTO payroll_slips (id, staff_username, staff_name, staff_role, month_label, base_salary, allowances, deductions, net_pay, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Pending')
         RETURNING id, staff_username AS "staffUsername", staff_name AS "staffName", staff_role AS "staffRole",
                   month_label AS "monthLabel", net_pay::float AS "netPay", status`,
        [id, s.username, s.fullName || s.username, s.role || 'Staff', month, st.base, allowances, st.pf, net]
      );
      created.push(ins.rows[0]);
    }
    await logAudit(req.user.username, req.user.role, 'GENERATE_PAYROLL', `Generated ${created.length} slips for ${month}`);
    res.status(201).json({ generatedCount: created.length, slips: created });
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate payroll', details: err.message });
  }
});

app.patch('/payroll/:id', requireRole(['Principal', 'Accountant']), async (req, res) => {
  try {
    const { status = 'Paid', paymentMode = 'NEFT', paymentRef } = req.body || {};
    if (!['Pending', 'Paid'].includes(status)) {
      return res.status(400).json({ error: 'status must be Pending or Paid' });
    }
    const ref = paymentRef || `UTR-PAY-${Date.now().toString().slice(-6)}`;
    const result = await pool.query(
      `UPDATE payroll_slips
       SET status = $1, payment_mode = $2, payment_ref = $3, paid_at = CASE WHEN $1 = 'Paid' THEN NOW() ELSE NULL END
       WHERE id = $4
       RETURNING id, staff_username AS "staffUsername", staff_name AS "staffName", month_label AS "monthLabel",
                 net_pay::float AS "netPay", status, payment_mode AS "paymentMode", payment_ref AS "paymentRef", paid_at AS "paidAt"`,
      [status, paymentMode, ref, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Payslip not found' });
    await logAudit(req.user.username, req.user.role, 'DISBURSE_PAYSLIP', `Slip ${req.params.id} -> ${status} (${paymentMode})`);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update payslip', details: err.message });
  }
});

app.get('/expenses', async (req, res) => {
  try {
    const { status, category } = req.query;
    const clauses = [];
    const params = [];
    if (status && VALID_EXP_STATUS.includes(status)) {
      params.push(status);
      clauses.push(`status = $${params.length}`);
    }
    if (category) {
      params.push(category);
      clauses.push(`category = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, category, title, vendor, amount::float AS amount, expense_date AS "expenseDate",
              status, requested_by AS "requestedBy", approved_by AS "approvedBy", created_at AS "createdAt"
       FROM school_expenses ${where} ORDER BY id DESC`,
      params
    );
    res.json({ expenses: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch expenses', details: err.message });
  }
});

app.post('/expenses', requireRole(['Principal', 'Accountant', 'Staff', 'Teacher']), async (req, res) => {
  try {
    const { category, title, vendor = '', amount, expenseDate } = req.body || {};
    if (!category || !title || amount === undefined) {
      return res.status(400).json({ error: 'category, title, and amount are required' });
    }
    const num = Number(amount);
    if (Number.isNaN(num) || num <= 0) return res.status(400).json({ error: 'amount must be positive' });
    const d = (expenseDate && expenseDate.trim()) || new Date().toISOString().split('T')[0];
    const result = await pool.query(
      `INSERT INTO school_expenses (category, title, vendor, amount, expense_date, status, requested_by)
       VALUES ($1, $2, $3, $4, $5, 'Pending', $6)
       RETURNING id, category, title, vendor, amount::float AS amount, expense_date AS "expenseDate", status, requested_by AS "requestedBy", created_at AS "createdAt"`,
      [category.trim(), title.trim(), vendor.trim(), num, d, req.user.fullName || req.user.username]
    );
    await logAudit(req.user.username, req.user.role, 'CREATE_EXPENSE', `${title.trim()} (${num} INR)`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit expense', details: err.message });
  }
});

app.patch('/expenses/:id', requireRole(['Principal', 'Accountant']), async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!VALID_EXP_STATUS.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${VALID_EXP_STATUS.join(', ')}` });
    }
    const result = await pool.query(
      `UPDATE school_expenses SET status = $1, approved_by = $2 WHERE id = $3
       RETURNING id, category, title, vendor, amount::float AS amount, expense_date AS "expenseDate", status, approved_by AS "approvedBy"`,
      [status, req.user.fullName || req.user.username, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Expense not found' });
    await logAudit(req.user.username, req.user.role, 'UPDATE_EXPENSE', `Expense #${req.params.id} -> ${status}`);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update expense', details: err.message });
  }
});

app.delete('/expenses/:id', requireRole(['Principal']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM school_expenses WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Expense not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete expense', details: err.message });
  }
});

app.get('/summary', async (req, res) => {
  try {
    const payRes = await pool.query(`SELECT status, COALESCE(SUM(net_pay),0)::float AS total, COUNT(*)::int AS cnt FROM payroll_slips GROUP BY status`);
    const expRes = await pool.query(`SELECT status, COALESCE(SUM(amount),0)::float AS total, COUNT(*)::int AS cnt FROM school_expenses GROUP BY status`);
    res.json({ payroll: payRes.rows, expenses: expRes.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute HR summary', details: err.message });
  }
});

app.get('/audit', requireRole(['Principal']), async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, actor, role, action, details, created_at AS "createdAt" FROM hr_audit_logs ORDER BY id DESC LIMIT 50'
    );
    res.json({ logs: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch HR audit', details: err.message });
  }
});

app.use((err, req, res, next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initDb()
  .then(() => app.listen(PORT, '0.0.0.0', () => console.log(`HR & Payroll Service on 0.0.0.0:${PORT}`)))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

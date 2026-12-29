const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const { applyCors, applyObservability, createRateLimiter, createAuthHelpers, resolveTenantId } = require(
  fs.existsSync('./shared/express-base.js') ? './shared/express-base.js' : '../shared/express-base.js'
);

const app = express();
const PORT = process.env.PORT || 4008;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'school-os-enterprise-dev-jwt-secret') {
  throw new Error('JWT_SECRET must be set to a strong secret - refusing to start with missing/dev-default secret');
}
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/hostel_db';
const NOTIFY_URL = process.env.NOTIFY_URL || 'http://alerts-notification-service:4007';

const pool = new Pool({ connectionString: DATABASE_URL });
const { requireRole, resolveStudentScope } = createAuthHelpers(jwt, JWT_SECRET);

applyCors(app);
applyObservability(app, 'hostel-mess-service');
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 400) }));
app.use(express.json());

async function ensureDatabaseExists() {
  const parsed = new URL(DATABASE_URL);
  const dbName = parsed.pathname.replace(/^\//, '') || 'hostel_db';
  parsed.pathname = '/identity_db';
  const adminPool = new Pool({ connectionString: parsed.toString() });
  try {
    const exists = await adminPool.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (exists.rows.length === 0) {
      const safeName = dbName.replace(/[^a-zA-Z0-9_]/g, '');
      await adminPool.query(`CREATE DATABASE ${safeName}`);
      console.log(`Created missing database: ${safeName}`);
    }
  } finally {
    await adminPool.end();
  }
}

async function logAudit(actor, role, action, details, tenantId = 'TS-WARANGAL-01') {
  try {
    await pool.query(
      'INSERT INTO hostel_audit_logs (actor, role, action, details, tenant_id) VALUES ($1, $2, $3, $4, $5)',
      [actor || 'system', role || 'System', action, details, tenantId]
    );
  } catch {}
}

function notifyHostelEvent(actorUsername, payload, tenantId = 'TS-WARANGAL-01') {
  const internalJwt = jwt.sign(
    { username: actorUsername || 'hostel-mess-service', role: 'Staff', tenantId, jti: crypto.randomUUID() },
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

async function initDb(retries = 12) {
  while (retries > 0) {
    try {
      await ensureDatabaseExists();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS hostel_rooms (
          id SERIAL PRIMARY KEY,
          block_name TEXT NOT NULL,
          room_no TEXT NOT NULL,
          floor_label TEXT DEFAULT 'Ground Floor',
          wing TEXT NOT NULL DEFAULT 'Boys' CHECK (wing IN ('Boys', 'Girls', 'Staff')),
          capacity INT NOT NULL DEFAULT 4 CHECK (capacity > 0),
          occupied INT NOT NULL DEFAULT 0 CHECK (occupied >= 0),
          warden_name TEXT DEFAULT 'Sri Venkat Rao',
          status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Full', 'Maintenance')),
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
          UNIQUE(block_name, room_no, tenant_id)
        );

        CREATE TABLE IF NOT EXISTS hostel_allocations (
          id SERIAL PRIMARY KEY,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          class_grade TEXT DEFAULT 'Class 9',
          room_id INT NOT NULL REFERENCES hostel_rooms(id) ON DELETE CASCADE,
          bed_no TEXT NOT NULL,
          guardian_phone TEXT DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Vacated')),
          checked_in_at TIMESTAMPTZ DEFAULT NOW(),
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
        );

        CREATE TABLE IF NOT EXISTS hostel_rollcalls (
          id SERIAL PRIMARY KEY,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          block_name TEXT NOT NULL,
          roll_date TEXT NOT NULL,
          session TEXT NOT NULL DEFAULT 'Night' CHECK (session IN ('Morning', 'Night')),
          status TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'on-leave', 'outing')),
          marked_by TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
        );

        CREATE TABLE IF NOT EXISTS hostel_outpasses (
          id SERIAL PRIMARY KEY,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          reason TEXT NOT NULL,
          destination TEXT DEFAULT 'Home (Hanamkonda)',
          leave_from TEXT NOT NULL,
          return_by TEXT NOT NULL,
          pickup_person TEXT DEFAULT 'Parent / Guardian',
          otp_code TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Checked Out', 'Returned', 'Rejected')),
          approved_by TEXT DEFAULT '',
          checked_out_at TIMESTAMPTZ,
          returned_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
        );

        CREATE TABLE IF NOT EXISTS mess_menu (
          id SERIAL PRIMARY KEY,
          day_of_week TEXT NOT NULL,
          breakfast TEXT NOT NULL,
          lunch TEXT NOT NULL,
          snacks TEXT NOT NULL,
          dinner TEXT NOT NULL,
          special_note TEXT DEFAULT '',
          updated_by TEXT DEFAULT 'Mess Committee',
          updated_at TIMESTAMPTZ DEFAULT NOW(),
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
          UNIQUE(day_of_week, tenant_id)
        );

        CREATE TABLE IF NOT EXISTS mess_feedback (
          id SERIAL PRIMARY KEY,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          meal_type TEXT NOT NULL CHECK (meal_type IN ('Breakfast', 'Lunch', 'Snacks', 'Dinner')),
          rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
          comment TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
        );

        CREATE TABLE IF NOT EXISTS canteen_wallets (
          student_id TEXT PRIMARY KEY,
          student_name TEXT NOT NULL,
          balance NUMERIC(10,2) NOT NULL DEFAULT 0,
          daily_limit NUMERIC(10,2) NOT NULL DEFAULT 150,
          updated_at TIMESTAMPTZ DEFAULT NOW(),
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
        );

        CREATE TABLE IF NOT EXISTS canteen_transactions (
          id SERIAL PRIMARY KEY,
          student_id TEXT NOT NULL,
          tx_type TEXT NOT NULL CHECK (tx_type IN ('topup', 'purchase', 'refund')),
          amount NUMERIC(10,2) NOT NULL,
          item_note TEXT DEFAULT '',
          actor TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
        );

        CREATE TABLE IF NOT EXISTS canteen_menu (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'Snacks',
          price NUMERIC(10,2) NOT NULL CHECK (price > 0),
          available BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
        );

        CREATE TABLE IF NOT EXISTS hostel_audit_logs (
          id SERIAL PRIMARY KEY,
          actor TEXT NOT NULL,
          role TEXT NOT NULL,
          action TEXT NOT NULL,
          details TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
        );
      `);

      const rCount = await pool.query('SELECT COUNT(*)::int AS c FROM hostel_rooms');
      if (rCount.rows[0].c === 0) {
        const rooms = [
          ['Kakatiya Boys Block', 'KB-101', '1st Floor', 'Boys', 4, 2, 'Sri Venkat Rao', 'Available'],
          ['Kakatiya Boys Block', 'KB-102', '1st Floor', 'Boys', 4, 1, 'Sri Venkat Rao', 'Available'],
          ['Rudrama Girls Block', 'RG-201', '2nd Floor', 'Girls', 4, 1, 'Smt. Padma Devi', 'Available'],
          ['Rudrama Girls Block', 'RG-202', '2nd Floor', 'Girls', 4, 0, 'Smt. Padma Devi', 'Available']
        ];
        for (const rm of rooms) {
          await pool.query(
            `INSERT INTO hostel_rooms (block_name, room_no, floor_label, wing, capacity, occupied, warden_name, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
            rm
          );
        }
        const roomRows = (await pool.query('SELECT id, room_no FROM hostel_rooms ORDER BY id ASC')).rows;
        const rMap = Object.fromEntries(roomRows.map((x) => [x.room_no, x.id]));
        const allocs = [
          ['STU-901', 'Aarav Kumar', 'Class 9', rMap['KB-101'], 'Bed-A', '+91-98490-20001'],
          ['STU-905', 'Vivaan Joshi', 'Class 9', rMap['KB-101'], 'Bed-B', '+91-98490-20005'],
          ['STU-404', 'Ishaan Kumar', 'Class 4', rMap['KB-102'], 'Bed-A', '+91-98490-20001'],
          ['STU-802', 'Diya Reddy', 'Class 8', rMap['RG-201'], 'Bed-A', '+91-98490-20002']
        ];
        for (const al of allocs) {
          if (al[3]) {
            await pool.query(
              `INSERT INTO hostel_allocations (student_id, student_name, class_grade, room_id, bed_no, guardian_phone)
               VALUES ($1,$2,$3,$4,$5,$6)`,
              al
            );
          }
        }
      }

      const cmCount = await pool.query('SELECT COUNT(*)::int AS c FROM canteen_menu');
      if (cmCount.rows[0].c === 0) {
        const items = [
          ['Hot Badam Milk', 'Drinks', 20],
          ['Steamed Idli (2 pcs)', 'Snacks', 25],
          ['Veg Puff', 'Snacks', 20],
          ['Seasonal Fruit Cup', 'Healthy', 30],
          ['Sprouts Chaat Bowl', 'Healthy', 25],
          ['Ragi Malt Cup', 'Drinks', 15],
          ['Samosa (2 pcs)', 'Snacks', 20],
          ['Lemon Juice', 'Drinks', 15]
        ];
        for (const [name, category, price] of items) {
          await pool.query(
            `INSERT INTO canteen_menu (name, category, price, available) VALUES ($1,$2,$3,TRUE)`,
            [name, category, price]
          );
        }
      }

      const mCount = await pool.query('SELECT COUNT(*)::int AS c FROM mess_menu');
      if (mCount.rows[0].c === 0) {
        const weekly = [
          ['Monday', 'Idli, Sambar & Peanut Chutney', 'Steamed Rice, Tomato Pappu, Bendakaya Fry & Curd', 'Ragi Malt & Banana', 'Phulka, Paneer Masala, Jeera Rice & Milk', 'Zero-oil tiffin option available'],
          ['Tuesday', 'Pesarattu & Allam Chutney', 'Rice, Palak Dal, Aloo Fry, Rasam & Buttermilk', 'Boiled Groundnuts & Tea/Milk', 'Chapati, Mixed Veg Kurma, Curd Rice', 'Iron-rich greens lunch'],
          ['Wednesday', 'Upma, Pongal & Coconut Chutney', 'Veg Pulao, Raita, Egg/Paneer Curry & Papad', 'Sprouts Chaat & Nimbu Pani', 'Phulka, Chana Masala, Rice & Sambar', 'Mid-week protein special'],
          ['Thursday', 'Vada & Poha with Lemon', 'Rice, Mudda Pappu, Avakaya, Dosakaya Curry & Curd', 'Roasted Makhana & Fruit', 'Chapati, Aloo Gobi, Tomato Rasam & Milk', 'Traditional Telangana lunch'],
          ['Friday', 'Masala Dosa & Sambar', 'Rice, Gongura Pappu, Carrot Beans Poriyal & Curd', 'Biscuits & Badam Milk', 'Phulka, Dal Tadka, Veg Fried Rice', 'Fresh fruit dessert'],
          ['Saturday', 'Poori & Potato Bhaji', 'Kichdi, Kadhi Pakora, Papad & Curd', 'Sweet Corn & Fruit Cup', 'Chapati, Methi Malai Mutter, Curd Rice', 'Parents visit tea at 4 PM'],
          ['Sunday', 'Aloo Paratha, Curd & Pickle', 'Hyderabadi Veg/Chicken Biryani, Mirchi Ka Salan & Raita', 'Samosa & Fresh Juice', 'Light Jeera Rice, Dal Fry & Warm Milk', 'Sunday special feast']
        ];
        for (const d of weekly) {
          await pool.query(
            `INSERT INTO mess_menu (day_of_week, breakfast, lunch, snacks, dinner, special_note)
             VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
            d
          );
        }
      }

      const wCount = await pool.query('SELECT COUNT(*)::int AS c FROM canteen_wallets');
      if (wCount.rows[0].c === 0) {
        const wallets = [
          ['STU-901', 'Aarav Kumar', 480, 150],
          ['STU-404', 'Ishaan Kumar', 320, 100],
          ['STU-802', 'Diya Reddy', 650, 150],
          ['STU-905', 'Vivaan Joshi', 190, 150]
        ];
        for (const w of wallets) {
          await pool.query(
            `INSERT INTO canteen_wallets (student_id, student_name, balance, daily_limit)
             VALUES ($1,$2,$3,$4) ON CONFLICT (student_id) DO NOTHING`,
            w
          );
        }
      }

      const oCount = await pool.query('SELECT COUNT(*)::int AS c FROM hostel_outpasses');
      if (oCount.rows[0].c === 0) {
        const today = new Date().toISOString().slice(0, 10);
        await pool.query(
          `INSERT INTO hostel_outpasses (student_id, student_name, reason, destination, leave_from, return_by, pickup_person, otp_code, status, approved_by)
           VALUES
             ('STU-901', 'Aarav Kumar', 'Family Weekend Visit', 'Subedari, Hanamkonda', $1 || ' 16:00', $1 || ' 19:30', 'Sri Rajesh Kumar (Father)', '482910', 'Approved', 'enterprise.principal'),
             ('STU-802', 'Diya Reddy', 'Dental Checkup', 'Nakkalagutta Clinic', $1 || ' 14:00', $1 || ' 17:00', 'Smt. Kavitha Reddy (Mother)', '739104', 'Pending', '')`,
          [today]
        );
      }

      console.log('Hostel & Mess DB schema and Hanamkonda dataset ready');
      return;
    } catch (err) {
      retries -= 1;
      console.error(`Hostel DB init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to connect to hostel_db');
}

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'hostel-mess-service', db: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', service: 'hostel-mess-service', error: err.message });
  }
});

app.get('/summary', requireRole([]), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const [rm, op, rc, cw] = await Promise.all([
      pool.query(`SELECT COALESCE(SUM(capacity),0)::int AS cap, COALESCE(SUM(occupied),0)::int AS occ FROM hostel_rooms WHERE tenant_id = $1`, [tenantId]),
      pool.query(`SELECT COUNT(*)::int AS c FROM hostel_outpasses WHERE tenant_id = $1 AND status IN ('Pending', 'Approved', 'Checked Out')`, [tenantId]),
      pool.query(`SELECT COUNT(*)::int AS c FROM hostel_rollcalls WHERE tenant_id = $1 AND roll_date = $2`, [tenantId, new Date().toISOString().slice(0, 10)]),
      pool.query(`SELECT COALESCE(SUM(balance),0)::float AS total FROM canteen_wallets WHERE tenant_id = $1`, [tenantId])
    ]);
    res.json({
      totalBeds: rm.rows[0].cap,
      occupiedBeds: rm.rows[0].occ,
      activeOutpasses: op.rows[0].c,
      todayRollcalls: rc.rows[0].c,
      canteenFloatInr: cw.rows[0].total
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load hostel summary', details: err.message });
  }
});

app.get('/rooms', requireRole([]), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const r = await pool.query(
      `SELECT id, block_name AS "blockName", room_no AS "roomNo", floor_label AS "floorLabel",
              wing, capacity, occupied, warden_name AS "wardenName", status
       FROM hostel_rooms WHERE tenant_id = $1 ORDER BY block_name, room_no`,
      [tenantId]
    );
    res.json({ rooms: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load hostel rooms', details: err.message });
  }
});

app.post('/rooms', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const { blockName, roomNo, floorLabel = '1st Floor', wing = 'Boys', capacity = 4, wardenName = 'Hostel Warden' } = req.body || {};
    if (!blockName || !roomNo) return res.status(400).json({ error: 'blockName and roomNo are required' });
    const cap = Math.max(1, Math.min(20, Number(capacity) || 4));
    const tenantId = resolveTenantId(req);
    const r = await pool.query(
      `INSERT INTO hostel_rooms (block_name, room_no, floor_label, wing, capacity, warden_name, tenant_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, block_name AS "blockName", room_no AS "roomNo", floor_label AS "floorLabel", wing, capacity, occupied, warden_name AS "wardenName", status`,
      [blockName.trim(), roomNo.trim(), floorLabel.trim(), ['Boys', 'Girls', 'Staff'].includes(wing) ? wing : 'Boys', cap, wardenName.trim(), tenantId]
    );
    await logAudit(req.user.username, req.user.role, 'CREATE_ROOM', `${blockName} ${roomNo} (${cap} beds)`, tenantId);
    res.status(201).json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create room', details: err.message });
  }
});

app.patch('/rooms/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { blockName, roomNo, floorLabel, wing, capacity, wardenName, status } = req.body || {};
    const sets = [];
    const params = [];
    if (blockName !== undefined) { params.push(String(blockName).trim()); sets.push(`block_name = $${params.length}`); }
    if (roomNo !== undefined) { params.push(String(roomNo).trim()); sets.push(`room_no = $${params.length}`); }
    if (floorLabel !== undefined) { params.push(String(floorLabel).trim()); sets.push(`floor_label = $${params.length}`); }
    if (wing !== undefined && ['Boys', 'Girls', 'Staff'].includes(wing)) { params.push(wing); sets.push(`wing = $${params.length}`); }
    if (capacity !== undefined) { params.push(Math.max(1, Math.min(20, Number(capacity) || 4))); sets.push(`capacity = $${params.length}`); }
    if (wardenName !== undefined) { params.push(String(wardenName).trim()); sets.push(`warden_name = $${params.length}`); }
    if (status !== undefined && ['Available', 'Full', 'Maintenance'].includes(status)) { params.push(status); sets.push(`status = $${params.length}`); }
    if (sets.length === 0) return res.status(400).json({ error: 'No fields to update' });
    params.push(Number(req.params.id), tenantId);
    const r = await pool.query(
      `UPDATE hostel_rooms SET ${sets.join(', ')}
       WHERE id = $${params.length - 1} AND tenant_id = $${params.length}
       RETURNING id, block_name AS "blockName", room_no AS "roomNo", floor_label AS "floorLabel", wing, capacity, occupied, warden_name AS "wardenName", status`,
      params
    );
    if (r.rows.length === 0) return res.status(404).json({ error: 'Room not found' });
    await logAudit(req.user.username, req.user.role, 'UPDATE_ROOM', `${r.rows[0].blockName} ${r.rows[0].roomNo}`, tenantId);
    res.json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update room', details: err.message });
  }
});

app.delete('/rooms/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const check = await pool.query('SELECT occupied, room_no FROM hostel_rooms WHERE id = $1 AND tenant_id = $2', [Number(req.params.id), tenantId]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Room not found' });
    if (Number(check.rows[0].occupied) > 0) return res.status(409).json({ error: 'Vacate active bed allocations before deleting this room' });
    await pool.query('DELETE FROM hostel_rooms WHERE id = $1 AND tenant_id = $2', [Number(req.params.id), tenantId]);
    await logAudit(req.user.username, req.user.role, 'DELETE_ROOM', `Deleted room ${check.rows[0].room_no}`, tenantId);
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete room', details: err.message });
  }
});

app.get('/allocations', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const scope = resolveStudentScope(req, res, req.query.studentId, 'hostel allocation');
    if (!scope) return;
    const clauses = [`a.tenant_id = $1`, `a.status = 'Active'`];
    const params = [tenantId];
    if (scope.restricted) {
      params.push(scope.allowedIds);
      clauses.push(`a.student_id = ANY($${params.length}::text[])`);
    } else if (scope.studentId) {
      params.push(scope.studentId);
      clauses.push(`a.student_id = $${params.length}`);
    }
    const r = await pool.query(
      `SELECT a.id, a.student_id AS "studentId", a.student_name AS "studentName", a.class_grade AS "classGrade",
              a.room_id AS "roomId", r.block_name AS "blockName", r.room_no AS "roomNo", r.wing, r.warden_name AS "wardenName",
              a.bed_no AS "bedNo", a.guardian_phone AS "guardianPhone", a.status, a.checked_in_at AS "checkedInAt"
       FROM hostel_allocations a
       JOIN hostel_rooms r ON r.id = a.room_id
       WHERE ${clauses.join(' AND ')} ORDER BY r.block_name, r.room_no, a.bed_no`,
      params
    );
    res.json({ allocations: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load allocations', details: err.message });
  }
});

app.post('/allocations', requireRole(['Principal', 'Staff']), async (req, res) => {
  const client = await pool.connect();
  try {
    const { studentId, studentName, classGrade = 'Class 9', roomId, bedNo, guardianPhone = '' } = req.body || {};
    if (!studentId || !studentName || !roomId || !bedNo) {
      return res.status(400).json({ error: 'studentId, studentName, roomId, and bedNo are required' });
    }
    const tenantId = resolveTenantId(req);
    await client.query('BEGIN');
    const rm = await client.query(
      `UPDATE hostel_rooms
       SET occupied = occupied + 1,
           status = CASE WHEN occupied + 1 >= capacity THEN 'Full' ELSE 'Available' END
       WHERE id = $1 AND tenant_id = $2 AND occupied < capacity AND status <> 'Maintenance'
       RETURNING id, block_name, room_no`,
      [Number(roomId), tenantId]
    );
    if (rm.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Room is full, under maintenance, or not found' });
    }
    const ins = await client.query(
      `INSERT INTO hostel_allocations (student_id, student_name, class_grade, room_id, bed_no, guardian_phone, tenant_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, student_id AS "studentId", student_name AS "studentName", class_grade AS "classGrade", room_id AS "roomId", bed_no AS "bedNo", status`,
      [studentId.trim(), studentName.trim(), classGrade.trim(), Number(roomId), bedNo.trim(), guardianPhone.trim(), tenantId]
    );
    await client.query('COMMIT');
    await logAudit(req.user.username, req.user.role, 'ALLOCATE_BED', `Assigned ${studentName} (${studentId}) -> ${rm.rows[0].room_no} ${bedNo}`, tenantId);
    res.status(201).json(ins.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Failed to allocate bed', details: err.message });
  } finally {
    client.release();
  }
});

app.delete('/allocations/:id', requireRole(['Principal', 'Staff']), async (req, res) => {
  const client = await pool.connect();
  try {
    const tenantId = resolveTenantId(req);
    await client.query('BEGIN');
    const del = await client.query(
      `UPDATE hostel_allocations SET status = 'Vacated'
       WHERE id = $1 AND tenant_id = $2 AND status = 'Active'
       RETURNING id, room_id, student_name`,
      [Number(req.params.id), tenantId]
    );
    if (del.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Active allocation not found' });
    }
    await client.query(
      `UPDATE hostel_rooms
       SET occupied = GREATEST(0, occupied - 1),
           status = CASE WHEN status = 'Maintenance' THEN 'Maintenance' ELSE 'Available' END
       WHERE id = $1 AND tenant_id = $2`,
      [del.rows[0].room_id, tenantId]
    );
    await client.query('COMMIT');
    await logAudit(req.user.username, req.user.role, 'VACATE_BED', `Vacated ${del.rows[0].student_name}`, tenantId);
    res.json({ vacated: true, id: req.params.id });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Failed to vacate bed', details: err.message });
  } finally {
    client.release();
  }
});

app.get('/rollcalls', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const scope = resolveStudentScope(req, res, req.query.studentId, 'hostel roll-call');
    if (!scope) return;
    const clauses = [`tenant_id = $1`];
    const params = [tenantId];
    if (scope.restricted) {
      params.push(scope.allowedIds);
      clauses.push(`student_id = ANY($${params.length}::text[])`);
    } else if (scope.studentId) {
      params.push(scope.studentId);
      clauses.push(`student_id = $${params.length}`);
    }
    if (req.query.date) {
      params.push(String(req.query.date));
      clauses.push(`roll_date = $${params.length}`);
    }
    const r = await pool.query(
      `SELECT id, student_id AS "studentId", student_name AS "studentName", block_name AS "blockName",
              roll_date AS "rollDate", session, status, marked_by AS "markedBy", created_at AS "createdAt"
       FROM hostel_rollcalls WHERE ${clauses.join(' AND ')} ORDER BY id DESC LIMIT 120`,
      params
    );
    res.json({ rollcalls: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load hostel roll-calls', details: err.message });
  }
});

app.post('/rollcalls/bulk', requireRole(['Principal', 'Teacher', 'Staff']), async (req, res) => {
  try {
    const { blockName = 'Kakatiya Boys Block', session = 'Night', rollDate, entries } = req.body || {};
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ error: 'Non-empty entries array required' });
    }
    const tenantId = resolveTenantId(req);
    const d = (rollDate && String(rollDate).trim()) || new Date().toISOString().slice(0, 10);
    const cleanSession = session === 'Morning' ? 'Morning' : 'Night';
    const inserted = [];
    for (const item of entries) {
      const st = ['present', 'absent', 'on-leave', 'outing'].includes(String(item.status || 'present')) ? String(item.status || 'present') : 'present';
      const ins = await pool.query(
        `INSERT INTO hostel_rollcalls (student_id, student_name, block_name, roll_date, session, status, marked_by, tenant_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         RETURNING id, student_id AS "studentId", student_name AS "studentName", block_name AS "blockName", roll_date AS "rollDate", session, status`,
        [String(item.studentId).trim(), String(item.studentName || item.studentId).trim(), blockName.trim(), d, cleanSession, st, req.user.username, tenantId]
      );
      inserted.push(ins.rows[0]);
      if (st === 'absent') {
        notifyHostelEvent(req.user.username, {
          title: `Hostel ${cleanSession} Roll-Call Alert`,
          message: `${ins.rows[0].studentName} (${ins.rows[0].studentId}) was marked absent during ${cleanSession} hostel check on ${d}.`,
          category: 'Hostel',
          severity: 'warn',
          targetRole: 'Parent',
          studentId: ins.rows[0].studentId,
          linkHref: '/hostel'
        }, tenantId);
      }
    }
    await logAudit(req.user.username, req.user.role, 'HOSTEL_ROLLCALL', `${cleanSession} check (${d}): ${inserted.length} boarders`, tenantId);
    res.status(201).json({ count: inserted.length, rollcalls: inserted });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit hostel roll-call', details: err.message });
  }
});

app.get('/outpasses', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const scope = resolveStudentScope(req, res, req.query.studentId, 'hostel outpass');
    if (!scope) return;
    const clauses = [`tenant_id = $1`];
    const params = [tenantId];
    if (scope.restricted) {
      params.push(scope.allowedIds);
      clauses.push(`student_id = ANY($${params.length}::text[])`);
    } else if (scope.studentId) {
      params.push(scope.studentId);
      clauses.push(`student_id = $${params.length}`);
    }
    const r = await pool.query(
      `SELECT id, student_id AS "studentId", student_name AS "studentName", reason, destination,
              leave_from AS "leaveFrom", return_by AS "returnBy", pickup_person AS "pickupPerson",
              otp_code AS "otpCode", status, approved_by AS "approvedBy", checked_out_at AS "checkedOutAt",
              returned_at AS "returnedAt", created_at AS "createdAt"
       FROM hostel_outpasses WHERE ${clauses.join(' AND ')} ORDER BY id DESC LIMIT 100`,
      params
    );
    res.json({ outpasses: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load outpasses', details: err.message });
  }
});

app.post('/outpasses', requireRole(['Principal', 'Teacher', 'Staff', 'Parent', 'Student']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const scope = resolveStudentScope(req, res, req.body?.studentId, 'hostel outpass');
    if (!scope) return;
    const { studentId, studentName, reason, destination = 'Home (Hanamkonda)', leaveFrom, returnBy, pickupPerson = 'Parent / Guardian' } = req.body || {};
    const targetSid = scope.restricted ? scope.allowedIds[0] : String(studentId || '').trim();
    if (!targetSid || !reason || !leaveFrom || !returnBy) {
      return res.status(400).json({ error: 'studentId, reason, leaveFrom, and returnBy are required' });
    }
    const otp = String(crypto.randomInt(100000, 999999));
    const autoApprove = ['Principal', 'Staff'].includes(req.user.role);
    const ins = await pool.query(
      `INSERT INTO hostel_outpasses (student_id, student_name, reason, destination, leave_from, return_by, pickup_person, otp_code, status, approved_by, tenant_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id, student_id AS "studentId", student_name AS "studentName", reason, destination, leave_from AS "leaveFrom", return_by AS "returnBy", pickup_person AS "pickupPerson", otp_code AS "otpCode", status`,
      [targetSid, String(studentName || req.user.fullName || targetSid).trim(), reason.trim(), destination.trim(), leaveFrom.trim(), returnBy.trim(), pickupPerson.trim(), otp, autoApprove ? 'Approved' : 'Pending', autoApprove ? req.user.username : '', tenantId]
    );
    await logAudit(req.user.username, req.user.role, 'REQUEST_OUTPASS', `${targetSid}: ${reason}`, tenantId);
    res.status(201).json(ins.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create outpass', details: err.message });
  }
});

app.patch('/outpasses/:id', requireRole(['Principal', 'Staff', 'Parent']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { status, otpCode } = req.body || {};
    const allowed = ['Approved', 'Checked Out', 'Returned', 'Rejected'];
    if (!allowed.includes(status)) return res.status(400).json({ error: `status must be one of: ${allowed.join(', ')}` });

    const cur = await pool.query('SELECT * FROM hostel_outpasses WHERE id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
    if (cur.rows.length === 0) return res.status(404).json({ error: 'Outpass not found' });
    const op = cur.rows[0];

    if (req.user.role === 'Parent') {
      const scope = resolveStudentScope(req, res, op.student_id, 'outpass');
      if (!scope) return;
      if (status !== 'Approved' && status !== 'Rejected') {
        return res.status(403).json({ error: 'Parents can only Approve or Reject outpass requests' });
      }
    }
    if (status === 'Checked Out' && otpCode && String(otpCode).trim() !== op.otp_code) {
      return res.status(400).json({ error: 'Pickup OTP does not match' });
    }

    const upd = await pool.query(
      `UPDATE hostel_outpasses
       SET status = $1,
           approved_by = CASE WHEN $1 = 'Approved' THEN $2 ELSE approved_by END,
           checked_out_at = CASE WHEN $1 = 'Checked Out' THEN NOW() ELSE checked_out_at END,
           returned_at = CASE WHEN $1 = 'Returned' THEN NOW() ELSE returned_at END
       WHERE id = $3 AND tenant_id = $4
       RETURNING id, student_id AS "studentId", student_name AS "studentName", reason, destination, leave_from AS "leaveFrom", return_by AS "returnBy", pickup_person AS "pickupPerson", otp_code AS "otpCode", status`,
      [status, req.user.username, req.params.id, tenantId]
    );
    await logAudit(req.user.username, req.user.role, 'OUTPASS_STATUS', `Outpass #${req.params.id} -> ${status}`, tenantId);
    res.json(upd.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update outpass', details: err.message });
  }
});

app.get('/mess/menu', requireRole([]), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const r = await pool.query(
      `SELECT id, day_of_week AS "dayOfWeek", breakfast, lunch, snacks, dinner, special_note AS "specialNote", updated_by AS "updatedBy"
       FROM mess_menu WHERE tenant_id = $1
       ORDER BY CASE day_of_week
         WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
         WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 ELSE 7 END`,
      [tenantId]
    );
    res.json({ menu: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load mess menu', details: err.message });
  }
});

app.put('/mess/menu/:day', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { breakfast, lunch, snacks, dinner, specialNote = '' } = req.body || {};
    const day = req.params.day;
    const upd = await pool.query(
      `UPDATE mess_menu
       SET breakfast = COALESCE($1, breakfast), lunch = COALESCE($2, lunch),
           snacks = COALESCE($3, snacks), dinner = COALESCE($4, dinner),
           special_note = COALESCE($5, special_note), updated_by = $6, updated_at = NOW()
       WHERE day_of_week = $7 AND tenant_id = $8
       RETURNING id, day_of_week AS "dayOfWeek", breakfast, lunch, snacks, dinner, special_note AS "specialNote"`,
      [breakfast || null, lunch || null, snacks || null, dinner || null, specialNote, req.user.username, day, tenantId]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: 'Menu day not found' });
    res.json(upd.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update mess menu', details: err.message });
  }
});

app.get('/mess/feedback', requireRole([]), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const r = await pool.query(
      `SELECT id, student_id AS "studentId", student_name AS "studentName", meal_type AS "mealType", rating, comment, created_at AS "createdAt"
       FROM mess_feedback WHERE tenant_id = $1 ORDER BY id DESC LIMIT 40`,
      [tenantId]
    );
    res.json({ feedback: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load mess feedback', details: err.message });
  }
});

app.post('/mess/feedback', requireRole([]), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { mealType = 'Lunch', rating = 5, comment = '' } = req.body || {};
    const num = Math.max(1, Math.min(5, Number(rating) || 5));
    const stuId = req.user.linkedStudentId || req.user.username;
    const ins = await pool.query(
      `INSERT INTO mess_feedback (student_id, student_name, meal_type, rating, comment, tenant_id)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, student_id AS "studentId", student_name AS "studentName", meal_type AS "mealType", rating, comment, created_at AS "createdAt"`,
      [stuId, req.user.fullName || req.user.username, mealType, num, String(comment).trim(), tenantId]
    );
    res.status(201).json(ins.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save mess feedback', details: err.message });
  }
});

app.get('/canteen/wallets', async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const scope = resolveStudentScope(req, res, req.query.studentId, 'canteen wallet');
    if (!scope) return;
    const clauses = [`tenant_id = $1`];
    const params = [tenantId];
    if (scope.restricted) {
      params.push(scope.allowedIds);
      clauses.push(`student_id = ANY($${params.length}::text[])`);
    } else if (scope.studentId) {
      params.push(scope.studentId);
      clauses.push(`student_id = $${params.length}`);
    }
    const [wRes, tRes] = await Promise.all([
      pool.query(
        `SELECT student_id AS "studentId", student_name AS "studentName", balance::float AS balance, daily_limit::float AS "dailyLimit", updated_at AS "updatedAt"
         FROM canteen_wallets WHERE ${clauses.join(' AND ')} ORDER BY student_name`,
        params
      ),
      pool.query(
        `SELECT id, student_id AS "studentId", tx_type AS "txType", amount::float AS amount, item_note AS "itemNote", actor, created_at AS "createdAt"
         FROM canteen_transactions WHERE ${clauses.join(' AND ')} ORDER BY id DESC LIMIT 40`,
        params
      )
    ]);
    res.json({ wallets: wRes.rows, transactions: tRes.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load canteen wallets', details: err.message });
  }
});

app.post('/canteen/wallets/topup', requireRole(['Principal', 'Accountant', 'Staff', 'Parent']), async (req, res) => {
  const client = await pool.connect();
  try {
    const tenantId = resolveTenantId(req);
    const { studentId, studentName, amount, note = 'Wallet Top-Up (UPI)' } = req.body || {};
    const scope = resolveStudentScope(req, res, studentId, 'canteen wallet');
    if (!scope) return;
    const amt = Number(amount);
    if (!studentId || !Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ error: 'studentId and positive amount are required' });
    }
    await client.query('BEGIN');
    const up = await client.query(
      `INSERT INTO canteen_wallets (student_id, student_name, balance, tenant_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (student_id) DO UPDATE
       SET balance = canteen_wallets.balance + EXCLUDED.balance, updated_at = NOW()
       RETURNING student_id AS "studentId", student_name AS "studentName", balance::float AS balance, daily_limit::float AS "dailyLimit"`,
      [studentId.trim(), String(studentName || studentId).trim(), amt, tenantId]
    );
    await client.query(
      `INSERT INTO canteen_transactions (student_id, tx_type, amount, item_note, actor, tenant_id)
       VALUES ($1, 'topup', $2, $3, $4, $5)`,
      [studentId.trim(), amt, String(note).trim(), req.user.username, tenantId]
    );
    await client.query('COMMIT');
    res.status(201).json(up.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Failed to top up wallet', details: err.message });
  } finally {
    client.release();
  }
});

app.post('/canteen/wallets/charge', requireRole(['Principal', 'Accountant', 'Staff']), async (req, res) => {
  const client = await pool.connect();
  try {
    const tenantId = resolveTenantId(req);
    const { studentId, amount, itemNote = 'Canteen Snack / Milk' } = req.body || {};
    const amt = Number(amount);
    if (!studentId || !Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ error: 'studentId and positive amount are required' });
    }
    await client.query('BEGIN');
    const up = await client.query(
      `UPDATE canteen_wallets
       SET balance = balance - $1, updated_at = NOW()
       WHERE student_id = $2 AND tenant_id = $3 AND balance >= $1
       RETURNING student_id AS "studentId", student_name AS "studentName", balance::float AS balance`,
      [amt, studentId.trim(), tenantId]
    );
    if (up.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Insufficient canteen wallet balance or wallet not found' });
    }
    await client.query(
      `INSERT INTO canteen_transactions (student_id, tx_type, amount, item_note, actor, tenant_id)
       VALUES ($1, 'purchase', $2, $3, $4, $5)`,
      [studentId.trim(), amt, String(itemNote).trim(), req.user.username, tenantId]
    );
    await client.query('COMMIT');
    res.status(201).json(up.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Failed to charge canteen wallet', details: err.message });
  } finally {
    client.release();
  }
});

// Canteen Menu Items CRUD
app.get('/canteen/menu', requireRole([]), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const r = await pool.query(
      `SELECT id, name, category, price::float AS price, available, created_at AS "createdAt"
       FROM canteen_menu WHERE tenant_id = $1 ORDER BY category, name`,
      [tenantId]
    );
    res.json({ items: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load canteen menu', details: err.message });
  }
});

app.post('/canteen/menu', requireRole(['Principal', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { name, category = 'Snacks', price, available = true } = req.body || {};
    const numPrice = Number(price);
    if (!name || !Number.isFinite(numPrice) || numPrice <= 0) {
      return res.status(400).json({ error: 'name and positive price are required' });
    }
    const r = await pool.query(
      `INSERT INTO canteen_menu (name, category, price, available, tenant_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, category, price::float AS price, available, created_at AS "createdAt"`,
      [String(name).trim(), String(category).trim() || 'Snacks', numPrice, Boolean(available), tenantId]
    );
    await logAudit(req.user.username, req.user.role, 'CREATE_CANTEEN_ITEM', `${r.rows[0].name} (₹${numPrice})`, tenantId);
    res.status(201).json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to add canteen item', details: err.message });
  }
});

app.patch('/canteen/menu/:id', requireRole(['Principal', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const { name, category, price, available } = req.body || {};
    const sets = [];
    const params = [];
    if (name !== undefined) { params.push(String(name).trim()); sets.push(`name = $${params.length}`); }
    if (category !== undefined) { params.push(String(category).trim()); sets.push(`category = $${params.length}`); }
    if (price !== undefined) {
      const p = Number(price);
      if (!Number.isFinite(p) || p <= 0) return res.status(400).json({ error: 'price must be positive' });
      params.push(p); sets.push(`price = $${params.length}`);
    }
    if (available !== undefined) { params.push(Boolean(available)); sets.push(`available = $${params.length}`); }
    if (sets.length === 0) return res.status(400).json({ error: 'No fields to update' });
    params.push(Number(req.params.id), tenantId);
    const r = await pool.query(
      `UPDATE canteen_menu SET ${sets.join(', ')}
       WHERE id = $${params.length - 1} AND tenant_id = $${params.length}
       RETURNING id, name, category, price::float AS price, available`,
      params
    );
    if (r.rows.length === 0) return res.status(404).json({ error: 'Canteen item not found' });
    res.json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update canteen item', details: err.message });
  }
});

app.delete('/canteen/menu/:id', requireRole(['Principal', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const r = await pool.query('DELETE FROM canteen_menu WHERE id = $1 AND tenant_id = $2 RETURNING id', [Number(req.params.id), tenantId]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'Canteen item not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete canteen item', details: err.message });
  }
});

app.get('/audit', requireRole(['Principal', 'Staff', 'Accountant']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const r = await pool.query(
      `SELECT id, actor, role, action, details, created_at AS "createdAt"
       FROM hostel_audit_logs WHERE tenant_id = $1 ORDER BY id DESC LIMIT 60`,
      [tenantId]
    );
    res.json({ logs: r.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load hostel audit logs', details: err.message });
  }
});

// =========================================================================
// TELANGANA OPERATIONS SUITE — Persistent PostgreSQL + Immutable Audit Log
// =========================================================================
async function ensureTelanganaTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tg_settings (
      tenant_id TEXT PRIMARY KEY,
      district TEXT NOT NULL DEFAULT 'hanamkonda',
      grading_schema TEXT NOT NULL DEFAULT 'TG_SSC_GPA',
      updated_by TEXT NOT NULL DEFAULT 'system',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS tg_hall_tickets (
      id SERIAL PRIMARY KEY,
      student_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      class_grade TEXT NOT NULL DEFAULT '10A',
      fee_due NUMERIC(12,2) NOT NULL DEFAULT 0,
      attendance_pct INT NOT NULL DEFAULT 90,
      override_cleared BOOLEAN NOT NULL DEFAULT FALSE,
      override_reason TEXT NOT NULL DEFAULT '',
      override_by TEXT NOT NULL DEFAULT '',
      override_at TIMESTAMPTZ,
      tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
      UNIQUE(student_id, tenant_id)
    );
    CREATE TABLE IF NOT EXISTS tg_epass_claims (
      id SERIAL PRIMARY KEY,
      ref_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      category TEXT NOT NULL,
      amount NUMERIC(12,2) NOT NULL DEFAULT 0,
      stage_idx INT NOT NULL DEFAULT 0 CHECK (stage_idx BETWEEN 0 AND 3),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
      UNIQUE(ref_id, tenant_id)
    );
    CREATE TABLE IF NOT EXISTS tg_apaar_records (
      id SERIAL PRIMARY KEY,
      student_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      apaar_id TEXT NOT NULL DEFAULT '',
      verified BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01',
      UNIQUE(student_id, tenant_id)
    );
    CREATE TABLE IF NOT EXISTS tg_visiting_logs (
      id SERIAL PRIMARY KEY,
      student_label TEXT NOT NULL,
      visitor_name TEXT NOT NULL,
      slot_label TEXT NOT NULL DEFAULT 'Sun Now',
      id_checked BOOLEAN NOT NULL DEFAULT TRUE,
      logged_by TEXT NOT NULL DEFAULT 'system',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
    );
    CREATE TABLE IF NOT EXISTS tg_bus_sms_logs (
      id SERIAL PRIMARY KEY,
      route_label TEXT NOT NULL,
      delay_mins INT NOT NULL DEFAULT 15,
      lang TEXT NOT NULL DEFAULT 'te',
      message_body TEXT NOT NULL,
      sent_by TEXT NOT NULL DEFAULT 'system',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
    );
    CREATE TABLE IF NOT EXISTS tg_audit_logs (
      id BIGSERIAL PRIMARY KEY,
      actor TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_ref TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01'
    );
  `);
}

async function seedTelanganaTenant(tenantId) {
  await pool.query(
    `INSERT INTO tg_settings (tenant_id, district, grading_schema, updated_by)
     VALUES ($1, 'hanamkonda', 'TG_SSC_GPA', 'system') ON CONFLICT (tenant_id) DO NOTHING`,
    [tenantId]
  );
  const htCount = await pool.query('SELECT COUNT(*)::int AS c FROM tg_hall_tickets WHERE tenant_id = $1', [tenantId]);
  if (htCount.rows[0].c === 0) {
    await pool.query(
      `INSERT INTO tg_hall_tickets (student_id, student_name, class_grade, fee_due, attendance_pct, override_cleared, override_reason, override_by, override_at, tenant_id)
       VALUES
         ('STU-901', 'Aarav Kumar', '10A', 0, 94, FALSE, '', '', NULL, $1),
         ('STU-902', 'Saanvi Nair', '10A', 4500, 91, FALSE, '', '', NULL, $1),
         ('STU-903', 'Vivaan Reddy', '10B', 0, 71, FALSE, '', '', NULL, $1),
         ('STU-904', 'Ananya Verma', '10A', 2500, 88, TRUE, 'Parent instalment promised 15 Jan', 'enterprise.principal', NOW(), $1)
       ON CONFLICT (student_id, tenant_id) DO NOTHING`,
      [tenantId]
    );
  }
  const epCount = await pool.query('SELECT COUNT(*)::int AS c FROM tg_epass_claims WHERE tenant_id = $1', [tenantId]);
  if (epCount.rows[0].c === 0) {
    await pool.query(
      `INSERT INTO tg_epass_claims (ref_id, student_name, category, amount, stage_idx, tenant_id)
       VALUES
         ('EP-2041', 'Karthikeya Goud', 'BC-B', 18000, 2, $1),
         ('EP-2042', 'Sahasra Rao', 'SC', 24000, 1, $1),
         ('EP-2043', 'Mohammed Ayaan', 'Minority', 20000, 3, $1),
         ('EP-2044', 'Lakshmi Devi', 'ST', 24000, 0, $1)
       ON CONFLICT (ref_id, tenant_id) DO NOTHING`,
      [tenantId]
    );
  }
  const apCount = await pool.query('SELECT COUNT(*)::int AS c FROM tg_apaar_records WHERE tenant_id = $1', [tenantId]);
  if (apCount.rows[0].c === 0) {
    await pool.query(
      `INSERT INTO tg_apaar_records (student_id, student_name, apaar_id, verified, tenant_id)
       VALUES
         ('STU-901', 'Aarav Kumar', '914283746510', TRUE, $1),
         ('STU-902', 'Saanvi Nair', '820144920118', TRUE, $1),
         ('STU-903', 'Vivaan Reddy', '', FALSE, $1),
         ('STU-904', 'Ananya Verma', '71928374', FALSE, $1)
       ON CONFLICT (student_id, tenant_id) DO NOTHING`,
      [tenantId]
    );
  }
}

async function logTgAudit(actor, role, action, entityRef, details, tenantId) {
  await pool.query(
    `INSERT INTO tg_audit_logs (actor, role, action, entity_ref, details, tenant_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [actor || 'system', role || 'Staff', action, entityRef || '', details, tenantId]
  );
}

app.get('/telangana/overview', requireRole(['Principal', 'Teacher', 'Accountant', 'Staff', 'Parent', 'Student']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    await seedTelanganaTenant(tenantId);
    const [settingsR, htR, epR, apR, visR, smsR, audR] = await Promise.all([
      pool.query('SELECT district, grading_schema AS "gradingSchema", updated_by AS "updatedBy", updated_at AS "updatedAt" FROM tg_settings WHERE tenant_id = $1', [tenantId]),
      pool.query('SELECT id, student_id AS id_code, student_name AS name, class_grade AS cls, fee_due::float AS "feeDue", attendance_pct AS "attendancePct", override_cleared AS override, override_reason AS reason, override_by AS "overrideBy", override_at AS "overrideAt" FROM tg_hall_tickets WHERE tenant_id = $1 ORDER BY student_id ASC', [tenantId]),
      pool.query('SELECT ref_id AS id, student_name AS student, category AS cat, amount::float AS amount, stage_idx AS "stageIdx", updated_at AS "updatedAt" FROM tg_epass_claims WHERE tenant_id = $1 ORDER BY ref_id ASC', [tenantId]),
      pool.query('SELECT student_id AS id, student_name AS name, apaar_id AS apaar, verified, updated_at AS "updatedAt" FROM tg_apaar_records WHERE tenant_id = $1 ORDER BY student_id ASC', [tenantId]),
      pool.query('SELECT id, student_label AS student, visitor_name AS visitor, slot_label AS slot, id_checked AS "idChecked", logged_by AS "loggedBy", created_at AS "createdAt" FROM tg_visiting_logs WHERE tenant_id = $1 ORDER BY id DESC LIMIT 20', [tenantId]),
      pool.query('SELECT id, route_label AS route, delay_mins AS "delayMins", lang, message_body AS body, sent_by AS "sentBy", created_at AS "createdAt" FROM tg_bus_sms_logs WHERE tenant_id = $1 ORDER BY id DESC LIMIT 15', [tenantId]),
      pool.query('SELECT id, actor, role, action, entity_ref AS "entityRef", details, created_at AS "createdAt" FROM tg_audit_logs WHERE tenant_id = $1 ORDER BY id DESC LIMIT 40', [tenantId])
    ]);
    res.json({
      settings: settingsR.rows[0] || { district: 'hanamkonda', gradingSchema: 'TG_SSC_GPA' },
      hallTickets: htR.rows.map((r) => ({ ...r, id: r.id_code })),
      epassClaims: epR.rows,
      apaarRecords: apR.rows,
      visitingLogs: visR.rows,
      busSmsLogs: smsR.rows,
      auditLogs: audR.rows
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load Telangana operations', details: err.message });
  }
});

app.post('/telangana/settings', requireRole(['Principal', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const allowedDistricts = ['hanamkonda', 'hyderabad', 'karimnagar', 'khammam', 'nizamabad'];
    const district = allowedDistricts.includes(req.body?.district) ? req.body.district : 'hanamkonda';
    const gradingSchema = req.body?.gradingSchema === 'CBSE_PCT' ? 'CBSE_PCT' : 'TG_SSC_GPA';
    await pool.query(
      `INSERT INTO tg_settings (tenant_id, district, grading_schema, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (tenant_id) DO UPDATE
       SET district = EXCLUDED.district, grading_schema = EXCLUDED.grading_schema, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [tenantId, district, gradingSchema, req.user.username]
    );
    await logTgAudit(req.user.username, req.user.role, 'SETTINGS_UPDATED', district, `District set to ${district}; grading schema ${gradingSchema}`, tenantId);
    res.json({ ok: true, district, gradingSchema });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save Telangana settings', details: err.message });
  }
});

app.post('/telangana/hall-tickets/override', requireRole(['Principal']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const studentId = String(req.body?.studentId || '').trim();
    const override = Boolean(req.body?.override);
    const reason = String(req.body?.reason || '').trim();
    if (!studentId) return res.status(400).json({ error: 'studentId is required' });
    if (override && reason.length < 5) {
      return res.status(400).json({ error: 'Audit reason (min 5 chars) is mandatory for hall-ticket override' });
    }
    const up = await pool.query(
      `UPDATE tg_hall_tickets
       SET override_cleared = $1,
           override_reason = $2,
           override_by = $3,
           override_at = CASE WHEN $1 THEN NOW() ELSE NULL END
       WHERE student_id = $4 AND tenant_id = $5
       RETURNING student_id AS id, student_name AS name, override_cleared AS override, override_reason AS reason, override_by AS "overrideBy", override_at AS "overrideAt"`,
      [override, override ? reason : '', req.user.username, studentId, tenantId]
    );
    if (up.rows.length === 0) return res.status(404).json({ error: 'Student hall-ticket row not found' });
    await logTgAudit(
      req.user.username,
      req.user.role,
      override ? 'HALLTICKET_OVERRIDE_GRANTED' : 'HALLTICKET_OVERRIDE_REVOKED',
      studentId,
      override ? `Cleared ${up.rows[0].name}: ${reason}` : `Revoked override for ${up.rows[0].name}`,
      tenantId
    );
    res.json(up.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update hall-ticket override', details: err.message });
  }
});

app.post('/telangana/epass/advance', requireRole(['Principal', 'Accountant', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const refId = String(req.body?.refId || '').trim();
    const stages = ['Applied', 'Verified', 'Sanctioned', 'Disbursed'];
    const up = await pool.query(
      `UPDATE tg_epass_claims
       SET stage_idx = LEAST(3, stage_idx + 1), updated_at = NOW()
       WHERE ref_id = $1 AND tenant_id = $2
       RETURNING ref_id AS id, student_name AS student, stage_idx AS "stageIdx"`,
      [refId, tenantId]
    );
    if (up.rows.length === 0) return res.status(404).json({ error: 'ePass claim not found' });
    await logTgAudit(req.user.username, req.user.role, 'EPASS_ADVANCED', refId, `${up.rows[0].student} → ${stages[up.rows[0].stageIdx]}`, tenantId);
    res.json(up.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to advance ePass claim', details: err.message });
  }
});

app.post('/telangana/apaar', requireRole(['Principal', 'Teacher', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const studentId = String(req.body?.studentId || '').trim();
    const apaar = String(req.body?.apaar || '').trim();
    if (apaar && !/^\d{12}$/.test(apaar)) {
      return res.status(400).json({ error: 'APAAR ID must be exactly 12 digits' });
    }
    const verified = /^\d{12}$/.test(apaar);
    const up = await pool.query(
      `UPDATE tg_apaar_records
       SET apaar_id = $1, verified = $2, updated_at = NOW()
       WHERE student_id = $3 AND tenant_id = $4
       RETURNING student_id AS id, student_name AS name, apaar_id AS apaar, verified`,
      [apaar, verified, studentId, tenantId]
    );
    if (up.rows.length === 0) return res.status(404).json({ error: 'APAAR record not found' });
    await logTgAudit(req.user.username, req.user.role, 'APAAR_UPDATED', studentId, `APAAR ${apaar || '(cleared)'} · ${verified ? 'Format Verified' : 'Pending'}`, tenantId);
    res.json(up.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save APAAR ID', details: err.message });
  }
});

app.post('/telangana/visits', requireRole(['Principal', 'Staff', 'Teacher']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const studentLabel = String(req.body?.student || '').trim();
    const visitorName = String(req.body?.visitor || '').trim();
    const slotLabel = String(req.body?.slot || 'Sun Now').trim();
    if (!studentLabel || !visitorName) return res.status(400).json({ error: 'student and visitor are required' });
    const ins = await pool.query(
      `INSERT INTO tg_visiting_logs (student_label, visitor_name, slot_label, id_checked, logged_by, tenant_id)
       VALUES ($1, $2, $3, TRUE, $4, $5)
       RETURNING id, student_label AS student, visitor_name AS visitor, slot_label AS slot, id_checked AS "idChecked", logged_by AS "loggedBy", created_at AS "createdAt"`,
      [studentLabel, visitorName, slotLabel, req.user.username, tenantId]
    );
    await logTgAudit(req.user.username, req.user.role, 'GURUKUL_VISIT_LOGGED', studentLabel, `Visitor ${visitorName} verified at gate`, tenantId);
    res.status(201).json(ins.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to log visiting hours', details: err.message });
  }
});

app.post('/telangana/bus-sms', requireRole(['Principal', 'Staff', 'Teacher']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const routeLabel = String(req.body?.route || '').trim();
    const delayMins = Number(req.body?.delayMins || 15);
    const lang = ['te', 'en', 'ur'].includes(req.body?.lang) ? req.body.lang : 'te';
    const messageBody = String(req.body?.messageBody || '').trim();
    if (!routeLabel || !messageBody) return res.status(400).json({ error: 'route and messageBody are required' });
    const ins = await pool.query(
      `INSERT INTO tg_bus_sms_logs (route_label, delay_mins, lang, message_body, sent_by, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, route_label AS route, delay_mins AS "delayMins", lang, message_body AS body, sent_by AS "sentBy", created_at AS "createdAt"`,
      [routeLabel, delayMins, lang, messageBody, req.user.username, tenantId]
    );
    await logTgAudit(req.user.username, req.user.role, 'BUS_SMS_QUEUED', routeLabel, `Queued ${lang.toUpperCase()} SMS (+${delayMins}m delay)`, tenantId);
    res.status(201).json(ins.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to queue bus SMS', details: err.message });
  }
});

app.use((err, _req, res, _next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initDb()
  .then(async () => {
    await ensureTelanganaTables();
    await seedTelanganaTenant('TS-WARANGAL-01');
    app.listen(PORT, '0.0.0.0', () => console.log(`Hostel & Mess Service on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error('Failed to start hostel-mess-service:', err);
    process.exit(1);
  });

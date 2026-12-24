-- Telangana Operations Suite (persistent per-tenant tables + immutable audit log)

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

-- Seed starter rows for default Telangana tenant (idempotent)
INSERT INTO tg_settings (tenant_id, district, grading_schema, updated_by)
VALUES ('TS-WARANGAL-01', 'hanamkonda', 'TG_SSC_GPA', 'seed')
ON CONFLICT (tenant_id) DO NOTHING;

INSERT INTO tg_hall_tickets (student_id, student_name, class_grade, fee_due, attendance_pct, override_cleared, override_reason, override_by, override_at, tenant_id)
VALUES
  ('STU-901', 'Aarav Kumar', '10A', 0, 94, FALSE, '', '', NULL, 'TS-WARANGAL-01'),
  ('STU-902', 'Saanvi Nair', '10A', 4500, 91, FALSE, '', '', NULL, 'TS-WARANGAL-01'),
  ('STU-903', 'Vivaan Reddy', '10B', 0, 71, FALSE, '', '', NULL, 'TS-WARANGAL-01'),
  ('STU-904', 'Ananya Verma', '10A', 2500, 88, TRUE, 'Parent instalment promised 15 Jan', 'enterprise.principal', NOW(), 'TS-WARANGAL-01')
ON CONFLICT (student_id, tenant_id) DO NOTHING;

INSERT INTO tg_epass_claims (ref_id, student_name, category, amount, stage_idx, tenant_id)
VALUES
  ('EP-2041', 'Karthikeya Goud', 'BC-B', 18000, 2, 'TS-WARANGAL-01'),
  ('EP-2042', 'Sahasra Rao', 'SC', 24000, 1, 'TS-WARANGAL-01'),
  ('EP-2043', 'Mohammed Ayaan', 'Minority', 20000, 3, 'TS-WARANGAL-01'),
  ('EP-2044', 'Lakshmi Devi', 'ST', 24000, 0, 'TS-WARANGAL-01')
ON CONFLICT (ref_id, tenant_id) DO NOTHING;

INSERT INTO tg_apaar_records (student_id, student_name, apaar_id, verified, tenant_id)
VALUES
  ('STU-901', 'Aarav Kumar', '914283746510', TRUE, 'TS-WARANGAL-01'),
  ('STU-902', 'Saanvi Nair', '820144920118', TRUE, 'TS-WARANGAL-01'),
  ('STU-903', 'Vivaan Reddy', '', FALSE, 'TS-WARANGAL-01'),
  ('STU-904', 'Ananya Verma', '71928374', FALSE, 'TS-WARANGAL-01')
ON CONFLICT (student_id, tenant_id) DO NOTHING;

INSERT INTO tg_audit_logs (actor, role, action, entity_ref, details, tenant_id)
SELECT 'system', 'System', 'TG_OPS_INIT', 'TS-WARANGAL-01', 'Initialized persistent Telangana Operations Suite with immutable audit log.', 'TS-WARANGAL-01'
WHERE NOT EXISTS (SELECT 1 FROM tg_audit_logs WHERE tenant_id = 'TS-WARANGAL-01');

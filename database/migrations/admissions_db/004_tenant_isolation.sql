-- Phase 5: Tenant isolation across admissions tables
ALTER TABLE admission_enquiries ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
ALTER TABLE enrollment_sagas ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';

CREATE INDEX IF NOT EXISTS idx_admission_enquiries_tenant ON admission_enquiries(tenant_id);

-- Phase 5: Tenant isolation across HR & payroll tables
ALTER TABLE salary_structures ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
ALTER TABLE payroll_slips ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
ALTER TABLE school_expenses ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';

CREATE INDEX IF NOT EXISTS idx_payroll_slips_tenant ON payroll_slips(tenant_id);

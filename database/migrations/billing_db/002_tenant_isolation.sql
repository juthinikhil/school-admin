-- Phase 5: Tenant isolation across billing tables
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
ALTER TABLE fee_structures ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
ALTER TABLE credit_notes ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';

CREATE INDEX IF NOT EXISTS idx_invoices_tenant ON invoices(tenant_id);

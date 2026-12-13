-- Phase 5: Tenant isolation across notifications
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';

CREATE INDEX IF NOT EXISTS idx_notifications_tenant ON notifications(tenant_id);

-- Retry tracking for failed channel deliveries (email/whatsapp/sms outbox worker).
ALTER TABLE notification_deliveries ADD COLUMN IF NOT EXISTS attempts INT NOT NULL DEFAULT 1;
ALTER TABLE notification_deliveries ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_deliveries_retry ON notification_deliveries(status, next_retry_at)
  WHERE status = 'failed';
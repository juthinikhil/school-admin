-- Billing invoice IDs are TEXT receipts (e.g. RCPT-78704241), not integers.
ALTER TABLE enrollment_sagas ALTER COLUMN invoice_id TYPE TEXT USING invoice_id::TEXT;
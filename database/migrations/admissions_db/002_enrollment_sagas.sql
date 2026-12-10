-- Enrollment saga state: idempotency + compensation tracking for cross-service enrollment.
CREATE TABLE IF NOT EXISTS enrollment_sagas (
  id SERIAL PRIMARY KEY,
  enquiry_id INT NOT NULL UNIQUE REFERENCES admission_enquiries(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  username TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'auth_done', 'completed', 'failed', 'failed_manual')),
  auth_user_id INT,
  invoice_id INT,
  error_message TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sagas_status ON enrollment_sagas(status);
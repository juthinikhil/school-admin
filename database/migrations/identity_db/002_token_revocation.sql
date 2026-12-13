-- Phase 5: Persistent JWT revocation & per-user token invalidation timestamp
CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_tokens(expires_at);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS token_valid_after BIGINT NOT NULL DEFAULT 0;

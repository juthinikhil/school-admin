#!/usr/bin/env bash
set -euo pipefail

# Generates strong random secrets for production deployments of School OS Enterprise.
# Prints exportable .env overrides or writes to a specified file (never touches .env automatically unless requested).

gen_secret() {
  openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
}

PG_PASS=$(gen_secret)
JWT_SEC=$(gen_secret)
WEBHOOK_SEC=$(gen_secret)

cat <<EOF
# ============================================================
# School OS Enterprise — Production Environment Overrides
# Copy these into .env before deploying to production servers.
# ============================================================
ENABLE_DEMO_MODE=false
CORS_ORIGIN=https://your-school-domain.example.com
POSTGRES_PASSWORD=${PG_PASS}
JWT_SECRET=${JWT_SEC}
PAYMENT_WEBHOOK_SECRET=${WEBHOOK_SEC}
EOF

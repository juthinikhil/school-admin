#!/usr/bin/env bash
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$REPO_ROOT"

PASS=0
FAIL=0
WARN=0
ok()   { printf "  [OK]   %s\n" "$1"; PASS=$((PASS + 1)); }
bad()  { printf "  [FAIL] %s\n" "$1"; FAIL=$((FAIL + 1)); }
warn() { printf "  [WARN] %s\n" "$1"; WARN=$((WARN + 1)); }

env_val() {
  grep -E "^${1}=" .env 2>/dev/null | tail -n1 | cut -d'=' -f2- | sed 's/^["'\'']//; s/["'\'']$//' | tr -d '\r'
}

echo "=== Jananvarta Google Cloud Preflight Check ==="

if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  ok "Docker daemon reachable"
else
  bad "Docker CLI or daemon not reachable"
fi

if docker compose version >/dev/null 2>&1; then
  ok "Docker Compose v2 available ($(docker compose version --short))"
else
  bad "Docker Compose v2 required (for !override)"
fi

if [[ -f .env ]]; then
  ok ".env file exists"
  if grep -qiE "change-me|replace-with|example\.edu" .env; then
    bad ".env still contains placeholder values (change-me / replace-with / example.edu)"
  else
    ok ".env has no obvious placeholders"
  fi
  DOMAIN="$(env_val DOMAIN)"
  ACME_EMAIL="$(env_val ACME_EMAIL)"
  JWT_SECRET="$(env_val JWT_SECRET)"
  PG_PASS="$(env_val POSTGRES_PASSWORD)"
  DEMO_MODE="$(env_val ENABLE_DEMO_MODE)"
  [[ -n "$DOMAIN" && "$DOMAIN" != *"/"* ]] && ok "DOMAIN set ($DOMAIN)" || bad "DOMAIN must be a bare hostname (no https:// or /)"
  [[ "$ACME_EMAIL" == *"@"* ]] && ok "ACME_EMAIL set ($ACME_EMAIL)" || bad "ACME_EMAIL must be a valid email"
  [[ ${#JWT_SECRET} -ge 32 ]] && ok "JWT_SECRET length >= 32 (${#JWT_SECRET})" || bad "JWT_SECRET must be >= 32 characters"
  [[ ${#PG_PASS} -ge 16 ]] && ok "POSTGRES_PASSWORD length >= 16" || bad "POSTGRES_PASSWORD must be >= 16 characters"
  if [[ "$PG_PASS" =~ [/@:?#\&=+%] ]]; then
    bad "POSTGRES_PASSWORD contains URL-breaking characters (/ @ : ? # & = + %) — use: openssl rand -hex 24"
  else
    ok "POSTGRES_PASSWORD is URL-safe for DATABASE_URL"
  fi
  [[ "${DEMO_MODE,,}" == "false" ]] && ok "ENABLE_DEMO_MODE=false" || warn "ENABLE_DEMO_MODE is '${DEMO_MODE:-unset}' (recommended: false in production)"
  [[ -n "$(env_val PAYMENT_WEBHOOK_SECRET)" ]] && ok "PAYMENT_WEBHOOK_SECRET configured" || warn "PAYMENT_WEBHOOK_SECRET is empty (set it before enabling live Razorpay/PhonePe webhooks)"
else
  bad ".env missing — copy deploy/gcp/.env.gcp.example to .env first"
fi

for port in 80 443; do
  if command -v ss >/dev/null 2>&1; then
    if ss -ltnH "sport = :${port}" 2>/dev/null | grep -q .; then
      warn "Port ${port} is already bound (ensure it belongs to Caddy or stop conflicting server)"
    else
      ok "Port ${port} is free"
    fi
  fi
done

AVAIL_GB=$(df -BG "$REPO_ROOT" | awk 'NR==2{gsub("G","",$4); print $4}')
if [[ "${AVAIL_GB:-0}" -ge 15 ]]; then
  ok "Disk free: ${AVAIL_GB} GB"
elif [[ "${AVAIL_GB:-0}" -ge 8 ]]; then
  warn "Disk free: ${AVAIL_GB} GB (15+ GB recommended for image builds & backups)"
else
  bad "Disk free: ${AVAIL_GB:-0} GB (minimum 8 GB required)"
fi

MEM_MB=$(free -m 2>/dev/null | awk '/Mem:/{print $2}' || echo 0)
if [[ "${MEM_MB:-0}" -ge 3800 ]]; then
  ok "RAM: ${MEM_MB} MB"
else
  warn "RAM: ${MEM_MB} MB (e2-standard-2 / 8 GB recommended; add swap if < 4 GB)"
fi

if [[ -f .env ]] && docker compose -f docker-compose.yml -f deploy/gcp/docker-compose.gcp.yml config --quiet >/dev/null 2>&1; then
  ok "Merged Compose configuration valid"
else
  bad "Merged Compose config failed — run: docker compose -f docker-compose.yml -f deploy/gcp/docker-compose.gcp.yml config"
fi

echo "--- Summary: PASS=$PASS WARN=$WARN FAIL=$FAIL ---"
[[ "$FAIL" -eq 0 ]]

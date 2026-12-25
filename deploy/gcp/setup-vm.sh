#!/usr/bin/env bash
set -euo pipefail

# One-shot bootstrap script for Google Compute Engine (Ubuntu 24.04 LTS).
# Usage:
#   ./deploy/gcp/setup-vm.sh --email you@gmail.com
#   ./deploy/gcp/setup-vm.sh --domain school.yourdomain.in --email you@gmail.com
#   ./deploy/gcp/setup-vm.sh --update-domain school.yourdomain.in --email you@gmail.com

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$REPO_ROOT"

DOMAIN=""
ACME_EMAIL=""
UPDATE_DOMAIN=false
SKIP_BUILD=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain)
      DOMAIN="${2:-}"
      shift 2
      ;;
    --email)
      ACME_EMAIL="${2:-}"
      shift 2
      ;;
    --update-domain)
      DOMAIN="${2:-}"
      UPDATE_DOMAIN=true
      shift 2
      ;;
    --skip-build)
      SKIP_BUILD=true
      shift
      ;;
    -h|--help)
      sed -n '3,9p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

detect_public_ip() {
  local ip=""
  # Prefer Google Cloud metadata server when running on a GCE VM
  if command -v curl >/dev/null 2>&1; then
    ip="$(curl -fsS --max-time 2 -H 'Metadata-Flavor: Google' \
      'http://169.254.169.254/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip' 2>/dev/null || true)"
    if [[ -z "$ip" ]]; then
      ip="$(curl -fsS --max-time 3 'https://api.ipify.org' 2>/dev/null || true)"
    fi
  fi
  printf '%s' "$ip"
}

set_env_var() {
  local key="$1"
  local val="$2"
  local tmp
  tmp="$(mktemp)"
  awk -v k="$key" -v v="$val" '
    BEGIN { found = 0 }
    index($0, k "=") == 1 { print k "=" v; found = 1; next }
    { print }
    END { if (!found) print k "=" v }
  ' .env > "$tmp"
  mv "$tmp" .env
  chmod 600 .env
}

strip_scheme() {
  local raw="$1"
  raw="${raw#https://}"
  raw="${raw#http://}"
  raw="${raw%%/*}"
  printf '%s' "$raw"
}

echo "=== Jananvarta School OS — Google Cloud VM Bootstrap ==="

# 1. Install Docker Engine + Compose v2 if missing
if ! command -v docker >/dev/null 2>&1; then
  echo "[1/5] Installing Docker Engine & Compose v2..."
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER" || true
else
  echo "[1/5] Docker already installed ($(docker --version))"
fi

DOCKER_CMD=(docker)
if ! docker info >/dev/null 2>&1; then
  if sudo docker info >/dev/null 2>&1; then
    DOCKER_CMD=(sudo docker)
  else
    echo "ERROR: Docker daemon is not running or reachable." >&2
    exit 1
  fi
fi

# 2. Add 2 GB swap on smaller VMs (e.g. e2-medium) so builds never OOM
MEM_MB="$(free -m 2>/dev/null | awk '/Mem:/{print $2}' || echo 0)"
SWAP_MB="$(free -m 2>/dev/null | awk '/Swap:/{print $2}' || echo 0)"
if [[ "${MEM_MB:-0}" -lt 6000 && "${SWAP_MB:-0}" -lt 1024 && ! -f /swapfile ]]; then
  echo "[2/5] RAM is ${MEM_MB} MB — creating 2 GB swapfile for safe Docker builds..."
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  sudo swapon /swapfile
  if ! grep -q '^/swapfile ' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  fi
else
  echo "[2/5] Memory/swap OK (${MEM_MB} MB RAM, ${SWAP_MB} MB swap)"
fi

# 3. Resolve domain (custom or free instant <EXTERNAL_IP>.nip.io HTTPS hostname)
if [[ -n "$DOMAIN" ]]; then
  DOMAIN="$(strip_scheme "$DOMAIN")"
elif [[ ! -f .env || "$UPDATE_DOMAIN" == true ]]; then
  PUB_IP="$(detect_public_ip)"
  if [[ -n "$PUB_IP" ]]; then
    DOMAIN="${PUB_IP}.nip.io"
    echo "[3/5] No custom domain supplied — using free HTTPS hostname: ${DOMAIN}"
  else
    echo "ERROR: Could not detect public IPv4. Re-run with --domain <your-domain-or-IP.nip.io>." >&2
    exit 1
  fi
fi

# 4. Generate or update .env safely (never overwrites existing secrets)
if [[ ! -f .env ]]; then
  if [[ -z "$ACME_EMAIL" ]]; then
    echo "ERROR: --email <your-email> is required on first run (used by Let's Encrypt for HTTPS certs)." >&2
    exit 1
  fi
  echo "[4/5] Generating .env with URL-safe cryptographic secrets..."
  cp deploy/gcp/.env.gcp.example .env
  chmod 600 .env
  set_env_var "DOMAIN" "$DOMAIN"
  set_env_var "ACME_EMAIL" "$ACME_EMAIL"
  set_env_var "CORS_ORIGIN" "https://${DOMAIN}"
  set_env_var "SMTP_FROM" "\"Jananvarta School OS <noreply@${DOMAIN}>\""
  set_env_var "ENABLE_DEMO_MODE" "false"
  set_env_var "POSTGRES_PASSWORD" "$(openssl rand -hex 24)"
  set_env_var "JWT_SECRET" "$(openssl rand -hex 32)"
  set_env_var "PAYMENT_WEBHOOK_SECRET" "$(openssl rand -hex 24)"
  echo "      Created .env (mode 0600) with DOMAIN=${DOMAIN}"
elif [[ "$UPDATE_DOMAIN" == true ]]; then
  echo "[4/5] Updating DOMAIN in existing .env -> ${DOMAIN}"
  set_env_var "DOMAIN" "$DOMAIN"
  set_env_var "CORS_ORIGIN" "https://${DOMAIN}"
  if [[ -n "$ACME_EMAIL" ]]; then
    set_env_var "ACME_EMAIL" "$ACME_EMAIL"
  fi
else
  echo "[4/5] Existing .env found — keeping existing secrets intact."
  DOMAIN="$(grep -E '^DOMAIN=' .env | tail -n1 | cut -d'=' -f2- | tr -d '\r')"
fi

# 5. Preflight & launch
chmod +x deploy/gcp/preflight.sh
if [[ "${DOCKER_CMD[0]}" == "sudo" ]]; then
  sudo ./deploy/gcp/preflight.sh
else
  ./deploy/gcp/preflight.sh
fi

if [[ "$SKIP_BUILD" == true ]]; then
  echo "[5/5] --skip-build specified; skipping docker compose up."
  exit 0
fi

echo "[5/5] Building and starting Jananvarta School OS with automatic HTTPS..."
"${DOCKER_CMD[@]}" compose -f docker-compose.yml -f deploy/gcp/docker-compose.gcp.yml up -d --build

echo ""
echo "=== Deployment Started ==="
echo "URL:           https://${DOMAIN}/"
echo "Health check:  curl -sf https://${DOMAIN}/api/auth/health"
echo "Admin setup:   Sign in -> change default password in /settings"
echo "               Then configure /admin?tab=access, /admin?tab=enquiry, /finance?tab=payments"
echo "Custom domain: Once your DNS A record points to this VM's static IP, run:"
echo "               ./deploy/gcp/setup-vm.sh --update-domain school.yourdomain.in"

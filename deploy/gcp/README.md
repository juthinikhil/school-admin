# Google Cloud (GCE) Production Deployment Guide

Deploy **Jananvarta School OS** securely on Google Compute Engine with automatic HTTPS (Caddy + Let's Encrypt), zero exposed internal database/service ports, and live WhatsApp & Payment Gateway consoles.

## 1. Recommended VM & Firewall
- **Machine**: `e2-standard-2` (2 vCPU, 8 GB RAM) in `asia-south1` (Mumbai) or `asia-south2` (Delhi), Ubuntu 24.04 LTS, **50 GB SSD**.
- **Static IP**: Reserve an external static IPv4 address and point your domain's DNS `A` record (`school.yourdomain.com`) to it.
- **Firewall rules**: Allow inbound **TCP `80`**, **TCP/UDP `443`**, and restricted **TCP `22`** (SSH/IAP). Do **not** open `3300`, `4100-4108`, `5432`, or `8088`.

```bash
gcloud compute addresses create jananvarta-ip --region=asia-south1
gcloud compute instances create jananvarta-prod \
  --zone=asia-south1-a \
  --machine-type=e2-standard-2 \
  --image-family=ubuntu-2404-lts-amd64 \
  --image-project=ubuntu-os-cloud \
  --boot-disk-size=50GB \
  --boot-disk-type=pd-balanced \
  --address=jananvarta-ip \
  --tags=http-server,https-server
```

## 2. Install Docker & Deploy
SSH into the VM, install Docker Engine + Compose v2 plugin, clone this repo, and prepare `.env`:

```bash
cp deploy/gcp/.env.gcp.example .env
# Generate strong secrets:
openssl rand -hex 32        # -> JWT_SECRET
openssl rand -base64 24     # -> POSTGRES_PASSWORD
# Set DOMAIN, ACME_EMAIL, and ENABLE_DEMO_MODE=false in .env
chmod 600 .env
chmod +x deploy/gcp/preflight.sh
./deploy/gcp/preflight.sh
```

Start the production stack:

```bash
docker compose -f docker-compose.yml -f deploy/gcp/docker-compose.gcp.yml up -d --build
```

## 3. Post-Deploy Verification & Admin Setup
1. Verify HTTPS: `curl -I https://$DOMAIN/` and `curl -sf https://$DOMAIN/api/auth/health`.
2. Sign in as the **Admin** account and configure:
   - **`/admin?tab=access`**: Role Access Control matrix (confirm each role sees only its intended menus).
   - **`/admin?tab=enquiry`**: WhatsApp Business Cloud API (or `wa.me` direct link) + phone/email/hours for homepage enquiries.
   - **`/finance?tab=payments`**: Payment Gateway (Razorpay/PhonePe/UPI ID, live keys, webhook secret pointing to `https://$DOMAIN/api/billing/webhooks/payment`).
3. Verify `ENABLE_DEMO_MODE=false` hides demo login shortcuts.

## 4. Nightly PostgreSQL Backups (Cron)
```bash
docker compose -f docker-compose.yml -f deploy/gcp/docker-compose.gcp.yml \
  exec -T postgres-database pg_dumpall -U "$POSTGRES_USER" | gzip > /var/backups/jananvarta-$(date +%F).sql.gz
```
Sync `/var/backups/` to a private Google Cloud Storage bucket (`gsutil cp` / `gcloud storage cp`).

## 5. Safe Updates & Rollback
```bash
git pull --ff-only
docker compose -f docker-compose.yml -f deploy/gcp/docker-compose.gcp.yml up -d --build
```
Keep the previous commit SHA handy to roll back if needed (`git checkout <prev-sha> && docker compose ... up -d --build`).

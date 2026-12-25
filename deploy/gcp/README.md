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

## 2. Choose Your Domain (Instant Free HTTPS or Custom Domain)
- **Fastest (zero purchase, real HTTPS):** Leave `--domain` off when running `setup-vm.sh` — it detects the VM's static IP and uses `<STATIC_IP>.nip.io` (e.g. `34.93.12.34.nip.io`) so Caddy issues a real Let's Encrypt certificate immediately.
- **Custom domain (`.in` / `.com`):** Buy a domain at Cloudflare Registrar, Porkbun, Namecheap, or GoDaddy, then add a DNS **`A` record** pointing `school.yourdomain.in` (or `@`) to your reserved static IP from step 1.
- **Free subdomain alternative:** Use DuckDNS (`<name>.duckdns.org`) pointed at your static IP.

## 3. Install Docker & Deploy (One-Shot Script)
SSH into the VM (`gcloud compute ssh jananvarta-prod --zone=asia-south1-a`), clone your branch, and run [setup-vm.sh](setup-vm.sh):

```bash
git clone -b fresh-ui https://github.com/juthinikhil/school-admin.git
cd school-admin
chmod +x deploy/gcp/setup-vm.sh deploy/gcp/preflight.sh

# Option A: instant free HTTPS via <STATIC_IP>.nip.io
./deploy/gcp/setup-vm.sh --email you@gmail.com

# Option B: custom domain (after DNS A record points to your static IP)
./deploy/gcp/setup-vm.sh --domain school.yourdomain.in --email you@gmail.com
```

To switch from `nip.io` to a custom domain later without touching your database or secrets:
```bash
./deploy/gcp/setup-vm.sh --update-domain school.yourdomain.in
```

Manual `.env` alternative (use **`openssl rand -hex 24`**, not `base64`, so `POSTGRES_PASSWORD` is safe inside `DATABASE_URL`):
```bash
cp deploy/gcp/.env.gcp.example .env
openssl rand -hex 32        # -> JWT_SECRET
openssl rand -hex 24        # -> POSTGRES_PASSWORD
openssl rand -hex 24        # -> PAYMENT_WEBHOOK_SECRET
# Set DOMAIN, ACME_EMAIL, and ENABLE_DEMO_MODE=false in .env
chmod 600 .env
./deploy/gcp/preflight.sh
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

# Jananvarta School OS Enterprise (`v4.3.0`)

> **Interactive Browser Demo (GitHub Pages):** **[https://juthinikhil.github.io/school-admin/](https://juthinikhil.github.io/school-admin/)** *(Seeded demo accounts use `password123`)*  
> **Release Notes:** **[CHANGELOG.md](CHANGELOG.md)** · **Architecture:** **[ARCHITECTURE.md](ARCHITECTURE.md)** · **GCP Deploy Kit:** **[deploy/gcp/README.md](deploy/gcp/README.md)**

A complete, Dockerized **17-container enterprise school operating system** for **Class 1–10 day-scholar & residential schools (India, INR `₹`, EN / తెలుగు)** — featuring a tactile **Mist / Dusk neumorphic & skeuomorphic UI**, **SvelteKit 3 + Svelte 5 + Tailwind CSS v4 + TypeScript 6** web/mobile PWA portal (`27` routes), **Nginx Edge Gateway** (`:8088`), **11 Node.js 22 + Express 5 microservices** (including Baileys **WhatsApp QR Bridge** & opt-in command bot), **PostgreSQL 16 (10 isolated logical databases)**, **Redis 8 caching & Pub/Sub SSE**, **Multi-School Slug Homepages & Live CMS**, **Payment Gateway Portal**, **WhatsApp & Enquiry Console**, **Admin Cloud & Infrastructure Dashboard**, **Role Access Control Matrix**, and a **fast deterministic EN/తె School Assistant** (with optional local LLM drafting).

![Jananvarta School OS Flagship Homepage](docs/images/home-hero.png)

---

## Screenshots

### Admin Cloud & Infrastructure Console (Light Mist & Dark Dusk)
| Light Mist (`/admin?tab=system`) | Dark Dusk (`/admin?tab=system`) |
| :---: | :---: |
| ![Admin Cloud Console Light](docs/images/admin-cloud-light.png) | ![Admin Cloud Console Dark](docs/images/admin-cloud-dark.png) |

### Role Overview, Access Matrix & Live Integrations
| Admin Overview (`/overview`) | Role Access Matrix (`/admin?tab=access`) |
| :---: | :---: |
| ![Admin Overview](docs/images/admin-overview.png) | ![Role Access Control Matrix](docs/images/admin-access.png) |

| WhatsApp & Enquiry Console (`/admin?tab=enquiry`) | Payment Gateway Portal (`/finance?tab=payments`) |
| :---: | :---: |
| ![WhatsApp & Enquiry Console](docs/images/admin-whatsapp.png) | ![Payment Gateway Portal](docs/images/finance-payments.png) |

### Homepage Enquiry, Clean Login, Student View & Mobile (`390×844`)
| Homepage Enquiry (`/#enquiry`) | Split-Panel Login (`/login`) |
| :---: | :---: |
| ![Homepage Enquiry](docs/images/home-enquiry.png) | ![Login Portal](docs/images/login.png) |

| Student Today (`/overview`) | Mobile Login (`390×844`) | Mobile WhatsApp Console (`390×844`) |
| :---: | :---: | :---: |
| ![Student Today](docs/images/student-overview.png) | ![Mobile Login](docs/images/mobile-login.png) | ![Mobile Admin WhatsApp](docs/images/mobile-admin-whatsapp.png) |

---

## Stakeholder Roles & Dynamic RBAC (7 Roles)

Each role gets a focused top navigation bar, mobile dock, and home dashboard — and **Admin** can customize page access per role live via **`/admin?tab=access`** (`Role Access Control Matrix`, persisted in `siteSettings.roleAccess` and enforced in navigation and direct URLs).

| Role | Seeded Username | Primary Navigation | Key Capabilities |
| :--- | :--- | :--- | :--- |
| **Admin** | `enterprise.admin` | `Today · Admin Console · Admissions · Finance · Settings` | Super-owner across all branches and workspaces: live **Cloud & Server Health** (`/admin?tab=system`), **19×6 Role Access Matrix**, **WhatsApp & Enquiry Console**, branch provisioning, CSV bulk user import, audit log, passwords/logins shortcut, and Payment Gateway setup. |
| **Principal** | `enterprise.principal` | `Today · Principal Desk · Students · Finance · Messages` | Registry compliance, Uninformed Absences, Homework SLA, Substitutes, Lock Report Cards, Logins & Accounts (`/logins`), Admissions, Payroll/Expense approvals, Parent escalations. |
| **Teacher** | `ramesh.sharma` | `Today · Attendance · Academics · Class Desk · Messages` | 1-click Class Roll-Call, Bulk Marks Entry (`FA-1`/`SA-1`/`SA-2`/`Pre-Board`), Subjects, Homework, Quizzes, Daily Classroom Recaps, Syllabus Tracker, Personal Payslips (`/payroll`). |
| **Accountant** | `meena.accounts` | `Today · Finance · Payroll · Reports · Messages` | INR (`₹`) Fee Ledger, Bulk Fee Generator, **Payment Gateway Portal** (Direct UPI QR / Razorpay / PhonePe / Cashfree / Stripe + HMAC webhooks), Fee Bands, Credit Notes, Staff Payroll, School Expenses, Tally CSV. |
| **Staff** | `suresh.clerk` | `Today · Admissions · Students · Campus Services · Hostel & Mess` | Admissions CRM & 1-click Enrollment, Student directory, Library, Certificates (`Bonafide` / `TC`), Holidays & Bus Routes, Hostel Rooms/Beds/Outpasses/Mess Menu/Canteen, Personal Payslips. |
| **Parent** | `rajesh.kumar` | `Today · My Child · Class Desk · Fees · Messages` | Multi-child attendance & timetable, Daily Recaps, Student 360° Report Card + Weighted CBSE Transcript + ID Card + Hall Ticket, PTM Booking, Bus & Holidays, Online Fee Checkout, Principal tickets. |
| **Student** | `aarav.kumar` | `Today · My Profile · Academics · Timetable · AI Desk` | Homework checklist, Marks & Transcript, Digital QR ID Card, Timetable & Exams, Leave requests, Practice Quizzes, Canteen Wallet, Zero-PII Study AI. |

*(Password for seeded dev/demo accounts: `password123` — always set `ENABLE_DEMO_MODE=false` and rotate default passwords in production.)*

---

## Core Workspaces (`26` SvelteKit 3 Routes)

- **Public Flagship Homepage (`/`) & Live Sandbox (`/demo`)**: Bilingual EN/తె landing page with live campus snapshot, 14-module shelf, feature scope cards, announcement ribbon, and live **`#enquiry`** callback form connected directly to `admissions-crm-service` and WhatsApp.
- **Clean Auth Portal (`/login`)**: OTP / Password / Register segmented card with tactile checkbox, password visibility toggle, language switcher, and Light Mist / Dark Dusk toggle.
- **Role-Tailored Overview (`/overview`)**: Dedicated daily homes for all 7 roles, including the compact **Server & Service Health** dashboard for `Admin`.
- **Admin Console (`/admin`)**: Tabs for **Branches**, **System & Server** (live CPU/RAM/disk/DB latency + all 10 microservices + auto-refresh `30s`), **Role Access** (19×6 matrix), **Enquiries & WhatsApp** (`wa_link` / Meta Cloud API / custom webhook + live inbox), **Setup Progress**, **People & Roles** (with shortcut to `/logins`), and **Audit**.
- **Finance & Payment Portal (`/finance`)**: Fee Ledger, **Payment Portal** (checkout order creation, UPI QR standee, verification, server-side secret masking, webhook endpoint `/api/billing/webhooks/payment`), Fee Bands, and Credit Notes.
- **Hostel, Mess & Canteen (`/hostel`)**: Roll-Call, Telangana Weekly Mess Menu (editable), OTP Outing/Home-Pass, Canteen Menu CRUD & Wallet (`₹`), Rooms & Bed Allocations/Vacate.
- **Campus Services (`/schoolinfo`)**: Holidays, Bus Routes CRUD & Delay SMS, Library, Bonafide/TC Certificates, Document Vault, and Service Status.
- **Academics & Assessment (`/academics`, `/timetable`, `/student-profile`, `/students`, `/parents`, `/teachers`)**: Subjects, Homework, Daily Recaps, Submissions, Marks, Quizzes, Syllabus, Co-Scholastic, CBSE Transcript, SA-1 Admit Card, Printable QR ID Card.
- **Operations & Comms (`/attendance`, `/attendance-class`, `/admissions`, `/payroll`, `/principal-ops`, `/parent-portal`, `/telangana`, `/communication`, `/reports`, `/ai`, `/logins`, `/settings`)**: Complete end-to-end school operations with browser history `?tab=` sync across all 15 tabbed routes.

---

## Quick Start (Docker Compose)

### Prerequisites
- Docker Engine & Docker Compose v2
- Optional: Host **Ollama** on `:11434` (or `llama-server`) for local private AI responses

### 1. Configure Environment & Launch
```bash
cp .env.example .env
# Set strong URL-safe secrets (use hex for POSTGRES_PASSWORD):
#   JWT_SECRET=$(openssl rand -hex 32)
#   POSTGRES_PASSWORD=$(openssl rand -hex 24)
docker compose up -d --build
```

### 2. Seed Enterprise Dataset & Backups
```bash
./database/reseed-enterprise.sh   # Loads seed.sql + seed-bulk.sql across all 10 DBs & flushes Redis
./database/backup-postgres.sh     # Saves gzipped pg_dumpall snapshot to database/backups/
./database/restore-postgres.sh    # Restores snapshot & flushes Redis
```

### 3. Deployment Options
- **Self-Hosted (Zero Cloud Cost)**: Run this stack on any Linux PC/server with **Tailscale Funnel** (`tailscale funnel 8088`) or **Cloudflare Tunnel (`cloudflared`)** + nightly `pg_dumpall` cron + **Uptime Kuma** health check.
- **Google Cloud (GCE) Production Kit**: See **[deploy/gcp/README.md](deploy/gcp/README.md)** for the one-shot [deploy/gcp/setup-vm.sh](deploy/gcp/setup-vm.sh) script, Caddy 2 auto-HTTPS (`<STATIC_IP>.nip.io` or custom domain), sealed internal ports, and URL-safe secret preflight checks.

---

## Complete Port & Service Map (17 Running Containers)

| Port (Host → Container) | Compose Service | Purpose & Database |
| :--- | :--- | :--- |
| **`3300` → `3000`** | `enterprise-web-portal` (**SvelteKit 3 + Svelte 5 + Vite 8**) | 26-Route Web & Mobile PWA Portal (Mist/Dusk Neumorphism) + `/api/*` Proxy |
| **`8088` → `80`** | `edge-gateway` (`nginx:alpine`) | Rate-limited public reverse proxy (`/api/*`, `/docs/`, `/studio/`, SSE streams) |
| **`8282` → `80`** | `workflow-orchestration-studio` | Interactive workflow designer, service topology & live JSON runner |
| **`8181` → `8080`** | `api-docs-gateway` (`swagger-ui`) | Interactive OpenAPI 3.0 documentation (`/docs/swagger.json`) |
| *`127.0.0.1:4100` → `4000`* | `identity-access-service` | Auth, 7-role RBAC, multi-tenant branches, audit & `/system-metrics` (`identity_db`) |
| *`127.0.0.1:4101` → `4001`* | `academics-curriculum-service` | Subjects, Homework, Quizzes, Marks, Transcript, Syllabus (`academic_db`) |
| *`127.0.0.1:4102` → `4002`* | `attendance-campus-service` | Roll-Call, QR Check-in, PTM, Holidays, Bus CRUD (`attendance_db`) |
| *`127.0.0.1:4103` → `4003`* | `finance-billing-service` | INR Fee Ledger, Bulk Gen, **Payment Gateway Portal & Webhooks** (`billing_db`) |
| *`127.0.0.1:4104` → `4004`* | `communications-portal-service` | Notices, Messages, Escalations, Library, Certificates, Vault (`comms_db`) |
| *`127.0.0.1:4105` → `4005`* | `hr-payroll-service` | Pay Bands CRUD, Monthly Payroll (`₹`), School Expenses (`hr_db`) |
| *`127.0.0.1:4106` → `4006`* | `admissions-crm-service` | Enquiries, **Homepage `#enquiry` & WhatsApp Console**, Assessments, Saga (`admissions_db`) |
| *`127.0.0.1:4107` → `4007`* | `alerts-notification-service` | Redis Pub/Sub + Live SSE Alert Stream + Email/WhatsApp/SMS (`notify_db`) |
| *`127.0.0.1:4108` → `4008`* | `hostel-mess-service` | Rooms/Beds CRUD, Roll-Call, OTP Outpass, Mess Menu, Canteen Wallet (`hostel_db`) |
| *`127.0.0.1:4109` → `4009`* | `whatsapp-bridge-service` | Baileys WhatsApp QR bridge, themed PNG dashboard cards & opt-in `#` command bot (`ENABLE_WHATSAPP_COMMANDS=false`) |
| *`127.0.0.1:5102` → `5002`* | `ai-copilot-gateway` | Deterministic EN/తె School Assistant & template router (`ai_db`; optional local LLM via `ENABLE_LLM_ASSISTANT=true`) |
| *Internal `5432`* | `postgres-database` (`postgres:16-alpine`) | Shared PostgreSQL 16 instance hosting all 10 logical databases |
| *Internal `6379`* | `redis-event-cache` (`redis:alpine`) | Redis tenant-scoped attendance cache & Pub/Sub SSE event bus |
| *Profile `named-tunnel`* | `cloudflare-edge-tunnel` | Optional persistent Cloudflare Tunnel connector |

---

## Automated Verification Suite

```bash
./verify-enterprise-stack.sh
```

---

## Enquiries & Contact

- **Phone / Call:** `+91 70368 88559`
- **WhatsApp:** `https://wa.me/917036888559`
- **Email:** `juthi.rao.97@gmail.com`
- **Hours:** Mon–Sat · 9:00 AM – 7:00 PM IST

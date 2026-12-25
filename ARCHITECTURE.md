# System Architecture & Technical Design — Jananvarta School OS Enterprise (`v4.0.0`)

This document explains **what technologies are used**, **how all 16 containers & 10 microservices fit together**, and **why each architectural decision was made**.

![Admin Cloud & Infrastructure Console](docs/images/admin-cloud-light.png)

---

## 1. High-Level Topology

```text
                    +-------------------------------------------------------------+
                    |      Browser / Mobile PWA / Public Flagship Homepage        |
                    |  SvelteKit 3 + Svelte 5 + Mist/Dusk Tactile Neumorphism     |
                    +------------------------------+------------------------------+
                                                   | HTTP & SSE (:3300 / :8088)
                                                   v
                    +-------------------------------------------------------------+
                    |   enterprise-web-portal (SvelteKit Node :3300 -> :3000)     |
                    |  26 Routes · Role Access Matrix · hooks.server /api Proxy   |
                    +--+---+---+---+---+---+---+---+---+---+---+------------------+
                       |   |   |   |   |   |   |   |   |   |
        +--------------+   |   |   |   |   |   |   |   |   +---------------------+
        v                  v   v   v   v   v   v   v   v                         v
  identity-access     acad  att bill comms hr  adm notify hostel            ai-copilot
  (:4100)            (:4101)(4102)(4103)(4104)(4105)(4106)(4107)(4108)       (:5102)
     |                 |     |    |    |    |   |    |      |                    |
 [identity_db]      [acad] [att][bill][comms][hr][adm][notify][hostel_db]    [ai_db]
                             |                        |                          |
                          [redis-event-cache (Cache + Pub/Sub)] <--- [Host Ollama / llama-server]
```

Supporting gateways & deployment layers:
- **Edge Gateway** (`edge-gateway`, `nginx:alpine`) on host port **`8088`** — rate limiting, security headers, SSE proxying, `/docs/`, and `/studio/`.
- **Workflow Orchestration Studio** (`workflow-orchestration-studio`) on host port **`8282`** — interactive flow designer, health map, and live JSON inspector.
- **API Docs Gateway** (`api-docs-gateway`, `swagger-ui`) on host port **`8181`** serving `/docs/swagger.json`.
- **Production Reverse Proxy (`deploy/gcp/`)** — Caddy 2 (`caddy:2-alpine`) terminates TLS (`80`/`443`), flushes SSE immediately (`flush_interval -1`), seals internal ports (`!override []`), and sets `ENABLE_DEMO_MODE=false`.
- **Self-Hosted Public HTTPS** — works natively behind **Tailscale Funnel** (`https://juthi.tailf4e26d.ts.net/`) or **Cloudflare Tunnel (`cloudflared`)** with zero open router ports.

---

## 2. Technology Choices & Why Each Is Used

| Layer | Technology Used | Why It Was Chosen |
| :--- | :--- | :--- |
| **Web Portal & Proxy** | **SvelteKit 3 (`@sveltejs/adapter-node`)** | Serves all 26 routes (`3300:3000`), proxies `/api/{auth,academic,attendance,billing,comms,hr,admissions,notify,hostel,ai}/*` in `hooks.server.ts` (including SSE streams), enforces `Content-Type: application/json` for CSRF-safe `DELETE` calls, and runs as non-root `node`. |
| **UI System & Tabs** | **Svelte 5 Runes + Tailwind v4 + TypeScript 6 + Vite 8** | Zero-runtime compilation, Mist/Dusk tactile neumorphism with specular bevels, metallic-knob `.list-item` / `.switch` rocker toggles, rounded-square tactile checkboxes, and **`src/lib/tabs.svelte.ts`** (`page.shallow?.url ?? page.url`) fixing SvelteKit 3 shallow tab navigation & browser Back/Forward across all 15 tabbed routes. |
| **Backend Microservices** | **Node.js 22 (`node:22-alpine`) + Express 5** | Uniform JSON API across 10 bounded domains (`identity-access`, `academics-curriculum`, `attendance-campus`, `finance-billing`, `communications-portal`, `hr-payroll`, `admissions-crm`, `alerts-notification`, `hostel-mess`, `ai-copilot-gateway`), bound to `127.0.0.1`. |
| **Primary Persistence** | **PostgreSQL 16 + `pg`** | ACID integrity for INR `NUMERIC(10,2)` ledgers, parameterized SQL, role `CHECK` constraints across **10 logical databases** on `postgres-database` (`postgres_data` volume). |
| **Caching & Event Bus** | **Redis 8 + `redis` client** | Tenant-scoped `cache-aside` attendance cache (`60s` TTL) + Pub/Sub `school_events` bus driving live SSE alerts. |
| **Auth, RBAC & Metrics** | **JWT (`jsonwebtoken`) + `bcryptjs` + `os` / `fs.statfsSync`** | Stateless Bearer JWT (`8h` expiry) with `jti` revocation and **7 roles** (`Admin` global bypass + `Principal`, `Teacher`, `Accountant`, `Staff`, `Parent`, `Student`). Dynamic `siteSettings.roleAccess` matrix controls navigation, mobile dock, and route guards. Admin-only `GET /api/auth/system-metrics` exposes live CPU, RAM, root disk, DB ping latency, uptime, and role headcounts. |
| **Payment Gateway Portal** | **`finance-billing-service` + Webhook HMAC** | Multi-provider config (`upi_direct`, `razorpay`, `phonepe`, `cashfree`, `stripe`) with masked server-side secrets, checkout order creation (`POST /orders`), verification (`POST /orders/verify`), and per-tenant webhook verification (`POST /webhooks/payment`). |
| **Enquiry & WhatsApp Console** | **`admissions-crm-service`** | Live public `GET /enquiry-config` + unauthenticated homepage `POST /enquiries` (`source='Homepage'`), Admin `PUT /enquiry-config` / `POST /enquiry-config/test`, supporting `wa_link`, Meta WhatsApp Business Cloud API (`meta_cloud`), and custom webhooks (`webhook`). |
| **Local AI Copilot** | **Host Ollama / `llama-server`** | Zero-PII on-premise AI (`sanitizePII()` masks emails, phones, and student refs before forwarding prompts). |

---

## 3. Database-per-Service Schema Breakdown (10 Databases)

1. **`identity_db` (`identity-access-service`)**: `users`, `tenants` (including `site_settings` JSONB with `roleAccess` matrix & branding), `parent_student_links`, `auth_audit_logs`, `revoked_tokens`.
2. **`academic_db` (`academics-curriculum-service`)**: `courses`, `assignments`, `submissions`, `grades`, `quizzes`, `quiz_attempts`, `daily_recaps`, `student_conduct`, `teacher_observations`, `timetables`, `exams`, `syllabus_topics`, `co_scholastic`, `academic_audit_logs`.
3. **`attendance_db` (`attendance-campus-service`)**: `school_classes`, `attendance_logs`, `leave_requests`, `substitute_assignments`, `ptm_slots`, `school_holidays`, `transport_routes`, `teacher_leaves`, `attendance_audit_logs`.
4. **`billing_db` (`finance-billing-service`)**: `invoices`, `fee_structures`, `credit_notes`, **`payment_gateway_config`**, **`payment_orders`**.
5. **`comms_db` (`communications-portal-service`)**: `notices`, `messages`, `escalations`, `library_books`, `office_certificates`, `documents`.
6. **`hr_db` (`hr-payroll-service`)**: `salary_structures`, `payroll_slips`, `school_expenses`, `hr_audit_logs`.
7. **`admissions_db` (`admissions-crm-service`)**: `admission_enquiries` (with `source` tracking), `admission_assessments`, `admissions_audit_logs`, **`enquiry_whatsapp_config`**.
8. **`notify_db` (`alerts-notification-service`)**: `notifications`, `notification_channels`, `notification_deliveries`, `notification_templates`, `notification_routing`, `notification_consent`.
9. **`hostel_db` (`hostel-mess-service`)**: `hostel_rooms`, `hostel_allocations`, `hostel_rollcalls`, `hostel_outpasses`, `mess_menu`, `mess_feedback`, `canteen_wallets`, `canteen_transactions`, `canteen_items`.
10. **`ai_db` (`ai-copilot-gateway`)**: `ai_audit_logs`.

---

## 4. Security, Navigation & Reliability Controls

- **Admin Super-Access & Dynamic RBAC**: `Admin` bypasses `requireRole(...)` across microservices and retains universal access in `src/lib/nav.ts` (except personal `profile`); non-Admin roles respect both `siteSettings.roleAccess` and per-module feature toggles.
- **SvelteKit 3 Tab Sync & CSRF Safety**:
  - `src/lib/tabs.svelte.ts` reads `page.shallow?.url ?? page.url` and falls back to `defaultTab` so forward tab clicks, return-to-default clicks, and browser Back/Forward always work without full page reloads.
  - `src/lib/school.svelte.ts` sets `Content-Type: application/json` on bodyless `DELETE` calls to avoid SvelteKit 3 CSRF `403` rejections.
- **Service Worker Cache Hygiene**: `enterprise-web-portal/static/sw.js` (`v28`) serves navigation requests `no-store` network-first so updates take effect cleanly without stale HTML.
- **Zero-PII AI Guardrail**: `sanitizePII()` redacts personal identifiers before reaching local LLMs; `detectSafetyFlag()` raises Counselor Alerts on distress/bullying cues.
- **Secret Handling**: URL-safe hex `POSTGRES_PASSWORD` validated in `deploy/gcp/preflight.sh`; payment gateway secrets & WhatsApp access tokens are stored server-side and returned masked only.

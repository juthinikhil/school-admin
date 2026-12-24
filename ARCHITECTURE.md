# System Architecture & Technical Design — School OS Enterprise

This document explains **what technologies are used**, **how the services fit together**, and **why each architectural decision was made**.

---

## 1. High-Level Topology

```text
                    +---------------------------------------------------------+
                    |    Browser (Desktop Web / Mobile Browser PWA)           |
                    |  Enterprise 3-Bar Svelte 5 + Tailwind v4 Web Portal     |
                    +----------------------------+----------------------------+
                                                 | HTTP & SSE (:3300)
                                                 v
                    +---------------------------------------------------------+
                    |   enterprise-web-portal (SvelteKit Node :3300 -> :3000) |
                    |  22 Routes + SWR Cache + hooks.server /api/* Proxy      |
                    +---+----+----+----+----+----+----+----+----+----+--------+
                        |    |    |    |    |    |    |    |    |
        +---------------+    |    |    |    |    |    |    |    +-----------------------+
        v                    v    v    v    v    v    v    v                            v
  identity-access     academics  att  finance comms  hr  admissions  alerts-notify   ai-copilot
  (:4100)             (:4101)  (:4102)(:4103)(:4104)(:4105)(:4106)     (:4107)        (:5102)
     |                   |        |      |      |      |      |           |              |
 [identity_db]       [acad_db] [att_db][bill][comms][hr_db][adm_db]  [notify_db]     [ai_db]
                                  |                                       |              |
                               [redis-event-cache (Cache + Pub/Sub) <-----+       [Host Ollama]
```

Supporting developer & edge gateways:
- **Edge Gateway** (`edge-gateway` / `nginx:alpine` 1.31) on host port **`8088`** — rate limits `/api/auth/(login|otp/)` (30 r/m) and `/api/` (120 r/m), blocks `/api/auth/internal`, proxies SSE streams, `/docs/`, and `/studio/` with security headers.
- **Workflow Orchestration Studio** (`workflow-orchestration-studio`) on host port **`8282`** — Enterprise interactive flow designer, full 9-service architecture health map, and live JSON API request/response inspector proxying `/api/*`.
- **API Docs Gateway** (`api-docs-gateway` / `swaggerapi/swagger-ui`) on host port **`8181`** serving `/docs/swagger.json`.
- **Public HTTPS Access (Tailscale Funnel)** — `https://juthi.tailf4e26d.ts.net/` proxies permanently to `http://127.0.0.1:3300`.

---

## 2. Technology Choices & Why Each Is Used

| Layer | Technology Used | Why It Was Chosen |
| :--- | :--- | :--- |
| **Enterprise Web Portal & Proxy** | **SvelteKit 3 (`@sveltejs/adapter-node` on `node:22-alpine`)** | Serves all 22 compiled Svelte 5 routes on port `3300` (`3300:3000`), proxies `/api/{auth,academic,attendance,billing,comms,hr,admissions,notify,ai}/*` (including EventSource SSE streams, forwarding `X-Forwarded-For`, `X-Webhook-Signature`, `X-Request-Id`, and `Set-Cookie`) in `hooks.server.ts`, keeps legacy `*.html` `307` redirects, blocks `/api/*/internal`, and runs as non-root `node` user. |
| **Portal UI & Data Layer** | **Svelte 5 (`5.61`) + Tailwind CSS v4 + TypeScript 6 (`6.0.3`) + Vite 8 (`8.4`)** | Zero-runtime DOM compilation produces compact bundles for campus workstations & parent phones. Shared `school.svelte.ts` Runes state manages RBAC guards, toast notifications, 401 expiry redirect, and a tenant-scoped in-memory SWR cache with automatic invalidation on mutations and tenant switch. |
| **Backend Microservices** | **Node.js 22 (`node:22-alpine`, `v22.24.0`) + Express 5 (`5.3.0`)** | Lightweight, uniform JSON API layer across 9 explicitly named bounded domains (`identity-access-service`, `academics-curriculum-service`, `attendance-campus-service`, `finance-billing-service`, `communications-portal-service`, `hr-payroll-service`, `admissions-crm-service`, `alerts-notification-service`, `ai-copilot-gateway`), bound to `127.0.0.1`. |
| **Primary Persistence** | **PostgreSQL 16 (`postgres:16-alpine`, `16.16`) + `pg` (`8.23.1`)** | Relational ACID integrity for student records, INR `NUMERIC(10,2)` fee/payroll ledgers, role `CHECK` constraints, SQL migration framework (`database/migrate.sh`), and parameterized SQL (`$1, $2...`). Uses a **Database-per-Service** model across **9 logical databases** initialized via `database/init.sql`. |
| **Caching & Event Bus** | **Redis 8 (`redis:alpine`, `8.12.2`) + `redis` (`6.4.0`)** | Powers two roles cleanly in `redis-event-cache`: (1) tenant-scoped `cache-aside` (60s TTL on `attendance:<tenantId>:<classId>:<date>`) in `attendance-campus-service`, and (2) Redis Pub/Sub (`school_events` channel) in `alerts-notification-service` to fan out tenant-scoped real-time SSE alerts. |
| **Authentication & RBAC** | **JSON Web Tokens (`jsonwebtoken` `9.0.3`) + `bcryptjs` (`3.0.3`)** | Stateless Bearer JWT (`8h` expiry) with `jti`, `tenantId`, and revocation checks (`revoked_tokens` + `token_valid_after`), verified independently by every microservice’s `requireRole([...])` middleware. Passwords use `bcryptjs` (cost factor 10). |
| **Notifications & Email** | **Nodemailer 10 (`10.6.7`) + Pooled SMTP + Retry Worker** | Reuses pooled SMTP transporters with timeouts, authenticates cross-service `/contacts` lookups via short-lived internal JWTs, and retries failed deliveries with exponential backoff. |
| **Cross-Service Orchestration** | **Service-to-Service REST (`admissions-crm-service`)** | Calling `POST /enquiries/:id/enroll` orchestrates a multi-service flow: creates the Student login in `identity-access-service`, issues a discounted Term 1 invoice in `finance-billing-service`, and publishes a live welcome alert to `alerts-notification-service`. |
| **Local AI Copilot** | **Host Ollama (`qwen3.5:4b` on `:11434`)** | Keeps institutional data 100% on-premise without sending student context to third-party cloud LLM APIs. Communicates over Docker’s `host-gateway` (`172.17.0.1:11434`). |
| **API Spec & Testing** | **OpenAPI 3.0 (`docs/swagger.json`) + Bash/Curl (`verify-enterprise-stack.sh`)** | Interactive Swagger UI at `:8181` and an automated end-to-end verification suite verifying health, RBAC `401`/`403` denials, row scoping, CRUD, Redis caching, INR billing/payroll, admissions orchestration, multi-channel alerts, all 22 SvelteKit pages, and AI PII redaction. |

---

## 3. Database-per-Service Schema Breakdown

All 9 logical databases run on `school-os-enterprise-postgres-database-1` (`postgres_data` persistent Docker volume):

1. **`identity_db` (`identity-access-service`)**: `users`, `parent_student_links` (multi-child sibling mapping), `auth_audit_logs`.
2. **`academic_db` (`academics-curriculum-service`)**: `courses`, `assignments`, `submissions`, `grades` (FA-1/SA-1/SA-2/Pre-Board + `report_locked`), `quizzes`, `quiz_attempts`, `daily_recaps`, `student_conduct`, `teacher_observations`, `timetables`, `exams`, `syllabus_topics`, `co_scholastic`, `academic_audit_logs`.
3. **`attendance_db` (`attendance-campus-service`)**: `school_classes`, `attendance_logs`, `leave_requests`, `substitute_assignments`, `ptm_slots`, `school_holidays`, `transport_routes`, `teacher_leaves`, `attendance_audit_logs`.
4. **`billing_db` (`finance-billing-service`)**: `invoices` (INR `NUMERIC(10,2)`, `discount_amount`, `late_fee`, `payment_mode`, UTR `payment_ref`), `fee_structures`.
5. **`comms_db` (`communications-portal-service`)**: `notices`, `messages`, `escalations`, `library_books`, `office_certificates`.
6. **`hr_db` (`hr-payroll-service`)**: `salary_structures`, `payroll_slips` (self-scoped), `school_expenses`, `hr_audit_logs`.
7. **`admissions_db` (`admissions-crm-service`)**: `admission_enquiries`, `admission_assessments`, `admissions_audit_logs`.
8. **`notify_db` (`alerts-notification-service`)**: `notifications` (synced with Redis Pub/Sub `school_events` -> SSE), `notification_channels`, `notification_deliveries`.
9. **`ai_db` (`ai-copilot-gateway`)**: `ai_audit_logs` (sanitized prompt, active model, reply, `risk_flag`).

---

## 4. Security, Privacy & Reliability Controls

- **Zero-PII AI Guardrail (`ai-copilot-gateway/server.js`)**: Before any prompt reaches Ollama, `sanitizePII()` masks emails (`[REDACTED_EMAIL]`), 10-digit phone numbers (`[REDACTED_PHONE]`), and student refs (`[STUDENT_REF]`). `detectSafetyFlag()` inspects inputs for distress/bullying keywords and flags `Counselor Alert`.
- **Two-Layer RBAC (UI + API)**:
  - *UI Layer*: `canAccess(user, ...roles)` in `school.svelte.ts` hides restricted controls, while `SchoolShell.svelte` verifies `/api/auth/me` on navigation and redirects unauthorized roles via `allowedRoles` back to their landing page.
  - *API Layer*: Every protected endpoint enforces JWT `requireRole([...])` and horizontal row-level isolation (returning HTTP `403` if a Parent/Student requests another child's data or a Teacher/Staff requests another employee's payslip).
- **Bulk Seeding & Backups**:
  - `./database/reseed-enterprise.sh` loads `database/seed.sql` + `database/seed-bulk.sql` (~620+ Class 1–10 records across all 9 databases) and runs `redis-cli FLUSHALL`.
  - `./database/backup-postgres.sh` executes `pg_dumpall` directly to gzipped `.sql.gz` snapshots under `database/backups/` (git-ignored).
- **Docker Build Networking**: All service builds in `docker-compose.yml` specify `network: host` so Alpine `npm install` inherits host DNS cleanly during container builds.

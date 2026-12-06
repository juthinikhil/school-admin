# System Architecture & Technical Design — Juthi’s School OS

This document explains **what technologies are used**, **how the services fit together**, and **why each architectural decision was made**.

---

## 1. High-Level Topology

```text
                    +---------------------------------------------------+
                    |    Browser (Desktop Web / Mobile Browser PWA)     |
                    |  Paper & Ink 3-Bar Svelte 5 + Tailwind v4 Frontend|
                    +-------------------------+-------------------------+
                                              | HTTP & SSE (:3300)
                                              v
                    +---------------------------------------------------+
                    |     SvelteKit Node Server (:3300 -> :3000)        |
                    |  22 Routes + SWR Cache + hooks.server /api Proxy  |
                    +--+----+----+----+----+----+----+----+----+----+---+
                       |    |    |    |    |    |    |    |    |
       +---------------+    |    |    |    |    |    |    |    +------------------+
       v                    v    v    v    v    v    v    v                       v
  auth-svc            acad-svc att-svc bill-svc comms-svc hr-svc  adm-svc  notify-svc  ai-svc
  (:4100)             (:4101)  (:4102) (:4103)  (:4104)  (:4105)  (:4106)   (:4107)    (:5102)
     |                   |        |       |        |        |        |         |          |
 [identity]          [academic] [att] [billing] [comms]   [hr_db] [adm_db] [notify_db] [ai_db]
                                  |                                            |          |
                               [Redis Cache + Pub/Sub Bus <--------------------+   [Host Ollama]
```

Supporting developer consoles:
- **Workflow Studio** (`workflow-studio`) on host port **`8282`** — Azure Logic Apps–inspired interactive flow designer, full 9-service architecture health map, and live JSON API request/response inspector proxying `/api/*`.
- **Swagger UI** (`swaggerapi/swagger-ui`) on host port **`8181`** serving `/docs/swagger.json`.

---

## 2. Technology Choices & Why Each Is Used

| Layer | Technology Used | Why It Was Chosen |
| :--- | :--- | :--- |
| **Frontend Gateway & App Server** | **SvelteKit 3 (`@sveltejs/adapter-node` on `node:22-alpine`)** | Serves all 22 compiled Svelte 5 routes on port `3300` (`3300:3000`), proxies `/api/{auth,academic,attendance,billing,comms,hr,admissions,notify,ai}/*` (including EventSource SSE streams) in `hooks.server.ts`, keeps legacy `*.html` `307` redirects, and gives a single CORS-free browser origin. |
| **Frontend UI & Data Layer** | **Svelte 5 (Runes) + Tailwind CSS v4 + TypeScript + SWR Cache** | Zero-runtime DOM compilation produces ~50–75% smaller bundles for school laptops & parent phones. Shared `school.svelte.ts` Runes state manages RBAC guards, toast notifications, and an in-memory SWR cache with automatic invalidation on mutations. |
| **Backend Microservices** | **Node.js 18 (`node:18-alpine`) + Express `4.19.2`** | Lightweight, uniform JSON API layer across 9 bounded domains (`auth`, `academic`, `attendance`, `billing`, `comms`, `hr-payroll`, `admissions`, `notification`, `ai`). Each service stays small, isolated, and independently restartable. |
| **Primary Persistence** | **PostgreSQL 16 (`postgres:16-alpine`) + `pg` (`8.11.5`)** | Relational ACID integrity for student records, INR `NUMERIC(10,2)` fee/payroll ledgers, role `CHECK` constraints, and parameterized SQL (`$1, $2...`). Uses a **Database-per-Service** model across **9 logical databases** initialized via `db/init.sql`. |
| **Caching & Event Bus** | **Redis (`redis:alpine`) + `redis` (`4.6.13`)** | Powers two roles cleanly: (1) `cache-aside` (60s TTL on `attendance:<classId>:<date>`) in `attendance-service`, and (2) Redis Pub/Sub (`school_events` channel) in `notification-service` to fan out real-time SSE alerts to connected browsers. |
| **Authentication & RBAC** | **JSON Web Tokens (`jsonwebtoken` `9.0.2`) + `bcryptjs` (`2.4.3`)** | Stateless Bearer JWT (`8h` expiry) carries `{ id, username, fullName, role, linkedStudentId, linkedStudentIds }`, verified independently by every microservice’s `requireRole([...])` middleware. Passwords use `bcryptjs` (cost factor 10). |
| **Cross-Service Orchestration** | **Service-to-Service REST (`admissions-service`)** | Calling `POST /enquiries/:id/enroll` orchestrates a multi-service flow: creates the Student login in `auth-service`, issues a discounted Term 1 invoice in `billing-service`, and publishes a live welcome alert to `notification-service`. |
| **Local AI Copilot** | **Host Ollama (`qwen2.5-coder:7b` on `:11434`)** | Keeps school data 100% on-premise without sending student context to third-party cloud LLM APIs. Communicates over Docker’s `host-gateway` (`172.17.0.1:11434`). |
| **API Spec & Testing** | **OpenAPI 3.0 (`docs/swagger.json`) + Bash/Curl (`test-all-services.sh`)** | Interactive Swagger UI at `:8181` and a 110-assertion automated end-to-end suite verifying health, RBAC `401`/`403` denials, row scoping, CRUD, Redis caching, INR billing/payroll, admissions orchestration, all 22 SvelteKit pages, and AI PII redaction. |

---

## 3. Database-per-Service Schema Breakdown

All 9 logical databases run on `shiva-postgres-1` (`pgdata` persistent Docker volume):

1. **`identity_db` (`auth-service`)**: `users`, `parent_student_links` (multi-child sibling mapping), `auth_audit_logs`.
2. **`academic_db` (`academic-service`)**: `courses`, `assignments`, `submissions`, `grades` (FA-1/SA-1/SA-2/Pre-Board + `report_locked`), `quizzes`, `quiz_attempts`, `daily_recaps`, `student_conduct`, `teacher_observations`, `timetables`, `exams`, `syllabus_topics`, `co_scholastic`, `academic_audit_logs`.
3. **`attendance_db` (`attendance-service`)**: `school_classes`, `attendance_logs`, `leave_requests`, `substitute_assignments`, `ptm_slots`, `school_holidays`, `transport_routes`, `teacher_leaves`, `attendance_audit_logs`.
4. **`billing_db` (`billing-service`)**: `invoices` (INR `NUMERIC(10,2)`, `discount_amount`, `late_fee`, `payment_mode`, UTR `payment_ref`), `fee_structures`.
5. **`comms_db` (`comms-service`)**: `notices`, `messages`, `escalations`, `library_books`, `office_certificates`.
6. **`hr_db` (`hr-payroll-service`)**: `salary_structures`, `payroll_slips` (self-scoped), `school_expenses`, `hr_audit_logs`.
7. **`admissions_db` (`admissions-service`)**: `admission_enquiries`, `admission_assessments`, `admissions_audit_logs`.
8. **`notify_db` (`notification-service`)**: `notifications` (synced with Redis Pub/Sub `school_events` -> SSE).
9. **`ai_db` (`ai-service`)**: `ai_audit_logs` (sanitized prompt, active model, reply, `risk_flag`).

---

## 4. Security, Privacy & Reliability Controls

- **Zero-PII AI Guardrail (`ai-service/server.js`)**: Before any prompt reaches Ollama, `sanitizePII()` masks emails (`[REDACTED_EMAIL]`), 10-digit phone numbers (`[REDACTED_PHONE]`), and student refs (`[STUDENT_REF]`). `detectSafetyFlag()` inspects inputs for distress/bullying keywords and flags `Counselor Alert`.
- **Two-Layer RBAC (UI + API)**:
  - *UI Layer*: `canAccess(user, ...roles)` in `school.svelte.ts` hides restricted controls, while `SchoolShell.svelte` verifies `/api/auth/me` on navigation and redirects unauthorized roles via `allowedRoles` back to their landing page.
  - *API Layer*: Every protected endpoint enforces JWT `requireRole([...])` and horizontal row-level isolation (returning HTTP `403` if a Parent/Student requests another child's data or a Teacher/Staff requests another employee's payslip).
- **Bulk Seeding & Backups**:
  - `./db/reseed-india.sh` loads `db/seed.sql` + `db/seed-bulk.sql` (~600+ Indian Class 1–10 records across all 9 databases) and runs `redis-cli FLUSHALL`.
  - `./db/backup-postgres.sh` executes `pg_dumpall` directly to gzipped `.sql.gz` snapshots under `db/backups/` (git-ignored).
- **Docker Build Networking**: All service builds in `docker-compose.yml` specify `network: host` so Alpine `npm install` inherits host DNS cleanly during container builds.

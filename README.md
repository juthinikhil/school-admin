# School OS Enterprise — Institutional School ERP, Admissions, HR & AI Platform

> **Interactive Browser Demo (GitHub Pages):** **[https://juthinikhil.github.io/school-admin/](https://juthinikhil.github.io/school-admin/)** *(Password for demo accounts: `password123`)*

A complete, Dockerized **14-container enterprise microservices platform** built for **Class 1–10 school operations (India, INR `₹`)**, powered by a **SvelteKit 3 + Svelte 5 + Tailwind CSS v4** `enterprise-web-portal` (`http://localhost:3300`), **9 clearly named domain & gateway microservices**, **PostgreSQL 16 (9 isolated logical databases)**, **Redis Pub/Sub + attendance caching**, **Server-Sent Events (SSE)** + SMTP/WhatsApp/SMS multi-channel alerts, an interactive **Workflow Orchestration Studio** (`:8282`), and a privacy-preserving local **Ollama AI Copilot Gateway** (`:5102`).

> For deep technical architecture, all 9 logical database schemas, API routing, and *why* each technology was chosen, see **[ARCHITECTURE.md](ARCHITECTURE.md)**.

---

## Stakeholder Roles & Permissions

Visiting `http://localhost:3300/` opens the **Login & Role Selector Gateway** directly. Each role routes to its dedicated workspace with UI & API enforcement:

| Role | Seeded Username | Default Landing Page | Key Capabilities |
| :--- | :--- | :--- | :--- |
| **Principal** | `enterprise.principal` | `/principal-ops` | Registry compliance, Uninformed Absence alerts, Homework SLA, Substitute Teacher roster, Approve/Lock Report Cards, Logins & role impersonation, Admissions enrollment, Payroll/Expense approvals, Staff audit ledger, Parent escalations. |
| **Teacher** | `ramesh.sharma` | `/overview` | 1-click Class Roll-Call, Bulk Marks Entry (`FA-1`/`SA-1`/`SA-2`/`Pre-Board`), Subjects, Homework & Online MCQ Quizzes, Daily Classroom Recaps, Syllabus Portion Tracker, Personal Payslips (`/payroll`), PTM slots, Timetable/Exams. |
| **Parent** | `rajesh.kumar` | `/parent-portal` | Multi-child **read-only** attendance & timetable, Daily Classroom Recaps, Student 360° Report Card + Weighted CBSE Transcript + ID Card + SA-1 Admit Card, Book PTM slots, View Bus & Holidays, Pay/Print `₹` Tuition receipts, Raise Principal tickets. |
| **Student** | `aarav.kumar` | `/student-profile` | Self-scoped Report Card, Weighted CBSE Transcript & Digital ID Card, Read-only Weekly Timetable & Exams, Attendance register & Leave submission, Homework & Online MCQ Quizzes, Socratic Study AI (`qwen3.5:4b`). |
| **Accountant** | `meena.accounts` | `/finance` | Manage `₹` Tuition receipts & **Bulk Class Fee Generator** (with Sibling Discount & Late Fee), record payment modes (`UPI`, `Cash`, `NEFT`, `Cheque`) & UTR refs, configure Class-wise Fee Structures, generate monthly **Staff Payroll (`/payroll`)**, approve/pay School Expenses. |
| **School Staff** | `suresh.clerk` | `/communication` | Manage **Admissions CRM (`/admissions`)** enquiries, assessments & 1-click Enrollment, publish notices, manage **Campus Desk (`/schoolinfo`)**: Library register, Bonafide / Admission / TC certificates, Holidays & Bus route status, Personal Payslips (`/payroll`). |

*(Password for all seeded accounts: `password123`)*

---

## Core Modules & Pages (`http://localhost:3300`, 22 Routes)

1. **Login & Role Selector (`/`, `/login`)**: 6-role tile picker backed by PostgreSQL (`GET /api/auth/users`), quick-pick registered role accounts, and self-registration.
2. **Overview (`/overview`)**: Daily KPI summary, Campus Pulse charts (`DonutChart` + `BarChart`), My Classes Today (for Teachers), Homework/Exams, Notices, and Support Alerts.
3. **Principal Ops (`/principal-ops`)**: Daily attendance registry compliance, Morning Uninformed Absences with 1-click Parent Alert, Homework grading SLA, Substitute Teacher roster, Approve/Lock Report Cards, Teacher Leave reviews, Parent escalation replies, and combined Audit log.
4. **Academics, Quizzes & Syllabus (`/academics`)**: Class 1–10 Subjects, Homework, Daily Classroom Recaps, Submissions grading, Paginated Marks (`FA-1`/`SA-1`/`SA-2`/`Pre-Board`), **Bulk Class Marks Sheet**, interactive **Online MCQ Quizzes**, chapter-level **Syllabus Portion Tracker**, and **Co-Scholastic** grades.
5. **Attendance & Leaves (`/attendance`, `/attendance-class`)**: 1-Click Class Roll-Call with `Mark All Present` (Teachers/Principal), Redis-cached class register, QR Gate Check-In, Student/Parent leave request workflow, and read-only child scoping for Parents/Students.
6. **Student 360° Dossier, Transcript & Cards (`/student-profile`, `/students`, `/parents`)**: Paginated directory (`620+` Class 1–10 students), Admission `#`, Blood Group, Medical Notes, Report Card lock, **Weighted CBSE Cumulative Transcript (`FA-1 20% + SA-1 30% + SA-2 50%` & CGPA)**, Co-Scholastic, **SA-1 Admit Card / Hall Ticket**, Conduct/Merits, Printable **QR Digital Student ID Card**, and bulk Student Promotion (`POST /users/promote`).
7. **Admissions CRM (`/admissions`)**: Enquiry intake funnel (`Enquiry → Document Check → Assessment → Offered → Enrolled / Waitlisted`), Entrance Test scoring, scholarship `%`, and **1-Click Admit & Enroll** (cross-service orchestration creating `identity-access-service` Student login + `finance-billing-service` Term 1 invoice + `alerts-notification-service` SSE alert).
8. **Fees & Accounts (`/finance`)**: Paginated INR (`₹`) Fee Ledger, **Bulk Class Fee Generator** (with Sibling Discount % & Late Fee), UPI QR / NEFT / Cash payment recording with UTR `#`, **Class Fee Structure (₹)** table, and printable receipts.
9. **HR, Payroll & Campus Expenses (`/payroll`)**: Role pay bands (`Basic + HRA + DA − PF`), **Monthly Payroll Run Generator**, NEFT disbursement (`UTR` tracking), role self-scoped employee payslips, and **School Expenses** approval ledger (`Pending → Approved → Paid`).
10. **Timetable & Exams (`/timetable`)**: 5-day class timetable with active substitute highlights, day filter pills (`All | Mon–Fri`), Exam schedule countdowns, and automatic read-only locking.
11. **Parent Transparency Desk (`/parent-portal`)**: Daily Classroom Recaps, **PTM Slot Booking**, Subject Teacher directory, Bus & Holidays, and Principal Escalations.
12. **Campus Desk & Health (`/schoolinfo`)**: Holiday Calendar, Bus Routes + live status toggles, **Library Book Issue/Return Register**, **Bonafide / Admission / TC Certificates Desk**, and live Systems Health Matrix across all 9 services.
13. **Notices, Reports, AI & Admin (`/communication`, `/reports`, `/ai`, `/logins`, `/settings`, `/teachers`)**: Target-filtered notices, direct inbox, analytics & CSV exports, Zero-PII Ollama AI assistant, Principal RBAC/JWT impersonation console, multi-channel Email/WhatsApp/SMS configuration, and Real-Time **Live SSE Alert Bell** in the top navigation bar.

---

## Quick Start (Docker Compose)

### Prerequisites
- Docker & Docker Compose v2
- Host Ollama running on port `11434` with `qwen3.5:4b` pulled (optional for AI responses; all school modules work independently)

### 1. Configure Environment
```bash
cp .env.example .env
```
Default variables in `.env.example`:
- `POSTGRES_USER=user`
- `POSTGRES_PASSWORD=change-me-in-production`
- `JWT_SECRET=change-me-to-a-long-random-secret`
- `AI_MODEL=qwen3.5:4b`
- `ENABLE_DEMO_MODE=true` *(set `false` in live production to disable demo account switching/impersonation)*

### 2. Build & Start All 14 Containers
```bash
docker compose up -d --build
```

### 3. Seed Enterprise Dataset (~620+ Students / ~3,400+ Records) & Backups
```bash
./database/reseed-enterprise.sh   # Ensures all 9 DBs exist, loads seed.sql + seed-bulk.sql & flushes Redis
./database/backup-postgres.sh     # Saves gzipped pg_dumpall snapshot to database/backups/
./database/restore-postgres.sh    # Restores latest (or specified) .sql.gz snapshot & flushes Redis
```

### 4. Complete Port, Service & Directory Map

| Port (Host → Container) | Directory / Compose Service | Purpose & Database |
| :--- | :--- | :--- |
| **`3300` → `3000`** | `enterprise-web-portal` (**SvelteKit 3 + Svelte 5**) | Main 22-Route Web & Mobile PWA Portal (Tailwind v4 / TypeScript) + `/api/*` Reverse Proxy |
| **`8282` → `80`** | `workflow-orchestration-studio` (Nginx) | Enterprise Microservice Workflow Designer, Live JSON Runner & Topology Map |
| **`8181` → `8080`** | `api-docs-gateway` (`swagger-ui`) | Interactive OpenAPI 3.0 Docs (`/docs/swagger.json`) |
| **`4100` → `4000`** | `identity-access-service` | Authentication, 6-role RBAC, Multi-child links (`identity_db`) |
| **`4101` → `4001`** | `academics-curriculum-service` | Subjects, Homework, Quizzes, Marks, CBSE Transcript, Syllabus (`academic_db`) |
| **`4102` → `4002`** | `attendance-campus-service` | Roll-Call, QR Check-in, PTM, Holidays, Bus (`attendance_db`) |
| **`4103` → `4003`** | `finance-billing-service` | INR (`₹`) Fee Ledger, Bulk Fee Gen, UPI/UTR Receipts, Structures (`billing_db`) |
| **`4104` → `4004`** | `communications-portal-service` | Notices, Messages, Escalations, Library, Certificates (`comms_db`) |
| **`4105` → `4005`** | `hr-payroll-service` | Staff Salary Structures, Monthly Payroll (₹), Expense Ledger (`hr_db`) |
| **`4106` → `4006`** | `admissions-crm-service` | Enquiry Pipeline, Assessments, 1-Click Enroll -> Identity+Billing (`admissions_db`) |
| **`4107` → `4007`** | `alerts-notification-service` | Real-time Redis Pub/Sub + SSE Alert Stream + Email/WhatsApp/SMS (`notify_db`) |
| **`5102` → `5002`** | `ai-copilot-gateway` | Zero-PII AI Gateway (`ai_db` → Host Ollama `11434`) |
| *Internal `5432`* | `postgres-database` (`postgres:16`) | Shared PostgreSQL server hosting all 9 logical databases (`postgres_data` volume) |
| *Internal `6379`* | `redis-event-cache` (`redis:alpine`) | Attendance cache-aside store & Pub/Sub event bus for SSE notifications |
| *Profile `named-tunnel`* | `cloudflare-edge-tunnel` (`cloudflared`) | Optional persistent Cloudflare Tunnel connector |

---

## Automated Verification Suite

Run the end-to-end verification script (`110+` HTTP, RBAC, row-isolation, CRUD, Redis cache, PostgreSQL seed, cross-service admissions/payroll/SSE flows, multi-channel alert dispatch, SvelteKit `/api/*` proxy, PWA, Workflow Studio, Swagger, and AI PII-sanitization checks):

```bash
./verify-enterprise-stack.sh
```

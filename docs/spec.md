# School OS Enterprise — Technical Spec (`v4.0.0`)

## Microservices & Databases (10 Domains)
- `identity-access-service` (Container `4000`, Host `127.0.0.1:4100`, DB `identity_db`): Auth, JWT revocation, multi-tenant branches, dynamic `siteSettings.roleAccess`, audit logs, Admin-only `GET /system-metrics`, `GET /health`.
- `academics-curriculum-service` (Container `4001`, Host `127.0.0.1:4101`, DB `academic_db`): Subjects, assignments, submissions, grades, quizzes, daily recaps, syllabus, co-scholastic, transcript, `GET /health`.
- `attendance-campus-service` (Container `4002`, Host `127.0.0.1:4102`, DB `attendance_db`, Redis cache): Attendance roll-call, QR check-in, leaves, substitutes, PTM slots, holidays, bus routes CRUD, `GET /health`.
- `finance-billing-service` (Container `4003`, Host `127.0.0.1:4103`, DB `billing_db`): INR fee ledger, bulk generator, fee structures, credit notes, Payment Gateway config/test, checkout orders & HMAC webhooks, `GET /health`.
- `communications-portal-service` (Container `4004`, Host `127.0.0.1:4104`, DB `comms_db`): Notices, direct messages, escalations, library, certificates, document vault, `GET /health`.
- `hr-payroll-service` (Container `4005`, Host `127.0.0.1:4105`, DB `hr_db`): Salary structures CRUD, monthly payroll slips, school expenses, `GET /health`.
- `admissions-crm-service` (Container `4006`, Host `127.0.0.1:4106`, DB `admissions_db`): Public homepage enquiries, WhatsApp config/test/dispatch (`wa_link` / `meta_cloud` / `webhook`), assessments, 1-click enrollment saga, `GET /health`.
- `alerts-notification-service` (Container `4007`, Host `127.0.0.1:4107`, DB `notify_db`, Redis Pub/Sub): Real-time SSE notifications, SMTP/WhatsApp/SMS delivery logs, templates, routing, consent, analytics, `GET /health`.
- `hostel-mess-service` (Container `4008`, Host `127.0.0.1:4108`, DB `hostel_db`): Hostel rooms/beds CRUD, roll-call, OTP outpasses, Telangana weekly mess menu, canteen menu CRUD & wallet, `GET /health`.
- `ai-copilot-gateway` (Container `5002`, Host `127.0.0.1:5102`, DB `ai_db`): Zero-PII proxy to local Ollama / `llama-server`, `GET /health`.

## Frontend & Gateways
- `enterprise-web-portal` (Container `3000`, Host `3300`): SvelteKit 3 (`26` routes), Svelte 5, Tailwind v4, TypeScript 6, Vite 8, Mist/Dusk neumorphism, Service Worker `v28`.
- `edge-gateway` (Container `80`, Host `8088`): Nginx rate-limited reverse proxy & SSE pass-through.
- `api-docs-gateway` (Container `8080`, Host `8181`): Swagger UI OpenAPI 3.0 docs.
- `workflow-orchestration-studio` (Container `80`, Host `8282`): Interactive flow studio.

## Stakeholder Roles (7)
`Admin` (super-owner across all branches, access matrix & server dashboard), `Principal`, `Teacher`, `Accountant`, `Staff`, `Parent` (linked children), `Student` (self).

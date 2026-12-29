window.WORKFLOW_STUDIO_DATA = {
  architecture: [
    {
      tier: '1. Entry, Gateway & Developer Consoles',
      nodes: [
        { id: 'ui', name: 'Enterprise Web Portal (PWA)', port: ':3300', tech: 'SvelteKit 3 + Svelte 5 + Tailwind v4', db: 'SWR + EventSource SSE', desc: 'Serves 22 role-scoped Svelte 5 views, PWA manifest, SVG QR ID cards & UPI QR.' },
        { id: 'wf', name: 'Workflow Orchestration Studio', port: ':8282', tech: 'Nginx + Enterprise Flow UI', db: 'Live /api/* Trace Runner', desc: 'Interactive node workflow runner, full microservice architecture map & live JSON API explorer.' },
        { id: 'sw', name: 'API Docs Gateway (Swagger)', port: ':8181', tech: 'swaggerapi/swagger-ui', db: '/docs/swagger.json', desc: 'Interactive OpenAPI 3.0 contract reference.' }
      ]
    },
    {
      tier: '2. Domain Microservices (Node.js 22 + Express 5 + JWT RBAC)',
      nodes: [
        { id: 'auth', name: 'identity-access-service', port: ':4100 → :4000', health: '/api/auth/health', tech: 'JWT + bcryptjs', db: 'identity_db', desc: 'Login rate-limited, 6-role RBAC, multi-child parent_student_links, password changes, bulk promotion, audit.' },
        { id: 'academic', name: 'academics-curriculum-service', port: ':4101 → :4001', health: '/api/academic/health', tech: 'Express + Row Scope', db: 'academic_db', desc: 'Courses, homework, submissions, bulk marks, report card lock, co-scholastic, recaps, syllabus, timetables, exams.' },
        { id: 'attendance', name: 'attendance-campus-service', port: ':4102 → :4002', health: '/api/attendance/health', tech: 'Express + Redis Cache-Aside', db: 'attendance_db + Redis', desc: 'Roll-call & QR check-in, Redis 60s cache, uninformed absences, PTM slots, holidays, bus routes, teacher leaves.' },
        { id: 'billing', name: 'finance-billing-service', port: ':4103 → :4003', health: '/api/billing/health', tech: 'Express + Row Scope', db: 'billing_db', desc: 'INR (₹) invoices, UPI/Cash/NEFT payment tracking, UTR refs, bulk fee generator, sibling discounts.' },
        { id: 'comms', name: 'communications-portal-service', port: ':4104 → :4004', health: '/api/comms/health', tech: 'Express + Row Scope', db: 'comms_db', desc: 'Circular notices, direct messages, Parent→Principal escalations, Library books, Bonafide/TC certificates.' },
        { id: 'hr', name: 'hr-payroll-service', port: ':4105 → :4005', health: '/api/hr/health', tech: 'Express + Self-Scope', db: 'hr_db', desc: 'Staff salary bands (Basic+HRA+DA-PF), monthly INR payslips, NEFT disbursement, school operational expenses.' },
        { id: 'admissions', name: 'admissions-crm-service', port: ':4106 → :4006', health: '/api/admissions/health', tech: 'Cross-Service Orchestrator', db: 'admissions_db', desc: 'Enquiry pipeline, entrance test scoring, 1-click Enroll -> creates Identity login + Billing Term 1 receipt + SSE alert.' },
        { id: 'notify', name: 'alerts-notification-service', port: ':4107 → :4007', health: '/api/notify/health', tech: 'Redis Pub/Sub + SSE', db: 'notify_db + Redis', desc: 'Real-time Server-Sent Events alert stream (GET /events/stream), role/user push alerts & multi-channel delivery.' },
        { id: 'ai', name: 'ai-copilot-gateway', port: ':5102 → :5002', health: '/api/ai/health', tech: 'Zero-PII + Ollama HTTP', db: 'ai_db + Ollama :11434', desc: 'Sanitizes emails/phones/IDs, checks safety flags, dispatches role prompts to local qwen3.5:4b.' },
        { id: 'hostel', name: 'hostel-mess-service', port: ':4108 → :4008', health: '/api/hostel/health', tech: 'Express + Row Scope', db: 'hostel_db', desc: 'Hostel rooms & bed allocations, night roll-call with parent SSE alerts, OTP outpasses, weekly mess menu & feedback, canteen wallets.' }
      ]
    },
    {
      tier: '3. Data Persistence, Caching & Local LLM Runtime',
      nodes: [
        { id: 'pg', name: 'PostgreSQL 16 Server', port: 'postgres-database:5432', tech: 'postgres:16-alpine (postgres_data)', db: '10 Isolated Logical DBs', desc: 'identity_db, academic_db, attendance_db, billing_db, comms_db, hr_db, admissions_db, notify_db, ai_db, hostel_db.' },
        { id: 'redis', name: 'Redis Event Cache Engine', port: 'redis-event-cache:6379', tech: 'redis:alpine', db: 'attendance:<class>:<date>', desc: 'Sub-millisecond cache-aside reads (60s TTL) with automatic invalidation on roll-call & QR check-in.' },
        { id: 'ollama', name: 'Host Ollama Runtime', port: '172.17.0.1:11434', tech: 'Local LLM (qwen3.5:4b)', db: 'On-Premise Inference', desc: 'Private school AI inference via Docker host-gateway without sending data to cloud LLMs.' }
      ]
    }
  ],

  workflows: [
    {
      id: 'auth_multi_child',
      name: '1. Login, Multi-Child JWT & Row Scope',
      subtitle: 'Rate-limited login -> parent_student_links -> signed 8h JWT -> GET /me',
      role: 'Parent',
      method: 'GET',
      endpoint: '/api/auth/me',
      body: null,
      steps: [
        { band: 'trigger', label: 'HTTP Trigger', title: 'POST /api/auth/login', sub: 'User submits credentials (rajesh.kumar)', detail: 'Client selects role on Login Portal and posts JSON credentials.', req: { username: 'rajesh.kumar', password: 'password123' }, res: { note: 'Proceeds to rate-limit & password verification' } },
        { band: 'gateway', label: 'Nginx Gateway', title: 'Rate Limiter (30 req/min)', sub: 'zone=login_limit burst=15 nodelay', detail: 'Nginx protects /api/auth/login against brute-force attempts and adds X-Frame-Options & nosniff headers.' },
        { band: 'rbac', label: 'identity-access-service', title: 'Verify bcryptjs & Load Linked Children', sub: 'users + parent_student_links (identity_db)', detail: 'Fetches parent account + all rows from parent_student_links (STU-901, STU-404) and embeds linkedStudentIds in JWT.' },
        { band: 'db', label: 'PostgreSQL Write', title: 'Audit Log + Sign Bearer JWT (8h)', sub: 'INSERT INTO auth_audit_logs (LOGIN)', detail: 'Logs authentication event in identity_db and returns enriched profile.' },
        { band: 'ai', label: 'Live Step Execution', title: 'GET /api/auth/me (Verify Session)', sub: 'Executes live with Parent Bearer JWT', detail: 'Returns active multi-child profile JSON directly from identity-access-service.' }
      ]
    },
    {
      id: 'attendance_redis',
      name: '2. Roll-Call & Redis Cache-Aside',
      subtitle: 'Teacher bulk submit -> Postgres write -> Redis cache bust -> Read hit',
      role: 'Teacher',
      method: 'POST',
      endpoint: '/api/attendance/attendance/bulk',
      body: { classId: 'cls9-math', entries: [{ studentId: 'STU-901', studentName: 'Aarav Kumar', status: 'present' }] },
      steps: [
        { band: 'trigger', label: 'HTTP Trigger', title: 'Teacher Submits Class Roll-Call', sub: 'POST /api/attendance/attendance/bulk', detail: 'Teacher marks Present/Absent/Late/Excused statuses for the class roster.' },
        { band: 'rbac', label: 'RBAC Middleware', title: 'requireRole([Teacher, Principal])', sub: 'Rejects Parent/Student with HTTP 403', detail: 'Verifies Bearer JWT role before touching attendance_db.' },
        { band: 'db', label: 'PostgreSQL Write', title: 'Insert Attendance Rows + Audit Log', sub: 'attendance_db.attendance_logs & audit_logs', detail: 'Persists all roll-call entries inside parameterized SQL inserts.' },
        { band: 'cache', label: 'Redis Cache Bust', title: 'DEL attendance:<classId>:all', sub: 'Prevents stale roll-call reads', detail: 'Clears cached class register keys so subsequent GET /attendance/:classId pulls fresh data and re-populates 60s TTL.' },
        { band: 'ai', label: 'JSON Response', title: 'Return 201 Created Summary', sub: '{ count, records[] }', detail: 'Click Run Workflow to execute this live call and inspect the real JSON payload.' }
      ]
    },
    {
      id: 'qr_uninformed_alert',
      name: '3. QR Gate Check-In & Uninformed Absences',
      subtitle: 'Staff/Teacher QR scan -> Check-in log -> Absence cross-check vs Leaves',
      role: 'Staff',
      method: 'POST',
      endpoint: '/api/attendance/attendance/qr-checkin',
      body: { studentId: 'STU-901', studentName: 'Aarav Kumar', classId: 'cls9-math' },
      steps: [
        { band: 'trigger', label: 'QR Trigger', title: 'Scan Student ID Card QR', sub: 'POST /api/attendance/attendance/qr-checkin', detail: 'Front-desk Staff or Teacher scans SVG QR pass on Student ID card.' },
        { band: 'rbac', label: 'RBAC Guard', title: 'requireRole([Teacher, Principal, Staff])', sub: 'Verifies School Staff Bearer token', detail: 'Allows front-office staff to mark morning gate check-in.' },
        { band: 'db', label: 'PostgreSQL + Redis', title: 'Log Present (QR) & Bust Cache', sub: 'marked_by = "<user> (QR)"', detail: 'Inserts check-in log into attendance_db and clears Redis key.' },
        { band: 'gateway', label: 'Principal Compliance', title: 'GET /compliance/uninformed-absences', sub: 'Cross-references absent logs vs leave_requests', detail: 'Surfaces any absent student with no submitted leave so Principal can send a 1-click parent alert.' }
      ]
    },
    {
      id: 'bulk_marks_approve',
      name: '4. Bulk Marks Sheet & Report Card Lock',
      subtitle: 'Teacher bulk grades -> Auto grade_letter -> Principal Report Card approval',
      role: 'Teacher',
      method: 'POST',
      endpoint: '/api/academic/grades/bulk',
      body: { courseId: 'cls9-math', examTerm: 'SA-1', entries: [{ studentId: 'STU-901', studentName: 'Aarav Kumar', score: 95 }] },
      steps: [
        { band: 'trigger', label: 'HTTP Trigger', title: 'Teacher Submits Class Marks', sub: 'POST /api/academic/grades/bulk', detail: 'Submits scores for an entire class & exam term (FA-1/SA-1/Pre-Board).' },
        { band: 'rbac', label: 'Compute Engine', title: 'Auto-Compute Letter Grades', sub: 'A+ (>=95), A (>=90), B+ (>=85), B, C, D', detail: 'Normalizes marks and prevents out-of-range scores.' },
        { band: 'db', label: 'PostgreSQL Write', title: 'Insert into academic_db.grades', sub: 'Plus academic_audit_logs entry', detail: 'Stores draft report card marks awaiting Principal approval.' },
        { band: 'gateway', label: 'Principal Action', title: 'POST /api/academic/grades/approve', sub: 'Sets report_locked = TRUE', detail: 'Unlocks "Principal Approved" seal on Student 360 Report Card.' }
      ]
    },
    {
      id: 'billing_upi_inr',
      name: '5. INR Fee Ledger, Structures & UPI Payment',
      subtitle: 'Accountant creates ₹ invoice -> Parent/Accountant records UPI UTR #',
      role: 'Accountant',
      method: 'GET',
      endpoint: '/api/billing/invoices',
      body: null,
      steps: [
        { band: 'trigger', label: 'Ledger Request', title: 'Load Fee Receipts (₹) & Structures', sub: 'GET /api/billing/invoices', detail: 'Loads INR tuition receipts and class-wise fee schedules from billing_db.' },
        { band: 'rbac', label: 'Row-Level Isolation', title: 'resolveStudentScope(req, res)', sub: 'Parent/Student sees only own child receipts', detail: 'Accountant & Principal inspect full school ledger; Parents see only linkedStudentIds.' },
        { band: 'db', label: 'PostgreSQL Ledger', title: 'NUMERIC(10,2) Totals Aggregation', sub: 'totalAmount, paidAmount, pendingAmount', detail: 'Sums Paid vs Pending/Overdue INR balances accurately in SQL & Node.' },
        { band: 'gateway', label: 'UPI Flow', title: 'PATCH /api/billing/invoices/:id', sub: 'Records paymentMode=UPI & UTR reference', detail: 'Updates paid_at timestamp and makes printable receipt immediately available.' }
      ]
    },
    {
      id: 'ai_zero_pii',
      name: '6. Zero-PII AI Pipeline (Ollama qwen3.5:4b)',
      subtitle: 'Prompt -> Regex PII Redaction -> Safety Flag -> Role System Prompt -> Ollama -> ai_db',
      role: 'Student',
      method: 'POST',
      endpoint: '/api/ai/generate',
      body: { role: 'Student', prompt: 'Explain Polynomial remainder theorem for Aarav (aarav@schoolos-enterprise.edu) in 2 lines.' },
      steps: [
        { band: 'trigger', label: 'AI Trigger', title: 'Student / Teacher Asks School AI', sub: 'POST /api/ai/generate', detail: 'Prompt includes an email/phone to demonstrate live PII scrubbing.' },
        { band: 'rbac', label: 'Zero-PII Sanitizer', title: 'Mask Email, Phone & Student Refs', sub: 'sanitizePII() -> [REDACTED_EMAIL]', detail: 'Strips PII and scans for Counselor Alert distress keywords before inference.' },
        { band: 'ai', label: 'Ollama Gateway', title: 'Host Ollama (qwen3.5:4b)', sub: '172.17.0.1:11434/api/generate', detail: 'Applies deterministic Socratic tutor / Teacher copilot system prompt.' },
        { band: 'db', label: 'Immutable Ledger', title: 'Log to ai_db.ai_audit_logs', sub: 'Stores sanitizedPrompt, reply, riskFlag', detail: 'Guarantees zero raw PII reaches logs or LLM.' }
      ]
    },
    {
      id: 'campus_library_certs',
      name: '7. Campus Desk: Library & Bonafide / TC',
      subtitle: 'Staff issues Bonafide/TC certificates & tracks library book checkouts',
      role: 'Staff',
      method: 'POST',
      endpoint: '/api/comms/certificates',
      body: { certType: 'Bonafide', studentId: 'STU-901', studentName: 'Aarav Kumar', classGrade: 'Class 9', details: 'Verified via Workflow Studio' },
      steps: [
        { band: 'trigger', label: 'Office Trigger', title: 'Front-Desk Staff Issues Certificate', sub: 'POST /api/comms/certificates', detail: 'Creates an Admission, Bonafide, or Transfer Certificate (TC) log.' },
        { band: 'rbac', label: 'RBAC Guard', title: 'requireRole([Principal, Staff])', sub: 'Blocks Student/Parent writes with 403', detail: 'Ensures only authorized office personnel issue official certificates or checkout library books.' },
        { band: 'db', label: 'PostgreSQL Write', title: 'comms_db.office_certificates', sub: 'Records issued_by, class_grade & timestamp', detail: 'Persists permanent certificate audit trail for School OS Enterprise.' }
      ]
    },
    {
      id: 'admissions_orchestrator',
      name: '8. Admissions Enquiry -> 1-Click Enroll',
      subtitle: 'Enquiry + Assessment -> identity-access-service (/register) + finance-billing-service (/invoices) + alerts-notification-service (SSE)',
      role: 'Principal',
      method: 'POST',
      endpoint: '/api/admissions/enquiries',
      body: { studentName: 'Kavya Nair', targetGrade: 'Class 6', guardianName: 'Sri Manoj Nair', guardianPhone: '+91-98800-99111', previousSchool: 'Kendriya Vidyalaya', concessionPct: 10 },
      steps: [
        { band: 'trigger', label: 'CRM Trigger', title: 'Create / Score Admission Enquiry', sub: 'POST /api/admissions/enquiries', detail: 'Captures applicant details, entrance test score, and scholarship percentage.' },
        { band: 'gateway', label: 'Cross-Service Call #1', title: 'Register Student Account', sub: 'POST identity-access-service:4000/register', detail: 'Creates active Student login credentials automatically when /enquiries/:id/enroll fires.' },
        { band: 'rbac', label: 'Cross-Service Call #2', title: 'Generate Term 1 INR Receipt', sub: 'POST finance-billing-service:4003/invoices', detail: 'Calculates Term 1 tuition minus scholarship concession_pct.' },
        { band: 'ai', label: 'Cross-Service Call #3', title: 'Broadcast SSE Welcome Alert', sub: 'POST alerts-notification-service:4007/notifications/publish', detail: 'Pushes real-time enrollment alert via Redis Pub/Sub -> Browser EventSource.' }
      ]
    },
    {
      id: 'hr_payroll_expenses',
      name: '9. Staff Payroll (INR) & Expense Approvals',
      subtitle: 'Salary bands (Basic+HRA+DA-PF) -> Monthly payslips -> NEFT payout + Expense queue',
      role: 'Accountant',
      method: 'GET',
      endpoint: '/api/hr/payroll',
      body: null,
      steps: [
        { band: 'trigger', label: 'Accountant Run', title: 'POST /api/hr/payroll/generate', sub: 'Reads salary_structures in hr_db', detail: 'Generates monthly payslips across Principal, Teachers, Accountant, and Staff idempotently.' },
        { band: 'rbac', label: 'Self-Scope Guard', title: 'Teachers View Own Payslip Only', sub: 'staff_username = decoded.username', detail: 'Blocks horizontal salary snooping with HTTP 403 while Principal/Accountant see full payroll.' },
        { band: 'db', label: 'NEFT Settlement', title: 'PATCH /api/hr/payroll/:id', sub: 'Records UTR payment_ref & paid_at', detail: 'Settles salaries and tracks campus operational expenses.' }
      ]
    },
    {
      id: 'hostel_mess_ops',
      name: '10. Hostel & Mess (Night Roll-Call, Outpass OTP & Canteen Wallet)',
      subtitle: 'Warden night roll-call -> Absent parent SSE alert -> Outpass OTP gate checkout -> Canteen wallet top-up/charge',
      role: 'Staff',
      method: 'POST',
      endpoint: '/api/hostel/rollcalls/bulk',
      body: { blockName: 'Kakatiya Boys Block', session: 'Night', entries: [{ studentId: 'STU-901', studentName: 'Aarav Kumar', status: 'present' }] },
      steps: [
        { band: 'trigger', label: 'HTTP Trigger', title: 'Warden Submits Night Roll-Call', sub: 'POST /api/hostel/rollcalls/bulk', detail: 'Warden (Staff) marks present/absent/on-leave/outing for every boarder in the block.' },
        { band: 'rbac', label: 'RBAC Guard', title: 'requireRole([Principal, Teacher, Staff])', sub: 'Rejects Parent/Student writes with HTTP 403', detail: 'Verifies Bearer JWT role before touching hostel_db.' },
        { band: 'db', label: 'PostgreSQL Write', title: 'Insert hostel_rollcalls + Audit Log', sub: 'hostel_db.hostel_rollcalls & hostel_audit_logs', detail: 'Persists each boarder entry; any absent status publishes a warn alert to alerts-notification-service (Redis -> SSE) for Parents.' },
        { band: 'gateway', label: 'Outpass OTP & Wallet', title: 'POST /outpasses + PATCH /outpasses/:id', sub: '6-digit pickup OTP verified at gate (Checked Out)', detail: 'Parent/Student requests outpass, Principal/Staff auto-approve, gate staff verify otp_code; canteen wallets top-up (UPI) & charge run in SQL transactions with 409 on insufficient balance.' },
        { band: 'ai', label: 'JSON Response', title: 'Return 201 Created Summary', sub: '{ count, rollcalls[] }', detail: 'Click Run Workflow to execute this live call and inspect the real JSON payload.' }
      ]
    }
  ],

  endpoints: [
    // Auth Service
    { svc: 'auth', method: 'GET', path: '/api/auth/health', roles: 'Public', tables: 'identity_db', body: null, desc: 'Database connectivity health check' },
    { svc: 'auth', method: 'POST', path: '/api/auth/login', roles: 'Public (30r/m limit)', tables: 'users, parent_student_links, auth_audit_logs', body: { username: 'rajesh.kumar', password: 'password123' }, desc: 'Authenticate credentials, load multi-child links, issue 8h JWT' },
    { svc: 'auth', method: 'POST', path: '/api/auth/register', roles: 'Public', tables: 'users, parent_student_links', body: { username: 'new.student', password: 'password123', role: 'Student', fullName: 'New Student', grade: 'Class 6' }, desc: 'Create user account with bcryptjs salt hash' },
    { svc: 'auth', method: 'GET', path: '/api/auth/me', roles: 'Any Authenticated JWT', tables: 'users, parent_student_links', body: null, desc: 'Return current user profile + linkedStudentIds' },
    { svc: 'auth', method: 'POST', path: '/api/auth/change-password', roles: 'Any Authenticated JWT', tables: 'users, auth_audit_logs', body: { currentPassword: 'password123', newPassword: 'password123' }, desc: 'Verify current password & update hash' },
    { svc: 'auth', method: 'POST', path: '/api/auth/parent-links', roles: 'Principal', tables: 'parent_student_links', body: { parentUsername: 'rajesh.kumar', studentId: 'STU-404', relation: 'Father' }, desc: 'Link additional child to a Parent login' },
    { svc: 'auth', method: 'GET', path: '/api/auth/users', roles: 'Public / Internal', tables: 'users', body: null, desc: 'Directory lookup (?role=Student&q=aarav&studentId=STU-901)' },
    { svc: 'auth', method: 'PUT', path: '/api/auth/users/14', roles: 'Principal', tables: 'users, auth_audit_logs', body: { section: 'Section A' }, desc: 'Update user profile or reset password' },
    { svc: 'auth', method: 'POST', path: '/api/auth/impersonate', roles: 'Principal', tables: 'users, auth_audit_logs', body: { username: 'rajesh.kumar' }, desc: 'Principal login token retrieval' },
    { svc: 'auth', method: 'POST', path: '/api/auth/users/promote', roles: 'Principal', tables: 'users, auth_audit_logs', body: { userIds: [14], grade: 'Class 9', section: 'Section A' }, desc: 'Bulk promote selected students to next class' },
    { svc: 'auth', method: 'GET', path: '/api/auth/audit', roles: 'Principal', tables: 'auth_audit_logs', body: null, desc: 'Latest 50 auth audit events' },

    // Academic Service
    { svc: 'academic', method: 'GET', path: '/api/academic/health', roles: 'Public', tables: 'academic_db', body: null, desc: 'Academic DB health check' },
    { svc: 'academic', method: 'GET', path: '/api/academic/courses', roles: 'Public', tables: 'courses', body: null, desc: 'List Class 1–10 subjects & seats' },
    { svc: 'academic', method: 'POST', path: '/api/academic/courses', roles: 'Teacher', tables: 'courses', body: { id: 'cls8-math', title: 'Class 8 Mathematics', department: 'Mathematics', schedule: 'Mon/Thu 09:00 AM', studentsCount: 34 }, desc: 'Create subject (Teachers only)' },
    { svc: 'academic', method: 'GET', path: '/api/academic/assignments', roles: 'Public', tables: 'assignments', body: null, desc: 'List homework assignments' },
    { svc: 'academic', method: 'POST', path: '/api/academic/assignments', roles: 'Teacher', tables: 'assignments', body: { courseId: 'cls9-math', title: 'Algebra Worksheet 3', dueDate: '2026-12-20', maxPoints: 25 }, desc: 'Create homework task' },
    { svc: 'academic', method: 'GET', path: '/api/academic/submissions', roles: 'Row-Scoped JWT', tables: 'submissions', body: null, desc: 'Homework submissions (Parent/Student restricted to linkedStudentIds)' },
    { svc: 'academic', method: 'POST', path: '/api/academic/submissions', roles: 'Student, Teacher', tables: 'submissions', body: { assignmentId: 'hw-1', studentId: 'STU-901', studentName: 'Aarav Kumar', content: 'Completed notebook problems 1-10.' }, desc: 'Submit homework answer summary' },
    { svc: 'academic', method: 'GET', path: '/api/academic/grades', roles: 'Row-Scoped JWT', tables: 'grades', body: null, desc: 'Fetch subject marks & approval status (403 on unauthorized studentId)' },
    { svc: 'academic', method: 'POST', path: '/api/academic/grades/bulk', roles: 'Teacher', tables: 'grades, academic_audit_logs', body: { courseId: 'cls9-math', examTerm: 'SA-1', entries: [{ studentId: 'STU-901', studentName: 'Aarav Kumar', score: 94 }] }, desc: 'Bulk class marks entry with auto letter grade' },
    { svc: 'academic', method: 'POST', path: '/api/academic/grades/approve', roles: 'Principal', tables: 'grades, academic_audit_logs', body: { studentId: 'STU-901', lock: true }, desc: 'Principal approves & locks report card grades' },
    { svc: 'academic', method: 'GET', path: '/api/academic/co-scholastic', roles: 'Row-Scoped JWT', tables: 'co_scholastic', body: null, desc: 'Art, Sports, Discipline & Work Education grades' },
    { svc: 'academic', method: 'POST', path: '/api/academic/co-scholastic', roles: 'Teacher, Principal', tables: 'co_scholastic', body: { studentId: 'STU-901', studentName: 'Aarav Kumar', examTerm: 'SA-1', artGrade: 'A+', sportsGrade: 'A+', disciplineGrade: 'A+', workEducation: 'A' }, desc: 'Record co-scholastic report card grades' },
    { svc: 'academic', method: 'GET', path: '/api/academic/recaps', roles: 'Public', tables: 'daily_recaps', body: null, desc: 'Daily classroom topics & homework recaps' },
    { svc: 'academic', method: 'POST', path: '/api/academic/recaps', roles: 'Teacher, Principal', tables: 'daily_recaps', body: { courseId: 'cls9-math', topic: 'Coordinate Geometry Intro', homework: 'Ex 3.2 Q1-4' }, desc: 'Publish daily classroom recap for parents' },
    { svc: 'academic', method: 'GET', path: '/api/academic/syllabus', roles: 'Public', tables: 'syllabus_topics', body: null, desc: 'Chapter-by-chapter syllabus completion %' },
    { svc: 'academic', method: 'POST', path: '/api/academic/syllabus', roles: 'Teacher, Principal', tables: 'syllabus_topics', body: { courseId: 'cls9-math', examTerm: 'SA-2', chapterTitle: 'Ch 4: Linear Graphs', status: 'In Progress', completionPct: 50 }, desc: 'Add syllabus chapter progress' },
    { svc: 'academic', method: 'GET', path: '/api/academic/conduct', roles: 'Row-Scoped JWT', tables: 'student_conduct', body: null, desc: 'Merits, conduct & counselor logs (private notes hidden from Parents)' },
    { svc: 'academic', method: 'GET', path: '/api/academic/compliance/homework-sla', roles: 'Public', tables: 'courses, assignments, submissions', body: null, desc: 'Per-subject ungraded homework SLA tracker' },
    { svc: 'academic', method: 'GET', path: '/api/academic/timetables', roles: 'Public', tables: 'timetables', body: null, desc: 'Weekly Mon–Fri period schedule' },
    { svc: 'academic', method: 'GET', path: '/api/academic/exams', roles: 'Public', tables: 'exams', body: null, desc: 'Upcoming exam timetable & assembly halls' },
    { svc: 'academic', method: 'GET', path: '/api/academic/audit', roles: 'Public', tables: 'academic_audit_logs', body: null, desc: 'Recent grading & curriculum audit logs' },

    // Attendance Service
    { svc: 'attendance', method: 'GET', path: '/api/attendance/health', roles: 'Public', tables: 'attendance_db, Redis', body: null, desc: 'Postgres + Redis health status' },
    { svc: 'attendance', method: 'GET', path: '/api/attendance/classes', roles: 'Public', tables: 'school_classes', body: null, desc: 'Master class list from DB' },
    { svc: 'attendance', method: 'GET', path: '/api/attendance/attendance', roles: 'Row-Scoped JWT', tables: 'attendance_logs', body: null, desc: 'Attendance summary & logs (Parent/Student scoped)' },
    { svc: 'attendance', method: 'GET', path: '/api/attendance/attendance/cls9-math', roles: 'Public', tables: 'Redis -> attendance_logs', body: null, desc: 'Class register with Redis cache-aside (cached: true/false)' },
    { svc: 'attendance', method: 'POST', path: '/api/attendance/attendance/bulk', roles: 'Teacher, Principal', tables: 'attendance_logs, Redis', body: { classId: 'cls9-math', entries: [{ studentId: 'STU-901', studentName: 'Aarav Kumar', status: 'present' }] }, desc: 'Bulk class roll-call & Redis cache invalidation' },
    { svc: 'attendance', method: 'POST', path: '/api/attendance/attendance/qr-checkin', roles: 'Teacher, Principal, Staff', tables: 'attendance_logs, Redis', body: { studentId: 'STU-901', studentName: 'Aarav Kumar', classId: 'cls9-math' }, desc: 'QR Student ID card instant gate check-in' },
    { svc: 'attendance', method: 'GET', path: '/api/attendance/compliance/registry', roles: 'Public', tables: 'school_classes, attendance_logs', body: null, desc: 'Daily teacher roll-call compliance checker' },
    { svc: 'attendance', method: 'GET', path: '/api/attendance/compliance/uninformed-absences', roles: 'Public', tables: 'attendance_logs, leave_requests', body: null, desc: 'Absent students lacking approved/pending leave' },
    { svc: 'attendance', method: 'GET', path: '/api/attendance/ptm-slots', roles: 'Public', tables: 'ptm_slots', body: null, desc: 'Available & booked PTM meeting slots' },
    { svc: 'attendance', method: 'POST', path: '/api/attendance/ptm-slots', roles: 'Teacher, Principal', tables: 'ptm_slots', body: { slotDate: '2026-12-12', slotTime: '12:00 PM', notes: 'PTM Slot - Room 201' }, desc: 'Publish open PTM booking slot' },
    { svc: 'attendance', method: 'GET', path: '/api/attendance/teacher-leaves', roles: 'Public', tables: 'teacher_leaves', body: null, desc: 'Faculty leave requests & substitute assignment status' },
    { svc: 'attendance', method: 'POST', path: '/api/attendance/teacher-leaves', roles: 'Teacher, Principal', tables: 'teacher_leaves', body: { classId: 'cls9-math', leaveDate: '2026-12-10', reason: 'Academic seminar' }, desc: 'Teacher submits leave request' },
    { svc: 'attendance', method: 'GET', path: '/api/attendance/holidays', roles: 'Public', tables: 'school_holidays', body: null, desc: 'Indian academic holiday & event calendar' },
    { svc: 'attendance', method: 'GET', path: '/api/attendance/transport', roles: 'Public', tables: 'transport_routes', body: null, desc: 'School bus routes, drivers & live status' },

    // Billing Service
    { svc: 'billing', method: 'GET', path: '/api/billing/health', roles: 'Public', tables: 'billing_db', body: null, desc: 'Billing DB health check' },
    { svc: 'billing', method: 'GET', path: '/api/billing/invoices', roles: 'Row-Scoped JWT', tables: 'invoices', body: null, desc: 'INR fee receipts + totals (Parent/Student scoped; 403 on other IDs)' },
    { svc: 'billing', method: 'POST', path: '/api/billing/invoices', roles: 'Principal, Accountant', tables: 'invoices', body: { studentId: 'STU-901', studentName: 'Aarav Kumar', term: 'Term 3 Lab Fee', amount: 1800, status: 'Pending' }, desc: 'Generate new INR fee invoice' },
    { svc: 'billing', method: 'GET', path: '/api/billing/fee-structures', roles: 'Public', tables: 'fee_structures', body: null, desc: 'Class 1–10 Tuition, Bus, Exam & Lab fee breakdown' },
    { svc: 'billing', method: 'POST', path: '/api/billing/fee-structures', roles: 'Principal, Accountant', tables: 'fee_structures', body: { classGrade: 'Class 9 (High School)', tuitionFee: 14500, transportFee: 2400, examFee: 1000, labFee: 1200 }, desc: 'Upsert class-wise fee band in INR' },

    // Comms Service
    { svc: 'comms', method: 'GET', path: '/api/comms/health', roles: 'Public', tables: 'comms_db', body: null, desc: 'Comms DB health check' },
    { svc: 'comms', method: 'GET', path: '/api/comms/notices', roles: 'Public', tables: 'notices', body: null, desc: 'School circulars (?target=Parents|Teachers|Students)' },
    { svc: 'comms', method: 'POST', path: '/api/comms/notices', roles: 'Principal, Teacher, Staff', tables: 'notices', body: { title: 'Winter Uniform Circular', target: 'Parents', message: 'Students wear school sweaters starting Monday.' }, desc: 'Broadcast circular notice' },
    { svc: 'comms', method: 'GET', path: '/api/comms/messages', roles: 'Public', tables: 'messages', body: null, desc: 'Parent–Teacher–Principal inbox log' },
    { svc: 'comms', method: 'POST', path: '/api/comms/messages', roles: 'All 6 Roles', tables: 'messages', body: { recipientRole: 'Teacher', recipientUsername: 'ramesh.sharma', subject: 'Query', body: 'Hello Sir' }, desc: 'Send direct school message' },
    { svc: 'comms', method: 'GET', path: '/api/comms/escalations', roles: 'Row-Scoped JWT', tables: 'escalations', body: null, desc: 'Parent→Principal tickets (scoped for Parents/Students)' },
    { svc: 'comms', method: 'GET', path: '/api/comms/library', roles: 'Public', tables: 'library_books', body: null, desc: 'Library book catalog & checkout register' },
    { svc: 'comms', method: 'GET', path: '/api/comms/certificates', roles: 'Public', tables: 'office_certificates', body: null, desc: 'Issued Bonafide, Admission & Transfer Certificates' },
    { svc: 'comms', method: 'POST', path: '/api/comms/certificates', roles: 'Principal, Staff', tables: 'office_certificates', body: { certType: 'Bonafide', studentId: 'STU-901', studentName: 'Aarav Kumar', classGrade: 'Class 9', details: 'Passport Verification' }, desc: 'Issue Bonafide / Admission / TC document' },

    // AI Service
    { svc: 'ai', method: 'GET', path: '/api/ai/health', roles: 'Public', tables: 'ai_db, Ollama :11434', body: null, desc: 'AI DB & active model verification' },
    { svc: 'ai', method: 'POST', path: '/api/ai/generate', roles: 'Any Authenticated JWT / Public', tables: 'Ollama + ai_audit_logs', body: { role: 'Teacher', prompt: 'Create 2 Class 9 Maths MCQ questions on Polynomials.' }, desc: 'PII-redacted LLM inference via local Ollama qwen3.5:4b' },
    { svc: 'ai', method: 'GET', path: '/api/ai/audit', roles: 'Public', tables: 'ai_audit_logs', body: null, desc: 'Immutable AI interaction & safety alert log' },

    // HR & Payroll Service
    { svc: 'hr', method: 'GET', path: '/api/hr/health', roles: 'Public', tables: 'hr_db', body: null, desc: 'HR & Payroll DB health check' },
    { svc: 'hr', method: 'GET', path: '/api/hr/salary-structures', roles: 'Public', tables: 'salary_structures', body: null, desc: 'Role pay bands (Basic + HRA + DA - PF)' },
    { svc: 'hr', method: 'GET', path: '/api/hr/payroll', roles: 'Self-Scoped JWT (All for Principal/Acct)', tables: 'payroll_slips', body: null, desc: 'Monthly INR payslips & disbursement summary' },
    { svc: 'hr', method: 'GET', path: '/api/hr/expenses', roles: 'Public', tables: 'school_expenses', body: null, desc: 'School operational expenses (Lab, Bus Diesel, Utilities)' },

    // Admissions Service
    { svc: 'admissions', method: 'GET', path: '/api/admissions/health', roles: 'Public', tables: 'admissions_db', body: null, desc: 'Admissions DB health check' },
    { svc: 'admissions', method: 'GET', path: '/api/admissions/enquiries', roles: 'Public', tables: 'admission_enquiries', body: null, desc: 'Admissions pipeline by stage & funnel summary' },
    { svc: 'admissions', method: 'POST', path: '/api/admissions/enquiries', roles: 'Public / Staff', tables: 'admission_enquiries', body: { studentName: 'Rhea Verma', targetGrade: 'Class 4', guardianName: 'Sri Deepak Verma', guardianPhone: '+91-98800-77111' }, desc: 'Submit new admission enquiry' },

    // Notification Service
    { svc: 'notify', method: 'GET', path: '/api/notify/health', roles: 'Public', tables: 'notify_db, Redis Pub/Sub', body: null, desc: 'Notification DB + Redis + SSE active client count' },
    { svc: 'notify', method: 'GET', path: '/api/notify/notifications', roles: 'Role/User Filtered JWT', tables: 'notifications', body: null, desc: 'Fetch unread alert notifications' },
    { svc: 'notify', method: 'POST', path: '/api/notify/notifications/publish', roles: 'Principal, Teacher, Staff, Accountant', tables: 'notifications + Redis', body: { title: 'Test Broadcast', message: 'Live Redis -> SSE notification triggered!', severity: 'info', targetRole: 'All' }, desc: 'Persist alert and push via Redis Pub/Sub to SSE clients' }
  ]
};

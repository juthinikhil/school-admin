# School OS Enterprise Architecture
- `identity-access-service` (Port 4000, Host 4100): PostgreSQL `identity_db`. Endpoints: `POST /register`, `POST /login`, `GET /health`, `GET /me`.
- `academics-curriculum-service` (Port 4001, Host 4101): PostgreSQL `academic_db`. Endpoints: `GET /courses`, `POST /courses`, `GET /assignments`, `POST /assignments`, `GET /health`.
- `attendance-campus-service` (Port 4002, Host 4102): PostgreSQL `attendance_db`, Redis (`redis-event-cache`) caching. Endpoints: `POST /attendance/mark`, `GET /attendance/:classId`, `GET /health`.
- Roles: Principal (global), Teacher (classes), Accountant (finance/payroll), Staff (admissions/campus desk), Parent (linked children), Student (self).

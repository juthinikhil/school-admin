const express = require('express');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 4001;
const JWT_SECRET = process.env.JWT_SECRET || 'school-os-enterprise-dev-jwt-secret';
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/academic_db';

const pool = new Pool({ connectionString: DATABASE_URL });

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json());

async function logAudit(actor, actorRole, entity, action, details) {
  try {
    await pool.query(
      'INSERT INTO academic_audit_logs (actor, actor_role, entity, action, details) VALUES ($1, $2, $3, $4, $5)',
      [actor || 'system', actorRole || 'System', entity, action, details]
    );
  } catch {}
}

async function initDb(retries = 10) {
  while (retries > 0) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS courses (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          teacher TEXT NOT NULL,
          department TEXT DEFAULT 'General',
          schedule TEXT DEFAULT 'Mon / Wed 10:00',
          students_count INT DEFAULT 0,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS assignments (
          id TEXT PRIMARY KEY,
          course_id TEXT NOT NULL,
          title TEXT NOT NULL,
          due_date TEXT NOT NULL,
          max_points INT DEFAULT 100,
          description TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS grades (
          id SERIAL PRIMARY KEY,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          course_id TEXT NOT NULL,
          assignment_id TEXT,
          score NUMERIC(5,2) NOT NULL,
          grade_letter TEXT NOT NULL,
          remarks TEXT DEFAULT '',
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        ALTER TABLE grades ADD COLUMN IF NOT EXISTS remarks TEXT DEFAULT '';
        ALTER TABLE grades ADD COLUMN IF NOT EXISTS exam_term TEXT DEFAULT 'SA-1';
        ALTER TABLE grades ADD COLUMN IF NOT EXISTS report_locked BOOLEAN DEFAULT FALSE;
        ALTER TABLE grades ADD COLUMN IF NOT EXISTS approved_by TEXT;

        CREATE TABLE IF NOT EXISTS syllabus_topics (
          id SERIAL PRIMARY KEY,
          course_id TEXT NOT NULL,
          exam_term TEXT DEFAULT 'SA-1',
          chapter_title TEXT NOT NULL,
          status TEXT DEFAULT 'Planned' CHECK (status IN ('Planned', 'In Progress', 'Completed')),
          completion_pct INT DEFAULT 0,
          updated_by TEXT,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS submissions (
          id SERIAL PRIMARY KEY,
          assignment_id TEXT NOT NULL,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          content TEXT NOT NULL,
          score NUMERIC(5,2),
          feedback TEXT DEFAULT '',
          status TEXT DEFAULT 'Submitted',
          submitted_at TIMESTAMPTZ DEFAULT NOW()
        );
        ALTER TABLE submissions ADD COLUMN IF NOT EXISTS score NUMERIC(5,2);
        ALTER TABLE submissions ADD COLUMN IF NOT EXISTS feedback TEXT DEFAULT '';

        CREATE TABLE IF NOT EXISTS daily_recaps (
          id SERIAL PRIMARY KEY,
          course_id TEXT NOT NULL,
          teacher_username TEXT NOT NULL,
          teacher_name TEXT NOT NULL,
          topic TEXT NOT NULL,
          homework TEXT DEFAULT '',
          recap_date TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS student_conduct (
          id SERIAL PRIMARY KEY,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          category TEXT NOT NULL CHECK (category IN ('Merit', 'Conduct', 'Counselor')),
          title TEXT NOT NULL,
          notes TEXT NOT NULL,
          shared_with_parent BOOLEAN DEFAULT TRUE,
          author TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS teacher_observations (
          id SERIAL PRIMARY KEY,
          teacher_username TEXT NOT NULL,
          observer TEXT NOT NULL,
          lesson_plan_status TEXT DEFAULT 'Approved',
          rating NUMERIC(3,1) DEFAULT 4.8,
          notes TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS academic_audit_logs (
          id SERIAL PRIMARY KEY,
          actor TEXT NOT NULL,
          actor_role TEXT NOT NULL,
          entity TEXT NOT NULL,
          action TEXT NOT NULL,
          details TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS timetables (
          id SERIAL PRIMARY KEY,
          day_of_week TEXT NOT NULL CHECK (day_of_week IN ('Monday','Tuesday','Wednesday','Thursday','Friday')),
          period_time TEXT NOT NULL,
          course_id TEXT NOT NULL,
          course_title TEXT NOT NULL,
          teacher TEXT NOT NULL,
          room TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS exams (
          id SERIAL PRIMARY KEY,
          course_id TEXT NOT NULL,
          exam_title TEXT NOT NULL,
          exam_date TEXT NOT NULL,
          room TEXT NOT NULL,
          duration TEXT DEFAULT '2 Hours',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS co_scholastic (
          id SERIAL PRIMARY KEY,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          exam_term TEXT DEFAULT 'SA-1',
          art_grade TEXT DEFAULT 'A',
          sports_grade TEXT DEFAULT 'A',
          discipline_grade TEXT DEFAULT 'A+',
          work_education TEXT DEFAULT 'A',
          remarks TEXT DEFAULT '',
          updated_by TEXT,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS quizzes (
          id SERIAL PRIMARY KEY,
          course_id TEXT NOT NULL,
          title TEXT NOT NULL,
          question_text TEXT NOT NULL,
          options_json JSONB NOT NULL,
          correct_index INTEGER NOT NULL,
          max_points INTEGER DEFAULT 10,
          created_by TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS quiz_attempts (
          id SERIAL PRIMARY KEY,
          quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          selected_index INTEGER NOT NULL,
          is_correct BOOLEAN NOT NULL,
          score INTEGER NOT NULL,
          attempted_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_grades_student ON grades(student_id);
        CREATE INDEX IF NOT EXISTS idx_submissions_student ON submissions(student_id);
        CREATE INDEX IF NOT EXISTS idx_recaps_date ON daily_recaps(recap_date);
      `);
      console.log('Academic DB schema ready');
      return;
    } catch (err) {
      retries -= 1;
      console.error(`Academic DB init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to connect to academic_db');
}

function requireRole(allowedRoles) {
  return (req, res, next) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(401).json({ error: 'Authorization token required' });
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
      if (err) return res.status(403).json({ error: 'Invalid or expired token' });
      if (allowedRoles.length && !allowedRoles.includes(decoded.role)) {
        return res.status(403).json({ error: `Access denied. Required role: ${allowedRoles.join(' or ')}` });
      }
      req.user = decoded;
      next();
    });
  };
}

function resolveStudentScope(req, res, requestedStudentId) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return { restricted: false, studentId: requestedStudentId || null };
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    if (decoded.role === 'Parent' || decoded.role === 'Student') {
      const allowed = Array.isArray(decoded.linkedStudentIds) && decoded.linkedStudentIds.length
        ? decoded.linkedStudentIds
        : (decoded.linkedStudentId ? [decoded.linkedStudentId] : [decoded.username]);
      if (requestedStudentId && !allowed.includes(requestedStudentId)) {
        res.status(403).json({ error: 'Access denied: cannot view another student record' });
        return null;
      }
      return { restricted: true, allowedIds: requestedStudentId ? [requestedStudentId] : allowed };
    }
  } catch {}
  return { restricted: false, studentId: requestedStudentId || null };
}

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'academics-curriculum-service', db: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', service: 'academics-curriculum-service', error: err.message });
  }
});

app.get('/courses', async (req, res) => {
  try {
    const { q } = req.query;
    let query = 'SELECT id, title, teacher, department, schedule, students_count AS "studentsCount", created_at AS "createdAt" FROM courses';
    const params = [];
    if (q && q.trim()) {
      params.push(`%${q.trim().toLowerCase()}%`);
      query += ' WHERE LOWER(title) LIKE $1 OR LOWER(id) LIKE $1 OR LOWER(department) LIKE $1';
    }
    query += ' ORDER BY created_at ASC';
    const result = await pool.query(query, params);
    res.json({ courses: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch courses', details: err.message });
  }
});

app.post('/courses', requireRole(['Teacher']), async (req, res) => {
  try {
    const { id, title, teacher, department, schedule, studentsCount } = req.body || {};
    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Course title is required' });
    }
    const courseId = (id && id.trim().toLowerCase()) || `c-${Date.now().toString().slice(-5)}`;
    const teacherName = (teacher && teacher.trim()) || req.user.fullName || req.user.username;
    const result = await pool.query(
      `INSERT INTO courses (id, title, teacher, department, schedule, students_count)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, title, teacher, department, schedule, students_count AS "studentsCount", created_at AS "createdAt"`,
      [courseId, title.trim(), teacherName, department || 'General', schedule || 'TBD', Number(studentsCount) || 0]
    );
    await logAudit(req.user.username, req.user.role, 'Course', 'CREATE', `Created course ${courseId}: ${title.trim()}`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Course ID already exists' });
    res.status(500).json({ error: 'Failed to create course', details: err.message });
  }
});

app.put('/courses/:id', requireRole(['Teacher']), async (req, res) => {
  try {
    const { title, teacher, department, schedule, studentsCount } = req.body || {};
    const result = await pool.query(
      `UPDATE courses
       SET title = COALESCE($1, title),
           teacher = COALESCE($2, teacher),
           department = COALESCE($3, department),
           schedule = COALESCE($4, schedule),
           students_count = COALESCE($5, students_count)
       WHERE id = $6
       RETURNING id, title, teacher, department, schedule, students_count AS "studentsCount", created_at AS "createdAt"`,
      [title || null, teacher || null, department || null, schedule || null, studentsCount !== undefined ? Number(studentsCount) : null, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Course not found' });
    await logAudit(req.user.username, req.user.role, 'Course', 'UPDATE', `Updated course ${req.params.id}`);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update course', details: err.message });
  }
});

app.delete('/courses/:id', requireRole(['Teacher']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM courses WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Course not found' });
    await logAudit(req.user.username, req.user.role, 'Course', 'DELETE', `Deleted course ${req.params.id}`);
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete course', details: err.message });
  }
});

app.get('/assignments', async (req, res) => {
  try {
    const { courseId } = req.query;
    let query = 'SELECT id, course_id AS "courseId", title, due_date AS "dueDate", max_points AS "maxPoints", description, created_at AS "createdAt" FROM assignments';
    const params = [];
    if (courseId) {
      query += ' WHERE course_id = $1';
      params.push(courseId);
    }
    query += ' ORDER BY due_date ASC, created_at DESC';
    const result = await pool.query(query, params);
    res.json({ assignments: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch assignments', details: err.message });
  }
});

app.post('/assignments', requireRole(['Teacher']), async (req, res) => {
  try {
    const { courseId, title, dueDate, maxPoints, description } = req.body || {};
    if (!courseId || !title || !dueDate) {
      return res.status(400).json({ error: 'courseId, title, and dueDate are required' });
    }
    const id = `asgn-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`;
    const result = await pool.query(
      `INSERT INTO assignments (id, course_id, title, due_date, max_points, description)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, course_id AS "courseId", title, due_date AS "dueDate", max_points AS "maxPoints", description, created_at AS "createdAt"`,
      [id, courseId.trim(), title.trim(), dueDate.trim(), Number(maxPoints) || 100, description || '']
    );
    await logAudit(req.user.username, req.user.role, 'Assignment', 'CREATE', `Published ${title.trim()} (${courseId})`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create assignment', details: err.message });
  }
});

app.put('/assignments/:id', requireRole(['Teacher']), async (req, res) => {
  try {
    const { courseId, title, dueDate, maxPoints, description } = req.body || {};
    const result = await pool.query(
      `UPDATE assignments
       SET course_id = COALESCE($1, course_id),
           title = COALESCE($2, title),
           due_date = COALESCE($3, due_date),
           max_points = COALESCE($4, max_points),
           description = COALESCE($5, description)
       WHERE id = $6
       RETURNING id, course_id AS "courseId", title, due_date AS "dueDate", max_points AS "maxPoints", description, created_at AS "createdAt"`,
      [courseId || null, title || null, dueDate || null, maxPoints !== undefined ? Number(maxPoints) : null, description !== undefined ? description : null, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Assignment not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update assignment', details: err.message });
  }
});

app.delete('/assignments/:id', requireRole(['Teacher']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM assignments WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Assignment not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete assignment', details: err.message });
  }
});

app.get('/submissions', async (req, res) => {
  try {
    const { assignmentId, studentId } = req.query;
    const scope = resolveStudentScope(req, res, studentId);
    if (!scope) return;
    const clauses = [];
    const params = [];
    if (assignmentId) { params.push(assignmentId); clauses.push(`assignment_id = $${params.length}`); }
    if (scope.restricted) { params.push(scope.allowedIds); clauses.push(`student_id = ANY($${params.length}::text[])`); }
    else if (scope.studentId) { params.push(scope.studentId); clauses.push(`student_id = $${params.length}`); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, assignment_id AS "assignmentId", student_id AS "studentId", student_name AS "studentName", content, score::float AS score, feedback, status, submitted_at AS "submittedAt"
       FROM submissions ${where} ORDER BY submitted_at DESC`,
      params
    );
    res.json({ submissions: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch submissions', details: err.message });
  }
});

app.post('/submissions', requireRole(['Student', 'Teacher']), async (req, res) => {
  try {
    const { assignmentId, studentId, studentName, content } = req.body || {};
    if (!assignmentId || !content) return res.status(400).json({ error: 'assignmentId and content are required' });
    const sId = req.user.role === 'Student'
      ? (req.user.linkedStudentId || req.user.username)
      : ((studentId && studentId.trim()) || req.user.username);
    const sName = (studentName && studentName.trim()) || req.user.fullName || req.user.username;
    const result = await pool.query(
      `INSERT INTO submissions (assignment_id, student_id, student_name, content, status)
       VALUES ($1, $2, $3, $4, 'Submitted')
       RETURNING id, assignment_id AS "assignmentId", student_id AS "studentId", student_name AS "studentName", content, score::float AS score, feedback, status, submitted_at AS "submittedAt"`,
      [assignmentId.trim(), sId, sName, content.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit assignment', details: err.message });
  }
});

app.patch('/submissions/:id', requireRole(['Teacher']), async (req, res) => {
  try {
    const { score, feedback, status } = req.body || {};
    const numScore = score !== undefined && score !== '' ? Number(score) : null;
    const result = await pool.query(
      `UPDATE submissions
       SET score = COALESCE($1, score),
           feedback = COALESCE($2, feedback),
           status = COALESCE($3, 'Graded')
       WHERE id = $4
       RETURNING id, assignment_id AS "assignmentId", student_id AS "studentId", student_name AS "studentName", content, score::float AS score, feedback, status, submitted_at AS "submittedAt"`,
      [numScore, feedback !== undefined ? feedback : null, status || 'Graded', req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Submission not found' });
    const sub = result.rows[0];
    await logAudit(req.user.username, req.user.role, 'Submission', 'GRADE', `Graded submission #${sub.id} for ${sub.studentId} (${sub.score ?? 'N/A'})`);
    res.json(sub);
  } catch (err) {
    res.status(500).json({ error: 'Failed to grade submission', details: err.message });
  }
});

app.get('/grades', async (req, res) => {
  try {
    const { studentId, courseId } = req.query;
    const scope = resolveStudentScope(req, res, studentId);
    if (!scope) return;
    const clauses = [];
    const params = [];
    if (scope.restricted) { params.push(scope.allowedIds); clauses.push(`student_id = ANY($${params.length}::text[])`); }
    else if (scope.studentId) { params.push(scope.studentId); clauses.push(`student_id = $${params.length}`); }
    if (courseId) { params.push(courseId); clauses.push(`course_id = $${params.length}`); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, student_id AS "studentId", student_name AS "studentName", course_id AS "courseId", assignment_id AS "assignmentId",
              exam_term AS "examTerm", score::float AS score, grade_letter AS "gradeLetter", remarks,
              report_locked AS "reportLocked", approved_by AS "approvedBy", updated_at AS "updatedAt"
       FROM grades ${where} ORDER BY updated_at DESC`,
      params
    );
    res.json({ grades: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch grades', details: err.message });
  }
});

function computeGradeLetter(numScore) {
  return numScore >= 95 ? 'A+' : numScore >= 90 ? 'A' : numScore >= 85 ? 'B+' : numScore >= 80 ? 'B' : numScore >= 70 ? 'C' : 'D';
}

app.post('/grades', requireRole(['Teacher']), async (req, res) => {
  try {
    const { studentId, studentName, courseId, assignmentId, examTerm, score, gradeLetter, remarks } = req.body || {};
    if (!studentId || !courseId || score === undefined) return res.status(400).json({ error: 'studentId, courseId, and score are required' });
    const numScore = Number(score);
    if (Number.isNaN(numScore) || numScore < 0 || numScore > 100) return res.status(400).json({ error: 'score must be between 0 and 100' });
    const computedLetter = gradeLetter || computeGradeLetter(numScore);
    const result = await pool.query(
      `INSERT INTO grades (student_id, student_name, course_id, assignment_id, exam_term, score, grade_letter, remarks)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, student_id AS "studentId", student_name AS "studentName", course_id AS "courseId", assignment_id AS "assignmentId", exam_term AS "examTerm", score::float AS score, grade_letter AS "gradeLetter", remarks, report_locked AS "reportLocked", approved_by AS "approvedBy", updated_at AS "updatedAt"`,
      [studentId.trim(), studentName || studentId, courseId.trim(), assignmentId || null, examTerm || 'SA-1', numScore, computedLetter, remarks || '']
    );
    await logAudit(req.user.username, req.user.role, 'Grade', 'CREATE', `Recorded ${numScore}% (${computedLetter}) for ${studentId} in ${courseId}`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save grade', details: err.message });
  }
});

app.post('/grades/bulk', requireRole(['Teacher']), async (req, res) => {
  try {
    const { courseId, examTerm, entries } = req.body || {};
    if (!courseId || !Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ error: 'courseId and entries array are required' });
    }
    const term = (examTerm && examTerm.trim()) || 'SA-1';
    const saved = [];
    for (const item of entries) {
      const numScore = Number(item.score);
      if (!item.studentId || Number.isNaN(numScore) || numScore < 0 || numScore > 100) continue;
      const letter = computeGradeLetter(numScore);
      const r = await pool.query(
        `INSERT INTO grades (student_id, student_name, course_id, exam_term, score, grade_letter, remarks)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, student_id AS "studentId", student_name AS "studentName", course_id AS "courseId", exam_term AS "examTerm", score::float AS score, grade_letter AS "gradeLetter", remarks`,
        [item.studentId.trim(), item.studentName || item.studentId, courseId.trim(), term, numScore, letter, item.remarks || '']
      );
      saved.push(r.rows[0]);
    }
    await logAudit(req.user.username, req.user.role, 'Grade', 'BULK_CREATE', `Saved ${saved.length} marks for ${courseId} (${term})`);
    res.status(201).json({ count: saved.length, grades: saved });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save bulk marks', details: err.message });
  }
});

app.post('/grades/approve', requireRole(['Principal']), async (req, res) => {
  try {
    const { studentId, courseId, examTerm, lock } = req.body || {};
    const clauses = [];
    const params = [];
    if (studentId) { params.push(studentId); clauses.push(`student_id = $${params.length}`); }
    if (courseId) { params.push(courseId); clauses.push(`course_id = $${params.length}`); }
    if (examTerm) { params.push(examTerm); clauses.push(`exam_term = $${params.length}`); }
    const shouldLock = lock !== false;
    params.push(shouldLock);
    const lockIdx = params.length;
    params.push(shouldLock ? (req.user.fullName || req.user.username) : null);
    const appIdx = params.length;
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `UPDATE grades SET report_locked = $${lockIdx}, approved_by = $${appIdx}, updated_at = NOW() ${where} RETURNING id`,
      params
    );
    await logAudit(req.user.username, req.user.role, 'ReportCard', shouldLock ? 'APPROVE_LOCK' : 'UNLOCK', `${shouldLock ? 'Approved' : 'Unlocked'} ${result.rows.length} grade entries`);
    res.json({ updatedCount: result.rows.length, locked: shouldLock });
  } catch (err) {
    res.status(500).json({ error: 'Failed to approve report cards', details: err.message });
  }
});

app.put('/grades/:id', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { studentId, studentName, courseId, score, gradeLetter, remarks } = req.body || {};
    const prev = await pool.query('SELECT score::float AS score, student_id AS "studentId", course_id AS "courseId", report_locked AS "reportLocked" FROM grades WHERE id = $1', [req.params.id]);
    if (prev.rows.length === 0) return res.status(404).json({ error: 'Grade not found' });
    if (prev.rows[0].reportLocked && req.user.role !== 'Principal') {
      return res.status(403).json({ error: 'Report card is Principal-locked; unlock before editing marks' });
    }

    const numScore = score !== undefined ? Number(score) : null;
    if (numScore !== null && (Number.isNaN(numScore) || numScore < 0 || numScore > 100)) return res.status(400).json({ error: 'score must be between 0 and 100' });
    const computedLetter = gradeLetter || (numScore !== null ? computeGradeLetter(numScore) : null);
    const result = await pool.query(
      `UPDATE grades
       SET student_id = COALESCE($1, student_id),
           student_name = COALESCE($2, student_name),
           course_id = COALESCE($3, course_id),
           score = COALESCE($4, score),
           grade_letter = COALESCE($5, grade_letter),
           remarks = COALESCE($6, remarks),
           updated_at = NOW()
       WHERE id = $7
       RETURNING id, student_id AS "studentId", student_name AS "studentName", course_id AS "courseId", assignment_id AS "assignmentId", score::float AS score, grade_letter AS "gradeLetter", remarks, updated_at AS "updatedAt"`,
      [studentId || null, studentName || null, courseId || null, numScore, computedLetter, remarks !== undefined ? remarks : null, req.params.id]
    );
    await logAudit(req.user.username, req.user.role, 'Grade', 'UPDATE', `Changed ${prev.rows[0].studentId} (${prev.rows[0].courseId}) score ${prev.rows[0].score} -> ${result.rows[0].score}`);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update grade', details: err.message });
  }
});

app.delete('/grades/:id', requireRole(['Teacher']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM grades WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Grade not found' });
    await logAudit(req.user.username, req.user.role, 'Grade', 'DELETE', `Deleted grade #${req.params.id}`);
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete grade', details: err.message });
  }
});

// Daily Classroom Recaps (Teacher -> Parent Transparency)
app.get('/recaps', async (req, res) => {
  try {
    const { courseId, date } = req.query;
    const clauses = [];
    const params = [];
    if (courseId) { params.push(courseId); clauses.push(`course_id = $${params.length}`); }
    if (date) { params.push(date); clauses.push(`recap_date = $${params.length}`); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, course_id AS "courseId", teacher_username AS "teacherUsername", teacher_name AS "teacherName",
              topic, homework, recap_date AS "recapDate", created_at AS "createdAt"
       FROM daily_recaps ${where} ORDER BY recap_date DESC, id DESC LIMIT 60`,
      params
    );
    res.json({ recaps: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch daily recaps', details: err.message });
  }
});

app.post('/recaps', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { courseId, topic, homework, recapDate } = req.body || {};
    if (!courseId || !topic) return res.status(400).json({ error: 'courseId and topic are required' });
    const d = (recapDate && recapDate.trim()) || new Date().toISOString().split('T')[0];
    const result = await pool.query(
      `INSERT INTO daily_recaps (course_id, teacher_username, teacher_name, topic, homework, recap_date)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, course_id AS "courseId", teacher_username AS "teacherUsername", teacher_name AS "teacherName", topic, homework, recap_date AS "recapDate", created_at AS "createdAt"`,
      [courseId.trim(), req.user.username, req.user.fullName || req.user.username, topic.trim(), homework || '', d]
    );
    await logAudit(req.user.username, req.user.role, 'DailyRecap', 'CREATE', `Posted daily recap for ${courseId}`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create recap', details: err.message });
  }
});

app.delete('/recaps/:id', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM daily_recaps WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Recap not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete recap', details: err.message });
  }
});

// Student Conduct, Merits & Counselor Notes (360° Student Dossier)
app.get('/conduct', async (req, res) => {
  try {
    const { studentId, includePrivate } = req.query;
    const scope = resolveStudentScope(req, res, studentId);
    if (!scope) return;
    const clauses = [];
    const params = [];
    if (scope.restricted) { params.push(scope.allowedIds); clauses.push(`student_id = ANY($${params.length}::text[])`); }
    else if (scope.studentId) { params.push(scope.studentId); clauses.push(`student_id = $${params.length}`); }
    if (includePrivate !== 'true' || scope.restricted) { clauses.push('shared_with_parent = TRUE'); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, student_id AS "studentId", student_name AS "studentName", category, title, notes,
              shared_with_parent AS "sharedWithParent", author, created_at AS "createdAt"
       FROM student_conduct ${where} ORDER BY id DESC`,
      params
    );
    res.json({ records: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch conduct records', details: err.message });
  }
});

app.post('/conduct', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { studentId, studentName, category, title, notes, sharedWithParent } = req.body || {};
    if (!studentId || !title || !notes) return res.status(400).json({ error: 'studentId, title, and notes are required' });
    const cat = ['Merit', 'Conduct', 'Counselor'].includes(category) ? category : 'Merit';
    const result = await pool.query(
      `INSERT INTO student_conduct (student_id, student_name, category, title, notes, shared_with_parent, author)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, student_id AS "studentId", student_name AS "studentName", category, title, notes, shared_with_parent AS "sharedWithParent", author, created_at AS "createdAt"`,
      [studentId.trim(), studentName || studentId, cat, title.trim(), notes.trim(), sharedWithParent !== false, req.user.fullName || req.user.username]
    );
    await logAudit(req.user.username, req.user.role, 'Conduct', 'CREATE', `Added ${cat} entry for ${studentId}: ${title.trim()}`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save conduct record', details: err.message });
  }
});

app.delete('/conduct/:id', requireRole(['Principal', 'Teacher']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM student_conduct WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Record not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete conduct record', details: err.message });
  }
});

// Teacher Oversight & Observation Logs (Principal)
app.get('/teacher-oversight', async (req, res) => {
  try {
    const { teacherUsername } = req.query;
    let query = `SELECT id, teacher_username AS "teacherUsername", observer, lesson_plan_status AS "lessonPlanStatus", rating::float AS rating, notes, created_at AS "createdAt"
                 FROM teacher_observations`;
    const params = [];
    if (teacherUsername) { params.push(teacherUsername); query += ' WHERE teacher_username = $1'; }
    query += ' ORDER BY id DESC';
    const result = await pool.query(query, params);
    res.json({ observations: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load teacher oversight', details: err.message });
  }
});

app.post('/teacher-oversight', requireRole(['Principal']), async (req, res) => {
  try {
    const { teacherUsername, lessonPlanStatus, rating, notes } = req.body || {};
    if (!teacherUsername || !notes) return res.status(400).json({ error: 'teacherUsername and notes are required' });
    const result = await pool.query(
      `INSERT INTO teacher_observations (teacher_username, observer, lesson_plan_status, rating, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, teacher_username AS "teacherUsername", observer, lesson_plan_status AS "lessonPlanStatus", rating::float AS rating, notes, created_at AS "createdAt"`,
      [teacherUsername.trim(), req.user.fullName || req.user.username, lessonPlanStatus || 'Approved', Number(rating) || 4.8, notes.trim()]
    );
    await logAudit(req.user.username, req.user.role, 'TeacherOversight', 'CREATE', `Logged observation for @${teacherUsername}`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save teacher observation', details: err.message });
  }
});

// Principal Homework & Grading SLA Tracker
app.get('/compliance/homework-sla', async (req, res) => {
  try {
    const [cRes, aRes, sRes] = await Promise.all([
      pool.query('SELECT id, title, teacher, students_count AS "studentsCount" FROM courses ORDER BY id ASC'),
      pool.query('SELECT id, course_id AS "courseId" FROM assignments'),
      pool.query('SELECT id, assignment_id AS "assignmentId", status FROM submissions')
    ]);

    const rows = cRes.rows.map((c) => {
      const courseAssigns = aRes.rows.filter((a) => a.courseId === c.id);
      const assignIds = new Set(courseAssigns.map((a) => a.id));
      const subs = sRes.rows.filter((s) => assignIds.has(s.assignmentId));
      const ungraded = subs.filter((s) => s.status !== 'Graded').length;
      return {
        courseId: c.id,
        courseTitle: c.title,
        teacher: c.teacher,
        assignmentsCount: courseAssigns.length,
        submissionsCount: subs.length,
        ungradedCount: ungraded,
        slaStatus: ungraded === 0 ? 'On Track' : 'Pending Grading'
      };
    });
    res.json({ sla: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute homework SLA', details: err.message });
  }
});

app.get('/audit', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, actor, actor_role AS "actorRole", entity, action, details, created_at AS "createdAt" FROM academic_audit_logs ORDER BY id DESC LIMIT 60'
    );
    res.json({ logs: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch academic audit logs', details: err.message });
  }
});

// Weekly Class Timetable & Exam Schedule
app.get('/timetables', async (req, res) => {
  try {
    const { day } = req.query;
    let query = 'SELECT id, day_of_week AS "dayOfWeek", period_time AS "periodTime", course_id AS "courseId", course_title AS "courseTitle", teacher, room FROM timetables';
    const params = [];
    if (day) { params.push(day); query += ' WHERE day_of_week = $1'; }
    query += ' ORDER BY id ASC';
    const result = await pool.query(query, params);
    res.json({ timetables: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch timetables', details: err.message });
  }
});

app.post('/timetables', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { dayOfWeek, periodTime, courseId, courseTitle, teacher, room } = req.body || {};
    if (!dayOfWeek || !periodTime || !courseId || !courseTitle) {
      return res.status(400).json({ error: 'dayOfWeek, periodTime, courseId, and courseTitle are required' });
    }
    const result = await pool.query(
      `INSERT INTO timetables (day_of_week, period_time, course_id, course_title, teacher, room)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, day_of_week AS "dayOfWeek", period_time AS "periodTime", course_id AS "courseId", course_title AS "courseTitle", teacher, room`,
      [dayOfWeek.trim(), periodTime.trim(), courseId.trim(), courseTitle.trim(), teacher || req.user.fullName || 'Faculty', room || 'Room 101']
    );
    await logAudit(req.user.username, req.user.role, 'Timetable', 'CREATE', `Added ${courseId} on ${dayOfWeek} at ${periodTime}`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save timetable slot', details: err.message });
  }
});

app.delete('/timetables/:id', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM timetables WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Timetable slot not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete timetable slot', details: err.message });
  }
});

app.get('/exams', async (req, res) => {
  try {
    const result = await pool.query('SELECT id, course_id AS "courseId", exam_title AS "examTitle", exam_date AS "examDate", room, duration FROM exams ORDER BY exam_date ASC');
    res.json({ exams: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch exams', details: err.message });
  }
});

app.post('/exams', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { courseId, examTitle, examDate, room, duration } = req.body || {};
    if (!courseId || !examTitle || !examDate) return res.status(400).json({ error: 'courseId, examTitle, and examDate are required' });
    const result = await pool.query(
      `INSERT INTO exams (course_id, exam_title, exam_date, room, duration)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING id, course_id AS "courseId", exam_title AS "examTitle", exam_date AS "examDate", room, duration`,
      [courseId.trim(), examTitle.trim(), examDate.trim(), room || 'Main Hall', duration || '2 Hours']
    );
    await logAudit(req.user.username, req.user.role, 'Exam', 'CREATE', `Scheduled ${examTitle.trim()} on ${examDate}`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to schedule exam', details: err.message });
  }
});

app.delete('/exams/:id', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM exams WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Exam not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete exam', details: err.message });
  }
});

// Syllabus & Portion Completion Tracker
app.get('/syllabus', async (req, res) => {
  try {
    const { courseId } = req.query;
    let query = `SELECT id, course_id AS "courseId", exam_term AS "examTerm", chapter_title AS "chapterTitle", status, completion_pct AS "completionPct", updated_by AS "updatedBy", updated_at AS "updatedAt" FROM syllabus_topics`;
    const params = [];
    if (courseId) { params.push(courseId); query += ' WHERE course_id = $1'; }
    query += ' ORDER BY id ASC';
    const result = await pool.query(query, params);
    res.json({ topics: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load syllabus', details: err.message });
  }
});

app.post('/syllabus', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { courseId, examTerm, chapterTitle, status, completionPct } = req.body || {};
    if (!courseId || !chapterTitle) return res.status(400).json({ error: 'courseId and chapterTitle are required' });
    const cleanStatus = ['Planned', 'In Progress', 'Completed'].includes(status) ? status : 'Planned';
    const pct = cleanStatus === 'Completed' ? 100 : Math.min(100, Math.max(0, Number(completionPct ?? 0)));
    const result = await pool.query(
      `INSERT INTO syllabus_topics (course_id, exam_term, chapter_title, status, completion_pct, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, course_id AS "courseId", exam_term AS "examTerm", chapter_title AS "chapterTitle", status, completion_pct AS "completionPct", updated_by AS "updatedBy"`,
      [courseId.trim(), examTerm || 'SA-1', chapterTitle.trim(), cleanStatus, pct, req.user.fullName || req.user.username]
    );
    await logAudit(req.user.username, req.user.role, 'Syllabus', 'CREATE', `${courseId}: ${chapterTitle} (${cleanStatus})`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create syllabus topic', details: err.message });
  }
});

app.patch('/syllabus/:id', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { status, completionPct } = req.body || {};
    const cleanStatus = status && ['Planned', 'In Progress', 'Completed'].includes(status) ? status : null;
    const pct = cleanStatus === 'Completed' ? 100 : (completionPct !== undefined ? Math.min(100, Math.max(0, Number(completionPct))) : null);
    const result = await pool.query(
      `UPDATE syllabus_topics
       SET status = COALESCE($1, status),
           completion_pct = COALESCE($2, completion_pct),
           updated_by = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, course_id AS "courseId", exam_term AS "examTerm", chapter_title AS "chapterTitle", status, completion_pct AS "completionPct", updated_by AS "updatedBy"`,
      [cleanStatus, pct, req.user.fullName || req.user.username, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Syllabus topic not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update syllabus', details: err.message });
  }
});

app.delete('/syllabus/:id', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM syllabus_topics WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Syllabus topic not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete syllabus topic', details: err.message });
  }
});

// Co-Scholastic Assessment (Art, Sports, Discipline, Work Education)
app.get('/co-scholastic', async (req, res) => {
  try {
    const { studentId } = req.query;
    const scope = resolveStudentScope(req, res, studentId);
    if (!scope) return;
    const clauses = [];
    const params = [];
    if (scope.restricted) { params.push(scope.allowedIds); clauses.push(`student_id = ANY($${params.length}::text[])`); }
    else if (scope.studentId) { params.push(scope.studentId); clauses.push(`student_id = $${params.length}`); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, student_id AS "studentId", student_name AS "studentName", exam_term AS "examTerm",
              art_grade AS "artGrade", sports_grade AS "sportsGrade", discipline_grade AS "disciplineGrade",
              work_education AS "workEducation", remarks, updated_by AS "updatedBy"
       FROM co_scholastic ${where} ORDER BY id DESC`,
      params
    );
    res.json({ records: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch co-scholastic records', details: err.message });
  }
});

app.post('/co-scholastic', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { studentId, studentName, examTerm, artGrade, sportsGrade, disciplineGrade, workEducation, remarks } = req.body || {};
    if (!studentId) return res.status(400).json({ error: 'studentId is required' });
    const result = await pool.query(
      `INSERT INTO co_scholastic (student_id, student_name, exam_term, art_grade, sports_grade, discipline_grade, work_education, remarks, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, student_id AS "studentId", student_name AS "studentName", exam_term AS "examTerm",
                 art_grade AS "artGrade", sports_grade AS "sportsGrade", discipline_grade AS "disciplineGrade",
                 work_education AS "workEducation", remarks, updated_by AS "updatedBy"`,
      [studentId.trim(), studentName || studentId, examTerm || 'SA-1', artGrade || 'A', sportsGrade || 'A', disciplineGrade || 'A+', workEducation || 'A', remarks || '', req.user.fullName || req.user.username]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save co-scholastic rating', details: err.message });
  }
});

// Weighted CBSE Cumulative Transcript (FA-1 20% + SA-1 30% + SA-2 50%)
app.get('/transcript', async (req, res) => {
  try {
    const { studentId } = req.query;
    const scope = resolveStudentScope(req, res, studentId);
    if (!scope) return;
    const targetId = scope.restricted ? scope.allowedIds[0] : (scope.studentId || 'STU-901');
    const gRes = await pool.query(
      `SELECT course_id AS "courseId", exam_term AS "examTerm", score::float AS score, grade_letter AS "gradeLetter", report_locked AS "reportLocked"
       FROM grades WHERE student_id = $1 ORDER BY course_id, id`,
      [targetId]
    );
    const bySubject = new Map();
    for (const g of gRes.rows) {
      if (!bySubject.has(g.courseId)) bySubject.set(g.courseId, { courseId: g.courseId, terms: {} });
      bySubject.get(g.courseId).terms[g.examTerm || 'SA-1'] = Number(g.score);
    }
    const subjects = Array.from(bySubject.values()).map((s) => {
      const fa1 = s.terms['FA-1'] ?? s.terms['SA-1'] ?? 0;
      const sa1 = s.terms['SA-1'] ?? fa1;
      const sa2 = s.terms['SA-2'] ?? s.terms['Pre-Board'] ?? sa1;
      const weighted = Math.round(fa1 * 0.2 + sa1 * 0.3 + sa2 * 0.5);
      const gradeLetter = weighted >= 95 ? 'A+' : weighted >= 90 ? 'A' : weighted >= 80 ? 'B+' : weighted >= 70 ? 'B' : weighted >= 60 ? 'C' : 'D';
      return { courseId: s.courseId, fa1, sa1, sa2, weightedScore: weighted, gradeLetter };
    });
    const overallPct = subjects.length ? Math.round(subjects.reduce((a, x) => a + x.weightedScore, 0) / subjects.length) : 0;
    const gpa = Number((overallPct / 9.5).toFixed(2));
    res.json({ studentId: targetId, subjects, overallPct, cgpa: Math.min(10, gpa) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute transcript', details: err.message });
  }
});

// Online MCQ Quizzes & Student Practice Attempts
app.get('/quizzes', async (req, res) => {
  try {
    const scope = resolveStudentScope(req, res, null);
    if (!scope) return;
    const hideAnswers = scope.restricted;
    const qRes = await pool.query(
      `SELECT id, course_id AS "courseId", title, question_text AS "questionText", options_json AS options,
              ${hideAnswers ? 'NULL::int' : 'correct_index'} AS "correctIndex", max_points AS "maxPoints", created_by AS "createdBy", created_at AS "createdAt"
       FROM quizzes ORDER BY id DESC`
    );
    const attRes = await pool.query(
      `SELECT id, quiz_id AS "quizId", student_id AS "studentId", student_name AS "studentName",
              selected_index AS "selectedIndex", is_correct AS "isCorrect", score, attempted_at AS "attemptedAt"
       FROM quiz_attempts ORDER BY id DESC LIMIT 100`
    );
    res.json({ quizzes: qRes.rows, attempts: attRes.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch quizzes', details: err.message });
  }
});

app.post('/quizzes', requireRole(['Teacher', 'Principal']), async (req, res) => {
  try {
    const { courseId, title, questionText, options, correctIndex = 0, maxPoints = 10 } = req.body || {};
    if (!courseId || !title || !questionText || !Array.isArray(options) || options.length < 2) {
      return res.status(400).json({ error: 'courseId, title, questionText, and at least 2 options are required' });
    }
    const result = await pool.query(
      `INSERT INTO quizzes (course_id, title, question_text, options_json, correct_index, max_points, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, course_id AS "courseId", title, question_text AS "questionText", options_json AS options, correct_index AS "correctIndex", max_points AS "maxPoints"`,
      [courseId.trim(), title.trim(), questionText.trim(), JSON.stringify(options), Number(correctIndex) || 0, Number(maxPoints) || 10, req.user.fullName || req.user.username]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create quiz', details: err.message });
  }
});

app.post('/quizzes/:id/attempt', requireRole(['Student', 'Teacher']), async (req, res) => {
  try {
    const { selectedIndex } = req.body || {};
    const qRes = await pool.query('SELECT id, correct_index, max_points FROM quizzes WHERE id = $1', [req.params.id]);
    if (qRes.rows.length === 0) return res.status(404).json({ error: 'Quiz not found' });
    const qz = qRes.rows[0];
    const sel = Number(selectedIndex);
    const isCorrect = sel === Number(qz.correct_index);
    const score = isCorrect ? Number(qz.max_points) : 0;
    const stuId = req.user.linkedStudentId || req.user.username;
    const ins = await pool.query(
      `INSERT INTO quiz_attempts (quiz_id, student_id, student_name, selected_index, is_correct, score)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, quiz_id AS "quizId", student_id AS "studentId", selected_index AS "selectedIndex", is_correct AS "isCorrect", score`,
      [qz.id, stuId, req.user.fullName || req.user.username, sel, isCorrect, score]
    );
    res.status(201).json(ins.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit quiz attempt', details: err.message });
  }
});

app.use((err, req, res, next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => console.log(`Academic Service on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

-- Rich Warangal, Hanamkonda & Kazipet School Dataset (620+ students, 650+ grades, 650+ attendance logs, 640+ invoices, 3,200+ total rows)
-- Executed after seed.sql via ./database/reseed-enterprise.sh

\connect identity_db;

-- 620 Warangal / Hanamkonda / Kazipet Students across Class 1–10 (STU-1101 .. STU-1720)
INSERT INTO users (
  username, password_hash, full_name, role, email, grade,
  linked_student_id, admission_no, section, blood_group,
  guardian_phone, medical_notes, homeroom_class
)
SELECT
  'stu.bulk.' || i,
  '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG',
  (ARRAY[
    'Aarav','Vivaan','Aditya','Vihaan','Arjun','Sai Kiran','Reyansh','Karthikeya','Krishna','Ishaan',
    'Rishabh','Siddharth','Pranav','Nikhil','Harsha','Ananya','Diya','Saanvi','Aadhya','Kiara',
    'Myra','Anvi','Riya','Navya','Sahasra','Niharika','Tanvi','Vaishnavi','Hasini','Charvi'
  ])[1 + ((i - 1) % 30)] || ' ' ||
  (ARRAY[
    'Reddy','Rao','Goud','Naidu','Chary','Kothapalli','Gundlapalli','Vangapally','Mudiraj','Yadav',
    'Nalla','Chinthala','Polishetty','Bandi','Katakam','Marri','Kandula','Deshpande','Kulkarni','Sharma',
    'Varma','Begum','Prasad','Murthy'
  ])[1 + (((i - 1) * 7) % 24)],
  'Student',
  'stu.bulk.' || i || '@schoolos-enterprise.edu',
  'Class ' || (1 + ((i - 1) % 10)),
  'STU-' || (1100 + i),
  'ENT-2026-' || (1100 + i),
  (ARRAY['Section A','Section B','Section C'])[1 + (i % 3)],
  (ARRAY['O+','A+','B+','AB+','O-','A-','B-'])[1 + (i % 7)],
  (ARRAY['+91-98490-','+91-94401-','+91-99890-','+91-98661-'])[1 + (i % 4)] || (31000 + i),
  'Locality: ' || (ARRAY[
    'Subedari, Hanamkonda','Nakkalagutta, Hanamkonda','Balasamudram, Hanamkonda','Naimnagar, Hanamkonda',
    'Kazipet Dargah Road','NIT Campus Quarters, Kazipet','Waddepally, Hanamkonda','Hunter Road, Warangal',
    'Fort Road, Warangal','MGM Chowrasta, Warangal','Deshaipet, Warangal','Madikonda, Kazipet'
  ])[1 + (i % 12)] || CASE WHEN i % 11 = 0 THEN ' · Mild dust sensitivity' ELSE ' · Medical cleared' END,
  (ARRAY['cls9-math','cls9-sci','cls8-eng','cls10-soc','cls7-hin','cls6-comp','cls4-evs','cls1-eng'])[1 + (i % 8)]
FROM generate_series(1, 620) AS s(i);

-- 320 Parents across Hanamkonda, Kazipet & Warangal (plus multi-child sibling links -> 450 links)
INSERT INTO users (username, password_hash, full_name, role, email, grade, linked_student_id, guardian_phone)
SELECT
  'parent.bulk.' || i,
  '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG',
  CASE WHEN i % 2 = 0 THEN 'Sri ' ELSE 'Smt. ' END ||
  (ARRAY[
    'Srinivas','Ramesh','Venkatesh','Prakash','Rajender','Madhusudhan','Sudhakar','Naveen','Ashok','Mahender',
    'Kavitha','Padma','Swathi','Lakshmi','Anitha','Sunitha','Saritha','Sandhya','Swapna','Radhika'
  ])[1 + ((i - 1) % 20)] || ' ' ||
  (ARRAY[
    'Reddy','Rao','Goud','Naidu','Chary','Kothapalli','Gundlapalli','Vangapally','Mudiraj','Yadav',
    'Nalla','Chinthala','Polishetty','Bandi','Katakam','Marri','Kandula','Deshpande','Kulkarni','Sharma',
    'Varma','Begum','Prasad','Murthy'
  ])[1 + (((i - 1) * 7) % 24)],
  'Parent',
  'parent.bulk.' || i || '@warangalmail.in',
  'Parent · ' || (ARRAY['Hanamkonda','Kazipet','Warangal'])[1 + (i % 3)],
  'STU-' || (1100 + i),
  (ARRAY['+91-98490-','+91-94401-','+91-99890-','+91-98661-'])[1 + (i % 4)] || (31000 + i)
FROM generate_series(1, 320) AS s(i);

INSERT INTO parent_student_links (parent_username, student_id, relation)
SELECT 'parent.bulk.' || i, 'STU-' || (1100 + i), CASE WHEN i % 2 = 0 THEN 'Father' ELSE 'Mother' END
FROM generate_series(1, 320) AS s(i);

-- Link younger siblings (STU-1421 .. STU-1550) to first 130 parents for multi-child family testing
INSERT INTO parent_student_links (parent_username, student_id, relation)
SELECT 'parent.bulk.' || i, 'STU-' || (1420 + i), CASE WHEN i % 2 = 0 THEN 'Father' ELSE 'Mother' END
FROM generate_series(1, 130) AS s(i);

-- 18 Additional Telangana Faculty Members (total 24 Teachers)
INSERT INTO users (
  username, password_hash, full_name, role, email, grade,
  admission_no, section, blood_group, guardian_phone,
  qualification, homeroom_class, weekly_hours, office_hours
)
SELECT
  'teach.bulk.' || i,
  '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG',
  CASE WHEN i % 2 = 0 THEN 'Sri ' ELSE 'Smt. ' END ||
  (ARRAY['Venugopal','Satyam','Bhaskar','Praveen','Mallesh','Sridevi','Padmavathi','Sireesha','Kalyani','Manjula','Thirupathi','Ramakrishna','Gayathri','Uma','Harika','Vamsi','Padmini','Raghuveer'])[i] || ' ' ||
  (ARRAY['Reddy','Rao','Goud','Chary','Kulkarni','Deshpande','Sastry','Naidu','Babu'])[1 + (i % 9)],
  'Teacher',
  'teach.bulk.' || i || '@schoolos-enterprise.edu',
  (ARRAY['Telugu & Sanskrit','Mathematics','Physical Science','Biological Science','Social Studies','English Literature','Computer Robotics','Primary Wing','Art & Craft'])[1 + (i % 9)],
  'FAC-' || (200 + i),
  (ARRAY['High School (HNK)','Middle School (KZP)','Primary Wing (WGL)'])[1 + (i % 3)],
  (ARRAY['O+','A+','B+','AB+'])[1 + (i % 4)],
  '+91-98480-' || (41000 + i),
  (ARRAY['M.Sc., B.Ed.','M.A., B.Ed.','M.Tech., B.Ed.','B.Sc., D.El.Ed.'])[1 + (i % 4)],
  (ARRAY['cls9-math','cls9-sci','cls8-eng','cls10-soc','cls7-hin','cls6-comp','cls4-evs','cls1-eng'])[1 + (i % 8)],
  18 + (i % 8),
  'Mon–Fri 15:30–16:30'
FROM generate_series(1, 18) AS s(i);

\connect academic_db;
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
TRUNCATE TABLE quiz_attempts, quizzes RESTART IDENTITY;

-- 650 CBSE Grades across Warangal campus classes
INSERT INTO grades (student_id, student_name, course_id, exam_term, score, grade_letter, remarks, report_locked, approved_by)
SELECT
  'STU-' || (1100 + (1 + ((i - 1) % 620))),
  (ARRAY[
    'Aarav','Vivaan','Aditya','Vihaan','Arjun','Sai Kiran','Reyansh','Karthikeya','Krishna','Ishaan',
    'Rishabh','Siddharth','Pranav','Nikhil','Harsha','Ananya','Diya','Saanvi','Aadhya','Kiara',
    'Myra','Anvi','Riya','Navya','Sahasra','Niharika','Tanvi','Vaishnavi','Hasini','Charvi'
  ])[1 + (((1 + ((i - 1) % 620)) - 1) % 30)] || ' ' ||
  (ARRAY[
    'Reddy','Rao','Goud','Naidu','Chary','Kothapalli','Gundlapalli','Vangapally','Mudiraj','Yadav',
    'Nalla','Chinthala','Polishetty','Bandi','Katakam','Marri','Kandula','Deshpande','Kulkarni','Sharma',
    'Varma','Begum','Prasad','Murthy'
  ])[1 + ((((1 + ((i - 1) % 620)) - 1) * 7) % 24)],
  (ARRAY['cls9-math','cls9-sci','cls8-eng','cls10-soc','cls7-hin','cls6-comp','cls4-evs','cls1-eng'])[1 + (i % 8)],
  (ARRAY['FA-1','SA-1','FA-2','SA-2','Pre-Board'])[1 + (i % 5)],
  58 + ((i * 7) % 42),
  CASE
    WHEN (58 + ((i * 7) % 42)) >= 95 THEN 'A+'
    WHEN (58 + ((i * 7) % 42)) >= 90 THEN 'A'
    WHEN (58 + ((i * 7) % 42)) >= 80 THEN 'B+'
    WHEN (58 + ((i * 7) % 42)) >= 70 THEN 'B'
    ELSE 'C'
  END,
  'CBSE CCE Term Evaluation — School OS Enterprise Academy #' || i,
  (i % 2 = 0),
  CASE WHEN i % 2 = 0 THEN 'Dr. Ananya Rao' ELSE NULL END
FROM generate_series(1, 650) AS s(i);

-- Preserve Aarav STU-901 & Diya STU-802 multi-term weighted transcript
INSERT INTO grades (student_id, student_name, course_id, exam_term, score, grade_letter, remarks, report_locked, approved_by) VALUES
  ('STU-901', 'Aarav Kumar', 'cls9-math', 'FA-1', 92, 'A', 'Strong algebraic foundation', TRUE, 'Dr. Ananya Rao'),
  ('STU-901', 'Aarav Kumar', 'cls9-math', 'SA-2', 96, 'A+', 'Top class performance', TRUE, 'Dr. Ananya Rao'),
  ('STU-901', 'Aarav Kumar', 'cls9-sci', 'FA-1', 88, 'B+', 'Good lab practicals', TRUE, 'Dr. Ananya Rao'),
  ('STU-901', 'Aarav Kumar', 'cls9-sci', 'SA-2', 91, 'A', 'Improved numericals', TRUE, 'Dr. Ananya Rao'),
  ('STU-802', 'Diya Reddy', 'cls8-eng', 'FA-1', 91, 'A', 'Fluent comprehension', TRUE, 'Dr. Ananya Rao'),
  ('STU-802', 'Diya Reddy', 'cls8-eng', 'SA-2', 97, 'A+', 'Outstanding literature essay', TRUE, 'Dr. Ananya Rao');

INSERT INTO quizzes (course_id, title, question_text, options_json, correct_index, max_points, created_by) VALUES
  ('cls9-math', 'Polynomials Quick Check', 'What is the degree of polynomial 4x^3 + 2x^2 - 7?', '["2", "3", "4", "7"]'::jsonb, 1, 10, 'Sri Ramesh Sharma'),
  ('cls9-sci', 'Newton Laws Quiz', 'SI unit of force is:', '["Joule", "Watt", "Newton", "Pascal"]'::jsonb, 2, 10, 'Smt. Lakshmi Nair'),
  ('cls8-eng', 'Active-Passive Grammar', 'Choose passive form: "Riya wrote a letter."', '["A letter is written by Riya", "A letter was written by Riya", "Riya was writing a letter", "None"]'::jsonb, 1, 10, 'Smt. Ananya Iyer'),
  ('cls10-soc', 'Kakatiya & Indian Heritage', 'Which monument in Hanamkonda is built in the 12th century by King Rudra Deva?', '["Charminar", "Thousand Pillar Temple", "Golconda Fort", "Qutb Minar"]'::jsonb, 1, 10, 'Sri Arjun Verma'),
  ('cls6-comp', 'Binary Basics', 'How many bits make 1 Byte?', '["4 bits", "8 bits", "16 bits", "32 bits"]'::jsonb, 1, 10, 'Sri Karthik Rao'),
  ('cls4-evs', 'Water Cycle & Tanks', 'Process of water vapour turning into clouds is called:', '["Evaporation", "Condensation", "Filtration", "Decantation"]'::jsonb, 1, 10, 'Smt. Priya Menon');

INSERT INTO quiz_attempts (quiz_id, student_id, student_name, selected_index, is_correct, score)
SELECT
  1 + (i % 6),
  'STU-' || (1100 + i),
  'Student ' || (1100 + i),
  CASE WHEN i % 3 != 0 THEN 1 ELSE 0 END,
  (i % 3 != 0),
  CASE WHEN i % 3 != 0 THEN 10 ELSE 0 END
FROM generate_series(1, 80) AS s(i);

INSERT INTO submissions (assignment_id, student_id, student_name, content, score, feedback, status)
SELECT
  'hw-' || (1 + (i % 6)),
  'STU-' || (1100 + i),
  'Student ' || (1100 + i),
  'Completed exercise notebook submission #' || i,
  CASE WHEN i % 3 = 0 THEN NULL ELSE 15 + (i % 10) END,
  CASE WHEN i % 3 = 0 THEN '' ELSE 'Verified in Hanamkonda campus classroom' END,
  CASE WHEN i % 3 = 0 THEN 'Submitted' ELSE 'Graded' END
FROM generate_series(1, 120) AS s(i);

INSERT INTO co_scholastic (student_id, student_name, exam_term, art_grade, sports_grade, discipline_grade, work_education, remarks, updated_by)
SELECT
  'STU-' || (1100 + i),
  'Student ' || (1100 + i),
  (ARRAY['FA-1','SA-1','SA-2'])[1 + (i % 3)],
  (ARRAY['A+','A','B+'])[1 + (i % 3)],
  (ARRAY['A+','A','A','B+'])[1 + (i % 4)],
  'A+',
  (ARRAY['A+','A','A'])[1 + (i % 3)],
  'Participated in Kaloji Literary & KUDA Ground sports activities #' || i,
  'Class Teacher'
FROM generate_series(1, 100) AS s(i);

INSERT INTO syllabus_topics (course_id, exam_term, chapter_title, status, completion_pct, updated_by)
SELECT
  (ARRAY['cls9-math','cls9-sci','cls8-eng','cls10-soc','cls7-hin','cls6-comp','cls4-evs','cls1-eng'])[1 + (i % 8)],
  (ARRAY['FA-1','SA-1','SA-2'])[1 + (i % 3)],
  'Unit ' || i || ': NCERT Core Chapter & Warangal Lab Practical',
  (ARRAY['Completed','In Progress','Planned'])[1 + (i % 3)],
  CASE WHEN i % 3 = 0 THEN 100 WHEN i % 3 = 1 THEN 65 ELSE 20 END,
  'Department Head'
FROM generate_series(1, 36) AS s(i);

INSERT INTO daily_recaps (course_id, teacher_username, teacher_name, topic, homework, recap_date)
SELECT
  (ARRAY['cls9-math','cls9-sci','cls8-eng','cls10-soc','cls7-hin','cls6-comp','cls4-evs','cls1-eng'])[1 + (i % 8)],
  (ARRAY['ramesh.sharma','lakshmi.nair','ananya.iyer','arjun.verma','karthik.rao','priya.menon'])[1 + (i % 6)],
  (ARRAY['Sri Ramesh Sharma','Smt. Lakshmi Nair','Smt. Ananya Iyer','Sri Arjun Verma','Sri Karthik Rao','Smt. Priya Menon'])[1 + (i % 6)],
  'Class Recap Topic #' || i || ' — Board & Concept Drill',
  'Revise class notes and finish worksheet #' || i,
  (CURRENT_DATE - ((i % 7) || ' day')::interval)::date::text
FROM generate_series(1, 24) AS s(i);

\connect attendance_db;
-- 650 Daily Attendance Logs across Class 1–10 over past 20 days
INSERT INTO attendance_logs (class_id, student_id, student_name, status, date, marked_by)
SELECT
  (ARRAY['cls9-math','cls9-sci','cls8-eng','cls10-soc','cls7-hin','cls6-comp','cls4-evs','cls1-eng'])[1 + (i % 8)],
  'STU-' || (1100 + (1 + ((i - 1) % 620))),
  (ARRAY[
    'Aarav','Vivaan','Aditya','Vihaan','Arjun','Sai Kiran','Reyansh','Karthikeya','Krishna','Ishaan',
    'Rishabh','Siddharth','Pranav','Nikhil','Harsha','Ananya','Diya','Saanvi','Aadhya','Kiara',
    'Myra','Anvi','Riya','Navya','Sahasra','Niharika','Tanvi','Vaishnavi','Hasini','Charvi'
  ])[1 + (((1 + ((i - 1) % 620)) - 1) % 30)] || ' ' ||
  (ARRAY[
    'Reddy','Rao','Goud','Naidu','Chary','Kothapalli','Gundlapalli','Vangapally','Mudiraj','Yadav',
    'Nalla','Chinthala','Polishetty','Bandi','Katakam','Marri','Kandula','Deshpande','Kulkarni','Sharma',
    'Varma','Begum','Prasad','Murthy'
  ])[1 + ((((1 + ((i - 1) % 620)) - 1) * 7) % 24)],
  CASE WHEN i % 16 = 0 THEN 'absent' WHEN i % 11 = 0 THEN 'late' WHEN i % 23 = 0 THEN 'excused' ELSE 'present' END,
  (CURRENT_DATE - ((i % 20) || ' day')::interval)::date::text,
  (ARRAY['ramesh.sharma','lakshmi.nair','ananya.iyer','arjun.verma','karthik.rao','priya.menon'])[1 + (i % 6)]
FROM generate_series(1, 650) AS s(i);

INSERT INTO leave_requests (student_id, student_name, class_id, reason, leave_date, status, reviewed_by)
SELECT
  'STU-' || (1100 + i),
  'Student ' || (1100 + i),
  (ARRAY['cls9-math','cls8-eng','cls4-evs','cls6-comp'])[1 + (i % 4)],
  (ARRAY['Family function at Kazipet','Medical checkup at Hanamkonda','Fever & doctor rest','District sports meet at Warangal'])[1 + (i % 4)],
  (CURRENT_DATE + ((i % 5) || ' day')::interval)::date::text,
  CASE WHEN i % 3 = 0 THEN 'Pending' WHEN i % 3 = 1 THEN 'Approved' ELSE 'Rejected' END,
  CASE WHEN i % 3 = 0 THEN NULL ELSE 'ramesh.sharma' END
FROM generate_series(1, 32) AS s(i);

INSERT INTO transport_routes (route_name, vehicle_no, driver_name, driver_phone, stops, morning_status) VALUES
  ('Route 5 — Waddepally & Kakatiya University', 'TS-03-UA-4105', 'Sri Narasimha Swamy', '+91-98480-33005', 'KU Cross Road → Ashoka Colony → Waddepally Church → School OS Enterprise', 'On Time'),
  ('Route 6 — Madikonda & Kazipet Diesel Colony', 'TS-03-UA-4106', 'Sri Bikshapathi', '+91-98480-33006', 'Madikonda Industrial Estate → Diesel Colony → Fatima Nagar → School OS Enterprise', 'On Time'),
  ('Route 7 — Lashkar Singaram & Somidi', 'TS-03-UA-4107', 'Sri Raju Mudiraj', '+91-98480-33007', 'Somidi Cross → Lashkar Singaram → Bapuji Nagar → School OS Enterprise', 'Reached Campus'),
  ('Route 8 — Deshaipet & Mattewada (Warangal)', 'TS-03-UA-4108', 'Sri Anjaiah Goud', '+91-98480-33008', 'Mattewada → Pochamma Maidan → Deshaipet → Hunter Road → School OS Enterprise', 'On Time');

\connect billing_db;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS late_fee NUMERIC(10,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS concession_note TEXT DEFAULT '';

-- 640 INR Fee Receipts & Term Invoices across Warangal / Hanamkonda / Kazipet families
INSERT INTO invoices (id, student_id, student_name, term, amount, status, payment_mode, payment_ref, discount_amount, late_fee, concession_note, paid_at)
SELECT
  'RCPT-B' || (1000 + i),
  'STU-' || (1100 + (1 + ((i - 1) % 620))),
  (ARRAY[
    'Aarav','Vivaan','Aditya','Vihaan','Arjun','Sai Kiran','Reyansh','Karthikeya','Krishna','Ishaan',
    'Rishabh','Siddharth','Pranav','Nikhil','Harsha','Ananya','Diya','Saanvi','Aadhya','Kiara',
    'Myra','Anvi','Riya','Navya','Sahasra','Niharika','Tanvi','Vaishnavi','Hasini','Charvi'
  ])[1 + (((1 + ((i - 1) % 620)) - 1) % 30)] || ' ' ||
  (ARRAY[
    'Reddy','Rao','Goud','Naidu','Chary','Kothapalli','Gundlapalli','Vangapally','Mudiraj','Yadav',
    'Nalla','Chinthala','Polishetty','Bandi','Katakam','Marri','Kandula','Deshpande','Kulkarni','Sharma',
    'Varma','Begum','Prasad','Murthy'
  ])[1 + ((((1 + ((i - 1) % 620)) - 1) * 7) % 24)],
  (ARRAY['Term 1 Tuition','Term 2 Tuition','Term 3 Tuition','Transport Fee (HNK/KZP/WGL)','Annual Lab & Smartclass'])[1 + (i % 5)],
  CASE WHEN i % 4 = 0 THEN 16500 WHEN i % 4 = 1 THEN 14800 WHEN i % 4 = 2 THEN 12500 ELSE 3600 END,
  CASE WHEN i % 10 < 6 THEN 'Paid' WHEN i % 10 < 9 THEN 'Pending' ELSE 'Overdue' END,
  CASE WHEN i % 10 < 6 THEN (ARRAY['UPI','Bank Transfer','Cash','Cheque'])[1 + (i % 4)] ELSE '' END,
  CASE WHEN i % 10 < 6 THEN 'UTR-' || (910000 + i) ELSE '' END,
  CASE WHEN i % 5 = 0 THEN 1500 ELSE 0 END,
  CASE WHEN i % 10 = 9 THEN 500 ELSE 0 END,
  CASE WHEN i % 5 = 0 THEN 'Sibling concession 10%' ELSE '' END,
  CASE WHEN i % 10 < 6 THEN NOW() - ((i % 35) || ' days')::interval ELSE NULL END
FROM generate_series(1, 640) AS s(i);

\connect comms_db;
-- 20 Total Circulars / Notices + 48 Additional Library Books + 24 Direct Messages + 24 Certificates + 24 Escalations
INSERT INTO notices (title, target, message, author, date)
SELECT
  (ARRAY[
    'Kazipet & NIT Bus Route Morning Timing Update',
    'Hanamkonda Subedari Science Fair Nominations Open',
    'Term 3 Fee Payment Counter Extended (Saturday 9 AM – 2 PM)',
    'Class 10 CBSE Model Paper Practice Schedule',
    'Telangana Formation Day Cultural Practice Roster',
    'Winter Uniform Advisory for Morning Assembly (08:30 AM)',
    'Annual Dental & Vision Health Camp with MGM Team',
    'Parent Desk Open Hours at Administrative Block'
  ])[1 + (i % 8)] || ' (Circular #' || i || ')',
  (ARRAY['All','Parents','Students','Teachers'])[1 + (i % 4)],
  'Issued from School OS Enterprise Academy Administrative Wing, Hanamkonda · Warangal District. Kindly acknowledge via Parent/Teacher Desk.',
  CASE WHEN i % 3 = 0 THEN 'Dr. Ananya Rao' WHEN i % 3 = 1 THEN 'Sri Suresh Nair' ELSE 'Smt. Lakshmi Nair' END,
  (CURRENT_DATE - ((i % 14) || ' day')::interval)::date::text
FROM generate_series(1, 16) AS s(i);

INSERT INTO library_books (book_code, title, author, status, issued_to_student_id, issued_to_name, due_date)
SELECT
  'LIB-' || (200 + i),
  (ARRAY[
    'Wings of Fire','Discovery of India','Malgudi Days','Concepts of Physics Vol 1','NCERT Exemplar Maths',
    'The Blue Umbrella','Swami and Friends','Ignited Minds','Indian Polity for Schools','Coding with Python',
    'Gitanjali Anthology','Panchatantra Illustrated','Story of My Experiments with Truth','Basic Astronomy Atlas',
    'World History Atlas','Clean Environment Handbook'
  ])[1 + ((i - 1) % 16)] || ' (Ed. ' || (1 + ((i - 1) / 16)) || ')',
  (ARRAY[
    'A.P.J. Abdul Kalam','Jawaharlal Nehru','R.K. Narayan','H.C. Verma','NCERT',
    'Ruskin Bond','R.K. Narayan','A.P.J. Abdul Kalam','CBSE Board','Karthik Rao',
    'Rabindranath Tagore','Vishnu Sharma','M.K. Gandhi','ISRO Education','Oxford Atlas','TERI Press'
  ])[1 + ((i - 1) % 16)],
  CASE WHEN i % 4 = 0 THEN 'Issued' ELSE 'Available' END,
  CASE WHEN i % 4 = 0 THEN 'STU-' || (1100 + i) ELSE NULL END,
  CASE WHEN i % 4 = 0 THEN 'Student ' || (1100 + i) ELSE NULL END,
  CASE WHEN i % 4 = 0 THEN (CURRENT_DATE + INTERVAL '10 days')::date::text ELSE NULL END
FROM generate_series(1, 48) AS s(i);

INSERT INTO office_certificates (cert_type, student_id, student_name, class_grade, details, status, issued_by)
SELECT
  (ARRAY['Bonafide','Admission','TC'])[1 + (i % 3)],
  'STU-' || (1100 + i),
  'Student ' || (1100 + i),
  'Class ' || (1 + (i % 10)),
  'Verified Hanamkonda campus office certificate #' || i,
  'Issued',
  'Sri Suresh Nair'
FROM generate_series(1, 24) AS s(i);

INSERT INTO escalations (parent_username, parent_name, student_id, category, subject, description, status, principal_reply, resolved_by)
SELECT
  'parent.bulk.' || i,
  'Parent ' || i,
  'STU-' || (1100 + i),
  (ARRAY['Transport','Fees','Academics','Safety'])[1 + (i % 4)],
  (ARRAY['Bus stop timing query','Installment receipt verification','Extra Maths worksheet request','Campus gate & medical update'])[1 + (i % 4)] || ' #' || i,
  'Submitted from Hanamkonda/Kazipet parent portal regarding student STU-' || (1100 + i),
  (ARRAY['Resolved','Under Review','Open'])[1 + (i % 3)],
  CASE WHEN i % 3 = 0 THEN 'Addressed by school office team.' ELSE '' END,
  CASE WHEN i % 3 = 0 THEN 'Dr. Ananya Rao' ELSE '' END
FROM generate_series(1, 24) AS s(i);

\connect hr_db;
CREATE TABLE IF NOT EXISTS salary_structures (
  id SERIAL PRIMARY KEY,
  role TEXT UNIQUE NOT NULL,
  base_salary NUMERIC(10,2) NOT NULL,
  hra NUMERIC(10,2) DEFAULT 0,
  da NUMERIC(10,2) DEFAULT 0,
  pf_deduction NUMERIC(10,2) DEFAULT 0,
  net_salary NUMERIC(10,2) NOT NULL
);
CREATE TABLE IF NOT EXISTS payroll_slips (
  id TEXT PRIMARY KEY,
  staff_username TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  staff_role TEXT NOT NULL,
  month_label TEXT NOT NULL,
  base_salary NUMERIC(10,2) NOT NULL,
  allowances NUMERIC(10,2) DEFAULT 0,
  deductions NUMERIC(10,2) DEFAULT 0,
  net_pay NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Paid')),
  payment_mode TEXT DEFAULT '',
  payment_ref TEXT DEFAULT '',
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS school_expenses (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  vendor TEXT DEFAULT '',
  amount NUMERIC(10,2) NOT NULL,
  expense_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Paid', 'Rejected')),
  requested_by TEXT DEFAULT '',
  approved_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS hr_audit_logs (
  id SERIAL PRIMARY KEY,
  actor TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
TRUNCATE TABLE salary_structures, payroll_slips, school_expenses, hr_audit_logs RESTART IDENTITY;

INSERT INTO salary_structures (role, base_salary, hra, da, pf_deduction, net_salary) VALUES
  ('Principal', 82000, 18000, 8000, 4800, 103200),
  ('Teacher', 42000, 8400, 4200, 2400, 52200),
  ('Accountant', 36000, 7200, 3600, 2000, 44800),
  ('Staff', 26000, 5200, 2600, 1500, 32300);

INSERT INTO payroll_slips (id, staff_username, staff_name, staff_role, month_label, base_salary, allowances, deductions, net_pay, status, payment_mode, payment_ref, paid_at) VALUES
  ('PAY-202611-PRIN', 'enterprise.principal', 'Dr. Ananya Rao', 'Principal', '2026-11 (Nov)', 82000, 26000, 4800, 103200, 'Paid', 'NEFT', 'UTR-HR-1101', NOW() - INTERVAL '25 days'),
  ('PAY-202611-RAME', 'ramesh.sharma', 'Sri Ramesh Sharma', 'Teacher', '2026-11 (Nov)', 42000, 12600, 2400, 52200, 'Paid', 'NEFT', 'UTR-HR-1102', NOW() - INTERVAL '25 days'),
  ('PAY-202611-LAKS', 'lakshmi.nair', 'Smt. Lakshmi Nair', 'Teacher', '2026-11 (Nov)', 42000, 12600, 2400, 52200, 'Paid', 'NEFT', 'UTR-HR-1103', NOW() - INTERVAL '25 days'),
  ('PAY-202611-ARJU', 'arjun.verma', 'Sri Arjun Verma', 'Teacher', '2026-11 (Nov)', 42000, 12600, 2400, 52200, 'Paid', 'NEFT', 'UTR-HR-1104', NOW() - INTERVAL '25 days'),
  ('PAY-202611-ANAN', 'ananya.iyer', 'Smt. Ananya Iyer', 'Teacher', '2026-11 (Nov)', 42000, 12600, 2400, 52200, 'Paid', 'NEFT', 'UTR-HR-1105', NOW() - INTERVAL '25 days'),
  ('PAY-202611-PRIY', 'priya.menon', 'Smt. Priya Menon', 'Teacher', '2026-11 (Nov)', 42000, 12600, 2400, 52200, 'Paid', 'NEFT', 'UTR-HR-1106', NOW() - INTERVAL '25 days'),
  ('PAY-202611-KART', 'karthik.rao', 'Sri Karthik Rao', 'Teacher', '2026-11 (Nov)', 42000, 12600, 2400, 52200, 'Paid', 'NEFT', 'UTR-HR-1107', NOW() - INTERVAL '25 days'),
  ('PAY-202611-MEEN', 'meena.accounts', 'Smt. Meena Deshmukh', 'Accountant', '2026-11 (Nov)', 36000, 10800, 2000, 44800, 'Paid', 'NEFT', 'UTR-HR-1108', NOW() - INTERVAL '25 days'),
  ('PAY-202611-SURE', 'suresh.clerk', 'Sri Suresh Nair', 'Staff', '2026-11 (Nov)', 26000, 7800, 1500, 32300, 'Paid', 'NEFT', 'UTR-HR-1109', NOW() - INTERVAL '25 days'),
  ('PAY-202612-PRIN', 'enterprise.principal', 'Dr. Ananya Rao', 'Principal', '2026-12 (Dec)', 82000, 26000, 4800, 103200, 'Pending', '', '', NULL),
  ('PAY-202612-RAME', 'ramesh.sharma', 'Sri Ramesh Sharma', 'Teacher', '2026-12 (Dec)', 42000, 12600, 2400, 52200, 'Pending', '', '', NULL),
  ('PAY-202612-LAKS', 'lakshmi.nair', 'Smt. Lakshmi Nair', 'Teacher', '2026-12 (Dec)', 42000, 12600, 2400, 52200, 'Pending', '', '', NULL),
  ('PAY-202612-SURE', 'suresh.clerk', 'Sri Suresh Nair', 'Staff', '2026-12 (Dec)', 26000, 7800, 1500, 32300, 'Pending', '', '', NULL);

INSERT INTO payroll_slips (id, staff_username, staff_name, staff_role, month_label, base_salary, allowances, deductions, net_pay, status, payment_mode, payment_ref, paid_at)
SELECT
  'PAY-202611-TB' || i,
  'teach.bulk.' || i,
  CASE WHEN i % 2 = 0 THEN 'Sri ' ELSE 'Smt. ' END ||
  (ARRAY['Venugopal','Satyam','Bhaskar','Praveen','Mallesh','Sridevi','Padmavathi','Sireesha','Kalyani','Manjula','Thirupathi','Ramakrishna','Gayathri','Uma','Harika','Vamsi','Padmini','Raghuveer'])[i] || ' Faculty',
  'Teacher',
  '2026-11 (Nov)',
  42000, 12600, 2400, 52200,
  'Paid', 'NEFT', 'UTR-HR-21' || i, NOW() - INTERVAL '25 days'
FROM generate_series(1, 18) AS s(i);

INSERT INTO payroll_slips (id, staff_username, staff_name, staff_role, month_label, base_salary, allowances, deductions, net_pay, status, payment_mode, payment_ref, paid_at)
SELECT
  'PAY-202612-TB' || i,
  'teach.bulk.' || i,
  CASE WHEN i % 2 = 0 THEN 'Sri ' ELSE 'Smt. ' END ||
  (ARRAY['Venugopal','Satyam','Bhaskar','Praveen','Mallesh','Sridevi','Padmavathi','Sireesha','Kalyani','Manjula','Thirupathi','Ramakrishna','Gayathri','Uma','Harika','Vamsi','Padmini','Raghuveer'])[i] || ' Faculty',
  'Teacher',
  '2026-12 (Dec)',
  42000, 12600, 2400, 52200,
  'Pending', '', '', NULL
FROM generate_series(1, 18) AS s(i);

INSERT INTO school_expenses (category, title, vendor, amount, expense_date, status, requested_by, approved_by)
SELECT
  (ARRAY['Transport Diesel','Science Lab','Utilities & Power','IT & Smartboards','Sports & Events','Building Maintenance'])[1 + (i % 6)],
  (ARRAY['Bus Diesel (Kazipet Fleet)','Science Lab Supplies (Subedari)','TGNPDCL Hanamkonda Electricity','Smartboard AMC Renewal','Annual Sports Meet — KUDA Ground','Classroom Furniture & Desks'])[1 + (i % 6)] || ' #' || i,
  (ARRAY['IndianOil Kazipet Pump','Kakatiya Scientific Co., HNK','TGNPDCL Hanamkonda','EduTech Warangal','Decathlon Regional','Subedari Timber & Steel'])[1 + (i % 6)],
  8500 + ((i * 1750) % 24000),
  (CURRENT_DATE - ((i * 2) || ' days')::interval)::date::text,
  (ARRAY['Paid','Approved','Pending','Paid'])[1 + (i % 4)],
  'Sri Suresh Nair',
  CASE WHEN i % 4 = 2 THEN '' ELSE 'Dr. Ananya Rao' END
FROM generate_series(1, 40) AS s(i);

\connect admissions_db;
CREATE TABLE IF NOT EXISTS admission_enquiries (
  id SERIAL PRIMARY KEY,
  application_no TEXT UNIQUE NOT NULL,
  student_name TEXT NOT NULL,
  target_grade TEXT NOT NULL,
  guardian_name TEXT NOT NULL,
  guardian_phone TEXT NOT NULL,
  guardian_email TEXT DEFAULT '',
  previous_school TEXT DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'Enquiry' CHECK (stage IN ('Enquiry', 'Document Check', 'Assessment', 'Offered', 'Enrolled', 'Waitlisted', 'Declined')),
  concession_pct NUMERIC(5,2) DEFAULT 0,
  assigned_student_id TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS admission_assessments (
  id SERIAL PRIMARY KEY,
  enquiry_id INTEGER NOT NULL REFERENCES admission_enquiries(id) ON DELETE CASCADE,
  evaluator TEXT NOT NULL,
  test_score NUMERIC(5,2) NOT NULL,
  readiness_rating TEXT DEFAULT 'Recommended',
  remarks TEXT DEFAULT '',
  evaluated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS admissions_audit_logs (
  id SERIAL PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
TRUNCATE TABLE admission_assessments, admission_enquiries, admissions_audit_logs RESTART IDENTITY;

-- 120 Admissions Enquiries from Hanamkonda, Kazipet & Warangal
INSERT INTO admission_enquiries (application_no, student_name, target_grade, guardian_name, guardian_phone, guardian_email, previous_school, stage, concession_pct, notes)
SELECT
  'ADM-2026-' || (1000 + i),
  (ARRAY['Siddharth','Niharika','Pranav','Tanvi','Devansh','Aarohi','Yash','Avni','Kunal','Ishita','Sai Charan','Harshitha','Akhil','Tejaswini'])[1 + (i % 14)] || ' ' ||
  (ARRAY['Reddy','Rao','Goud','Kothapalli','Vangapally','Mudiraj','Polishetty','Kulkarni','Chary','Naidu'])[1 + (i % 10)],
  'Class ' || (1 + (i % 10)),
  'Sri/Smt. ' || (ARRAY['Nitin','Priyanka','Subhash','Kavita','Harish','Swapna','Girish','Sandhya','Raju','Padma'])[1 + (i % 10)] || ' ' ||
  (ARRAY['Reddy','Rao','Goud','Kothapalli','Vangapally','Mudiraj'])[1 + (i % 6)],
  '+91-98800-' || (41000 + i),
  'applicant' || i || '@warangalmail.in',
  (ARRAY['Kakatiya Public School, Hanamkonda','NIT Campus School, Kazipet','Warangal Public School, Subedari','Tejaswi Vidyaranya, Warangal','Greenwood High, Hunter Road'])[1 + (i % 5)],
  (ARRAY['Enquiry','Document Check','Assessment','Offered','Offered','Waitlisted','Enrolled'])[1 + (i % 7)],
  CASE WHEN i % 4 = 0 THEN 10 ELSE 0 END,
  'Locality: ' || (ARRAY['Subedari','Kazipet','Nakkalagutta','Hunter Road','Waddepally','Fort Road'])[1 + (i % 6)] || ' · Transfer & birth certificate checklist active'
FROM generate_series(1, 120) AS s(i);

INSERT INTO admission_assessments (enquiry_id, evaluator, test_score, readiness_rating, remarks)
SELECT
  i,
  (ARRAY['Sri Ramesh Sharma','Smt. Lakshmi Nair','Smt. Ananya Iyer'])[1 + (i % 3)],
  74 + ((i * 3) % 24),
  CASE WHEN (74 + ((i * 3) % 24)) >= 85 THEN 'Highly Recommended' ELSE 'Recommended' END,
  'Scored well in Numeracy and English interaction at Hanamkonda Admission Desk'
FROM generate_series(1, 60) AS s(i);

\connect notify_db;
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT DEFAULT 'General',
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'good', 'warn', 'bad')),
  target_role TEXT DEFAULT 'All',
  target_username TEXT DEFAULT '',
  link_href TEXT DEFAULT '/overview',
  is_read BOOLEAN DEFAULT FALSE,
  created_by TEXT DEFAULT 'system',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
TRUNCATE TABLE notifications RESTART IDENTITY CASCADE;

INSERT INTO notifications (title, message, category, severity, target_role, link_href, is_read, created_by) VALUES
  ('Morning Registry: 8/8 Classes Synced', 'All Hanamkonda & Kazipet Wing attendance registers recorded in PostgreSQL & Redis.', 'Attendance', 'good', 'Principal', '/principal-ops', FALSE, 'attendance-campus-service'),
  ('Admission Offers Awaiting Enrollment', 'Convert Offered applicants from Hanamkonda/Kazipet in Admissions CRM.', 'Admissions', 'info', 'Principal', '/admissions', FALSE, 'admissions-crm-service'),
  ('December Payroll Run Pending Disbursement', 'December salary slips for 22+ faculty/staff await Accountant approval.', 'Payroll', 'warn', 'Accountant', '/payroll', FALSE, 'hr-payroll-service'),
  ('SA-1 Admit Cards & Date Sheet Published', 'Hall tickets available in Student 360° profile with fee clearance badge.', 'Academics', 'info', 'All', '/timetable', FALSE, 'enterprise.principal'),
  ('Term 3 Tuition Notice', 'UPI QR & NEFT payment window open via Finance Ledger (₹).', 'Fees', 'warn', 'Parent', '/finance', FALSE, 'meena.accounts'),
  ('Annual Science Exhibition Schedule', 'Projects must be registered with Smt. Lakshmi Nair before Dec 16.', 'Events', 'good', 'All', '/communication', FALSE, 'lakshmi.nair');

INSERT INTO notifications (title, message, category, severity, target_role, link_href, is_read, created_by)
SELECT
  (ARRAY['Kazipet Route Bus Update','CBSE Worksheet Reminder','Fee Concession Approved','Library Return Reminder'])[1 + (i % 4)] || ' #' || i,
  'Automated campus alert for School OS Enterprise Academy (Hanamkonda · Kazipet · Warangal).',
  (ARRAY['Transport','Academics','Fees','Library'])[1 + (i % 4)],
  (ARRAY['info','good','warn','info'])[1 + (i % 4)],
  (ARRAY['All','Teacher','Parent','Student','Principal','Accountant'])[1 + (i % 6)],
  (ARRAY['/attendance','/academics','/finance','/communication','/principal-ops','/payroll'])[1 + (i % 6)],
  (i % 2 = 0),
  'alerts-notification-service'
FROM generate_series(1, 34) AS s(i);

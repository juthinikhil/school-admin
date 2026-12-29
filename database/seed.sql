-- School OS Enterprise (Class 1–10, India) Comprehensive Seed Dataset
-- Password for all seeded accounts: password123

\connect identity_db;
TRUNCATE TABLE auth_audit_logs, parent_student_links, users RESTART IDENTITY;
INSERT INTO users (username, password_hash, full_name, role, email, grade, linked_student_id, admission_no, section, blood_group, guardian_phone, medical_notes, qualification, homeroom_class, weekly_hours, office_hours)
VALUES
  ('enterprise.principal', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Dr. Ananya Rao', 'Principal', 'principal@schoolos-enterprise.edu', 'Administration', NULL, 'ADM-001', 'Office', 'O+', '+91-98400-10001', NULL, 'M.A., B.Ed., Ph.D.', 'All Classes', 40, 'Mon–Sat 09:30–12:00'),
  ('meena.accounts', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Smt. Meena Deshmukh', 'Accountant', 'accounts@schoolos-enterprise.edu', 'Accounts & Fees', NULL, 'FIN-001', 'Accounts Office', 'B+', '+91-98400-10005', NULL, 'M.Com., Tally ERP', 'Fee Desk', 40, 'Mon–Sat 09:00–15:30'),
  ('suresh.clerk', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Sri Suresh Nair', 'Staff', 'office@schoolos-enterprise.edu', 'School Office & Library', NULL, 'STF-001', 'Front Desk', 'O+', '+91-98400-10006', NULL, 'B.A., Office Admin', 'Front Office', 40, 'Mon–Sat 08:30–16:00'),

  ('ramesh.sharma', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Sri Ramesh Sharma', 'Teacher', 'ramesh@schoolos-enterprise.edu', 'Mathematics', NULL, 'FAC-101', 'High School', 'A+', '+91-98400-10011', NULL, 'M.Sc. Mathematics, B.Ed.', 'cls9-math', 22, 'Tue/Thu 15:30–16:30'),
  ('lakshmi.nair', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Smt. Lakshmi Nair', 'Teacher', 'lakshmi@schoolos-enterprise.edu', 'General Science', NULL, 'FAC-102', 'High School', 'B+', '+91-98400-10012', NULL, 'M.Sc. Physics, B.Ed.', 'cls9-sci', 20, 'Mon/Wed 15:30–16:30'),
  ('arjun.verma', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Sri Arjun Verma', 'Teacher', 'arjun@schoolos-enterprise.edu', 'Social Studies', NULL, 'FAC-103', 'High School', 'O+', '+91-98400-10013', NULL, 'M.A. History, B.Ed.', 'cls10-soc', 20, 'Fri 14:30–16:00'),
  ('ananya.iyer', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Smt. Ananya Iyer', 'Teacher', 'ananya@schoolos-enterprise.edu', 'English & Hindi', NULL, 'FAC-104', 'Middle School', 'AB+', '+91-98400-10014', NULL, 'M.A. English, B.Ed.', 'cls8-eng', 20, 'Wed/Fri 15:30–16:30'),
  ('priya.menon', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Smt. Priya Menon', 'Teacher', 'priya@schoolos-enterprise.edu', 'Primary & EVS', NULL, 'FAC-105', 'Primary Wing', 'O+', '+91-98400-10015', NULL, 'B.Sc., D.El.Ed.', 'cls4-evs', 24, 'Tue/Fri 14:00–15:30'),
  ('karthik.rao', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Sri Karthik Rao', 'Teacher', 'karthik@schoolos-enterprise.edu', 'Computer Science', NULL, 'FAC-106', 'High School', 'B+', '+91-98400-10016', NULL, 'B.Tech., B.Ed.', 'cls6-comp', 18, 'Thu 15:00–16:30'),

  ('rajesh.kumar', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Sri Rajesh Kumar', 'Parent', 'rajesh.kumar@gmail.com', 'Parent (Aarav & Ishaan)', 'STU-901', NULL, NULL, NULL, '+91-98490-20001', NULL, NULL, NULL, 0, NULL),
  ('sunita.reddy', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Smt. Sunita Reddy', 'Parent', 'sunita.reddy@gmail.com', 'Parent (Diya & Kavya)', 'STU-802', NULL, NULL, NULL, '+91-98490-20002', NULL, NULL, NULL, 0, NULL),
  ('mahesh.patel', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Sri Mahesh Patel', 'Parent', 'mahesh.patel@gmail.com', 'Parent (Rohan)', 'STU-1003', NULL, NULL, NULL, '+91-98490-20003', NULL, NULL, NULL, 0, NULL),
  ('rekha.gupta', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Smt. Rekha Gupta', 'Parent', 'rekha.gupta@gmail.com', 'Parent (Anvi)', 'STU-704', NULL, NULL, NULL, '+91-98490-20004', NULL, NULL, NULL, 0, NULL),

  ('aarav.kumar', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Aarav Kumar', 'Student', 'aarav@schoolos-enterprise.edu', 'Class 9', 'STU-901', 'ENT-2026-901', 'Section A', 'O+', '+91-98490-20001', 'No known allergies', NULL, 'cls9-math', 0, NULL),
  ('ishaan.kumar', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Ishaan Kumar', 'Student', 'ishaan@schoolos-enterprise.edu', 'Class 4', 'STU-404', 'ENT-2026-404', 'Section A', 'O+', '+91-98490-20001', 'No known allergies', NULL, 'cls4-evs', 0, NULL),
  ('diya.reddy', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Diya Reddy', 'Student', 'diya@schoolos-enterprise.edu', 'Class 8', 'STU-802', 'ENT-2026-802', 'Section B', 'A+', '+91-98490-20002', 'Mild dust allergy', NULL, 'cls8-eng', 0, NULL),
  ('kavya.reddy', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Kavya Reddy', 'Student', 'kavya@schoolos-enterprise.edu', 'Class 2', 'STU-202', 'ENT-2026-202', 'Section A', 'A+', '+91-98490-20002', 'Wears reading glasses', NULL, 'cls1-eng', 0, NULL),
  ('rohan.patel', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Rohan Patel', 'Student', 'rohan@schoolos-enterprise.edu', 'Class 10', 'STU-1003', 'ENT-2026-1003', 'Section A', 'B+', '+91-98490-20003', 'Carries asthma inhaler', NULL, 'cls10-soc', 0, NULL),
  ('anvi.gupta', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Anvi Gupta', 'Student', 'anvi@schoolos-enterprise.edu', 'Class 7', 'STU-704', 'ENT-2026-704', 'Section A', 'AB+', '+91-98490-20004', 'No alerts on file', NULL, 'cls7-hin', 0, NULL),
  ('vivaan.joshi', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Vivaan Joshi', 'Student', 'vivaan@schoolos-enterprise.edu', 'Class 9', 'STU-905', 'ENT-2026-905', 'Section B', 'B+', '+91-98490-20005', 'Peanut allergy', NULL, 'cls9-sci', 0, NULL),
  ('saanvi.nair', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Saanvi Nair', 'Student', 'saanvi@schoolos-enterprise.edu', 'Class 10', 'STU-1006', 'ENT-2026-1006', 'Section A', 'O-', '+91-98490-20006', 'No alerts on file', NULL, 'cls10-soc', 0, NULL),
  ('aditya.singh', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Aditya Singh', 'Student', 'aditya@schoolos-enterprise.edu', 'Class 6', 'STU-607', 'ENT-2026-607', 'Section A', 'A-', '+91-98490-20007', 'No alerts on file', NULL, 'cls6-comp', 0, NULL),
  ('meera.krishnan', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Meera Krishnan', 'Student', 'meera@schoolos-enterprise.edu', 'Class 5', 'STU-508', 'ENT-2026-508', 'Section B', 'AB+', '+91-98490-20008', 'Vegetarian lunch preference', NULL, 'cls4-evs', 0, NULL),
  ('kabir.mehta', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Kabir Mehta', 'Student', 'kabir@schoolos-enterprise.edu', 'Class 3', 'STU-309', 'ENT-2026-309', 'Section A', 'B-', '+91-98490-20009', 'No alerts on file', NULL, 'cls1-eng', 0, NULL),
  ('myrah.sharma', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Myrah Sharma', 'Student', 'myrah@schoolos-enterprise.edu', 'Class 1', 'STU-110', 'ENT-2026-110', 'Section A', 'O+', '+91-98490-20010', 'No alerts on file', NULL, 'cls1-eng', 0, NULL);

INSERT INTO users (username, password_hash, full_name, role, email, grade, linked_student_id, admission_no, section, blood_group, guardian_phone, medical_notes, qualification, homeroom_class, weekly_hours, office_hours)
VALUES
  ('enterprise.admin', '$2a$10$UEy9TFxkDiMVgkcU8oAA6usG4KvvmC0VBNE5tr10XYSycLq5o7mSG', 'Juthi Venkata Samba Shiva Rao', 'Admin', 'admin@schoolos-enterprise.edu', 'Group Administrator · All Branches', NULL, 'ADM-000', 'Management', 'O+', '+91-98400-10000', NULL, 'MBA, Education Management', 'All Campuses', 40, 'Mon–Sat 09:00–17:00')
ON CONFLICT (username) DO UPDATE SET full_name = EXCLUDED.full_name WHERE users.full_name = 'Sri Aravind Kumar';

INSERT INTO parent_student_links (parent_username, student_id, relation) VALUES
  ('rajesh.kumar', 'STU-901', 'Father'),
  ('rajesh.kumar', 'STU-404', 'Father'),
  ('sunita.reddy', 'STU-802', 'Mother'),
  ('sunita.reddy', 'STU-202', 'Mother'),
  ('mahesh.patel', 'STU-1003', 'Father'),
  ('rekha.gupta', 'STU-704', 'Mother');

\connect academic_db;
TRUNCATE TABLE courses, assignments, grades, submissions, daily_recaps, student_conduct, teacher_observations, timetables, exams, syllabus_topics, co_scholastic, academic_audit_logs RESTART IDENTITY;
INSERT INTO courses (id, title, teacher, department, schedule, students_count) VALUES
  ('cls9-math', 'Class 9 Mathematics', 'Sri Ramesh Sharma', 'Mathematics', 'Mon/Wed 09:00 AM', 36),
  ('cls9-sci', 'Class 9 General Science', 'Smt. Lakshmi Nair', 'Science', 'Tue/Thu 10:30 AM', 36),
  ('cls8-eng', 'Class 8 English Grammar & Literature', 'Smt. Ananya Iyer', 'Languages', 'Mon/Fri 11:30 AM', 32),
  ('cls10-soc', 'Class 10 Social Studies & Civics', 'Sri Arjun Verma', 'Social Science', 'Tue/Thu 01:30 PM', 34),
  ('cls7-hin', 'Class 7 Hindi & Moral Science', 'Smt. Ananya Iyer', 'Languages', 'Wed/Fri 02:30 PM', 30),
  ('cls6-comp', 'Class 6 Computer & Coding Basics', 'Sri Karthik Rao', 'Computer Science', 'Mon/Thu 10:30 AM', 35),
  ('cls4-evs', 'Class 4 Environmental Studies (EVS)', 'Smt. Priya Menon', 'Primary Wing', 'Tue/Fri 09:00 AM', 28),
  ('cls1-eng', 'Class 1–2 Foundational English & Rhymes', 'Smt. Priya Menon', 'Primary Wing', 'Daily 09:45 AM', 26);

INSERT INTO assignments (id, course_id, title, due_date, max_points, description) VALUES
  ('hw-1', 'cls9-math', 'Polynomials & Factorisation Exercise 2.4', '2026-12-12', 25, 'Solve questions 1 to 10 neatly in Mathematics homework notebook.'),
  ('hw-2', 'cls9-sci', 'Laws of Motion Diagram & Notes', '2026-12-14', 20, 'Write Newton three laws with two everyday Indian examples each.'),
  ('hw-3', 'cls10-soc', 'Indian Freedom Movement Timeline Chart', '2026-12-16', 30, 'Prepare a chronological chart from 1857 to 1947 on A4 sheet.'),
  ('hw-4', 'cls8-eng', 'Formal Letter Writing to Municipal Office', '2026-12-15', 20, 'Draft a formal letter requesting clean drinking water taps in locality.'),
  ('hw-5', 'cls6-comp', 'Scratch Animation & Flowchart Exercise', '2026-12-17', 25, 'Draw an algorithm flowchart to check prime numbers.'),
  ('hw-6', 'cls4-evs', 'Water Conservation Poster & Slogan', '2026-12-13', 15, 'Make a colourful rainwater harvesting diagram with 3 slogans.');

INSERT INTO grades (student_id, student_name, course_id, assignment_id, exam_term, score, grade_letter, remarks, report_locked, approved_by) VALUES
  ('STU-901', 'Aarav Kumar', 'cls9-math', 'hw-1', 'SA-1', 94, 'A', 'Neat algebraic factorisation steps', TRUE, 'Dr. Ananya Rao'),
  ('STU-901', 'Aarav Kumar', 'cls9-sci', 'hw-2', 'SA-1', 89, 'B+', 'Well-labelled force diagrams', TRUE, 'Dr. Ananya Rao'),
  ('STU-901', 'Aarav Kumar', 'cls8-eng', NULL, 'FA-1', 91, 'A', 'Good essay vocabulary', TRUE, 'Dr. Ananya Rao'),
  ('STU-404', 'Ishaan Kumar', 'cls4-evs', 'hw-6', 'SA-1', 96, 'A+', 'Creative rainwater harvesting chart', TRUE, 'Dr. Ananya Rao'),
  ('STU-802', 'Diya Reddy', 'cls8-eng', 'hw-4', 'SA-1', 95, 'A+', 'Excellent grammar and letter structure', FALSE, NULL),
  ('STU-202', 'Kavya Reddy', 'cls1-eng', NULL, 'FA-1', 93, 'A', 'Confident reading & spelling', TRUE, 'Dr. Ananya Rao'),
  ('STU-1003', 'Rohan Patel', 'cls10-soc', 'hw-3', 'Pre-Board', 68, 'C', 'Needs extra revision before Board pre-finals', FALSE, NULL),
  ('STU-1006', 'Saanvi Nair', 'cls10-soc', 'hw-3', 'Pre-Board', 96, 'A+', 'Top scorer in History & Civics', TRUE, 'Dr. Ananya Rao'),
  ('STU-905', 'Vivaan Joshi', 'cls9-sci', NULL, 'SA-1', 72, 'C', 'Revise numericals from Motion chapter', FALSE, NULL),
  ('STU-704', 'Anvi Gupta', 'cls7-hin', NULL, 'SA-1', 90, 'A', 'Strong handwriting and comprehension', FALSE, NULL),
  ('STU-607', 'Aditya Singh', 'cls6-comp', 'hw-5', 'SA-1', 88, 'B+', 'Logical flowcharts & good coding practice', TRUE, 'Dr. Ananya Rao');

INSERT INTO co_scholastic (student_id, student_name, exam_term, art_grade, sports_grade, discipline_grade, work_education, remarks, updated_by) VALUES
  ('STU-901', 'Aarav Kumar', 'SA-1', 'A', 'A+', 'A+', 'A', 'Active participant in Science Club & Cricket team', 'Sri Ramesh Sharma'),
  ('STU-404', 'Ishaan Kumar', 'SA-1', 'A+', 'A', 'A+', 'A+', 'Very polite and helps classmates', 'Smt. Priya Menon'),
  ('STU-802', 'Diya Reddy', 'SA-1', 'A+', 'A', 'A+', 'A', 'Lead speaker in Inter-School Elocution', 'Smt. Ananya Iyer'),
  ('STU-1003', 'Rohan Patel', 'Pre-Board', 'B+', 'A', 'A', 'A', 'Good athletics spirit; stay focused on boards', 'Sri Arjun Verma');

INSERT INTO submissions (assignment_id, student_id, student_name, content, score, feedback, status) VALUES
  ('hw-1', 'STU-901', 'Aarav Kumar', 'Completed Ex 2.4 Q1–Q10 in notebook and verified remainders.', 24, 'Excellent work! Watch sign in Q8.', 'Graded'),
  ('hw-2', 'STU-901', 'Aarav Kumar', 'Submitted diagrams for inertia and rocket action-reaction.', 19, 'Clear explanation.', 'Graded'),
  ('hw-6', 'STU-404', 'Ishaan Kumar', 'Coloured rainwater harvesting poster submitted in class.', 15, 'Displayed on Class 4 board!', 'Graded'),
  ('hw-3', 'STU-1003', 'Rohan Patel', 'Draft timeline 1857 to 1947 uploaded.', NULL, '', 'Submitted'),
  ('hw-4', 'STU-802', 'Diya Reddy', 'Formal letter drafted with proper salutation.', NULL, '', 'Submitted');

INSERT INTO daily_recaps (course_id, teacher_username, teacher_name, topic, homework, recap_date) VALUES
  ('cls9-math', 'ramesh.sharma', 'Sri Ramesh Sharma', 'Algebraic Identities & Remainder Theorem', 'Complete Ex 2.4 problems 1–5', CURRENT_DATE::text),
  ('cls9-sci', 'lakshmi.nair', 'Smt. Lakshmi Nair', 'Force, Inertia & Conservation of Momentum', 'Draw labelled diagram in Science notebook', CURRENT_DATE::text),
  ('cls8-eng', 'ananya.iyer', 'Smt. Ananya Iyer', 'Active & Passive Voice Practice', 'Write 10 sentences converting active to passive', CURRENT_DATE::text),
  ('cls4-evs', 'priya.menon', 'Smt. Priya Menon', 'How Plants Make Food (Photosynthesis)', 'Collect 4 different leaf shapes in scrapbook', CURRENT_DATE::text),
  ('cls6-comp', 'karthik.rao', 'Sri Karthik Rao', 'Loops & Conditionals in Scratch', 'Create a bouncing ball script', CURRENT_DATE::text);

INSERT INTO syllabus_topics (course_id, exam_term, chapter_title, status, completion_pct, updated_by) VALUES
  ('cls9-math', 'SA-1', 'Ch 1: Number Systems & Surds', 'Completed', 100, 'Sri Ramesh Sharma'),
  ('cls9-math', 'SA-1', 'Ch 2: Polynomials & Factorisation', 'Completed', 100, 'Sri Ramesh Sharma'),
  ('cls9-math', 'SA-2', 'Ch 3: Linear Equations in Two Variables', 'In Progress', 65, 'Sri Ramesh Sharma'),
  ('cls9-sci', 'SA-1', 'Ch 5: Fundamental Unit of Life', 'Completed', 100, 'Smt. Lakshmi Nair'),
  ('cls9-sci', 'SA-1', 'Ch 9: Force and Laws of Motion', 'In Progress', 85, 'Smt. Lakshmi Nair'),
  ('cls10-soc', 'Pre-Board', 'Nationalism in India (1915–1947)', 'Completed', 100, 'Sri Arjun Verma'),
  ('cls8-eng', 'SA-1', 'Grammar: Active/Passive & Tenses', 'Completed', 100, 'Smt. Ananya Iyer'),
  ('cls4-evs', 'SA-1', 'Water O Water & Safe Storage', 'In Progress', 75, 'Smt. Priya Menon');

INSERT INTO student_conduct (student_id, student_name, category, title, notes, shared_with_parent, author) VALUES
  ('STU-901', 'Aarav Kumar', 'Merit', 'District Science Exhibition Winner', 'Won 1st prize for solar water purifier working model.', TRUE, 'Smt. Lakshmi Nair'),
  ('STU-404', 'Ishaan Kumar', 'Merit', 'Neat Handwriting Appreciation', 'Awarded Star Reader badge in Primary Assembly.', TRUE, 'Smt. Priya Menon'),
  ('STU-802', 'Diya Reddy', 'Merit', 'Elocution Competition Gold Medal', 'Represented Class 8 in inter-school debate.', TRUE, 'Smt. Ananya Iyer'),
  ('STU-1003', 'Rohan Patel', 'Counselor', 'Board Exam Study Plan', 'Scheduled extra afternoon doubt-clearing session.', FALSE, 'Dr. Ananya Rao'),
  ('STU-905', 'Vivaan Joshi', 'Conduct', 'Late Homework Follow-up', 'Advised to maintain daily homework diary.', TRUE, 'Sri Ramesh Sharma');

INSERT INTO teacher_observations (teacher_username, observer, lesson_plan_status, rating, notes) VALUES
  ('ramesh.sharma', 'Dr. Ananya Rao', 'Approved', 4.9, 'Clear blackboard explanations; every student engaged.'),
  ('lakshmi.nair', 'Dr. Ananya Rao', 'Approved', 4.8, 'Practical science demo was very effective.'),
  ('priya.menon', 'Dr. Ananya Rao', 'Approved', 4.9, 'Excellent activity-based EVS teaching for Class 4.'),
  ('arjun.verma', 'Dr. Ananya Rao', 'Pending Review', 4.7, 'Good class discipline; submit December revision plan.');

INSERT INTO timetables (day_of_week, period_time, course_id, course_title, teacher, room) VALUES
  ('Monday', '09:00 AM', 'cls9-math', 'Class 9 Mathematics', 'Sri Ramesh Sharma', 'Room 201'),
  ('Monday', '10:30 AM', 'cls6-comp', 'Class 6 Computer Basics', 'Sri Karthik Rao', 'Computer Lab'),
  ('Monday', '11:30 AM', 'cls8-eng', 'Class 8 English', 'Smt. Ananya Iyer', 'Room 104'),
  ('Tuesday', '09:00 AM', 'cls4-evs', 'Class 4 EVS', 'Smt. Priya Menon', 'Room 102'),
  ('Tuesday', '10:30 AM', 'cls9-sci', 'Class 9 General Science', 'Smt. Lakshmi Nair', 'Science Lab'),
  ('Tuesday', '01:30 PM', 'cls10-soc', 'Class 10 Social Studies', 'Sri Arjun Verma', 'Room 302'),
  ('Wednesday', '09:00 AM', 'cls9-math', 'Class 9 Mathematics', 'Sri Ramesh Sharma', 'Room 201'),
  ('Wednesday', '02:30 PM', 'cls7-hin', 'Class 7 Hindi & Moral Science', 'Smt. Ananya Iyer', 'Room 105'),
  ('Thursday', '10:30 AM', 'cls9-sci', 'Class 9 General Science', 'Smt. Lakshmi Nair', 'Science Lab'),
  ('Thursday', '01:30 PM', 'cls10-soc', 'Class 10 Social Studies', 'Sri Arjun Verma', 'Room 302'),
  ('Friday', '09:00 AM', 'cls4-evs', 'Class 4 EVS', 'Smt. Priya Menon', 'Room 102'),
  ('Friday', '11:30 AM', 'cls8-eng', 'Class 8 English', 'Smt. Ananya Iyer', 'Room 104');

INSERT INTO exams (course_id, exam_title, exam_date, room, duration) VALUES
  ('cls9-math', 'Class 9 SA-1 Mathematics', '2026-12-18', 'Main Assembly Hall', '3 Hours'),
  ('cls9-sci', 'Class 9 SA-1 General Science', '2026-12-20', 'Main Assembly Hall', '3 Hours'),
  ('cls8-eng', 'Class 8 SA-1 English Grammar & Literature', '2026-12-19', 'Room 104', '2.5 Hours'),
  ('cls10-soc', 'Class 10 Pre-Board Social Studies', '2026-12-22', 'Room 302', '3 Hours'),
  ('cls4-evs', 'Class 4 SA-1 Environmental Studies', '2026-12-18', 'Room 102', '2 Hours');

\connect attendance_db;
TRUNCATE TABLE school_classes, attendance_logs, leave_requests, substitute_assignments, ptm_slots, school_holidays, transport_routes, teacher_leaves, attendance_audit_logs RESTART IDENTITY;
INSERT INTO school_classes (class_id, title, teacher, period) VALUES
  ('cls9-math', 'Class 9 Mathematics', 'Sri Ramesh Sharma', '09:00 AM'),
  ('cls9-sci', 'Class 9 General Science', 'Smt. Lakshmi Nair', '10:30 AM'),
  ('cls8-eng', 'Class 8 English', 'Smt. Ananya Iyer', '11:30 AM'),
  ('cls10-soc', 'Class 10 Social Studies', 'Sri Arjun Verma', '01:30 PM'),
  ('cls7-hin', 'Class 7 Hindi & Moral Science', 'Smt. Ananya Iyer', '02:30 PM'),
  ('cls6-comp', 'Class 6 Computer Basics', 'Sri Karthik Rao', '10:30 AM'),
  ('cls4-evs', 'Class 4 EVS', 'Smt. Priya Menon', '09:00 AM'),
  ('cls1-eng', 'Class 1–2 Primary English', 'Smt. Priya Menon', '09:45 AM');

INSERT INTO attendance_logs (class_id, student_id, student_name, status, date, marked_by) VALUES
  ('cls9-math', 'STU-901', 'Aarav Kumar', 'present', CURRENT_DATE::text, 'ramesh.sharma'),
  ('cls9-math', 'STU-905', 'Vivaan Joshi', 'present', CURRENT_DATE::text, 'ramesh.sharma'),
  ('cls9-math', 'STU-1003', 'Rohan Patel', 'absent', CURRENT_DATE::text, 'ramesh.sharma'),
  ('cls9-sci', 'STU-901', 'Aarav Kumar', 'present', CURRENT_DATE::text, 'lakshmi.nair'),
  ('cls8-eng', 'STU-802', 'Diya Reddy', 'late', CURRENT_DATE::text, 'ananya.iyer'),
  ('cls4-evs', 'STU-404', 'Ishaan Kumar', 'present', CURRENT_DATE::text, 'priya.menon'),
  ('cls1-eng', 'STU-202', 'Kavya Reddy', 'present', CURRENT_DATE::text, 'priya.menon'),
  ('cls10-soc', 'STU-1006', 'Saanvi Nair', 'present', CURRENT_DATE::text, 'arjun.verma'),
  ('cls6-comp', 'STU-607', 'Aditya Singh', 'present', CURRENT_DATE::text, 'karthik.rao'),
  ('cls9-math', 'STU-901', 'Aarav Kumar', 'present', (CURRENT_DATE - INTERVAL '1 day')::date::text, 'ramesh.sharma'),
  ('cls9-math', 'STU-901', 'Aarav Kumar', 'present', (CURRENT_DATE - INTERVAL '2 day')::date::text, 'ramesh.sharma'),
  ('cls9-math', 'STU-901', 'Aarav Kumar', 'present', (CURRENT_DATE - INTERVAL '3 day')::date::text, 'ramesh.sharma'),
  ('cls9-math', 'STU-901', 'Aarav Kumar', 'late', (CURRENT_DATE - INTERVAL '4 day')::date::text, 'ramesh.sharma'),
  ('cls4-evs', 'STU-404', 'Ishaan Kumar', 'present', (CURRENT_DATE - INTERVAL '1 day')::date::text, 'priya.menon'),
  ('cls4-evs', 'STU-404', 'Ishaan Kumar', 'present', (CURRENT_DATE - INTERVAL '2 day')::date::text, 'priya.menon'),
  ('cls8-eng', 'STU-802', 'Diya Reddy', 'present', (CURRENT_DATE - INTERVAL '1 day')::date::text, 'ananya.iyer'),
  ('cls8-eng', 'STU-802', 'Diya Reddy', 'excused', (CURRENT_DATE - INTERVAL '2 day')::date::text, 'ananya.iyer');

INSERT INTO leave_requests (student_id, student_name, class_id, reason, leave_date, status, reviewed_by) VALUES
  ('STU-802', 'Diya Reddy', 'cls8-eng', 'Family visit to Bhadrakali & Thousand Pillar Temple, Warangal', CURRENT_DATE::text, 'Pending', NULL),
  ('STU-905', 'Vivaan Joshi', 'cls9-sci', 'Seasonal viral fever — doctor note from MGM Hanamkonda', (CURRENT_DATE - INTERVAL '1 day')::date::text, 'Approved', 'lakshmi.nair');

INSERT INTO teacher_leaves (teacher_username, teacher_name, leave_date, class_id, reason, substitute_teacher, status) VALUES
  ('arjun.verma', 'Sri Arjun Verma', CURRENT_DATE::text, 'cls10-soc', 'District CBSE curriculum training at Subedari, Hanamkonda', 'Sri Ramesh Sharma', 'Approved'),
  ('karthik.rao', 'Sri Karthik Rao', (CURRENT_DATE + INTERVAL '2 day')::date::text, 'cls6-comp', 'Family function in Karimnagar', '', 'Pending');

INSERT INTO substitute_assignments (absent_teacher, substitute_teacher, class_id, period_label, sub_date, reason, assigned_by) VALUES
  ('Sri Arjun Verma', 'Sri Ramesh Sharma', 'cls10-soc', '01:30 PM', CURRENT_DATE::text, 'District CBSE training workshop', 'enterprise.principal');

INSERT INTO ptm_slots (teacher_username, teacher_name, slot_date, slot_time, student_id, student_name, parent_username, status, notes) VALUES
  ('ramesh.sharma', 'Sri Ramesh Sharma', '2026-12-12', '10:00 AM', 'STU-901', 'Aarav Kumar', 'rajesh.kumar', 'Booked', 'Discuss Class 9 Maths SA-1 target'),
  ('ramesh.sharma', 'Sri Ramesh Sharma', '2026-12-12', '10:15 AM', NULL, NULL, NULL, 'Available', 'Open PTM Slot - Room 201'),
  ('lakshmi.nair', 'Smt. Lakshmi Nair', '2026-12-12', '10:30 AM', NULL, NULL, NULL, 'Available', 'Open PTM Slot - Science Lab'),
  ('ananya.iyer', 'Smt. Ananya Iyer', '2026-12-12', '11:00 AM', NULL, NULL, NULL, 'Available', 'Open PTM Slot - Room 104'),
  ('priya.menon', 'Smt. Priya Menon', '2026-12-12', '11:15 AM', NULL, NULL, NULL, 'Available', 'Primary Wing PTM - Room 102');

INSERT INTO school_holidays (holiday_date, title, category) VALUES
  ('2026-12-25', 'Christmas Holiday', 'Gazetted Holiday'),
  ('2027-01-01', 'New Year School Break', 'School Event'),
  ('2027-01-14', 'Makar Sankranti / Bhogi Vacation (Telangana)', 'Festival'),
  ('2027-01-26', 'Republic Day Flag Hoisting — Hanamkonda Campus', 'School Event'),
  ('2027-02-26', 'Maha Shivaratri & Thousand Pillar Temple Fair', 'Festival');

INSERT INTO transport_routes (route_name, vehicle_no, driver_name, driver_phone, stops, morning_status) VALUES
  ('Route 1 — Kazipet Junction & NIT Campus', 'TS-03-UA-4101', 'Sri Venkat Rao', '+91-98480-33001', 'Kazipet Rly Junction → NIT Warangal Gate → Waddepally → School OS Enterprise', 'On Time'),
  ('Route 2 — Hanamkonda & Subedari', 'TS-03-UA-4102', 'Sri Mahender Reddy', '+91-98480-33002', 'Public Garden → Subedari Bus Stand → Nakkalagutta → School OS Enterprise', 'On Time'),
  ('Route 3 — Warangal Chowrasta & MGM', 'TS-03-UA-4103', 'Sri Prakash Goud', '+91-98480-33003', 'Warangal Rly Station → Chowrasta → MGM Hospital → Mulugu X Road → School OS Enterprise', 'Reached Campus'),
  ('Route 4 — Hunter Road & Bhadrakali Bund', 'TS-03-UA-4104', 'Sri Srinivasulu', '+91-98480-33004', 'Bhadrakali Bund → Hunter Road → Kaloji Junction → KuDA Ground → School OS Enterprise', 'On Time');

\connect billing_db;
TRUNCATE TABLE invoices, fee_structures RESTART IDENTITY;
INSERT INTO invoices (id, student_id, student_name, term, amount, status, payment_mode, payment_ref, paid_at) VALUES
  ('RCPT-101', 'STU-901', 'Aarav Kumar', 'Term 2 Tuition (Class 9)', 14500, 'Paid', 'UPI', 'UTR-634918201', NOW()),
  ('RCPT-102', 'STU-802', 'Diya Reddy', 'Term 2 Tuition (Class 8)', 13500, 'Pending', '', '', NULL),
  ('RCPT-103', 'STU-1003', 'Rohan Patel', 'Term 2 Tuition + Board Fee (Class 10)', 16500, 'Overdue', '', '', NULL),
  ('RCPT-104', 'STU-901', 'Aarav Kumar', 'School Bus & Science Lab Fee', 3200, 'Paid', 'Bank Transfer', 'NEFT-992014', NOW()),
  ('RCPT-105', 'STU-404', 'Ishaan Kumar', 'Term 2 Tuition (Class 4 Primary)', 10500, 'Pending', '', '', NULL),
  ('RCPT-106', 'STU-202', 'Kavya Reddy', 'Term 2 Tuition (Class 2 Primary)', 10500, 'Paid', 'UPI', 'UTR-634988112', NOW()),
  ('RCPT-107', 'STU-704', 'Anvi Gupta', 'Term 2 Tuition + Computer Lab (Class 7)', 13200, 'Paid', 'Cash', 'CASH-0412', NOW()),
  ('RCPT-108', 'STU-905', 'Vivaan Joshi', 'Term 2 Tuition (Class 9)', 14500, 'Overdue', '', '', NULL),
  ('RCPT-109', 'STU-1006', 'Saanvi Nair', 'Term 2 Tuition + Pre-Board Exam (Class 10)', 16500, 'Paid', 'UPI', 'UTR-634999420', NOW()),
  ('RCPT-110', 'STU-607', 'Aditya Singh', 'Term 2 Tuition (Class 6)', 12500, 'Pending', '', '', NULL);

INSERT INTO fee_structures (class_grade, tuition_fee, transport_fee, exam_fee, lab_fee, total_fee) VALUES
  ('Class 1–3 (Early Primary)', 9500, 2200, 500, 300, 12500),
  ('Class 4–5 (Primary)', 10500, 2200, 600, 500, 13800),
  ('Class 6–8 (Middle)', 12500, 2400, 800, 900, 16600),
  ('Class 9 (High School)', 14500, 2400, 1000, 1200, 19100),
  ('Class 10 (Board Year)', 15500, 2400, 1600, 1200, 20700);

\connect comms_db;
TRUNCATE TABLE notices, messages, escalations, library_books, office_certificates RESTART IDENTITY;
INSERT INTO notices (title, target, message, author, date) VALUES
  ('SA-1 & Pre-Board Exam Timetable Published', 'All', 'Term examinations begin December 18th. Hall tickets can be printed from Timetable & Student 360° Record.', 'Dr. Ananya Rao', CURRENT_DATE::text),
  ('Parent-Teacher Meeting (PTM)', 'Parents', 'Saturday 10:00 AM to 1:00 PM in respective classrooms. Book 10-min slots in Parent Desk.', 'Dr. Ananya Rao', CURRENT_DATE::text),
  ('Science Exhibition Preparation', 'Students', 'All Class 7–10 project models must be submitted to the Science Lab by Friday.', 'Smt. Lakshmi Nair', CURRENT_DATE::text),
  ('Daily Attendance Submission Reminder', 'Teachers', 'Please submit morning roll-call before 9:30 AM daily or scan ID cards via Attendance QR Check-In.', 'Dr. Ananya Rao', CURRENT_DATE::text);

INSERT INTO messages (sender_username, sender_name, sender_role, recipient_role, recipient_username, subject, body) VALUES
  ('rajesh.kumar', 'Sri Rajesh Kumar', 'Parent', 'Teacher', 'ramesh.sharma', 'Aarav Mathematics Progress', 'Namaste Sir, please let us know if Aarav needs extra practice in Polynomials.'),
  ('ramesh.sharma', 'Sri Ramesh Sharma', 'Teacher', 'Parent', 'rajesh.kumar', 'Re: Aarav Mathematics Progress', 'Namaste Rajesh ji, Aarav is doing very well (94% in Ex 2.4) and helps classmates too.'),
  ('priya.menon', 'Smt. Priya Menon', 'Teacher', 'Parent', 'rajesh.kumar', 'Ishaan Primary Star Badge', 'Ishaan presented an excellent rainwater harvesting poster today in Class 4!');

INSERT INTO escalations (parent_username, parent_name, student_id, category, subject, description, status, principal_reply, resolved_by) VALUES
  ('rajesh.kumar', 'Sri Rajesh Kumar', 'STU-901', 'Transport', 'School Bus Stop Timing (Route 1 — Kazipet)', 'Requesting 5-minute adjustment at NIT Warangal Gate stop due to morning traffic.', 'Resolved', 'Approved with Transport In-charge. Route 1 will arrive at NIT Gate at 07:55 AM from Monday.', 'Dr. Ananya Rao'),
  ('sunita.reddy', 'Smt. Sunita Reddy', 'STU-802', 'Fees', 'Term 2 Fee Installment Request', 'Requesting two-part payment option for RCPT-102 before December 20.', 'Under Review', 'Accounts office has noted your request; confirmation by tomorrow.', 'Dr. Ananya Rao');

INSERT INTO library_books (book_code, title, author, status, issued_to_student_id, issued_to_name, due_date) VALUES
  ('LIB-101', 'NCERT Mathematics Exemplar (Class 9)', 'NCERT Publications', 'Issued', 'STU-901', 'Aarav Kumar', '2026-12-18'),
  ('LIB-102', 'Malgudi Days (School Edition)', 'R. K. Narayan', 'Available', NULL, NULL, NULL),
  ('LIB-103', 'Wings of Fire (Young Readers Edition)', 'Dr. A.P.J. Abdul Kalam', 'Issued', 'STU-802', 'Diya Reddy', '2026-12-20'),
  ('LIB-104', 'Lakhmir Singh Science (Class 9)', 'Lakhmir Singh', 'Available', NULL, NULL, NULL),
  ('LIB-105', 'The Blue Umbrella', 'Ruskin Bond', 'Issued', 'STU-404', 'Ishaan Kumar', '2026-12-21'),
  ('LIB-106', 'Oxford School Atlas (India Edition)', 'Oxford Press', 'Available', NULL, NULL, NULL),
  ('LIB-107', 'Panchatantra Moral Stories (Illustrated)', 'Vishnu Sharma', 'Available', NULL, NULL, NULL),
  ('LIB-108', 'RD Sharma Mathematics (Class 10)', 'R.D. Sharma', 'Issued', 'STU-1006', 'Saanvi Nair', '2026-12-23');

INSERT INTO office_certificates (cert_type, student_id, student_name, class_grade, details, status, issued_by) VALUES
  ('Bonafide', 'STU-901', 'Aarav Kumar', 'Class 9', 'Issued for Passport / Science Olympiad verification (FY 2026–27).', 'Issued', 'Sri Suresh Nair'),
  ('Admission', 'STU-704', 'Anvi Gupta', 'Class 7', 'Enrolled into Class 7 Section A · Admission #ENT-2026-704.', 'Issued', 'Dr. Ananya Rao'),
  ('Bonafide', 'STU-404', 'Ishaan Kumar', 'Class 4', 'Issued for Bank Junior Savings Account opening.', 'Issued', 'Sri Suresh Nair');

import type { Role, UserProfile } from './school.svelte';

const STORAGE_KEY = 'school_os_enterprise_demo_db_v1';

const FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai Kiran', 'Reyansh', 'Karthikeya', 'Krishna', 'Ishaan',
  'Rishabh', 'Siddharth', 'Pranav', 'Nikhil', 'Harsha', 'Ananya', 'Diya', 'Saanvi', 'Aadhya', 'Kiara',
  'Myra', 'Anvi', 'Riya', 'Navya', 'Sahasra', 'Niharika', 'Tanvi', 'Vaishnavi', 'Hasini', 'Charvi'
];

const LAST_NAMES = [
  'Reddy', 'Rao', 'Goud', 'Naidu', 'Chary', 'Kothapalli', 'Gundlapalli', 'Vangapally', 'Mudiraj', 'Yadav',
  'Nalla', 'Chinthala', 'Polishetty', 'Bandi', 'Katakam', 'Marri', 'Kandula', 'Deshpande', 'Kulkarni', 'Sharma',
  'Varma', 'Begum', 'Prasad', 'Murthy'
];

const LOCALITIES = [
  'Subedari, Hanamkonda', 'Nakkalagutta, Hanamkonda', 'Balasamudram, Hanamkonda', 'Naimnagar, Hanamkonda',
  'Kazipet Dargah Road', 'NIT Campus Quarters, Kazipet', 'Waddepally, Hanamkonda', 'Hunter Road, Warangal',
  'Fort Road, Warangal', 'MGM Chowrasta, Warangal', 'Deshaipet, Warangal', 'Madikonda, Kazipet'
];

const COURSE_IDS = ['cls9-math', 'cls9-sci', 'cls8-eng', 'cls10-soc', 'cls7-hin', 'cls6-comp', 'cls4-evs', 'cls1-eng'];
const PHONES = ['+91-98490-', '+91-94401-', '+91-99890-', '+91-98661-'];
const BLOOD = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-'];

function dayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function gradeLetter(score: number): string {
  if (score >= 95) return 'A+';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B+';
  if (score >= 70) return 'B';
  return 'C';
}

interface DemoState {
  nextId: number;
  users: (UserProfile & { password?: string })[];
  courses: any[];
  assignments: any[];
  grades: any[];
  quizzes: any[];
  quizAttempts: any[];
  submissions: any[];
  recaps: any[];
  syllabus: any[];
  conduct: any[];
  coScholastic: any[];
  observations: any[];
  timetables: any[];
  exams: any[];
  classes: any[];
  attendance: any[];
  leaves: any[];
  teacherLeaves: any[];
  substitutes: any[];
  ptmSlots: any[];
  holidays: any[];
  routes: any[];
  invoices: any[];
  feeStructures: any[];
  notices: any[];
  messages: any[];
  escalations: any[];
  library: any[];
  certificates: any[];
  salaryStructures: any[];
  payroll: any[];
  expenses: any[];
  enquiries: any[];
  assessments: any[];
  notifications: any[];
  authAudit: any[];
  academicAudit: any[];
  attendanceAudit: any[];
  aiAudit: any[];
}

function buildInitialState(): DemoState {
  const coreUsers: (UserProfile & { password?: string })[] = [
    { id: 0, username: 'enterprise.admin', fullName: 'Juthi Venkata Samba Shiva Rao', role: 'Admin', email: 'admin@jananvarta.edu', grade: 'Group Administrator · All Branches', admissionNo: 'ADM-000', section: 'Management', bloodGroup: 'O+', guardianPhone: '+91-70368-88559', qualification: 'Owner & Administrator', homeroomClass: 'All Campuses', weeklyHours: 40, officeHours: 'Mon–Sat 09:00–19:00', campusId: 'CAMPUS-MAIN' },
    { id: 1, username: 'enterprise.principal', fullName: 'Dr. Ananya Rao', role: 'Principal', email: 'principal@jananvarta.edu', grade: 'Administration', admissionNo: 'ADM-001', section: 'Office', bloodGroup: 'O+', guardianPhone: '+91-98400-10001', qualification: 'M.A., B.Ed., Ph.D.', homeroomClass: 'All Classes', weeklyHours: 40, officeHours: 'Mon–Sat 09:30–12:00', campusId: 'CAMPUS-MAIN' },
    { id: 101, username: 'madhavi.vp', fullName: 'Smt. Madhavi Reddy', role: 'Principal', email: 'vp@jananvarta.edu', grade: 'Vice Principal · Academics', admissionNo: 'ADM-002', section: 'Office', bloodGroup: 'A+', guardianPhone: '+91-98400-10002', qualification: 'M.Sc., M.Ed.', homeroomClass: 'All Classes', weeklyHours: 40, officeHours: 'Mon–Sat 09:00–15:30', campusId: 'CAMPUS-MAIN' },
    { id: 102, username: 'srinivas.director', fullName: 'Sri Srinivas Rao', role: 'Principal', email: 'director@jananvarta.edu', grade: 'Correspondent & Chairman', admissionNo: 'ADM-003', section: 'Management', bloodGroup: 'O+', guardianPhone: '+91-98400-10003', qualification: 'MBA, Educational Trust', homeroomClass: 'All Campuses', weeklyHours: 30, officeHours: 'Mon/Wed/Fri 10:00–13:00', campusId: 'CAMPUS-MAIN' },
    { id: 2, username: 'meena.accounts', fullName: 'Smt. Meena Deshmukh', role: 'Accountant', email: 'accounts@jananvarta.edu', grade: 'Accounts & Fees', admissionNo: 'FIN-001', section: 'Accounts Office', bloodGroup: 'B+', guardianPhone: '+91-98400-10005', qualification: 'M.Com., Tally ERP', homeroomClass: 'Fee Desk', weeklyHours: 40, officeHours: 'Mon–Sat 09:00–15:30', campusId: 'CAMPUS-MAIN' },
    { id: 103, username: 'venkatesh.fees', fullName: 'Sri Venkatesh Goud', role: 'Accountant', email: 'fees@jananvarta.edu', grade: 'Fee Counter & Hostel Accounts', admissionNo: 'FIN-002', section: 'Accounts Office', bloodGroup: 'O+', guardianPhone: '+91-98400-10021', qualification: 'B.Com., GST & UPI Ops', homeroomClass: 'Fee Counter 2', weeklyHours: 40, officeHours: 'Mon–Sat 08:45–15:45', campusId: 'CAMPUS-MAIN' },
    { id: 104, username: 'srilatha.payroll', fullName: 'Smt. Srilatha Naidu', role: 'Accountant', email: 'payroll@jananvarta.edu', grade: 'Payroll & Compliance Officer', admissionNo: 'FIN-003', section: 'Accounts Office', bloodGroup: 'A+', guardianPhone: '+91-98400-10022', qualification: 'M.Com., PF/ESI Specialist', homeroomClass: 'Payroll Desk', weeklyHours: 40, officeHours: 'Mon–Sat 09:30–16:00', campusId: 'CAMPUS-MAIN' },
    { id: 105, username: 'prashanth.audit', fullName: 'Sri Prashanth Kulkarni', role: 'Accountant', email: 'audit@jananvarta.edu', grade: 'Internal Auditor & Tally Lead', admissionNo: 'FIN-004', section: 'Accounts Office', bloodGroup: 'AB+', guardianPhone: '+91-98400-10023', qualification: 'CA Inter, Tally Prime', homeroomClass: 'Audit Desk', weeklyHours: 40, officeHours: 'Tue–Sat 09:30–16:30', campusId: 'CAMPUS-MAIN' },
    { id: 3, username: 'suresh.clerk', fullName: 'Sri Suresh Nair', role: 'Staff', email: 'office@jananvarta.edu', grade: 'School Office & Library', admissionNo: 'STF-001', section: 'Front Desk', bloodGroup: 'O+', guardianPhone: '+91-98400-10006', qualification: 'B.A., Office Admin', homeroomClass: 'Front Office', weeklyHours: 40, officeHours: 'Mon–Sat 08:30–16:00', campusId: 'CAMPUS-MAIN' },
    { id: 106, username: 'prakash.warden', fullName: 'Sri Prakash Reddy', role: 'Staff', email: 'warden@jananvarta.edu', grade: 'Hostel Warden · Kakatiya Block', admissionNo: 'STF-002', section: 'Residential Wing', bloodGroup: 'O+', guardianPhone: '+91-98400-10031', qualification: 'B.A., Residential Care', homeroomClass: 'Kakatiya Block', weeklyHours: 48, officeHours: '24x7 Campus Duty', campusId: 'CAMPUS-MAIN' },
    { id: 107, username: 'ramesh.driver', fullName: 'Sri Ramesh Yadav', role: 'Staff', email: 'transport@jananvarta.edu', grade: 'Bus Driver · Route 1 (Kazipet)', admissionNo: 'STF-003', section: 'Transport Fleet', bloodGroup: 'B+', guardianPhone: '+91-98400-10032', qualification: 'Heavy Badge · 12 Yrs Exp', homeroomClass: 'Bus #1 TS-03-UA-1042', weeklyHours: 44, officeHours: '06:45–09:00 / 15:15–17:45', campusId: 'CAMPUS-MAIN' },
    { id: 108, username: 'kiran.gate', fullName: 'Sri Kiran Kumar', role: 'Staff', email: 'security@jananvarta.edu', grade: 'Chief Gatekeeper & Pickup Desk', admissionNo: 'STF-004', section: 'Main Gate', bloodGroup: 'O-', guardianPhone: '+91-98400-10033', qualification: 'Ex-Serviceman · Safety Lead', homeroomClass: 'Main Campus Gate', weeklyHours: 48, officeHours: 'Mon–Sat 07:30–18:00', campusId: 'CAMPUS-MAIN' },
    { id: 109, username: 'kavitha.nurse', fullName: 'Smt. Kavitha Rao', role: 'Staff', email: 'infirmary@jananvarta.edu', grade: 'School Nurse · Sick Bay', admissionNo: 'STF-005', section: 'Infirmary', bloodGroup: 'A+', guardianPhone: '+91-98400-10034', qualification: 'B.Sc. Nursing, First Aid', homeroomClass: 'Sick Bay Room G-04', weeklyHours: 40, officeHours: 'Mon–Sat 08:30–16:00', campusId: 'CAMPUS-MAIN' },
    { id: 110, username: 'swapna.admissions', fullName: 'Smt. Swapna Joshi', role: 'Staff', email: 'admissions@jananvarta.edu', grade: 'Admissions Desk & Library', admissionNo: 'STF-006', section: 'Admissions Wing', bloodGroup: 'B+', guardianPhone: '+91-98400-10035', qualification: 'M.A., M.Lib.Sc.', homeroomClass: 'Admissions & Library', weeklyHours: 40, officeHours: 'Mon–Sat 09:00–16:30', campusId: 'CAMPUS-MAIN' },
    { id: 4, username: 'ramesh.sharma', fullName: 'Sri Ramesh Sharma', role: 'Teacher', email: 'ramesh@jananvarta.edu', grade: 'Mathematics', admissionNo: 'FAC-101', section: 'High School', bloodGroup: 'A+', guardianPhone: '+91-98400-10011', qualification: 'M.Sc. Mathematics, B.Ed.', homeroomClass: 'cls9-math', weeklyHours: 22, officeHours: 'Tue/Thu 15:30–16:30', campusId: 'CAMPUS-MAIN' },
    { id: 5, username: 'lakshmi.nair', fullName: 'Smt. Lakshmi Nair', role: 'Teacher', email: 'lakshmi@jananvarta.edu', grade: 'General Science', admissionNo: 'FAC-102', section: 'High School', bloodGroup: 'B+', guardianPhone: '+91-98400-10012', qualification: 'M.Sc. Physics, B.Ed.', homeroomClass: 'cls9-sci', weeklyHours: 20, officeHours: 'Mon/Wed 15:30–16:30', campusId: 'CAMPUS-MAIN' },
    { id: 6, username: 'arjun.verma', fullName: 'Sri Arjun Verma', role: 'Teacher', email: 'arjun@jananvarta.edu', grade: 'Social Studies', admissionNo: 'FAC-103', section: 'High School', bloodGroup: 'O+', guardianPhone: '+91-98400-10013', qualification: 'M.A. History, B.Ed.', homeroomClass: 'cls10-soc', weeklyHours: 20, officeHours: 'Fri 14:30–16:00', campusId: 'CAMPUS-MAIN' },
    { id: 7, username: 'ananya.iyer', fullName: 'Smt. Ananya Iyer', role: 'Teacher', email: 'ananya@jananvarta.edu', grade: 'English & Hindi', admissionNo: 'FAC-104', section: 'Middle School', bloodGroup: 'AB+', guardianPhone: '+91-98400-10014', qualification: 'M.A. English, B.Ed.', homeroomClass: 'cls8-eng', weeklyHours: 20, officeHours: 'Wed/Fri 15:30–16:30', campusId: 'CAMPUS-MAIN' },
    { id: 8, username: 'priya.menon', fullName: 'Smt. Priya Menon', role: 'Teacher', email: 'priya@jananvarta.edu', grade: 'Primary & EVS', admissionNo: 'FAC-105', section: 'Primary Wing', bloodGroup: 'O+', guardianPhone: '+91-98400-10015', qualification: 'B.Sc., D.El.Ed.', homeroomClass: 'cls4-evs', weeklyHours: 24, officeHours: 'Tue/Fri 14:00–15:30', campusId: 'CAMPUS-MAIN' },
    { id: 9, username: 'karthik.rao', fullName: 'Sri Karthik Rao', role: 'Teacher', email: 'karthik@jananvarta.edu', grade: 'Computer Science', admissionNo: 'FAC-106', section: 'High School', bloodGroup: 'B+', guardianPhone: '+91-98400-10016', qualification: 'B.Tech., B.Ed.', homeroomClass: 'cls6-comp', weeklyHours: 18, officeHours: 'Thu 15:00–16:30', campusId: 'CAMPUS-MAIN' },
    { id: 10, username: 'rajesh.kumar', fullName: 'Sri Rajesh Kumar', role: 'Parent', email: 'rajesh.kumar@gmail.com', grade: 'Parent (Aarav & Ishaan)', linkedStudentId: 'STU-901', linkedStudentIds: ['STU-901', 'STU-404'], guardianPhone: '+91-98490-20001', campusId: 'CAMPUS-MAIN' },
    { id: 11, username: 'sunita.reddy', fullName: 'Smt. Sunita Reddy', role: 'Parent', email: 'sunita.reddy@gmail.com', grade: 'Parent (Diya & Kavya)', linkedStudentId: 'STU-802', linkedStudentIds: ['STU-802', 'STU-202'], guardianPhone: '+91-98490-20002' },
    { id: 12, username: 'aarav.kumar', fullName: 'Aarav Kumar', role: 'Student', email: 'aarav@jananvarta.edu', grade: 'Class 9', linkedStudentId: 'STU-901', admissionNo: 'ENT-2026-901', section: 'Section A', bloodGroup: 'O+', guardianPhone: '+91-98490-20001', medicalNotes: 'Locality: Subedari, Hanamkonda · No alerts', homeroomClass: 'cls9-math' },
    { id: 13, username: 'ishaan.kumar', fullName: 'Ishaan Kumar', role: 'Student', email: 'ishaan@jananvarta.edu', grade: 'Class 4', linkedStudentId: 'STU-404', admissionNo: 'ENT-2026-404', section: 'Section A', bloodGroup: 'O+', guardianPhone: '+91-98490-20001', medicalNotes: 'Locality: Subedari, Hanamkonda · No alerts', homeroomClass: 'cls4-evs' },
    { id: 14, username: 'diya.reddy', fullName: 'Diya Reddy', role: 'Student', email: 'diya@jananvarta.edu', grade: 'Class 8', linkedStudentId: 'STU-802', admissionNo: 'ENT-2026-802', section: 'Section B', bloodGroup: 'A+', guardianPhone: '+91-98490-20002', medicalNotes: 'Locality: Kazipet Dargah · Mild dust allergy', homeroomClass: 'cls8-eng' },
    { id: 15, username: 'kavya.reddy', fullName: 'Kavya Reddy', role: 'Student', email: 'kavya@jananvarta.edu', grade: 'Class 2', linkedStudentId: 'STU-202', admissionNo: 'ENT-2026-202', section: 'Section A', bloodGroup: 'A+', guardianPhone: '+91-98490-20002', medicalNotes: 'Wears reading glasses', homeroomClass: 'cls1-eng' },
    { id: 16, username: 'rohan.patel', fullName: 'Rohan Patel', role: 'Student', email: 'rohan@jananvarta.edu', grade: 'Class 10', linkedStudentId: 'STU-1003', admissionNo: 'ENT-2026-1003', section: 'Section A', bloodGroup: 'B+', guardianPhone: '+91-98490-20003', medicalNotes: 'Carries asthma inhaler', homeroomClass: 'cls10-soc' },
    { id: 17, username: 'anvi.gupta', fullName: 'Anvi Gupta', role: 'Student', email: 'anvi@jananvarta.edu', grade: 'Class 7', linkedStudentId: 'STU-704', admissionNo: 'ENT-2026-704', section: 'Section A', bloodGroup: 'AB+', guardianPhone: '+91-98490-20004', medicalNotes: 'No alerts on file', homeroomClass: 'cls7-hin' },
    { id: 18, username: 'saanvi.nair', fullName: 'Saanvi Nair', role: 'Student', email: 'saanvi@jananvarta.edu', grade: 'Class 10', linkedStudentId: 'STU-1006', admissionNo: 'ENT-2026-1006', section: 'Section A', bloodGroup: 'O-', guardianPhone: '+91-98490-20006', medicalNotes: 'No alerts on file', homeroomClass: 'cls10-soc' }
  ];

  let uid = 20;
  const studentNameMap = new Map<string, string>();
  coreUsers.filter((u) => u.linkedStudentId).forEach((u) => studentNameMap.set(u.linkedStudentId!, u.fullName));

  for (let i = 1; i <= 620; i++) {
    const fname = FIRST_NAMES[(i - 1) % FIRST_NAMES.length];
    const lname = LAST_NAMES[((i - 1) * 7) % LAST_NAMES.length];
    const fullName = `${fname} ${lname}`;
    const sid = `STU-${1100 + i}`;
    studentNameMap.set(sid, fullName);
    coreUsers.push({
      id: uid++,
      username: `stu.bulk.${i}`,
      fullName,
      role: 'Student',
      email: `stu.bulk.${i}@jananvarta.edu`,
      grade: `Class ${1 + ((i - 1) % 10)}`,
      linkedStudentId: sid,
      admissionNo: `ENT-2026-${1100 + i}`,
      section: ['Section A', 'Section B', 'Section C'][i % 3],
      bloodGroup: BLOOD[i % BLOOD.length],
      guardianPhone: `${PHONES[i % PHONES.length]}${31000 + i}`,
      medicalNotes: `Locality: ${LOCALITIES[i % LOCALITIES.length]}`,
      homeroomClass: COURSE_IDS[i % COURSE_IDS.length]
    });
  }

  for (let i = 1; i <= 180; i++) {
    const pFirst = ['Srinivas', 'Ramesh', 'Venkatesh', 'Prakash', 'Rajender', 'Kavitha', 'Padma', 'Swathi', 'Lakshmi', 'Anitha'][(i - 1) % 10];
    const lname = LAST_NAMES[((i - 1) * 7) % LAST_NAMES.length];
    const kids = i <= 130 ? [`STU-${1100 + i}`, `STU-${1420 + i}`] : [`STU-${1100 + i}`];
    coreUsers.push({
      id: uid++,
      username: `parent.bulk.${i}`,
      fullName: `${i % 2 === 0 ? 'Sri ' : 'Smt. '}${pFirst} ${lname}`,
      role: 'Parent',
      email: `parent.bulk.${i}@warangalmail.in`,
      grade: `Parent · ${['Hanamkonda', 'Kazipet', 'Warangal'][i % 3]}`,
      linkedStudentId: kids[0],
      linkedStudentIds: kids,
      guardianPhone: `${PHONES[i % PHONES.length]}${31000 + i}`
    });
  }

  const extraFacultyNames = [
    'Venugopal Reddy', 'Satyam Rao', 'Bhaskar Goud', 'Praveen Kulkarni', 'Mallesh Mudiraj', 'Sridevi Naidu',
    'Padmavathi Chary', 'Sireesha Deshpande', 'Kalyani Varma', 'Manjula Rao', 'Thirupathi Reddy', 'Ramakrishna Sastry',
    'Gayathri Rao', 'Uma Sharma', 'Harika Prasad', 'Vamsi Babu', 'Padmini Reddy', 'Raghuveer Goud'
  ];
  extraFacultyNames.forEach((fn, idx) => {
    const i = idx + 1;
    coreUsers.push({
      id: uid++,
      username: `teach.bulk.${i}`,
      fullName: `${i % 2 === 0 ? 'Sri ' : 'Smt. '}${fn}`,
      role: 'Teacher',
      email: `teach.bulk.${i}@jananvarta.edu`,
      grade: ['Telugu & Sanskrit', 'Mathematics', 'Physical Science', 'Biological Science', 'Social Studies', 'English Literature', 'Computer Robotics', 'Primary Wing', 'Art & Craft'][i % 9],
      admissionNo: `FAC-${200 + i}`,
      section: ['High School (HNK)', 'Middle School (KZP)', 'Primary Wing (WGL)'][i % 3],
      bloodGroup: BLOOD[i % BLOOD.length],
      guardianPhone: `+91-98480-${41000 + i}`,
      qualification: ['M.Sc., B.Ed.', 'M.A., B.Ed.', 'M.Tech., B.Ed.', 'B.Sc., D.El.Ed.'][i % 4],
      homeroomClass: COURSE_IDS[i % COURSE_IDS.length],
      weeklyHours: 18 + (i % 7),
      officeHours: 'Mon–Fri 15:30–16:30'
    });
  });

  const courses = [
    { id: 'cls9-math', title: 'Class 9 Mathematics', teacher: 'Sri Ramesh Sharma', department: 'Mathematics', schedule: 'Mon/Wed 09:00 AM', studentsCount: 78 },
    { id: 'cls9-sci', title: 'Class 9 General Science', teacher: 'Smt. Lakshmi Nair', department: 'Science', schedule: 'Tue/Thu 10:30 AM', studentsCount: 78 },
    { id: 'cls8-eng', title: 'Class 8 English Grammar & Literature', teacher: 'Smt. Ananya Iyer', department: 'Languages', schedule: 'Mon/Fri 11:30 AM', studentsCount: 74 },
    { id: 'cls10-soc', title: 'Class 10 Social Studies & Civics', teacher: 'Sri Arjun Verma', department: 'Social Science', schedule: 'Tue/Thu 01:30 PM', studentsCount: 76 },
    { id: 'cls7-hin', title: 'Class 7 Hindi & Moral Science', teacher: 'Smt. Ananya Iyer', department: 'Languages', schedule: 'Wed/Fri 02:30 PM', studentsCount: 68 },
    { id: 'cls6-comp', title: 'Class 6 Computer & Coding Basics', teacher: 'Sri Karthik Rao', department: 'Computer Science', schedule: 'Mon/Thu 10:30 AM', studentsCount: 72 },
    { id: 'cls4-evs', title: 'Class 4 Environmental Studies (EVS)', teacher: 'Smt. Priya Menon', department: 'Primary Wing', schedule: 'Tue/Fri 09:00 AM', studentsCount: 64 },
    { id: 'cls1-eng', title: 'Class 1–2 Foundational English & Rhymes', teacher: 'Smt. Priya Menon', department: 'Primary Wing', schedule: 'Daily 09:45 AM', studentsCount: 60 }
  ];

  const assignments = [
    { id: 'hw-1', courseId: 'cls9-math', title: 'Polynomials & Factorisation Exercise 2.4', dueDate: '2026-12-12', maxPoints: 25, description: 'Solve questions 1 to 10 neatly in Mathematics notebook.' },
    { id: 'hw-2', courseId: 'cls9-sci', title: 'Laws of Motion Diagram & Notes', dueDate: '2026-12-14', maxPoints: 20, description: 'Write Newton three laws with everyday examples.' },
    { id: 'hw-3', courseId: 'cls10-soc', title: 'Indian Freedom Movement Timeline Chart', dueDate: '2026-12-16', maxPoints: 30, description: 'Prepare timeline 1857 to 1947 on A4 sheet.' },
    { id: 'hw-4', courseId: 'cls8-eng', title: 'Formal Letter to Municipal Commissioner, GWMC', dueDate: '2026-12-15', maxPoints: 20, description: 'Draft formal letter regarding park upkeep in Hanamkonda.' },
    { id: 'hw-5', courseId: 'cls6-comp', title: 'Scratch Animation & Flowchart Exercise', dueDate: '2026-12-17', maxPoints: 25, description: 'Draw an algorithm flowchart to check prime numbers.' },
    { id: 'hw-6', courseId: 'cls4-evs', title: 'Water Conservation Poster (Waddepally Tank)', dueDate: '2026-12-13', maxPoints: 15, description: 'Colourful rainwater harvesting diagram with 3 slogans.' }
  ];

  const grades: any[] = [
    { id: 1, studentId: 'STU-901', studentName: 'Aarav Kumar', courseId: 'cls9-math', examTerm: 'FA-1', score: 92, gradeLetter: 'A', remarks: 'Strong algebraic foundation', reportLocked: true, approvedBy: 'Dr. Ananya Rao' },
    { id: 2, studentId: 'STU-901', studentName: 'Aarav Kumar', courseId: 'cls9-math', examTerm: 'SA-1', score: 94, gradeLetter: 'A', remarks: 'Neat factorisation steps', reportLocked: true, approvedBy: 'Dr. Ananya Rao' },
    { id: 3, studentId: 'STU-901', studentName: 'Aarav Kumar', courseId: 'cls9-math', examTerm: 'SA-2', score: 96, gradeLetter: 'A+', remarks: 'Top class performance', reportLocked: true, approvedBy: 'Dr. Ananya Rao' },
    { id: 4, studentId: 'STU-901', studentName: 'Aarav Kumar', courseId: 'cls9-sci', examTerm: 'FA-1', score: 88, gradeLetter: 'B+', remarks: 'Good lab practicals', reportLocked: true, approvedBy: 'Dr. Ananya Rao' },
    { id: 5, studentId: 'STU-901', studentName: 'Aarav Kumar', courseId: 'cls9-sci', examTerm: 'SA-1', score: 89, gradeLetter: 'B+', remarks: 'Well-labelled force diagrams', reportLocked: true, approvedBy: 'Dr. Ananya Rao' },
    { id: 6, studentId: 'STU-802', studentName: 'Diya Reddy', courseId: 'cls8-eng', examTerm: 'FA-1', score: 91, gradeLetter: 'A', remarks: 'Fluent comprehension', reportLocked: true, approvedBy: 'Dr. Ananya Rao' },
    { id: 7, studentId: 'STU-802', studentName: 'Diya Reddy', courseId: 'cls8-eng', examTerm: 'SA-1', score: 95, gradeLetter: 'A+', remarks: 'Excellent letter structure', reportLocked: false, approvedBy: '' },
    { id: 8, studentId: 'STU-404', studentName: 'Ishaan Kumar', courseId: 'cls4-evs', examTerm: 'SA-1', score: 96, gradeLetter: 'A+', remarks: 'Creative rainwater harvesting chart', reportLocked: true, approvedBy: 'Dr. Ananya Rao' },
    { id: 9, studentId: 'STU-1003', studentName: 'Rohan Patel', courseId: 'cls10-soc', examTerm: 'Pre-Board', score: 68, gradeLetter: 'C', remarks: 'Needs extra revision before pre-finals', reportLocked: false, approvedBy: '' },
    { id: 10, studentId: 'STU-1006', studentName: 'Saanvi Nair', courseId: 'cls10-soc', examTerm: 'Pre-Board', score: 96, gradeLetter: 'A+', remarks: 'Top scorer in History & Civics', reportLocked: true, approvedBy: 'Dr. Ananya Rao' }
  ];
  for (let i = 1; i <= 650; i++) {
    const sid = `STU-${1100 + (1 + ((i - 1) % 620))}`;
    const score = 58 + ((i * 7) % 42);
    grades.push({
      id: 10 + i,
      studentId: sid,
      studentName: studentNameMap.get(sid) || sid,
      courseId: COURSE_IDS[i % COURSE_IDS.length],
      examTerm: ['FA-1', 'SA-1', 'FA-2', 'SA-2', 'Pre-Board'][i % 5],
      score,
      gradeLetter: gradeLetter(score),
      remarks: `CBSE CCE Evaluation #${i}`,
      reportLocked: i % 2 === 0,
      approvedBy: i % 2 === 0 ? 'Dr. Ananya Rao' : ''
    });
  }

  const attendance: any[] = [
    { id: 1, classId: 'cls9-math', studentId: 'STU-901', studentName: 'Aarav Kumar', status: 'present', date: dayStr(0), markedBy: 'ramesh.sharma' },
    { id: 2, classId: 'cls9-math', studentId: 'STU-1003', studentName: 'Rohan Patel', status: 'absent', date: dayStr(0), markedBy: 'ramesh.sharma' },
    { id: 3, classId: 'cls8-eng', studentId: 'STU-802', studentName: 'Diya Reddy', status: 'late', date: dayStr(0), markedBy: 'ananya.iyer' },
    { id: 4, classId: 'cls4-evs', studentId: 'STU-404', studentName: 'Ishaan Kumar', status: 'present', date: dayStr(0), markedBy: 'priya.menon' }
  ];
  for (let i = 1; i <= 650; i++) {
    const sid = `STU-${1100 + (1 + ((i - 1) % 620))}`;
    const status = i % 16 === 0 ? 'absent' : i % 11 === 0 ? 'late' : i % 23 === 0 ? 'excused' : 'present';
    attendance.push({
      id: 4 + i,
      classId: COURSE_IDS[i % COURSE_IDS.length],
      studentId: sid,
      studentName: studentNameMap.get(sid) || sid,
      status,
      date: dayStr(-(i % 20)),
      markedBy: ['ramesh.sharma', 'lakshmi.nair', 'ananya.iyer', 'arjun.verma', 'karthik.rao', 'priya.menon'][i % 6]
    });
  }

  const invoices: any[] = [
    { id: 'RCPT-101', studentId: 'STU-901', studentName: 'Aarav Kumar', term: 'Term 2 Tuition (Class 9)', amount: 14500, status: 'Paid', paymentMode: 'UPI', paymentRef: 'UTR-634918201', discountAmount: 0, lateFee: 0 },
    { id: 'RCPT-102', studentId: 'STU-802', studentName: 'Diya Reddy', term: 'Term 2 Tuition (Class 8)', amount: 13500, status: 'Pending', paymentMode: '', paymentRef: '', discountAmount: 0, lateFee: 0 },
    { id: 'RCPT-103', studentId: 'STU-1003', studentName: 'Rohan Patel', term: 'Term 2 Tuition + Board Fee', amount: 16500, status: 'Overdue', paymentMode: '', paymentRef: '', discountAmount: 0, lateFee: 500 },
    { id: 'RCPT-105', studentId: 'STU-404', studentName: 'Ishaan Kumar', term: 'Term 2 Tuition (Class 4)', amount: 10500, status: 'Pending', paymentMode: '', paymentRef: '', discountAmount: 1050, lateFee: 0 }
  ];
  for (let i = 1; i <= 640; i++) {
    const sid = `STU-${1100 + (1 + ((i - 1) % 620))}`;
    const paid = i % 10 < 6;
    const status = paid ? 'Paid' : i % 10 < 9 ? 'Pending' : 'Overdue';
    invoices.push({
      id: `RCPT-B${1000 + i}`,
      studentId: sid,
      studentName: studentNameMap.get(sid) || sid,
      term: ['Term 1 Tuition', 'Term 2 Tuition', 'Term 3 Tuition', 'Transport Fee (HNK/KZP/WGL)', 'Annual Lab & Smartclass'][i % 5],
      amount: i % 4 === 0 ? 16500 : i % 4 === 1 ? 14800 : i % 4 === 2 ? 12500 : 3600,
      status,
      paymentMode: paid ? ['UPI', 'Bank Transfer', 'Cash', 'Cheque'][i % 4] : '',
      paymentRef: paid ? `UTR-${910000 + i}` : '',
      discountAmount: i % 5 === 0 ? 1500 : 0,
      lateFee: status === 'Overdue' ? 500 : 0,
      concessionNote: i % 5 === 0 ? 'Sibling concession 10%' : ''
    });
  }

  const enquiries: any[] = [];
  for (let i = 1; i <= 120; i++) {
    enquiries.push({
      id: i,
      applicationNo: `ADM-2026-${1000 + i}`,
      studentName: `${['Siddharth', 'Niharika', 'Pranav', 'Tanvi', 'Devansh', 'Aarohi', 'Yash', 'Avni', 'Sai Charan', 'Tejaswini'][i % 10]} ${LAST_NAMES[i % 10]}`,
      targetGrade: `Class ${1 + (i % 10)}`,
      guardianName: `Sri/Smt. ${['Nitin', 'Priyanka', 'Subhash', 'Kavita', 'Harish', 'Swapna'][i % 6]} ${LAST_NAMES[i % 6]}`,
      guardianPhone: `+91-98800-${41000 + i}`,
      guardianEmail: `applicant${i}@warangalmail.in`,
      previousSchool: ['Kakatiya Public School, Hanamkonda', 'NIT Campus School, Kazipet', 'Warangal Public School, Subedari', 'Tejaswi Vidyaranya, Warangal', 'Greenwood High, Hunter Road'][i % 5],
      stage: ['Enquiry', 'Document Check', 'Assessment', 'Offered', 'Offered', 'Waitlisted', 'Enrolled'][i % 7],
      concessionPct: i % 4 === 0 ? 10 : 0,
      assignedStudentId: i % 7 === 6 ? `STU-${1100 + i}` : '',
      notes: `Locality: ${LOCALITIES[i % LOCALITIES.length]}`
    });
  }

  const assessments = Array.from({ length: 40 }, (_, idx) => {
    const score = 74 + ((idx * 3) % 24);
    return {
      id: idx + 1,
      enquiryId: idx + 1,
      applicationNo: `ADM-2026-${1001 + idx}`,
      studentName: enquiries[idx]?.studentName || `Applicant ${idx + 1}`,
      targetGrade: enquiries[idx]?.targetGrade || 'Class 5',
      evaluator: ['Sri Ramesh Sharma', 'Smt. Lakshmi Nair', 'Smt. Ananya Iyer'][idx % 3],
      testScore: score,
      readinessRating: score >= 85 ? 'Highly Recommended' : 'Recommended',
      remarks: 'Scored well in Numeracy and English interaction at Hanamkonda Desk'
    };
  });

  const payroll = [
    { id: 'PAY-202611-PRIN', staffUsername: 'enterprise.principal', staffName: 'Dr. Ananya Rao', staffRole: 'Principal', monthLabel: '2026-11 (Nov)', baseSalary: 82000, allowances: 26000, deductions: 4800, netPay: 103200, status: 'Paid', paymentMode: 'NEFT', paymentRef: 'UTR-HR-1101' },
    { id: 'PAY-202611-RAME', staffUsername: 'ramesh.sharma', staffName: 'Sri Ramesh Sharma', staffRole: 'Teacher', monthLabel: '2026-11 (Nov)', baseSalary: 42000, allowances: 12600, deductions: 2400, netPay: 52200, status: 'Paid', paymentMode: 'NEFT', paymentRef: 'UTR-HR-1102' },
    { id: 'PAY-202611-LAKS', staffUsername: 'lakshmi.nair', staffName: 'Smt. Lakshmi Nair', staffRole: 'Teacher', monthLabel: '2026-11 (Nov)', baseSalary: 42000, allowances: 12600, deductions: 2400, netPay: 52200, status: 'Paid', paymentMode: 'NEFT', paymentRef: 'UTR-HR-1103' },
    { id: 'PAY-202611-MEEN', staffUsername: 'meena.accounts', staffName: 'Smt. Meena Deshmukh', staffRole: 'Accountant', monthLabel: '2026-11 (Nov)', baseSalary: 36000, allowances: 10800, deductions: 2000, netPay: 44800, status: 'Paid', paymentMode: 'NEFT', paymentRef: 'UTR-HR-1108' },
    { id: 'PAY-202611-SURE', staffUsername: 'suresh.clerk', staffName: 'Sri Suresh Nair', staffRole: 'Staff', monthLabel: '2026-11 (Nov)', baseSalary: 26000, allowances: 7800, deductions: 1500, netPay: 32300, status: 'Paid', paymentMode: 'NEFT', paymentRef: 'UTR-HR-1109' },
    { id: 'PAY-202612-PRIN', staffUsername: 'enterprise.principal', staffName: 'Dr. Ananya Rao', staffRole: 'Principal', monthLabel: '2026-12 (Dec)', baseSalary: 82000, allowances: 26000, deductions: 4800, netPay: 103200, status: 'Pending', paymentMode: '', paymentRef: '' },
    { id: 'PAY-202612-RAME', staffUsername: 'ramesh.sharma', staffName: 'Sri Ramesh Sharma', staffRole: 'Teacher', monthLabel: '2026-12 (Dec)', baseSalary: 42000, allowances: 12600, deductions: 2400, netPay: 52200, status: 'Pending', paymentMode: '', paymentRef: '' },
    { id: 'PAY-202612-LAKS', staffUsername: 'lakshmi.nair', staffName: 'Smt. Lakshmi Nair', staffRole: 'Teacher', monthLabel: '2026-12 (Dec)', baseSalary: 42000, allowances: 12600, deductions: 2400, netPay: 52200, status: 'Pending', paymentMode: '', paymentRef: '' }
  ];

  const expenses = Array.from({ length: 24 }, (_, idx) => {
    const i = idx + 1;
    return {
      id: i,
      category: ['Transport Diesel', 'Science Lab', 'Utilities & Power', 'IT & Smartboards', 'Sports & Events', 'Building Maintenance'][i % 6],
      title: `${['Bus Diesel (Kazipet Fleet)', 'Science Lab Supplies (Subedari)', 'TGNPDCL Hanamkonda Electricity', 'Smartboard AMC Renewal', 'Annual Sports Meet — KUDA Ground', 'Classroom Furniture & Desks'][i % 6]} #${i}`,
      vendor: ['IndianOil Kazipet Pump', 'Kakatiya Scientific Co., HNK', 'TGNPDCL Hanamkonda', 'EduTech Warangal', 'Decathlon Regional', 'Subedari Timber & Steel'][i % 6],
      amount: 8500 + ((i * 1750) % 24000),
      expenseDate: dayStr(-(i * 2)),
      status: ['Paid', 'Approved', 'Pending', 'Paid'][i % 4],
      requestedBy: 'Sri Suresh Nair',
      approvedBy: i % 4 === 2 ? '' : 'Dr. Ananya Rao'
    };
  });

  return {
    nextId: 5000,
    users: coreUsers,
    courses,
    assignments,
    grades,
    quizzes: [
      { id: 1, courseId: 'cls9-math', title: 'Polynomials Quick Check', questionText: 'What is the degree of polynomial 4x^3 + 2x^2 - 7?', options: ['2', '3', '4', '7'], correctIndex: 1, maxPoints: 10 },
      { id: 2, courseId: 'cls9-sci', title: 'Newton Laws Quiz', questionText: 'SI unit of force is:', options: ['Joule', 'Watt', 'Newton', 'Pascal'], correctIndex: 2, maxPoints: 10 },
      { id: 3, courseId: 'cls10-soc', title: 'Kakatiya Heritage', questionText: 'Which Hanamkonda monument was built in 1163 CE by King Rudra Deva?', options: ['Charminar', 'Thousand Pillar Temple', 'Golconda Fort', 'Qutb Minar'], correctIndex: 1, maxPoints: 10 }
    ],
    quizAttempts: [
      { id: 1, quizId: 1, studentId: 'STU-901', studentName: 'Aarav Kumar', selectedIndex: 1, isCorrect: true, score: 10, attemptedAt: new Date().toISOString() },
      { id: 2, quizId: 2, studentId: 'STU-802', studentName: 'Diya Reddy', selectedIndex: 2, isCorrect: true, score: 10, attemptedAt: new Date().toISOString() }
    ],
    submissions: [
      { id: 1, assignmentId: 'hw-1', studentId: 'STU-901', studentName: 'Aarav Kumar', content: 'Completed Ex 2.4 Q1–Q10 in notebook.', score: 24, feedback: 'Excellent work!', status: 'Graded', submittedAt: new Date().toISOString() },
      { id: 2, assignmentId: 'hw-3', studentId: 'STU-1003', studentName: 'Rohan Patel', content: 'Draft timeline 1857–1947 uploaded.', score: null, feedback: '', status: 'Submitted', submittedAt: new Date().toISOString() },
      { id: 3, assignmentId: 'hw-4', studentId: 'STU-802', studentName: 'Diya Reddy', content: 'Formal letter drafted with proper salutation.', score: null, feedback: '', status: 'Submitted', submittedAt: new Date().toISOString() }
    ],
    recaps: [
      { id: 1, courseId: 'cls9-math', teacherUsername: 'ramesh.sharma', teacherName: 'Sri Ramesh Sharma', topic: 'Algebraic Identities & Remainder Theorem', homework: 'Complete Ex 2.4 problems 1–5', recapDate: dayStr(0) },
      { id: 2, courseId: 'cls9-sci', teacherUsername: 'lakshmi.nair', teacherName: 'Smt. Lakshmi Nair', topic: 'Force, Inertia & Conservation of Momentum', homework: 'Draw labelled diagram in Science notebook', recapDate: dayStr(0) },
      { id: 3, courseId: 'cls8-eng', teacherUsername: 'ananya.iyer', teacherName: 'Smt. Ananya Iyer', topic: 'Active & Passive Voice Practice', homework: 'Write 10 sentences converting active to passive', recapDate: dayStr(0) },
      { id: 4, courseId: 'cls4-evs', teacherUsername: 'priya.menon', teacherName: 'Smt. Priya Menon', topic: 'Photosynthesis & Leaf Shapes', homework: 'Collect 4 different leaves in scrapbook', recapDate: dayStr(0) }
    ],
    syllabus: [
      { id: 1, courseId: 'cls9-math', examTerm: 'SA-1', chapterTitle: 'Ch 1: Number Systems & Surds', status: 'Completed', completionPct: 100, updatedBy: 'Sri Ramesh Sharma' },
      { id: 2, courseId: 'cls9-math', examTerm: 'SA-2', chapterTitle: 'Ch 3: Linear Equations in Two Variables', status: 'In Progress', completionPct: 65, updatedBy: 'Sri Ramesh Sharma' },
      { id: 3, courseId: 'cls9-sci', examTerm: 'SA-1', chapterTitle: 'Ch 9: Force and Laws of Motion', status: 'In Progress', completionPct: 85, updatedBy: 'Smt. Lakshmi Nair' },
      { id: 4, courseId: 'cls10-soc', examTerm: 'Pre-Board', chapterTitle: 'Nationalism in India (1915–1947)', status: 'Completed', completionPct: 100, updatedBy: 'Sri Arjun Verma' }
    ],
    conduct: [
      { id: 1, studentId: 'STU-901', studentName: 'Aarav Kumar', category: 'Merit', title: 'District Science Exhibition Winner', notes: 'Won 1st prize at Warangal District Science Fair.', sharedWithParent: true, author: 'Smt. Lakshmi Nair', createdAt: new Date().toISOString() },
      { id: 2, studentId: 'STU-802', studentName: 'Diya Reddy', category: 'Merit', title: 'Elocution Gold Medal', notes: 'Represented Class 8 at Kaloji Literary Festival.', sharedWithParent: true, author: 'Smt. Ananya Iyer', createdAt: new Date().toISOString() },
      { id: 3, studentId: 'STU-404', studentName: 'Ishaan Kumar', category: 'Merit', title: 'Primary Assembly Star Reader', notes: 'Excellent reading fluency and helpfulness.', sharedWithParent: true, author: 'Smt. Priya Menon', createdAt: new Date().toISOString() }
    ],
    coScholastic: [
      { id: 1, studentId: 'STU-901', studentName: 'Aarav Kumar', examTerm: 'SA-1', artGrade: 'A', sportsGrade: 'A+', disciplineGrade: 'A+', workEducation: 'A', remarks: 'Active in Science Club & Cricket team' },
      { id: 2, studentId: 'STU-802', studentName: 'Diya Reddy', examTerm: 'SA-1', artGrade: 'A+', sportsGrade: 'A', disciplineGrade: 'A+', workEducation: 'A', remarks: 'Lead speaker in Inter-School Elocution' }
    ],
    observations: [
      { id: 1, teacherUsername: 'ramesh.sharma', observer: 'Dr. Ananya Rao', lessonPlanStatus: 'Approved', rating: 4.9, notes: 'Clear blackboard explanations; every student engaged.' },
      { id: 2, teacherUsername: 'lakshmi.nair', observer: 'Dr. Ananya Rao', lessonPlanStatus: 'Approved', rating: 4.8, notes: 'Practical science demo was very effective.' },
      { id: 3, teacherUsername: 'arjun.verma', observer: 'Dr. Ananya Rao', lessonPlanStatus: 'Pending Review', rating: 4.7, notes: 'Submit December Pre-Board revision plan.' }
    ],
    timetables: [
      { id: 1, dayOfWeek: 'Monday', periodTime: '09:00 AM', courseId: 'cls9-math', courseTitle: 'Class 9 Mathematics', teacher: 'Sri Ramesh Sharma', room: 'Room 201' },
      { id: 2, dayOfWeek: 'Monday', periodTime: '10:30 AM', courseId: 'cls6-comp', courseTitle: 'Class 6 Computer Basics', teacher: 'Sri Karthik Rao', room: 'Computer Lab' },
      { id: 3, dayOfWeek: 'Monday', periodTime: '11:30 AM', courseId: 'cls8-eng', courseTitle: 'Class 8 English', teacher: 'Smt. Ananya Iyer', room: 'Room 104' },
      { id: 4, dayOfWeek: 'Tuesday', periodTime: '09:00 AM', courseId: 'cls4-evs', courseTitle: 'Class 4 EVS', teacher: 'Smt. Priya Menon', room: 'Room 102' },
      { id: 5, dayOfWeek: 'Tuesday', periodTime: '10:30 AM', courseId: 'cls9-sci', courseTitle: 'Class 9 General Science', teacher: 'Smt. Lakshmi Nair', room: 'Science Lab' },
      { id: 6, dayOfWeek: 'Tuesday', periodTime: '01:30 PM', courseId: 'cls10-soc', courseTitle: 'Class 10 Social Studies', teacher: 'Sri Arjun Verma', room: 'Room 302' },
      { id: 7, dayOfWeek: 'Wednesday', periodTime: '09:00 AM', courseId: 'cls9-math', courseTitle: 'Class 9 Mathematics', teacher: 'Sri Ramesh Sharma', room: 'Room 201' },
      { id: 8, dayOfWeek: 'Thursday', periodTime: '10:30 AM', courseId: 'cls9-sci', courseTitle: 'Class 9 General Science', teacher: 'Smt. Lakshmi Nair', room: 'Science Lab' },
      { id: 9, dayOfWeek: 'Friday', periodTime: '11:30 AM', courseId: 'cls8-eng', courseTitle: 'Class 8 English', teacher: 'Smt. Ananya Iyer', room: 'Room 104' }
    ],
    exams: [
      { id: 1, courseId: 'cls9-math', examTitle: 'Class 9 SA-1 Mathematics', examDate: '2026-12-18', room: 'Main Assembly Hall', duration: '3 Hours' },
      { id: 2, courseId: 'cls9-sci', examTitle: 'Class 9 SA-1 General Science', examDate: '2026-12-20', room: 'Main Assembly Hall', duration: '3 Hours' },
      { id: 3, courseId: 'cls8-eng', examTitle: 'Class 8 SA-1 English Grammar & Literature', examDate: '2026-12-19', room: 'Room 104', duration: '2.5 Hours' },
      { id: 4, courseId: 'cls10-soc', examTitle: 'Class 10 Pre-Board Social Studies', examDate: '2026-12-22', room: 'Room 302', duration: '3 Hours' }
    ],
    classes: courses.map((c) => ({ classId: c.id, title: c.title, teacher: c.teacher, period: c.schedule.split(' ').slice(1).join(' ') || '09:00 AM' })),
    attendance,
    leaves: [
      { id: 1, studentId: 'STU-802', studentName: 'Diya Reddy', classId: 'cls8-eng', reason: 'Family visit to Bhadrakali & Thousand Pillar Temple', leaveDate: dayStr(0), status: 'Pending', reviewedBy: null },
      { id: 2, studentId: 'STU-905', studentName: 'Vivaan Joshi', classId: 'cls9-sci', reason: 'Doctor note from MGM Hanamkonda', leaveDate: dayStr(-1), status: 'Approved', reviewedBy: 'lakshmi.nair' }
    ],
    teacherLeaves: [
      { id: 1, teacherUsername: 'arjun.verma', teacherName: 'Sri Arjun Verma', leaveDate: dayStr(0), classId: 'cls10-soc', reason: 'District CBSE training at Subedari, Hanamkonda', substituteTeacher: 'Sri Ramesh Sharma', status: 'Approved' },
      { id: 2, teacherUsername: 'karthik.rao', teacherName: 'Sri Karthik Rao', leaveDate: dayStr(2), classId: 'cls6-comp', reason: 'Family function in Karimnagar', substituteTeacher: '', status: 'Pending' }
    ],
    substitutes: [
      { id: 1, absentTeacher: 'Sri Arjun Verma', substituteTeacher: 'Sri Ramesh Sharma', classId: 'cls10-soc', periodLabel: '01:30 PM', subDate: dayStr(0), reason: 'District CBSE training workshop', assignedBy: 'enterprise.principal' }
    ],
    ptmSlots: [
      { id: 1, teacherUsername: 'ramesh.sharma', teacherName: 'Sri Ramesh Sharma', slotDate: '2026-12-12', slotTime: '10:00 AM', studentId: 'STU-901', studentName: 'Aarav Kumar', parentUsername: 'rajesh.kumar', status: 'Booked', notes: 'Discuss Class 9 Maths SA-1 target' },
      { id: 2, teacherUsername: 'ramesh.sharma', teacherName: 'Sri Ramesh Sharma', slotDate: '2026-12-12', slotTime: '10:15 AM', studentId: null, studentName: null, parentUsername: null, status: 'Available', notes: 'Open PTM Slot - Room 201' },
      { id: 3, teacherUsername: 'lakshmi.nair', teacherName: 'Smt. Lakshmi Nair', slotDate: '2026-12-12', slotTime: '10:30 AM', studentId: null, studentName: null, parentUsername: null, status: 'Available', notes: 'Science Lab' },
      { id: 4, teacherUsername: 'ananya.iyer', teacherName: 'Smt. Ananya Iyer', slotDate: '2026-12-12', slotTime: '11:00 AM', studentId: null, studentName: null, parentUsername: null, status: 'Available', notes: 'Room 104' }
    ],
    holidays: [
      { id: 1, holidayDate: '2026-12-25', title: 'Christmas Holiday', category: 'Gazetted Holiday' },
      { id: 2, holidayDate: '2027-01-14', title: 'Makar Sankranti / Bhogi Vacation (Telangana)', category: 'Festival' },
      { id: 3, holidayDate: '2027-01-26', title: 'Republic Day Flag Hoisting — Hanamkonda Campus', category: 'School Event' },
      { id: 4, holidayDate: '2027-02-26', title: 'Maha Shivaratri & Thousand Pillar Temple Fair', category: 'Festival' }
    ],
    routes: [
      { id: 1, routeName: 'Route 1 — Kazipet Junction & NIT Campus', vehicleNo: 'TS-03-UA-4101', driverName: 'Sri Venkat Rao', driverPhone: '+91-98480-33001', stops: 'Kazipet Rly Junction → NIT Warangal Gate → Waddepally → Jananvarta', morningStatus: 'On Time' },
      { id: 2, routeName: 'Route 2 — Hanamkonda & Subedari', vehicleNo: 'TS-03-UA-4102', driverName: 'Sri Mahender Reddy', driverPhone: '+91-98480-33002', stops: 'Public Garden → Subedari Bus Stand → Nakkalagutta → Jananvarta', morningStatus: 'On Time' },
      { id: 3, routeName: 'Route 3 — Warangal Chowrasta & MGM', vehicleNo: 'TS-03-UA-4103', driverName: 'Sri Prakash Goud', driverPhone: '+91-98480-33003', stops: 'Warangal Rly Station → Chowrasta → MGM Hospital → Mulugu X Road → Jananvarta', morningStatus: 'Reached Campus' },
      { id: 4, routeName: 'Route 4 — Hunter Road & Bhadrakali Bund', vehicleNo: 'TS-03-UA-4104', driverName: 'Sri Srinivasulu', driverPhone: '+91-98480-33004', stops: 'Bhadrakali Bund → Hunter Road → Kaloji Junction → KUDA Ground → Jananvarta', morningStatus: 'On Time' },
      { id: 5, routeName: 'Route 5 — Waddepally & Kakatiya University', vehicleNo: 'TS-03-UA-4105', driverName: 'Sri Narasimha Swamy', driverPhone: '+91-98480-33005', stops: 'KU Cross Road → Ashoka Colony → Waddepally Church → Jananvarta', morningStatus: 'On Time' },
      { id: 6, routeName: 'Route 6 — Madikonda & Kazipet Diesel Colony', vehicleNo: 'TS-03-UA-4106', driverName: 'Sri Bikshapathi', driverPhone: '+91-98480-33006', stops: 'Madikonda → Diesel Colony → Fatima Nagar → Jananvarta', morningStatus: 'On Time' }
    ],
    invoices,
    feeStructures: [
      { id: 1, classGrade: 'Class 1–3 (Early Primary)', tuitionFee: 9500, transportFee: 2200, examFee: 500, labFee: 300, totalFee: 12500 },
      { id: 2, classGrade: 'Class 4–5 (Primary)', tuitionFee: 10500, transportFee: 2200, examFee: 600, labFee: 500, totalFee: 13800 },
      { id: 3, classGrade: 'Class 6–8 (Middle)', tuitionFee: 12500, transportFee: 2400, examFee: 800, labFee: 900, totalFee: 16600 },
      { id: 4, classGrade: 'Class 9 (High School)', tuitionFee: 14500, transportFee: 2400, examFee: 1000, labFee: 1200, totalFee: 19100 },
      { id: 5, classGrade: 'Class 10 (Board Year)', tuitionFee: 15500, transportFee: 2400, examFee: 1600, labFee: 1200, totalFee: 20700 }
    ],
    notices: [
      { id: 1, title: 'SA-1 & Pre-Board Exam Timetable Published', target: 'All', message: 'Term examinations begin December 18th. Hall tickets available in Student 360° Record.', author: 'Dr. Ananya Rao', date: dayStr(0) },
      { id: 2, title: 'Parent-Teacher Meeting (PTM) — Hanamkonda & Kazipet Wings', target: 'Parents', message: 'Saturday 10:00 AM to 1:00 PM in classrooms. Book 10-min slots in Parent Desk.', author: 'Dr. Ananya Rao', date: dayStr(0) },
      { id: 3, title: 'Warangal District Science Exhibition Preparation', target: 'Students', message: 'Class 7–10 project models must be submitted to the Science Lab by Friday.', author: 'Smt. Lakshmi Nair', date: dayStr(-1) },
      { id: 4, title: 'Daily Attendance Submission Reminder', target: 'Teachers', message: 'Submit morning roll-call before 9:30 AM daily or use QR Check-In.', author: 'Dr. Ananya Rao', date: dayStr(-2) }
    ],
    messages: [
      { id: 1, senderUsername: 'rajesh.kumar', senderName: 'Sri Rajesh Kumar', senderRole: 'Parent', recipientRole: 'Teacher', recipientUsername: 'ramesh.sharma', subject: 'Aarav Mathematics Progress', body: 'Namaste Sir, please let us know if Aarav needs extra practice in Polynomials.', createdAt: new Date().toISOString() },
      { id: 2, senderUsername: 'ramesh.sharma', senderName: 'Sri Ramesh Sharma', senderRole: 'Teacher', recipientRole: 'Parent', recipientUsername: 'rajesh.kumar', subject: 'Re: Aarav Mathematics Progress', body: 'Namaste Rajesh ji, Aarav is doing very well (94% in Ex 2.4).', createdAt: new Date().toISOString() }
    ],
    escalations: [
      { id: 1, parentUsername: 'rajesh.kumar', parentName: 'Sri Rajesh Kumar', studentId: 'STU-901', category: 'Transport', subject: 'Route 1 NIT Gate Timing', description: 'Requesting 5-min adjustment at NIT Warangal Gate stop.', status: 'Resolved', principalReply: 'Approved. Route 1 arrives at 07:55 AM from Monday.', resolvedBy: 'Dr. Ananya Rao' },
      { id: 2, parentUsername: 'sunita.reddy', parentName: 'Smt. Sunita Reddy', studentId: 'STU-802', category: 'Fees', subject: 'Term 2 Fee Installment Request', description: 'Requesting two-part payment option for RCPT-102.', status: 'Under Review', principalReply: 'Accounts office noted request.', resolvedBy: '' }
    ],
    library: [
      { id: 1, bookCode: 'LIB-101', title: 'NCERT Mathematics Exemplar (Class 9)', author: 'NCERT Publications', status: 'Issued', issuedToStudentId: 'STU-901', issuedToName: 'Aarav Kumar', dueDate: '2026-12-18' },
      { id: 2, bookCode: 'LIB-102', title: 'Malgudi Days (School Edition)', author: 'R. K. Narayan', status: 'Available', issuedToStudentId: null, issuedToName: null, dueDate: null },
      { id: 3, bookCode: 'LIB-103', title: 'Wings of Fire (Young Readers Edition)', author: 'Dr. A.P.J. Abdul Kalam', status: 'Issued', issuedToStudentId: 'STU-802', issuedToName: 'Diya Reddy', dueDate: '2026-12-20' },
      { id: 4, bookCode: 'LIB-104', title: 'Concepts of Physics Vol 1', author: 'H.C. Verma', status: 'Available', issuedToStudentId: null, issuedToName: null, dueDate: null }
    ],
    certificates: [
      { id: 1, certType: 'Bonafide', studentId: 'STU-901', studentName: 'Aarav Kumar', classGrade: 'Class 9', details: 'Issued for Science Olympiad verification (FY 2026–27).', status: 'Issued', issuedBy: 'Sri Suresh Nair' },
      { id: 2, certType: 'Admission', studentId: 'STU-704', studentName: 'Anvi Gupta', classGrade: 'Class 7', details: 'Enrolled Class 7 Section A · ENT-2026-704.', status: 'Issued', issuedBy: 'Dr. Ananya Rao' }
    ],
    salaryStructures: [
      { id: 1, role: 'Principal', baseSalary: 82000, hra: 18000, da: 8000, pfDeduction: 4800, netSalary: 103200 },
      { id: 2, role: 'Teacher', baseSalary: 42000, hra: 8400, da: 4200, pfDeduction: 2400, netSalary: 52200 },
      { id: 3, role: 'Accountant', baseSalary: 36000, hra: 7200, da: 3600, pfDeduction: 2000, netSalary: 44800 },
      { id: 4, role: 'Staff', baseSalary: 26000, hra: 5200, da: 2600, pfDeduction: 1500, netSalary: 32300 }
    ],
    payroll,
    expenses,
    enquiries,
    assessments,
    notifications: [
      { id: 1, title: 'Morning Registry: 8/8 Classes Synced', message: 'Hanamkonda & Kazipet attendance recorded.', category: 'Attendance', severity: 'good', targetRole: 'Principal', linkHref: '/principal-ops', isRead: false },
      { id: 2, title: 'Admission Offers Awaiting Enrollment', message: 'Convert Offered applicants from Hanamkonda/Kazipet in Admissions CRM.', category: 'Admissions', severity: 'info', targetRole: 'Principal', linkHref: '/admissions', isRead: false },
      { id: 3, title: 'Term 3 Tuition Window Open', message: 'UPI & NEFT fee payments open in Finance Ledger (₹).', category: 'Fees', severity: 'warn', targetRole: 'All', linkHref: '/finance', isRead: false }
    ],
    authAudit: [
      { id: 1, username: 'enterprise.principal', role: 'Principal', action: 'Demo Session Ready', createdAt: new Date().toISOString() }
    ],
    academicAudit: [
      { id: 1, actor: 'Dr. Ananya Rao', entity: 'Grades', action: 'Approved SA-1 Lock', details: 'Class 9 & Class 4 marks verified', createdAt: new Date().toISOString() }
    ],
    attendanceAudit: [
      { id: 1, actor: 'Sri Ramesh Sharma', action: 'Roll-Call Sync', details: 'cls9-math attendance submitted', createdAt: new Date().toISOString() }
    ],
    aiAudit: [
      { id: 1, username: 'aarav.kumar', role: 'Student', promptSanitized: 'Explain remainder theorem for polynomials', responsePreview: 'Notice P(x) divided by (x - a) leaves remainder P(a)...', safetyFlag: 'None', createdAt: new Date().toISOString() }
    ]
  };
}

let cachedState: DemoState | null = null;

function getState(): DemoState {
  if (cachedState) return cachedState;
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        cachedState = JSON.parse(saved) as DemoState;
        return cachedState;
      }
    } catch {}
  }
  cachedState = buildInitialState();
  return cachedState;
}

function saveState(st: DemoState) {
  cachedState = st;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
    } catch {}
  }
}

export function resetDemoState() {
  cachedState = null;
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function currentUserFromToken(st: DemoState): UserProfile {
  if (typeof window !== 'undefined') {
    const rawUser = localStorage.getItem('school_os_enterprise_user_profile');
    if (rawUser) {
      try {
        const parsed = JSON.parse(rawUser);
        const found = st.users.find((u) => u.username === parsed.username);
        if (found) return found;
      } catch {}
    }
  }
  return st.users[0];
}

function summarizeBilling(list: any[]) {
  const totalAmount = list.reduce((a, x) => a + Number(x.amount || 0), 0);
  const paidAmount = list.filter((x) => x.status === 'Paid').reduce((a, x) => a + Number(x.amount || 0), 0);
  const pendingAmount = totalAmount - paidAmount;
  return { totalAmount, paidAmount, pendingAmount };
}

function summarizeAttendance(list: any[]) {
  const total = list.length;
  const present = list.filter((x) => x.status === 'present' || x.status === 'late').length;
  const rate = total ? Math.round((present / total) * 100) : 100;
  return { rate, present, total };
}

function maskPii(text: string): string {
  return String(text || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[REDACTED_PHONE]')
    .replace(/\bstu[-_]?\d+\b/gi, '[STUDENT_REF]');
}

export async function demoApiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const st = getState();
  const method = (options.method || 'GET').toUpperCase();
  const url = new URL(path, 'http://demo.local');
  const p = url.pathname;
  const qp = url.searchParams;
  const body: any = options.body ? JSON.parse(String(options.body)) : {};
  const actor = currentUserFromToken(st);

  if (p.endsWith('/health')) return { status: 'ok', demo: true } as T;

  // --- AUTH ---
  if (p === '/api/auth/login' && method === 'POST') {
    const uname = String(body.username || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{1,38}[a-z0-9]$/.test(uname)) {
      throw new Error('Username may only contain letters, numbers, dot (.), underscore (_), or hyphen (-).');
    }
    const found = st.users.find((u) => u.username === uname);
    if (!found) throw new Error('Unknown demo username. Try enterprise.admin, enterprise.principal, ramesh.sharma, rajesh.kumar, aarav.kumar, meena.accounts, suresh.clerk.');
    if (body.password !== 'password123' && (!found.password || body.password !== found.password)) {
      throw new Error('Invalid password (demo password is password123)');
    }
    st.authAudit.unshift({ id: st.nextId++, username: found.username, role: found.role, action: 'Demo Login', createdAt: new Date().toISOString() });
    saveState(st);
    return { token: `demo-jwt-${found.username}`, profile: found } as T;
  }

  if (p === '/api/auth/me') return { profile: actor } as T;
  if (p === '/api/auth/logout' && method === 'POST') return { ok: true, demo: true } as T;
  if (p === '/api/auth/demo-accounts') {
    const roles = ['Admin', 'Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'];
    const sample = roles.flatMap((r) => st.users.filter((u) => u.role === r).slice(0, 2));
    return { demoMode: true, users: sample } as T;
  }

  if (p.startsWith('/api/auth/tenants')) {
    const tenants = (st as any).tenants || [
      { id: 'TS-WARANGAL-01', slug: 'jananvarta-model', schoolName: 'Telangana State Model High School', board: 'Telangana SSC / CBSE', udiseCode: '36090100101', city: 'Hanamkonda', state: 'Telangana', phone: '+91-870-2450100', feePrefix: 'RCPT', academicYear: '2026-27', accentColor: '#1e3a8a', active: true, setupCompleted: true },
      { id: 'TS-HYD-02', slug: 'deccan-valley-high', schoolName: 'Deccan Valley High School', board: 'CBSE (Classes 1-10)', udiseCode: '36220400219', city: 'Madhapur, Hyderabad', state: 'Telangana', phone: '+91-40-23114400', feePrefix: 'DVHS', academicYear: '2026-27', accentColor: '#0f766e', active: true, setupCompleted: false }
    ];
    for (const t of tenants) {
      if (!t.slug) t.slug = t.id === 'TS-WARANGAL-01' ? 'jananvarta-model' : String(t.schoolName || t.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (t.active === undefined) t.active = true;
    }
    (st as any).tenants = tenants;
    const activeTid = (typeof window !== 'undefined' && localStorage.getItem('school_os_enterprise_tenant_id')) || 'TS-WARANGAL-01';
    const cur = tenants.find((t: any) => t.id === activeTid) || tenants[0];
    const slugMatch = p.match(/^\/api\/auth\/tenants\/by-slug\/([^/]+)$/);
    if (slugMatch && method === 'GET') {
      const want = decodeURIComponent(slugMatch[1]).trim().toLowerCase();
      const found = tenants.find((t: any) => t.active !== false && String(t.slug || '').toLowerCase() === want);
      if (!found) throw new Error('School not found');
      return {
        tenant: {
          id: found.id,
          slug: found.slug,
          schoolName: found.schoolName,
          board: found.board,
          city: found.city,
          state: found.state,
          phone: found.phone,
          academicYear: found.academicYear,
          accentColor: found.accentColor,
          address: found.address || null,
          siteSettings: {
            ...(found.siteSettings?.homepage ? { homepage: found.siteSettings.homepage } : {}),
            ...(found.siteSettings?.theme ? { theme: found.siteSettings.theme } : {})
          }
        }
      } as T;
    }
    if (p === '/api/auth/tenants/current' && method === 'GET') return { tenant: cur } as T;
    if (p === '/api/auth/tenants/current' && method === 'PUT') {
      const nextSite = body.siteSettings
        ? {
            ...(cur.siteSettings || {}),
            ...body.siteSettings,
            homepage: body.siteSettings.homepage
              ? { ...(cur.siteSettings?.homepage || {}), ...body.siteSettings.homepage }
              : cur.siteSettings?.homepage,
            theme: body.siteSettings.theme
              ? { ...(cur.siteSettings?.theme || {}), ...body.siteSettings.theme }
              : cur.siteSettings?.theme,
            roleAccess: body.siteSettings.roleAccess
              ? { ...(cur.siteSettings?.roleAccess || {}), ...body.siteSettings.roleAccess }
              : cur.siteSettings?.roleAccess
          }
        : cur.siteSettings;
      Object.assign(cur, { ...body, ...(nextSite ? { siteSettings: nextSite } : {}) });
      saveState(st);
      return { tenant: cur } as T;
    }
    if (p === '/api/auth/tenants/preset-setup' && method === 'POST') {
      cur.board = body.board || cur.board;
      cur.academicYear = body.academicYear || cur.academicYear;
      cur.setupCompleted = true;
      saveState(st);
      return { tenant: cur, gradesConfigured: ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'] } as T;
    }
    if (p === '/api/auth/tenants' && method === 'GET') return { tenants, activeTenantId: cur.id } as T;
    if (p === '/api/auth/tenants' && method === 'POST') {
      const id = String(body.id || `TS-${st.nextId++}`).toUpperCase();
      const baseSlug = String(body.slug || body.schoolName || id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || id.toLowerCase();
      let slug = baseSlug;
      let n = 2;
      while (tenants.some((t: any) => String(t.slug || '').toLowerCase() === slug)) slug = `${baseSlug}-${n++}`;
      const created = { id, slug, schoolName: body.schoolName || 'New School', board: body.board || 'CBSE', udiseCode: body.udiseCode || '360900001', city: body.city || 'Hyderabad', state: 'Telangana', phone: '+91-40-20001000', feePrefix: 'RCPT', academicYear: '2026-27', accentColor: '#1e3a8a', active: true, setupCompleted: false };
      tenants.push(created);
      saveState(st);
      return { tenant: created, seededPrincipalUsername: `principal.${created.id.toLowerCase()}` } as T;
    }
    const delMatch = p.match(/^\/api\/auth\/tenants\/([^/]+)$/);
    if (delMatch && method === 'DELETE') {
      const targetId = decodeURIComponent(delMatch[1]);
      if (targetId === 'TS-WARANGAL-01') throw new Error('Primary demo branch cannot be deleted');
      const idx = tenants.findIndex((t: any) => t.id === targetId);
      if (idx < 0) throw new Error('Branch not found');
      if (qp.get('hard') === 'true') {
        tenants.splice(idx, 1);
        saveState(st);
        return { deleted: true, hard: true, id: targetId } as T;
      }
      tenants[idx].active = false;
      saveState(st);
      return { deleted: true, hard: false, id: targetId, active: false } as T;
    }
  }

  if (p === '/api/auth/otp/request' && method === 'POST') {
    const tail = String(body.phone || '').replace(/\D/g, '').slice(-10);
    const found = st.users.find((u) => String(u.guardianPhone || '').replace(/\D/g, '').slice(-10) === tail) || st.users[9];
    const code = '482910';
    (st as any).lastDemoOtp = { username: found.username, code };
    saveState(st);
    return { sent: true, maskedPhone: `******${tail.slice(-4) || '0001'}`, accountName: found.fullName, role: found.role, expiresInSec: 300, demoOtp: code } as T;
  }
  if (p === '/api/auth/otp/verify' && method === 'POST') {
    const pending = (st as any).lastDemoOtp;
    const found = (pending && st.users.find((u) => u.username === pending.username)) || st.users[9];
    return { token: `demo-jwt-${found.username}`, profile: found } as T;
  }

  if (p === '/api/auth/register' && method === 'POST') {
    const uname = String(body.username || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{1,38}[a-z0-9]$/.test(uname)) {
      throw new Error('Username must be 3–40 chars (letters, numbers, ., _, - only; no spaces or special symbols)');
    }
    if (st.users.some((u) => u.username === uname)) throw new Error('Username already exists');
    const fn = String(body.fullName || '').trim();
    if (fn && !/^[A-Za-z][A-Za-z\s.'-]{1,59}$/.test(fn)) {
      throw new Error('Full name may only contain letters, spaces, dots, apostrophes, and hyphens');
    }
    if (!body.password || String(body.password).trim().length < 6) {
      throw new Error('Password must be at least 6 characters');
    }
    const roleVal = (body.role as Role) || 'Student';
    const gradeVal =
      roleVal === 'Principal'
        ? 'Administration'
        : roleVal === 'Accountant'
          ? 'Accounts & Fees'
          : roleVal === 'Staff'
            ? 'School Office & Library'
            : roleVal === 'Parent'
              ? ''
              : body.grade || 'Class 8';
    const linkedVal =
      roleVal === 'Student'
        ? body.linkedStudentId || `STU-${st.nextId}`
        : roleVal === 'Parent'
          ? body.linkedStudentId || null
          : null;
    const created: UserProfile & { password?: string } = {
      id: st.nextId++,
      username: uname,
      password: body.password,
      fullName: fn || uname,
      role: roleVal,
      email: body.email || `${uname}@jananvarta.edu`,
      grade: gradeVal,
      section: 'Section A',
      admissionNo: body.admissionNo || `ENT-2026-${st.nextId}`,
      linkedStudentId: linkedVal,
      linkedStudentIds: body.linkedStudentIds || (roleVal === 'Parent' && linkedVal ? [linkedVal] : []),
      bloodGroup: body.bloodGroup || 'O+',
      guardianPhone: body.guardianPhone || '+91-98490-55000'
    };
    st.users.push(created);
    saveState(st);
    return { token: `demo-jwt-${created.username}`, profile: created } as T;
  }

  if (p === '/api/auth/users' && method === 'GET') {
    let list = st.users;
    const role = qp.get('role');
    const q = (qp.get('q') || '').trim().toLowerCase();
    const sid = qp.get('studentId');
    if (role) list = list.filter((u) => u.role === role);
    if (sid) list = list.filter((u) => u.linkedStudentId === sid || (u.linkedStudentIds || []).includes(sid));
    if (q) list = list.filter((u) => u.username.toLowerCase().includes(q) || u.fullName.toLowerCase().includes(q) || (u.linkedStudentId || '').toLowerCase().includes(q));
    return { users: list } as T;
  }

  if (p.startsWith('/api/auth/users/') && p !== '/api/auth/users/promote') {
    const id = Number(p.split('/').pop());
    if (method === 'PUT') {
      const fn = String(body.fullName ?? '').trim();
      if (fn && !/^[A-Za-z][A-Za-z\s.'-]{1,59}$/.test(fn)) {
        throw new Error('Full name may only contain letters, spaces, dots, apostrophes, and hyphens');
      }
      if (body.email && String(body.email).trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(body.email).trim())) {
        throw new Error('Please enter a valid email address');
      }
      if (body.password && String(body.password).trim().length < 6) {
        throw new Error('Password must be at least 6 characters');
      }
      const idx = st.users.findIndex((u) => u.id === id);
      if (idx >= 0) st.users[idx] = { ...st.users[idx], ...body };
      saveState(st);
      return { user: st.users[idx] } as T;
    }
    if (method === 'DELETE') {
      st.users = st.users.filter((u) => u.id !== id);
      saveState(st);
      return { deleted: true } as T;
    }
  }

  if (p === '/api/auth/users/promote' && method === 'POST') {
    let promoted = 0;
    st.users.forEach((u) => {
      if (u.role === 'Student' && u.grade === body.fromGrade) {
        u.grade = body.toGrade;
        promoted += 1;
      }
    });
    saveState(st);
    return { promotedCount: promoted } as T;
  }

  if (p === '/api/auth/impersonate' && method === 'POST') {
    const target = st.users.find((u) => u.username === body.username);
    if (!target) throw new Error('User not found');
    return { token: `demo-jwt-${target.username}`, profile: target } as T;
  }

  if (p === '/api/auth/change-password' && method === 'POST') return { ok: true } as T;
  if (p === '/api/auth/audit') return { logs: st.authAudit.slice(0, 50) } as T;
  if (p === '/api/auth/system-metrics') {
    const byRole: Record<string, number> = {};
    for (const u of st.users) byRole[u.role] = (byRole[u.role] || 0) + 1;
    return {
      timestamp: new Date().toISOString(),
      demoMode: true,
      nodeVersion: 'v22 (demo)',
      platform: 'linux x64',
      hostname: 'sandbox-demo',
      osUptimeSec: 86400 * 3 + 5400,
      processUptimeSec: 18420,
      db: { connected: true, latencyMs: 4 },
      cpu: { count: 4, load1: 0.42, load5: 0.38, load15: 0.31, pct: 11 },
      memory: { totalBytes: 8 * 1024 ** 3, usedBytes: 3.1 * 1024 ** 3, freeBytes: 4.9 * 1024 ** 3, pct: 39 },
      disk: { totalBytes: 50 * 1024 ** 3, usedBytes: 14.2 * 1024 ** 3, freeBytes: 35.8 * 1024 ** 3, pct: 28 },
      tenants: { total: ((st as any).tenants?.length || 2), active: ((st as any).tenants?.length || 2) },
      users: { total: st.users.length, byRole }
    } as T;
  }
  if (p === '/api/auth/contacts') {
    const sid = qp.get('studentId');
    const role = qp.get('role');
    const contacts = st.users.filter((u) => {
      if (sid) {
        const ids = Array.isArray(u.linkedStudentIds) ? u.linkedStudentIds : u.linkedStudentId ? [u.linkedStudentId] : [];
        return ids.includes(sid) || u.linkedStudentId === sid;
      }
      if (role) return u.role === role;
      return true;
    });
    return { contacts } as T;
  }
  if (p === '/api/auth/parent-links' && method === 'POST') {
    const parent = st.users.find((u) => u.username === body.parentUsername || u.id === Number(body.parentId));
    if (parent && body.studentId) {
      const ids = Array.isArray(parent.linkedStudentIds) ? parent.linkedStudentIds : parent.linkedStudentId ? [parent.linkedStudentId] : [];
      if (!ids.includes(body.studentId)) ids.push(body.studentId);
      parent.linkedStudentIds = ids;
      if (!parent.linkedStudentId) parent.linkedStudentId = body.studentId;
      saveState(st);
    }
    return { linked: true } as T;
  }

  // --- ACADEMIC ---
  if (p === '/api/academic/courses') {
    if (method === 'GET') return { courses: st.courses } as T;
    if (method === 'POST') {
      const item = { id: body.id || `cls-${st.nextId++}`, ...body, studentsCount: Number(body.studentsCount || 32) };
      st.courses.push(item);
      saveState(st);
      return item as T;
    }
  }
  if (p.startsWith('/api/academic/courses/') && method === 'DELETE') {
    const cid = decodeURIComponent(p.split('/').pop() || '');
    st.courses = st.courses.filter((c) => c.id !== cid);
    saveState(st);
    return { deleted: true } as T;
  }
  if (p === '/api/academic/assignments') {
    if (method === 'GET') return { assignments: st.assignments } as T;
    if (method === 'POST') {
      const item = { id: `hw-${st.nextId++}`, ...body };
      st.assignments.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/academic/grades') {
    if (method === 'GET') {
      const sid = qp.get('studentId');
      const list = sid ? st.grades.filter((g) => g.studentId === sid) : st.grades;
      return { grades: list } as T;
    }
    if (method === 'POST') {
      const sc = Number(body.score || 0);
      const item = { id: st.nextId++, ...body, score: sc, gradeLetter: gradeLetter(sc), reportLocked: false };
      st.grades.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/academic/grades/bulk' && method === 'POST') {
    const entries = Array.isArray(body.entries) ? body.entries : [];
    entries.forEach((e: any) => {
      const sc = Number(e.score || 0);
      st.grades.unshift({ id: st.nextId++, courseId: body.courseId, examTerm: body.examTerm, ...e, score: sc, gradeLetter: gradeLetter(sc), reportLocked: false });
    });
    saveState(st);
    return { insertedCount: entries.length } as T;
  }
  if (p === '/api/academic/grades/approve' && method === 'POST') {
    let updatedCount = 0;
    st.grades.forEach((g) => {
      if (!g.reportLocked) {
        g.reportLocked = Boolean(body.lock ?? true);
        g.approvedBy = actor.fullName;
        updatedCount += 1;
      }
    });
    saveState(st);
    return { updatedCount } as T;
  }
  if (p === '/api/academic/transcript') {
    const sid = qp.get('studentId') || actor.linkedStudentId || 'STU-901';
    const sg = st.grades.filter((g) => g.studentId === sid);
    const byCourse = new Map<string, { courseId: string; fa: number[]; sa: number[]; pre: number[] }>();
    sg.forEach((g) => {
      const entry: { courseId: string; fa: number[]; sa: number[]; pre: number[] } =
        byCourse.get(g.courseId) || { courseId: g.courseId, fa: [], sa: [], pre: [] };
      const t = String(g.examTerm || '');
      if (t.startsWith('FA')) entry.fa.push(Number(g.score));
      else if (t.startsWith('Pre')) entry.pre.push(Number(g.score));
      else entry.sa.push(Number(g.score));
      byCourse.set(g.courseId, entry);
    });
    const avg = (arr: number[], fb: number) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : fb);
    const subjects = Array.from(byCourse.values()).map((c) => {
      const faPct = avg(c.fa, avg(c.sa, 85));
      const saPct = avg(c.sa, faPct);
      const weightedPct = Math.round(faPct * 0.4 + saPct * 0.6);
      return { courseId: c.courseId, faPct, saPct, weightedPct, gradeLetter: gradeLetter(weightedPct) };
    });
    const overallPct = subjects.length ? Math.round(subjects.reduce((a, s) => a + s.weightedPct, 0) / subjects.length) : 0;
    return { subjects, overallPct, cgpa: Number((overallPct / 9.5).toFixed(2)) } as T;
  }
  if (p === '/api/academic/quizzes') {
    if (method === 'GET') return { quizzes: st.quizzes, attempts: st.quizAttempts } as T;
    if (method === 'POST') {
      const qz = { id: st.nextId++, ...body };
      st.quizzes.unshift(qz);
      saveState(st);
      return qz as T;
    }
  }
  if (p.match(/^\/api\/academic\/quizzes\/\d+\/attempt$/) && method === 'POST') {
    const qid = Number(p.split('/')[4]);
    const qz = st.quizzes.find((x) => x.id === qid);
    const isCorrect = qz ? Number(body.selectedIndex) === Number(qz.correctIndex) : false;
    const att = { id: st.nextId++, quizId: qid, studentId: actor.linkedStudentId || actor.username, studentName: actor.fullName, selectedIndex: Number(body.selectedIndex), isCorrect, score: isCorrect ? (qz?.maxPoints || 10) : 0, attemptedAt: new Date().toISOString() };
    st.quizAttempts.unshift(att);
    saveState(st);
    return att as T;
  }
  if (p === '/api/academic/submissions') {
    if (method === 'GET') {
      const sid = qp.get('studentId');
      return { submissions: sid ? st.submissions.filter((x) => x.studentId === sid) : st.submissions } as T;
    }
    if (method === 'POST') {
      const sub = { id: st.nextId++, studentId: actor.linkedStudentId || actor.username, studentName: actor.fullName, status: 'Submitted', submittedAt: new Date().toISOString(), ...body };
      st.submissions.unshift(sub);
      saveState(st);
      return sub as T;
    }
  }
  if (p.startsWith('/api/academic/submissions/') && method === 'PATCH') {
    const id = Number(p.split('/').pop());
    const idx = st.submissions.findIndex((s) => s.id === id);
    if (idx >= 0) st.submissions[idx] = { ...st.submissions[idx], ...body, status: 'Graded' };
    saveState(st);
    return (st.submissions[idx] || {}) as T;
  }
  if (p === '/api/academic/recaps') {
    if (method === 'GET') return { recaps: st.recaps } as T;
    if (method === 'POST') {
      const item = { id: st.nextId++, teacherUsername: actor.username, teacherName: actor.fullName, recapDate: dayStr(0), ...body };
      st.recaps.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/academic/syllabus') {
    if (method === 'GET') return { topics: st.syllabus } as T;
    if (method === 'POST') {
      const item = { id: st.nextId++, updatedBy: actor.fullName, ...body };
      st.syllabus.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/academic/conduct') {
    if (method === 'GET') {
      const sid = qp.get('studentId');
      return { records: sid ? st.conduct.filter((c) => c.studentId === sid) : st.conduct } as T;
    }
    if (method === 'POST') {
      const item = { id: st.nextId++, author: actor.fullName, createdAt: new Date().toISOString(), ...body };
      st.conduct.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/academic/co-scholastic') {
    if (method === 'GET') {
      const sid = qp.get('studentId');
      return { records: sid ? st.coScholastic.filter((c) => c.studentId === sid) : st.coScholastic } as T;
    }
    if (method === 'POST') {
      const item = { id: st.nextId++, ...body };
      st.coScholastic.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/academic/teacher-oversight') {
    if (method === 'GET') return { observations: st.observations } as T;
    if (method === 'POST') {
      const item = { id: st.nextId++, observer: actor.fullName, ...body };
      st.observations.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/academic/timetables') return { timetables: st.timetables } as T;
  if (p === '/api/academic/exams') return { exams: st.exams } as T;
  if (p === '/api/academic/compliance/homework-sla') {
    return { sla: st.assignments.map((a) => ({ assignmentId: a.id, title: a.title, ungradedCount: st.submissions.filter((s) => s.assignmentId === a.id && s.status !== 'Graded').length })) } as T;
  }
  if (p === '/api/academic/audit') return { logs: st.academicAudit } as T;

  // --- ATTENDANCE ---
  if (p === '/api/attendance/classes') return { classes: st.classes } as T;
  if (p === '/api/attendance/attendance') {
    const sid = qp.get('studentId');
    const cid = qp.get('classId');
    let recs = st.attendance;
    if (sid) recs = recs.filter((r) => r.studentId === sid);
    if (cid) recs = recs.filter((r) => r.classId === cid);
    return { records: recs.slice(0, 150), summary: summarizeAttendance(recs) } as T;
  }
  if (p.startsWith('/api/attendance/attendance/') && !['mark', 'bulk', 'qr-checkin'].includes(p.split('/').pop() || '')) {
    const cid = decodeURIComponent(p.split('/').pop() || '');
    const recs = st.attendance.filter((r) => r.classId === cid);
    return { records: recs.slice(0, 150), summary: summarizeAttendance(recs) } as T;
  }
  if (p === '/api/attendance/attendance/mark' && method === 'POST') {
    const rec = { id: st.nextId++, date: dayStr(0), markedBy: actor.username, ...body };
    st.attendance.unshift(rec);
    saveState(st);
    return rec as T;
  }
  if (p === '/api/attendance/attendance/bulk' && method === 'POST') {
    const entries = Array.isArray(body.entries) ? body.entries : [];
    entries.forEach((e: any) => st.attendance.unshift({ id: st.nextId++, classId: body.classId, date: body.date || dayStr(0), markedBy: actor.username, ...e }));
    saveState(st);
    return { markedCount: entries.length } as T;
  }
  if (p === '/api/attendance/attendance/qr-checkin' && method === 'POST') {
    const stu = st.users.find((u) => u.linkedStudentId === body.studentId || u.username === body.studentId);
    const rec = { id: st.nextId++, classId: body.classId || stu?.homeroomClass || 'cls9-math', studentId: stu?.linkedStudentId || body.studentId, studentName: stu?.fullName || body.studentId, status: 'present', date: dayStr(0), markedBy: 'qr-gate' };
    st.attendance.unshift(rec);
    saveState(st);
    return rec as T;
  }
  if (p === '/api/attendance/leaves') {
    if (method === 'GET') return { leaves: st.leaves } as T;
    if (method === 'POST') {
      const lv = { id: st.nextId++, status: 'Pending', reviewedBy: null, ...body };
      st.leaves.unshift(lv);
      saveState(st);
      return lv as T;
    }
  }
  if (p.startsWith('/api/attendance/leaves/') && method === 'PATCH') {
    const id = Number(p.split('/').pop());
    const idx = st.leaves.findIndex((l) => l.id === id);
    if (idx >= 0) st.leaves[idx] = { ...st.leaves[idx], status: body.status, reviewedBy: actor.username };
    saveState(st);
    return (st.leaves[idx] || {}) as T;
  }
  if (p === '/api/attendance/teacher-leaves') {
    if (method === 'GET') return { leaves: st.teacherLeaves } as T;
    if (method === 'POST') {
      const tl = { id: st.nextId++, teacherUsername: actor.username, teacherName: actor.fullName, status: 'Pending', ...body };
      st.teacherLeaves.unshift(tl);
      saveState(st);
      return tl as T;
    }
  }
  if (p.startsWith('/api/attendance/teacher-leaves/') && method === 'PATCH') {
    const id = Number(p.split('/').pop());
    const idx = st.teacherLeaves.findIndex((l) => l.id === id);
    if (idx >= 0) st.teacherLeaves[idx] = { ...st.teacherLeaves[idx], ...body };
    saveState(st);
    return (st.teacherLeaves[idx] || {}) as T;
  }
  if (p === '/api/attendance/substitutes') {
    if (method === 'GET') return { substitutes: st.substitutes } as T;
    if (method === 'POST') {
      const s = { id: st.nextId++, subDate: dayStr(0), assignedBy: actor.username, ...body };
      st.substitutes.unshift(s);
      saveState(st);
      return s as T;
    }
  }
  if (p === '/api/attendance/ptm-slots') {
    if (method === 'GET') return { slots: st.ptmSlots } as T;
    if (method === 'POST') {
      const slot = { id: st.nextId++, status: 'Booked', parentUsername: actor.username, ...body };
      st.ptmSlots.unshift(slot);
      saveState(st);
      return slot as T;
    }
  }
  if (p === '/api/attendance/holidays') return { holidays: st.holidays } as T;
  if (p === '/api/attendance/transport') {
    if (method === 'GET') return { routes: st.routes } as T;
    if (method === 'POST') {
      const route = { id: st.nextId++, morningStatus: 'On Time', ...body };
      st.routes.push(route);
      saveState(st);
      return route as T;
    }
  }
  if (p.startsWith('/api/attendance/transport/')) {
    const id = Number(p.split('/').pop());
    const idx = st.routes.findIndex((r: any) => Number(r.id) === id);
    if (method === 'PATCH' && idx >= 0) {
      st.routes[idx] = { ...st.routes[idx], ...body };
      saveState(st);
      return st.routes[idx] as T;
    }
    if (method === 'DELETE' && idx >= 0) {
      st.routes.splice(idx, 1);
      saveState(st);
      return { deleted: true, id } as T;
    }
  }
  if (p === '/api/attendance/compliance/registry') {
    return { date: dayStr(0), compliance: st.classes.map((c) => ({ classId: c.classId, title: c.title, teacher: c.teacher, status: 'Submitted' })) } as T;
  }
  if (p === '/api/attendance/compliance/uninformed-absences') {
    return { uninformed: st.attendance.filter((a) => a.status === 'absent').slice(0, 12) } as T;
  }
  if (p === '/api/attendance/audit') return { logs: st.attendanceAudit } as T;

  // --- BILLING ---
  if (p === '/api/billing/invoices') {
    if (method === 'GET') {
      const sid = qp.get('studentId');
      const list = sid ? st.invoices.filter((i) => i.studentId === sid) : st.invoices;
      return { invoices: list, summary: summarizeBilling(list) } as T;
    }
    if (method === 'POST') {
      const inv = { id: `RCPT-${st.nextId++}`, status: 'Pending', paymentMode: '', paymentRef: '', discountAmount: 0, lateFee: 0, ...body };
      st.invoices.unshift(inv);
      saveState(st);
      return inv as T;
    }
  }
  if (p === '/api/billing/invoices/bulk-generate' && method === 'POST') {
    const students = st.users.filter((u) => u.role === 'Student').slice(0, 25);
    students.forEach((s) => {
      st.invoices.unshift({ id: `RCPT-${st.nextId++}`, studentId: s.linkedStudentId || s.username, studentName: s.fullName, term: body.term || 'Term 3 Tuition', amount: Number(body.amount || 14500), status: 'Pending', paymentMode: '', paymentRef: '', discountAmount: Number(body.discountAmount || 0), lateFee: 0 });
    });
    saveState(st);
    return { createdCount: students.length } as T;
  }
  if (p.match(/^\/api\/billing\/invoices\/[^/]+\/credit-note$/) && method === 'POST') {
    const id = decodeURIComponent(p.split('/')[4] || '');
    const idx = st.invoices.findIndex((i) => i.id === id);
    if (idx < 0) throw new Error('Invoice not found');
    const inv = st.invoices[idx];
    const cn = { id: `CN-${st.nextId++}`, invoiceId: inv.id, studentId: inv.studentId, studentName: inv.studentName, amount: inv.amount, reason: body.reason || 'Credit note reversal', issuedBy: actor.fullName, createdAt: new Date().toISOString() };
    (st as any).creditNotes = [cn, ...((st as any).creditNotes || [])];
    st.invoices[idx] = { ...inv, status: 'Cancelled' };
    saveState(st);
    return { creditNote: cn, invoice: st.invoices[idx] } as T;
  }
  if (p === '/api/billing/credit-notes') {
    return { creditNotes: (st as any).creditNotes || [] } as T;
  }
  if (p.startsWith('/api/billing/invoices/')) {
    const id = decodeURIComponent(p.split('/').pop() || '');
    const idx = st.invoices.findIndex((i) => i.id === id);
    if (method === 'PUT' && idx >= 0) {
      st.invoices[idx] = { ...st.invoices[idx], ...body };
      saveState(st);
      return st.invoices[idx] as T;
    }
    if (method === 'PATCH' && idx >= 0) {
      st.invoices[idx] = { ...st.invoices[idx], status: 'Paid', paymentMode: body.paymentMode || 'UPI', paymentRef: body.paymentRef || `UTR-${st.nextId}`, paidAt: new Date().toISOString() };
      saveState(st);
      return st.invoices[idx] as T;
    }
    if (method === 'DELETE') {
      if (idx >= 0 && st.invoices[idx].status === 'Paid') throw new Error('Paid fee receipts are immutable; issue a Credit Note instead');
      st.invoices = st.invoices.filter((i) => i.id !== id);
      saveState(st);
      return { deleted: true } as T;
    }
  }
  if (p === '/api/billing/fee-structures') {
    if (method === 'GET') return { structures: st.feeStructures } as T;
    if (method === 'POST') {
      const tuitionFee = Number(body.tuitionFee || 0);
      const transportFee = Number(body.transportFee || 0);
      const examFee = Number(body.examFee || 0);
      const labFee = Number(body.labFee || 0);
      const item = { id: st.nextId++, classGrade: body.classGrade, tuitionFee, transportFee, examFee, labFee, totalFee: tuitionFee + transportFee + examFee + labFee };
      const idx = st.feeStructures.findIndex((f) => f.classGrade === body.classGrade);
      if (idx >= 0) st.feeStructures[idx] = { ...st.feeStructures[idx], ...item };
      else st.feeStructures.push(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/billing/webhooks/payment' && method === 'POST') {
    const idx = st.invoices.findIndex((i) => String(i.id) === String(body.invoiceId));
    if (idx < 0) throw new Error('Invoice not found');
    st.invoices[idx] = {
      ...st.invoices[idx],
      status: body.status || 'Paid',
      paymentMode: body.paymentMode || 'UPI Gateway',
      paymentRef: body.transactionRef || `UTR-${st.nextId}`,
      paidAt: new Date().toISOString()
    };
    saveState(st);
    return { verified: true, invoice: st.invoices[idx] } as T;
  }
  const pgCfg: any = (st as any).paymentGateway || {
    provider: 'upi_direct',
    mode: 'sandbox',
    enabled: true,
    upiId: 'jananvarta.fees@sbi',
    merchantName: 'Telangana State Model High School',
    keyId: '',
    hasSecret: false,
    secretHint: '',
    hasWebhookSecret: false,
    webhookSecretHint: '',
    callbackUrl: '',
    webhookPath: '/api/billing/webhooks/payment',
    readyForCheckout: true,
    updatedBy: 'system',
    updatedAt: new Date().toISOString()
  };
  (st as any).paymentGateway = pgCfg;
  const pgOrders: any[] = (st as any).paymentOrders || [];
  (st as any).paymentOrders = pgOrders;
  if (p === '/api/billing/gateway/config') {
    if (method === 'PUT') {
      Object.assign(pgCfg, {
        provider: body.provider || pgCfg.provider,
        mode: body.mode === 'live' ? 'live' : 'sandbox',
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : pgCfg.enabled,
        upiId: String(body.upiId ?? pgCfg.upiId).trim() || 'jananvarta.fees@sbi',
        merchantName: String(body.merchantName ?? pgCfg.merchantName).trim() || 'Jananvarta School',
        keyId: String(body.keyId ?? pgCfg.keyId).trim(),
        hasSecret: Boolean(body.keySecret || pgCfg.hasSecret),
        secretHint: body.keySecret ? `••••${String(body.keySecret).slice(-4)}` : pgCfg.secretHint,
        hasWebhookSecret: Boolean(body.webhookSecret || pgCfg.hasWebhookSecret),
        webhookSecretHint: body.webhookSecret ? `••••${String(body.webhookSecret).slice(-4)}` : pgCfg.webhookSecretHint,
        callbackUrl: String(body.callbackUrl ?? pgCfg.callbackUrl).trim(),
        updatedBy: actor.username,
        updatedAt: new Date().toISOString()
      });
      pgCfg.readyForCheckout = Boolean(pgCfg.enabled);
      saveState(st);
    }
    return { config: pgCfg } as T;
  }
  if (p === '/api/billing/gateway/test' && method === 'POST') {
    return {
      ok: Boolean(pgCfg.enabled),
      provider: pgCfg.provider,
      mode: pgCfg.mode,
      message: pgCfg.enabled
        ? `Demo ${pgCfg.provider} (${pgCfg.mode}) checkout is ready (${pgCfg.upiId}).`
        : 'Payment portal is disabled.'
    } as T;
  }
  if (p === '/api/billing/orders' && method === 'GET') {
    const restricted = actor.role === 'Parent' || actor.role === 'Student';
    const allowed = actor.linkedStudentIds?.length ? actor.linkedStudentIds : [actor.linkedStudentId || actor.username];
    return { orders: restricted ? pgOrders.filter((o) => allowed.includes(o.studentId)) : pgOrders } as T;
  }
  if (p === '/api/billing/orders' && method === 'POST') {
    const inv = st.invoices.find((i) => String(i.id) === String(body.invoiceId));
    if (!inv) throw new Error('Invoice not found');
    const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`;
    const ord = {
      id: orderId,
      invoiceId: inv.id,
      studentId: inv.studentId,
      amount: Number(inv.amount),
      currency: 'INR',
      provider: pgCfg.provider,
      mode: 'sandbox',
      gatewayOrderId: orderId,
      gatewayPaymentId: '',
      paymentMethod: body.paymentMethod || 'UPI',
      status: 'created',
      createdBy: actor.username,
      createdAt: new Date().toISOString()
    };
    pgOrders.unshift(ord);
    saveState(st);
    const upiUri = `upi://pay?pa=${encodeURIComponent(pgCfg.upiId)}&pn=${encodeURIComponent(pgCfg.merchantName)}&am=${Number(inv.amount).toFixed(2)}&cu=INR&tr=${encodeURIComponent(orderId)}`;
    return { order: ord, invoice: inv, upiUri, upiId: pgCfg.upiId, merchantName: pgCfg.merchantName, checkout: {} } as T;
  }
  if (p === '/api/billing/orders/verify' && method === 'POST') {
    const ord = pgOrders.find((o) => o.id === body.orderId);
    if (!ord) throw new Error('Payment order not found');
    const ref = String(body.reference || body.gatewayPaymentId || `DEMO-${Date.now().toString().slice(-8)}`).trim();
    ord.status = 'paid';
    ord.gatewayPaymentId = ref;
    ord.paymentMethod = body.paymentMethod || ord.paymentMethod;
    ord.paidAt = new Date().toISOString();
    const invIdx = st.invoices.findIndex((i) => String(i.id) === String(ord.invoiceId));
    if (invIdx >= 0) {
      st.invoices[invIdx] = {
        ...st.invoices[invIdx],
        status: 'Paid',
        paymentMode: `${ord.provider === 'upi_direct' ? 'UPI' : `${ord.provider} (Demo)`}`,
        paymentRef: ref,
        paidAt: ord.paidAt
      };
    }
    saveState(st);
    return { verified: true, reference: ref, orderId: ord.id, invoice: invIdx >= 0 ? st.invoices[invIdx] : null } as T;
  }

  // --- COMMS ---
  if (p === '/api/comms/notices') {
    if (method === 'GET') return { notices: st.notices } as T;
    if (method === 'POST') {
      const item = { id: st.nextId++, author: actor.fullName, date: dayStr(0), ...body };
      st.notices.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/comms/messages') {
    if (method === 'GET') return { messages: st.messages } as T;
    if (method === 'POST') {
      const item = { id: st.nextId++, senderUsername: actor.username, senderName: actor.fullName, senderRole: actor.role, createdAt: new Date().toISOString(), ...body };
      st.messages.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/comms/escalations') {
    if (method === 'GET') {
      const sid = qp.get('studentId');
      return { escalations: sid ? st.escalations.filter((e) => e.studentId === sid) : st.escalations } as T;
    }
    if (method === 'POST') {
      const item = { id: st.nextId++, parentUsername: actor.username, parentName: actor.fullName, status: 'Open', principalReply: '', ...body };
      st.escalations.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p.startsWith('/api/comms/escalations/') && method === 'PATCH') {
    const id = Number(p.split('/').pop());
    const idx = st.escalations.findIndex((e) => e.id === id);
    if (idx >= 0) st.escalations[idx] = { ...st.escalations[idx], ...body, resolvedBy: actor.fullName };
    saveState(st);
    return (st.escalations[idx] || {}) as T;
  }
  if (p === '/api/comms/library') {
    if (method === 'GET') return { books: st.library } as T;
    if (method === 'POST') {
      const item = { id: st.nextId++, status: 'Available', ...body };
      st.library.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p.startsWith('/api/comms/library/') && method === 'PATCH') {
    const id = Number(p.split('/').pop());
    const idx = st.library.findIndex((b) => b.id === id);
    if (idx >= 0) st.library[idx] = { ...st.library[idx], ...body };
    saveState(st);
    return (st.library[idx] || {}) as T;
  }
  if (p.startsWith('/api/comms/library/') && method === 'DELETE') {
    const id = Number(p.split('/').pop());
    st.library = st.library.filter((b) => b.id !== id);
    saveState(st);
    return { deleted: true, id } as T;
  }
  if (p === '/api/comms/certificates') {
    if (method === 'GET') {
      const restricted = actor.role === 'Parent' || actor.role === 'Student';
      const allowed = actor.linkedStudentIds?.length ? actor.linkedStudentIds : [actor.linkedStudentId || actor.username];
      const certs = restricted ? st.certificates.filter((c) => allowed.includes(c.studentId)) : st.certificates;
      return { certificates: certs } as T;
    }
    if (method === 'POST') {
      const item = { id: st.nextId++, status: 'Issued', issuedBy: actor.fullName, ...body };
      st.certificates.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/comms/documents') {
    const docs = (st as any).documents || [
      { id: 1, title: 'Academic Calendar 2026–27 (Telangana)', category: 'Circular / Notice', studentId: '', fileName: 'academic-calendar-2026-27.pdf', mimeType: 'application/pdf', sizeBytes: 42800, uploadedBy: 'Dr. Ananya Rao', createdAt: dayStr(-5) },
      { id: 2, title: 'CBSE Affiliation & Safety Compliance', category: 'Compliance / Audit', studentId: '', fileName: 'cbse-affiliation-compliance.pdf', mimeType: 'application/pdf', sizeBytes: 38400, uploadedBy: 'Dr. Ananya Rao', createdAt: dayStr(-4) },
      { id: 3, title: 'Campus Bus Routes & GPS Safety SOP', category: 'Transport Policy', studentId: '', fileName: 'transport-gps-safety-sop.pdf', mimeType: 'application/pdf', sizeBytes: 29100, uploadedBy: 'Suresh Babu', createdAt: dayStr(-3) },
      { id: 4, title: 'Transfer & Bonafide Dossier — STU-1001', category: 'Admission Doc', studentId: 'STU-1001', fileName: 'stu-1001-bonafide-sample.pdf', mimeType: 'application/pdf', sizeBytes: 18600, uploadedBy: 'Suresh Babu', createdAt: dayStr(-2) }
    ];
    (st as any).documents = docs;
    if (method === 'GET') {
      const restricted = actor.role === 'Parent' || actor.role === 'Student';
      const allowed = actor.linkedStudentIds?.length ? actor.linkedStudentIds : [actor.linkedStudentId || actor.username];
      return { documents: restricted ? docs.filter((d: any) => !d.studentId || allowed.includes(d.studentId)) : docs } as T;
    }
    if (method === 'POST') {
      const item = { id: st.nextId++, title: body.title, category: body.category || 'Admission Doc', studentId: body.studentId || '', fileName: body.fileName || 'doc.pdf', mimeType: body.mimeType || 'application/pdf', sizeBytes: 12400, uploadedBy: actor.fullName, createdAt: new Date().toISOString() };
      docs.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p.startsWith('/api/comms/documents/') && method === 'DELETE') {
    const id = Number(p.split('/').pop());
    (st as any).documents = ((st as any).documents || []).filter((d: any) => d.id !== id);
    saveState(st);
    return { deleted: true } as T;
  }

  // --- HR & PAYROLL ---
  if (p === '/api/hr/salary-structures') {
    if (method === 'GET') return { structures: st.salaryStructures } as T;
    if (method === 'POST') {
      const baseSalary = Number(body.baseSalary || 0);
      const hra = Number(body.hra || 0);
      const da = Number(body.da || 0);
      const pfDeduction = Number(body.pfDeduction || 0);
      const netSalary = baseSalary + hra + da - pfDeduction;
      const existing = st.salaryStructures.findIndex((s: any) => String(s.role).toLowerCase() === String(body.role || '').trim().toLowerCase());
      const item = { id: existing >= 0 ? st.salaryStructures[existing].id : st.nextId++, role: String(body.role || '').trim(), baseSalary, hra, da, pfDeduction, netSalary };
      if (existing >= 0) st.salaryStructures[existing] = item;
      else st.salaryStructures.push(item);
      saveState(st);
      return item as T;
    }
  }
  if (p.startsWith('/api/hr/salary-structures/') && method === 'DELETE') {
    const id = Number(p.split('/').pop());
    st.salaryStructures = st.salaryStructures.filter((s: any) => Number(s.id) !== id);
    saveState(st);
    return { deleted: true, id } as T;
  }
  if (p === '/api/billing/exports/tally') {
    const rows = st.invoices.map((i: any) => `${i.id},${i.studentName || i.studentId},${i.amount},${i.status}`).join('\n');
    return { csv: `Receipt,Student,Amount,Status\n${rows}`, demo: true } as T;
  }
  if (p === '/api/hr/payroll') {
    const isFin = actor.role === 'Principal' || actor.role === 'Accountant';
    const slips = isFin ? st.payroll : st.payroll.filter((s) => s.staffUsername === actor.username);
    const totalNet = slips.reduce((a, s) => a + Number(s.netPay || 0), 0);
    const paidTotal = slips.filter((s) => s.status === 'Paid').reduce((a, s) => a + Number(s.netPay || 0), 0);
    return { slips, summary: { totalNet, paidTotal, pendingTotal: totalNet - paidTotal } } as T;
  }
  if (p === '/api/hr/payroll/generate' && method === 'POST') {
    const staff = st.users.filter((u) => ['Principal', 'Teacher', 'Accountant', 'Staff'].includes(u.role)).slice(0, 10);
    staff.forEach((u) => {
      st.payroll.unshift({ id: `PAY-${st.nextId++}`, staffUsername: u.username, staffName: u.fullName, staffRole: u.role, monthLabel: body.monthLabel || '2027-01 (Jan)', baseSalary: 42000, allowances: 12600, deductions: 2400, netPay: 52200, status: 'Pending', paymentMode: '', paymentRef: '' });
    });
    saveState(st);
    return { generatedCount: staff.length } as T;
  }
  if (p.startsWith('/api/hr/payroll/') && method === 'PATCH') {
    const id = decodeURIComponent(p.split('/').pop() || '');
    const idx = st.payroll.findIndex((s) => s.id === id);
    if (idx >= 0) st.payroll[idx] = { ...st.payroll[idx], status: 'Paid', paymentMode: body.paymentMode || 'NEFT', paymentRef: body.paymentRef || `UTR-HR-${st.nextId}` };
    saveState(st);
    return (st.payroll[idx] || {}) as T;
  }
  if (p.startsWith('/api/hr/payroll/') && method === 'DELETE') {
    const id = decodeURIComponent(p.split('/').pop() || '');
    st.payroll = st.payroll.filter((s) => s.id !== id);
    saveState(st);
    return { deleted: true, id } as T;
  }
  if (p === '/api/hr/expenses') {
    if (method === 'GET') return { expenses: st.expenses } as T;
    if (method === 'POST') {
      const exp = { id: st.nextId++, status: 'Pending', requestedBy: actor.fullName, ...body };
      st.expenses.unshift(exp);
      saveState(st);
      return exp as T;
    }
  }
  if (p.startsWith('/api/hr/expenses/') && method === 'PATCH') {
    const id = Number(p.split('/').pop());
    const idx = st.expenses.findIndex((e) => e.id === id);
    if (idx >= 0) st.expenses[idx] = { ...st.expenses[idx], status: body.status || 'Approved', approvedBy: actor.fullName };
    saveState(st);
    return (st.expenses[idx] || {}) as T;
  }
  if (p.startsWith('/api/hr/expenses/') && method === 'DELETE') {
    const id = Number(p.split('/').pop());
    st.expenses = st.expenses.filter((e) => Number(e.id) !== id);
    saveState(st);
    return { deleted: true, id } as T;
  }
  if (p === '/api/hr/summary') {
    const totalNet = st.payroll.reduce((a, s) => a + Number(s.netPay || 0), 0);
    const paidTotal = st.payroll.filter((s) => s.status === 'Paid').reduce((a, s) => a + Number(s.netPay || 0), 0);
    const totalExpenses = st.expenses.reduce((a, x) => a + Number(x.amount || 0), 0);
    return { totalNet, paidTotal, pendingTotal: totalNet - paidTotal, totalExpenses } as T;
  }
  if (p === '/api/hr/audit') {
    return {
      logs: [
        { id: 1, actor: 'meena.accounts', action: 'GENERATE_PAYROLL', details: 'Generated monthly payslips (INR)', createdAt: new Date().toISOString() },
        { id: 2, actor: 'enterprise.principal', action: 'APPROVE_EXPENSE', details: 'Approved campus lab & facility expenses', createdAt: new Date().toISOString() }
      ]
    } as T;
  }

  // --- ADMISSIONS & WHATSAPP ENQUIRY CONSOLE ---
  const enqCfg: any = (st as any).enquiryWaConfig || {
    enabled: true,
    displayPhone: '+91 70368 88559',
    whatsappNumber: '+917036888559',
    whatsappLink: 'https://wa.me/917036888559',
    contactEmail: 'juthi.rao.97@gmail.com',
    supportHours: 'Mon–Sat · 9:00 AM – 7:00 PM IST',
    provider: 'wa_link',
    phoneNumberId: '',
    hasAccessToken: false,
    accessTokenHint: '',
    webhookUrl: '',
    hasVerifyToken: false,
    welcomeTemplate: 'Namaste {{guardianName}}! Thank you for enquiring about Jananvarta School OS for {{studentName}}. We will reach out shortly.',
    autoNotifyOwner: true,
    autoNotifyEmail: true,
    autoNotifyVisitorEmail: true,
    emailSubjectTemplate: 'New Enquiry [{{applicationNo}}] — {{guardianName}} · {{brandName}}',
    emailCardTitle: 'New Website Enquiry',
    emailCardTheme: 'light',
    emailFooterNote: 'Sent automatically from your Jananvarta School OS Enquiry Console.',
    waAlertFormat: 'image_card',
    waOwnerTemplate: '*{{brandName}} — New Enquiry* [{{applicationNo}}]\n*Name:* {{guardianName}}\n*Phone:* {{guardianPhone}}\n*School / Student:* {{studentName}}\n*Source:* {{source}}\n*Notes:* {{notes}}\n*Reply:* {{replyLink}}',
    waCardTheme: 'match',
    updatedBy: 'system',
    updatedAt: new Date().toISOString()
  };
  (st as any).enquiryWaConfig = enqCfg;
  if (p === '/api/admissions/enquiry-config') {
    if (method === 'PUT') {
      const num = String(body.whatsappNumber ?? enqCfg.whatsappNumber).trim() || '+917036888559';
      Object.assign(enqCfg, {
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : enqCfg.enabled,
        displayPhone: String(body.displayPhone ?? enqCfg.displayPhone).trim() || '+91 70368 88559',
        whatsappNumber: num,
        whatsappLink: `https://wa.me/${num.replace(/[^0-9]/g, '')}`,
        contactEmail: String(body.contactEmail ?? enqCfg.contactEmail).trim() || 'juthi.rao.97@gmail.com',
        supportHours: String(body.supportHours ?? enqCfg.supportHours).trim(),
        provider: body.provider || enqCfg.provider,
        phoneNumberId: String(body.phoneNumberId ?? enqCfg.phoneNumberId).trim(),
        hasAccessToken: Boolean(body.accessToken || enqCfg.hasAccessToken),
        accessTokenHint: body.accessToken ? `••••${String(body.accessToken).slice(-4)}` : enqCfg.accessTokenHint,
        webhookUrl: String(body.webhookUrl ?? enqCfg.webhookUrl).trim(),
        hasVerifyToken: Boolean(body.webhookVerifyToken || enqCfg.hasVerifyToken),
        welcomeTemplate: String(body.welcomeTemplate ?? enqCfg.welcomeTemplate),
        autoNotifyOwner: body.autoNotifyOwner !== undefined ? Boolean(body.autoNotifyOwner) : enqCfg.autoNotifyOwner,
        autoNotifyEmail: body.autoNotifyEmail !== undefined ? Boolean(body.autoNotifyEmail) : enqCfg.autoNotifyEmail,
        autoNotifyVisitorEmail: body.autoNotifyVisitorEmail !== undefined ? Boolean(body.autoNotifyVisitorEmail) : enqCfg.autoNotifyVisitorEmail,
        emailSubjectTemplate: String(body.emailSubjectTemplate ?? enqCfg.emailSubjectTemplate).trim() || 'New Enquiry [{{applicationNo}}] — {{guardianName}} · {{brandName}}',
        emailCardTitle: String(body.emailCardTitle ?? enqCfg.emailCardTitle).trim() || 'New Website Enquiry',
        emailCardTheme: body.emailCardTheme === 'dark' ? 'dark' : 'light',
        emailFooterNote: String(body.emailFooterNote ?? enqCfg.emailFooterNote).trim(),
        waAlertFormat: body.waAlertFormat === 'text' ? 'text' : 'image_card',
        waOwnerTemplate: String(body.waOwnerTemplate ?? enqCfg.waOwnerTemplate).trim(),
        waCardTheme: ['match', 'light', 'dark'].includes(body.waCardTheme) ? body.waCardTheme : 'match',
        updatedBy: actor.username,
        updatedAt: new Date().toISOString()
      });
      saveState(st);
    }
    return { config: enqCfg } as T;
  }
  if (p === '/api/admissions/enquiry-config/test' && method === 'POST') {
    return { ok: true, provider: enqCfg.provider, message: `Demo Email (${enqCfg.contactEmail}) + WhatsApp (${enqCfg.provider}) + In-App alert ready.` } as T;
  }
  if (p === '/api/admissions/enquiries') {
    if (method === 'GET') {
      const stage = qp.get('stage');
      const q = (qp.get('q') || '').trim().toLowerCase();
      let list = st.enquiries;
      if (stage) list = list.filter((e) => e.stage === stage);
      if (q) list = list.filter((e) => e.studentName.toLowerCase().includes(q) || e.applicationNo.toLowerCase().includes(q));
      const all = st.enquiries;
      return {
        enquiries: list,
        summary: {
          total: all.length,
          enquiry: all.filter((x) => x.stage === 'Enquiry').length,
          docCheck: all.filter((x) => x.stage === 'Document Check').length,
          assessment: all.filter((x) => x.stage === 'Assessment').length,
          offered: all.filter((x) => x.stage === 'Offered').length,
          enrolled: all.filter((x) => x.stage === 'Enrolled').length,
          waitlisted: all.filter((x) => x.stage === 'Waitlisted').length
        }
      } as T;
    }
    if (method === 'POST') {
      const item = { id: st.nextId++, applicationNo: `ADM-2026-${st.nextId}`, stage: 'Enquiry', source: body.source || 'Homepage', ...body };
      st.enquiries.unshift(item);
      saveState(st);
      return {
        ...item,
        inAppAlert: { sent: true },
        emailDispatch: { sent: false, status: 'sandbox', recipient: enqCfg.contactEmail },
        whatsappDispatch: { sent: false, status: 'sandbox', provider: enqCfg.provider }
      } as T;
    }
  }
  if (p.match(/^\/api\/admissions\/enquiries\/\d+\/enroll$/) && method === 'POST') {
    const id = Number(p.split('/')[4]);
    const idx = st.enquiries.findIndex((e) => e.id === id);
    const sid = `STU-${st.nextId++}`;
    if (idx >= 0) {
      const enq = st.enquiries[idx];
      enq.stage = 'Enrolled';
      enq.assignedStudentId = sid;
      st.users.unshift({ id: st.nextId++, username: `stu.${sid.toLowerCase()}`, fullName: enq.studentName, role: 'Student', email: enq.guardianEmail || `${sid.toLowerCase()}@jananvarta.edu`, grade: enq.targetGrade, linkedStudentId: sid, section: 'Section A', guardianPhone: enq.guardianPhone });
      st.invoices.unshift({ id: `RCPT-${st.nextId++}`, studentId: sid, studentName: enq.studentName, term: `Admission & Term 1 (${enq.targetGrade})`, amount: 14500, status: 'Pending', paymentMode: '', paymentRef: '', discountAmount: Math.round(14500 * (Number(enq.concessionPct || 0) / 100)), lateFee: 0 });
      saveState(st);
    }
    return { studentId: sid } as T;
  }
  if (p.startsWith('/api/admissions/enquiries/') && (method === 'PUT' || method === 'PATCH')) {
    const id = Number(p.split('/').pop());
    const idx = st.enquiries.findIndex((e) => e.id === id);
    if (idx >= 0) st.enquiries[idx] = { ...st.enquiries[idx], ...body };
    saveState(st);
    return (st.enquiries[idx] || {}) as T;
  }
  if (p.startsWith('/api/admissions/enquiries/') && method === 'DELETE') {
    const id = Number(p.split('/').pop());
    st.enquiries = st.enquiries.filter((e) => Number(e.id) !== id);
    saveState(st);
    return { deleted: true, id } as T;
  }
  if (p === '/api/admissions/assessments') {
    if (method === 'GET') return { assessments: st.assessments } as T;
    if (method === 'POST') {
      const item = { id: st.nextId++, evaluator: actor.fullName, ...body };
      st.assessments.unshift(item);
      saveState(st);
      return item as T;
    }
  }
  if (p === '/api/admissions/audit') {
    return {
      logs: [
        { id: 1, actor: 'suresh.clerk', action: 'CREATE_ENQUIRY', details: 'Recorded new admission enquiry', createdAt: new Date().toISOString() },
        { id: 2, actor: 'enterprise.principal', action: 'ENROLL_STUDENT', details: 'Converted offered applicant to active Student & Term 1 fee', createdAt: new Date().toISOString() }
      ]
    } as T;
  }

  // --- NOTIFY ---
  if (p === '/api/notify/notifications') {
    const list = st.notifications.filter((n) => n.targetRole === 'All' || n.targetRole === actor.role || actor.role === 'Principal');
    return { notifications: list, unreadCount: list.filter((n) => !n.isRead).length } as T;
  }
  if (p.match(/^\/api\/notify\/notifications\/\d+\/read$/) && method === 'PATCH') {
    const nid = Number(p.split('/')[4]);
    const item = st.notifications.find((n) => n.id === nid);
    if (item) item.isRead = true;
    saveState(st);
    return { ok: true } as T;
  }
  if (p === '/api/notify/notifications/read-all' && method === 'PATCH') {
    st.notifications.forEach((n) => { n.isRead = true; });
    saveState(st);
    return { ok: true } as T;
  }
  if (p === '/api/notify/notifications/publish' && method === 'POST') {
    const n = { id: st.nextId++, isRead: false, ...body };
    st.notifications.unshift(n);
    saveState(st);
    return { ...n, deliveries: [] } as T;
  }
  if (p === '/api/whatsapp/status') {
    const wa = (st as any).demoWaQr || { tenantId: 'TS-WARANGAL-01', state: 'disconnected', qr: null, qrExpiresAt: null, pairedPhone: null, pairedName: null, lastError: null, lastConnectedAt: null };
    return wa as T;
  }
  if (p === '/api/whatsapp/start' && method === 'POST') {
    const wa = { tenantId: 'TS-WARANGAL-01', state: 'qr_ready', qr: `DEMO-WA-QR-${Date.now()}`, qrExpiresAt: Date.now() + 55000, pairedPhone: null, pairedName: null, lastError: null, lastConnectedAt: null };
    (st as any).demoWaQr = wa;
    saveState(st);
    return wa as T;
  }
  if (p === '/api/whatsapp/logout' && method === 'POST') {
    const wa = { tenantId: 'TS-WARANGAL-01', state: 'logged_out', qr: null, qrExpiresAt: null, pairedPhone: null, pairedName: null, lastError: null, lastConnectedAt: null };
    (st as any).demoWaQr = wa;
    saveState(st);
    return wa as T;
  }
  if (p === '/api/notify/channels/send-email' && method === 'POST') {
    return { delivery: { id: st.nextId++, channel: 'email', recipient: body.to, status: 'sandbox', providerRef: `DEMO-${Date.now()}` } } as T;
  }
  if (p === '/api/notify/channels/config') {
    const demoChannels = (st as any).channels || {
      email: { channel: 'email', enabled: true, provider: 'smtp', configured: false, hasPass: false, config: { host: 'smtp.gmail.com', port: 587, secure: false, user: '', from: 'juthi.rao.97@gmail.com' } },
      whatsapp: { channel: 'whatsapp', enabled: true, provider: 'meta-cloud-api', configured: false, config: { phoneNumberId: '', templateName: '' } },
      sms: { channel: 'sms', enabled: true, provider: 'msg91', configured: false, config: { senderId: 'SCHLOS' } }
    };
    if (method === 'PUT' && body.channel) {
      const prev = demoChannels[body.channel] || { channel: body.channel, config: {} };
      const rawCfg = body.config || {};
      const nextPass = String(rawCfg.pass || '').trim() ? 'saved' : prev.config?._hasPass ? 'saved' : '';
      const safeCfg = { ...prev.config, ...rawCfg };
      delete safeCfg.pass;
      const configured = body.channel === 'email' ? Boolean(safeCfg.host && safeCfg.user && nextPass) : Boolean(safeCfg.phoneNumberId);
      demoChannels[body.channel] = {
        channel: body.channel,
        enabled: Boolean(body.enabled),
        provider: body.provider || prev.provider || 'smtp',
        configured,
        hasPass: Boolean(nextPass),
        config: { ...safeCfg, _hasPass: Boolean(nextPass) }
      };
      (st as any).channels = demoChannels;
      saveState(st);
      return { channel: demoChannels[body.channel] } as T;
    }
    return { channels: demoChannels } as T;
  }
  if (p === '/api/notify/channels/test' && method === 'POST') {
    const delivery = { id: st.nextId++, channel: body.channel || 'email', recipient: body.recipient || 'demo@jananvarta.edu', status: 'sandbox', providerRef: `DEMO-${Date.now()}`, createdAt: new Date().toISOString() };
    (st as any).deliveries = [delivery, ...((st as any).deliveries || [])];
    saveState(st);
    return { delivery } as T;
  }
  if (p === '/api/notify/deliveries') {
    const deliveries = (st as any).deliveries || [];
    return {
      deliveries,
      summary: {
        sent: deliveries.filter((d: any) => d.status === 'sent').length,
        sandbox: deliveries.filter((d: any) => d.status === 'sandbox').length,
        failed: deliveries.filter((d: any) => d.status === 'failed').length,
        skipped: deliveries.filter((d: any) => d.status === 'skipped').length
      }
    } as T;
  }
  if (p.startsWith('/api/notify/automation/rules')) {
    const defaultRules = (st as any).automationRules || [
      { ruleKey: 'daily_absence_digest', label: 'Daily Absence Parent Digest', description: 'Send morning SMS/WhatsApp alert when a student is marked absent.', enabled: true, scheduleTime: '09:30', channels: ['in_app', 'whatsapp', 'sms'], lastRunAt: null, updatedBy: 'system' },
      { ruleKey: 'fee_due_reminder', label: 'Weekly Fee Due Reminder', description: 'Remind parents 5 days before term tuition due date.', enabled: true, scheduleTime: '10:00', channels: ['in_app', 'email', 'whatsapp'], lastRunAt: null, updatedBy: 'system' },
      { ruleKey: 'ptm_reminder', label: 'PTM Slot Reminder', description: 'Notify parents and homeroom teachers before scheduled PTM slots.', enabled: false, scheduleTime: '16:00', channels: ['in_app', 'email'], lastRunAt: null, updatedBy: 'system' }
    ];
    (st as any).automationRules = defaultRules;
    if (p === '/api/notify/automation/rules' && method === 'GET') {
      return { rules: defaultRules } as T;
    }
    const parts = p.split('/');
    const ruleKey = decodeURIComponent(parts[5] || '');
    const rule = defaultRules.find((r: any) => r.ruleKey === ruleKey);
    if (!rule) throw new Error('Automation rule not found');
    if (p.endsWith('/run') && method === 'POST') {
      rule.lastRunAt = new Date().toISOString();
      rule.updatedBy = actor.username;
      const notif = { id: st.nextId++, targetRole: 'Parent', title: `[Auto] ${rule.label}`, message: rule.description, isRead: false, createdAt: rule.lastRunAt };
      st.notifications.unshift(notif);
      saveState(st);
      return { rule, notification: notif, deliveries: [] } as T;
    }
    if (method === 'PUT') {
      if (body.enabled !== undefined) rule.enabled = Boolean(body.enabled);
      if (body.scheduleTime) rule.scheduleTime = body.scheduleTime;
      if (Array.isArray(body.channels)) rule.channels = body.channels;
      rule.updatedBy = actor.username;
      saveState(st);
      return { rule } as T;
    }
  }

  if (p === '/api/notify/deliveries/analytics') {
    const deliveries: any[] = (st as any).deliveries || [];
    const byStatus = {
      sent: deliveries.filter((d) => d.status === 'sent').length,
      sandbox: deliveries.filter((d) => d.status === 'sandbox').length,
      failed: deliveries.filter((d) => d.status === 'failed').length,
      skipped: deliveries.filter((d) => d.status === 'skipped').length
    };
    const channels = ['email', 'whatsapp', 'sms', 'in_app'];
    const byChannel = channels.map((ch) => {
      const sub = deliveries.filter((d) => d.channel === ch);
      return {
        channel: ch,
        total: sub.length,
        sent: sub.filter((d) => d.status === 'sent').length,
        sandbox: sub.filter((d) => d.status === 'sandbox').length,
        failed: sub.filter((d) => d.status === 'failed').length,
        skipped: sub.filter((d) => d.status === 'skipped').length
      };
    });
    const okCount = byStatus.sent + byStatus.sandbox;
    return {
      total: deliveries.length,
      byStatus,
      byChannel,
      days: [{ day: dayStr(-2), total: 4 }, { day: dayStr(-1), total: 7 }, { day: dayStr(0), total: Math.max(2, deliveries.length) }],
      successRate: deliveries.length ? Math.round((okCount / deliveries.length) * 100) : 100
    } as T;
  }
  if (p === '/api/notify/templates' || p.startsWith('/api/notify/templates/')) {
    const tpls: any[] = (st as any).notifyTemplates || [
      { id: 1, name: 'Absence Alert (EN/TE)', eventKey: 'attendance_absent', channel: 'whatsapp', lang: 'en', body: 'Dear Parent, {{studentName}} was marked absent today.', waTemplateName: 'absence_alert_v1', updatedBy: 'system', updatedAt: new Date().toISOString() },
      { id: 2, name: 'Bus Delay Alert (EN/TE)', eventKey: 'bus_delay', channel: 'sms', lang: 'en', body: '{{routeName}} is delayed by {{delayMins}} mins today.', dltTemplateId: '17071688855901', updatedBy: 'system', updatedAt: new Date().toISOString() },
      { id: 3, name: 'Fee Due Reminder', eventKey: 'fee_due', channel: 'email', lang: 'en', body: 'Reminder: Fee balance ₹{{amount}} due for {{studentName}}.', updatedBy: 'system', updatedAt: new Date().toISOString() }
    ];
    (st as any).notifyTemplates = tpls;
    if (p === '/api/notify/templates' && method === 'GET') return { templates: tpls } as T;
    if (p === '/api/notify/templates' && method === 'POST') {
      const tpl = { id: st.nextId++, ...body, updatedBy: actor.username, updatedAt: new Date().toISOString() };
      tpls.unshift(tpl);
      saveState(st);
      return tpl as T;
    }
    if (method === 'DELETE') {
      const id = decodeURIComponent(p.split('/').pop() || '');
      (st as any).notifyTemplates = tpls.filter((t) => String(t.id) !== id);
      saveState(st);
      return { deleted: true, id } as T;
    }
  }
  if (p === '/api/notify/routing' || p.startsWith('/api/notify/routing/')) {
    const rows: any[] = (st as any).notifyRouting || [
      { eventKey: 'attendance_absent', channels: ['in_app', 'whatsapp', 'sms'], enabled: true, updatedBy: 'system' },
      { eventKey: 'fee_due', channels: ['in_app', 'email', 'whatsapp'], enabled: true, updatedBy: 'system' },
      { eventKey: 'bus_delay', channels: ['in_app', 'sms', 'whatsapp'], enabled: true, updatedBy: 'system' },
      { eventKey: 'hostel_outpass', channels: ['in_app', 'whatsapp'], enabled: true, updatedBy: 'system' }
    ];
    (st as any).notifyRouting = rows;
    if (p === '/api/notify/routing' && method === 'GET') return { routing: rows } as T;
    if (method === 'PUT') {
      const eventKey = decodeURIComponent(p.split('/').pop() || '');
      const idx = rows.findIndex((r) => r.eventKey === eventKey);
      const updated = { eventKey, channels: body.channels || ['in_app'], enabled: body.enabled !== false, updatedBy: actor.username, updatedAt: new Date().toISOString() };
      if (idx >= 0) rows[idx] = updated;
      else rows.push(updated);
      saveState(st);
      return updated as T;
    }
  }
  if (p === '/api/notify/consent') {
    const rows: any[] = (st as any).notifyConsent || [
      { id: 1, studentId: 'STU-901', channel: 'whatsapp', optedIn: true, lang: 'en', guardianPhone: '+91-98490-20001' },
      { id: 2, studentId: 'STU-901', channel: 'sms', optedIn: true, lang: 'te', guardianPhone: '+91-98490-20001' },
      { id: 3, studentId: 'STU-802', channel: 'email', optedIn: true, lang: 'en', email: 'sunita.reddy@gmail.com' }
    ];
    (st as any).notifyConsent = rows;
    if (method === 'GET') return { consent: rows } as T;
    if (method === 'PUT') {
      const idx = rows.findIndex((r) => r.studentId === body.studentId && r.channel === body.channel);
      const row = { id: idx >= 0 ? rows[idx].id : st.nextId++, ...body, updatedAt: new Date().toISOString() };
      if (idx >= 0) rows[idx] = row;
      else rows.unshift(row);
      saveState(st);
      return row as T;
    }
  }

  // --- HOSTEL & MESS (stateful in demo localStorage) ---
  const hRooms: any[] = (st as any).hostelRooms || [
    { id: 1, blockName: 'Kakatiya Boys Block', roomNo: 'KB-101', floorLabel: '1st Floor', wing: 'Boys', capacity: 4, occupied: 2, wardenName: 'Sri Venkat Rao', status: 'Available' },
    { id: 2, blockName: 'Rudrama Girls Block', roomNo: 'RG-201', floorLabel: '2nd Floor', wing: 'Girls', capacity: 4, occupied: 1, wardenName: 'Smt. Padma Devi', status: 'Available' }
  ];
  (st as any).hostelRooms = hRooms;
  const hAllocs: any[] = (st as any).hostelAllocs || [
    { id: 1, studentId: 'STU-901', studentName: 'Aarav Kumar', classGrade: 'Class 9', roomId: 1, blockName: 'Kakatiya Boys Block', roomNo: 'KB-101', wing: 'Boys', wardenName: 'Sri Venkat Rao', bedNo: 'Bed-A', guardianPhone: '+91-98490-20001', status: 'Active' },
    { id: 2, studentId: 'STU-404', studentName: 'Ishaan Kumar', classGrade: 'Class 4', roomId: 1, blockName: 'Kakatiya Boys Block', roomNo: 'KB-101', wing: 'Boys', wardenName: 'Sri Venkat Rao', bedNo: 'Bed-B', guardianPhone: '+91-98490-20001', status: 'Active' }
  ];
  (st as any).hostelAllocs = hAllocs;
  const hOutpasses: any[] = (st as any).hostelOutpasses || [
    { id: 1, studentId: 'STU-901', studentName: 'Aarav Kumar', reason: 'Weekend Home Visit', destination: 'Subedari, Hanamkonda', leaveFrom: '2026-12-19 16:00', returnBy: '2026-12-20 19:00', pickupPerson: 'Sri Rajesh Kumar', otpCode: '482910', status: 'Approved' }
  ];
  (st as any).hostelOutpasses = hOutpasses;
  const hMenu: any[] = (st as any).hostelMenu || [
    { id: 1, dayOfWeek: 'Monday', breakfast: 'Idli, Sambar & Peanut Chutney', lunch: 'Rice, Tomato Pappu, Bendakaya Fry & Curd', snacks: 'Ragi Malt & Banana', dinner: 'Phulka, Paneer Masala, Jeera Rice & Milk', specialNote: 'Zero-oil tiffin option' },
    { id: 2, dayOfWeek: 'Tuesday', breakfast: 'Pesarattu & Allam Chutney', lunch: 'Rice, Palak Dal, Aloo Fry & Buttermilk', snacks: 'Boiled Groundnuts', dinner: 'Chapati, Mixed Veg Kurma, Curd Rice', specialNote: 'Iron-rich greens lunch' },
    { id: 3, dayOfWeek: 'Wednesday', breakfast: 'Upma & Coconut Chutney', lunch: 'Veg Pulao, Raita & Paneer Curry', snacks: 'Sprouts Chaat', dinner: 'Phulka, Chana Masala & Rice', specialNote: 'Mid-week protein special' },
    { id: 4, dayOfWeek: 'Thursday', breakfast: 'Vada & Poha', lunch: 'Rice, Mudda Pappu, Avakaya & Curd', snacks: 'Roasted Makhana', dinner: 'Chapati, Aloo Gobi & Rasam', specialNote: 'Traditional Telangana lunch' },
    { id: 5, dayOfWeek: 'Friday', breakfast: 'Masala Dosa & Sambar', lunch: 'Rice, Gongura Pappu & Poriyal', snacks: 'Badam Milk', dinner: 'Phulka, Dal Tadka & Veg Rice', specialNote: 'Fresh fruit dessert' },
    { id: 6, dayOfWeek: 'Saturday', breakfast: 'Poori & Bhaji', lunch: 'Kichdi, Kadhi & Curd', snacks: 'Sweet Corn', dinner: 'Chapati, Methi Mutter & Curd Rice', specialNote: 'Parents visit tea at 4 PM' },
    { id: 7, dayOfWeek: 'Sunday', breakfast: 'Aloo Paratha & Curd', lunch: 'Hyderabadi Biryani & Raita', snacks: 'Samosa & Juice', dinner: 'Jeera Rice, Dal Fry & Milk', specialNote: 'Sunday special feast' }
  ];
  (st as any).hostelMenu = hMenu;
  const hRollcalls: any[] = (st as any).hostelRollcalls || [];
  (st as any).hostelRollcalls = hRollcalls;
  const hFeedback: any[] = (st as any).hostelFeedback || [];
  (st as any).hostelFeedback = hFeedback;
  const hWallets: any[] = (st as any).canteenWallets || [
    { studentId: 'STU-901', studentName: 'Aarav Kumar', balance: 480, dailyLimit: 150 },
    { studentId: 'STU-404', studentName: 'Ishaan Kumar', balance: 320, dailyLimit: 100 }
  ];
  (st as any).canteenWallets = hWallets;
  const hTx: any[] = (st as any).canteenTx || [];
  (st as any).canteenTx = hTx;
  const hCanteenItems: any[] = (st as any).canteenItems || [
    { id: 1, name: 'Hot Badam Milk', category: 'Drinks', price: 20, available: true },
    { id: 2, name: 'Steamed Idli (2 pcs)', category: 'Snacks', price: 25, available: true },
    { id: 3, name: 'Veg Puff', category: 'Snacks', price: 20, available: true },
    { id: 4, name: 'Seasonal Fruit Cup', category: 'Healthy', price: 30, available: true },
    { id: 5, name: 'Sprouts Chaat Bowl', category: 'Healthy', price: 25, available: true },
    { id: 6, name: 'Ragi Malt Cup', category: 'Drinks', price: 15, available: true }
  ];
  (st as any).canteenItems = hCanteenItems;

  if (p === '/api/hostel/summary') {
    return {
      totalBeds: hRooms.reduce((a, r) => a + Number(r.capacity || 0), 0),
      occupiedBeds: hRooms.reduce((a, r) => a + Number(r.occupied || 0), 0),
      activeOutpasses: hOutpasses.filter((o) => o.status === 'Pending' || o.status === 'Approved' || o.status === 'Checked Out').length,
      todayRollcalls: hRollcalls.length,
      canteenFloatInr: hWallets.reduce((a, w) => a + Number(w.balance || 0), 0)
    } as T;
  }
  if (p === '/api/hostel/rooms') {
    if (method === 'GET') return { rooms: hRooms } as T;
    if (method === 'POST') {
      const rm = { id: st.nextId++, occupied: 0, status: 'Available', ...body, capacity: Number(body.capacity || 4) };
      hRooms.push(rm);
      saveState(st);
      return rm as T;
    }
  }
  if (p.startsWith('/api/hostel/rooms/')) {
    const id = Number(p.split('/').pop());
    const idx = hRooms.findIndex((r) => Number(r.id) === id);
    if (method === 'PATCH' && idx >= 0) {
      hRooms[idx] = { ...hRooms[idx], ...body, capacity: Number(body.capacity ?? hRooms[idx].capacity) };
      saveState(st);
      return hRooms[idx] as T;
    }
    if (method === 'DELETE' && idx >= 0) {
      if (Number(hRooms[idx].occupied) > 0) throw new Error('Vacate active bed allocations before deleting this room');
      hRooms.splice(idx, 1);
      saveState(st);
      return { deleted: true, id } as T;
    }
  }
  if (p === '/api/hostel/allocations') {
    if (method === 'GET') return { allocations: hAllocs } as T;
    if (method === 'POST') {
      const rm = hRooms.find((r) => String(r.id) === String(body.roomId));
      if (rm) { rm.occupied = Number(rm.occupied || 0) + 1; if (rm.occupied >= rm.capacity) rm.status = 'Full'; }
      const al = { id: st.nextId++, blockName: rm?.blockName || 'Kakatiya Boys Block', roomNo: rm?.roomNo || 'KB-101', wing: rm?.wing || 'Boys', wardenName: rm?.wardenName || 'Sri Venkat Rao', status: 'Active', ...body };
      hAllocs.unshift(al);
      saveState(st);
      return al as T;
    }
  }
  if (p.startsWith('/api/hostel/allocations/') && method === 'DELETE') {
    const id = Number(p.split('/').pop());
    const idx = hAllocs.findIndex((a) => Number(a.id) === id);
    if (idx >= 0) {
      const rm = hRooms.find((r) => String(r.id) === String(hAllocs[idx].roomId));
      if (rm && rm.occupied > 0) { rm.occupied -= 1; if (rm.status === 'Full') rm.status = 'Available'; }
      hAllocs.splice(idx, 1);
      saveState(st);
    }
    return { vacated: true, id } as T;
  }
  if (p === '/api/hostel/rollcalls') return { rollcalls: hRollcalls } as T;
  if (p === '/api/hostel/rollcalls/bulk' && method === 'POST') {
    const entries = (body.entries || []).map((e: any) => ({ id: st.nextId++, blockName: body.blockName, session: body.session, rollDate: dayStr(0), markedBy: actor.username, ...e }));
    hRollcalls.unshift(...entries);
    saveState(st);
    return { count: entries.length, rollcalls: entries } as T;
  }
  if (p === '/api/hostel/outpasses') {
    if (method === 'GET') return { outpasses: hOutpasses } as T;
    if (method === 'POST') {
      const op = { id: st.nextId++, ...body, otpCode: String(Math.floor(100000 + Math.random() * 899999)), status: 'Pending' };
      hOutpasses.unshift(op);
      saveState(st);
      return op as T;
    }
  }
  if (p.startsWith('/api/hostel/outpasses/') && method === 'PATCH') {
    const id = Number(p.split('/').pop());
    const idx = hOutpasses.findIndex((o) => Number(o.id) === id);
    if (idx >= 0) {
      if (body.status === 'Checked Out' && body.otpCode && String(body.otpCode).trim() !== String(hOutpasses[idx].otpCode)) {
        throw new Error('Invalid 6-digit gate pickup OTP');
      }
      hOutpasses[idx] = { ...hOutpasses[idx], status: body.status || hOutpasses[idx].status };
      saveState(st);
      return hOutpasses[idx] as T;
    }
    return {} as T;
  }
  if (p === '/api/hostel/mess/menu') return { menu: hMenu } as T;
  if (p.startsWith('/api/hostel/mess/menu/') && method === 'PUT') {
    const day = decodeURIComponent(p.split('/').pop() || '');
    const idx = hMenu.findIndex((m) => m.dayOfWeek === day);
    if (idx >= 0) hMenu[idx] = { ...hMenu[idx], ...body };
    saveState(st);
    return (hMenu[idx] || {}) as T;
  }
  if (p === '/api/hostel/mess/feedback') {
    if (method === 'GET') return { feedback: hFeedback } as T;
    if (method === 'POST') {
      const fb = { id: st.nextId++, studentName: actor.fullName, ...body, createdAt: new Date().toISOString() };
      hFeedback.unshift(fb);
      saveState(st);
      return fb as T;
    }
  }
  if (p === '/api/hostel/canteen/wallets') return { wallets: hWallets, transactions: hTx } as T;
  if (p === '/api/hostel/canteen/wallets/topup' && method === 'POST') {
    const amt = Number(body.amount || 0);
    let w = hWallets.find((x) => x.studentId === body.studentId);
    if (!w) { w = { studentId: body.studentId, studentName: body.studentName || body.studentId, balance: 0, dailyLimit: 150 }; hWallets.push(w); }
    w.balance += amt;
    hTx.unshift({ id: st.nextId++, studentId: body.studentId, txType: 'topup', amount: amt, itemNote: body.note || 'Wallet Recharge', actor: actor.username });
    saveState(st);
    return w as T;
  }
  if (p === '/api/hostel/canteen/wallets/charge' && method === 'POST') {
    const amt = Number(body.amount || 0);
    const w = hWallets.find((x) => x.studentId === body.studentId);
    if (!w) throw new Error('Student wallet not found');
    if (w.balance < amt) throw new Error('Insufficient wallet balance');
    w.balance -= amt;
    hTx.unshift({ id: st.nextId++, studentId: body.studentId, txType: 'charge', amount: amt, itemNote: body.itemNote || 'Canteen Purchase', actor: actor.username });
    saveState(st);
    return w as T;
  }
  if (p === '/api/hostel/canteen/menu') {
    if (method === 'GET') return { items: hCanteenItems } as T;
    if (method === 'POST') {
      const item = { id: st.nextId++, name: body.name, category: body.category || 'Snacks', price: Number(body.price || 0), available: body.available !== false };
      hCanteenItems.push(item);
      saveState(st);
      return item as T;
    }
  }
  if (p.startsWith('/api/hostel/canteen/menu/')) {
    const id = Number(p.split('/').pop());
    const idx = hCanteenItems.findIndex((x) => Number(x.id) === id);
    if (method === 'PATCH' && idx >= 0) {
      hCanteenItems[idx] = { ...hCanteenItems[idx], ...body, price: Number(body.price ?? hCanteenItems[idx].price) };
      saveState(st);
      return hCanteenItems[idx] as T;
    }
    if (method === 'DELETE' && idx >= 0) {
      hCanteenItems.splice(idx, 1);
      saveState(st);
      return { deleted: true, id } as T;
    }
  }

  // --- TELANGANA OPS ---
  const tg = (st as any).telangana || {
    settings: { district: 'warangal', gradingSchema: 'ssc-gpa' },
    hallTickets: [
      { id: 'STU-1003', name: 'Rohan Patel', classGrade: 'Class 10', feeDue: 4500, attendancePct: 72, override: false, reason: '' },
      { id: 'STU-1006', name: 'Saanvi Nair', classGrade: 'Class 10', feeDue: 0, attendancePct: 94, override: false, reason: '' }
    ],
    epassClaims: [
      { id: 'EP-2026-011', studentName: 'Aarav Kumar', category: 'BC-B', amount: 6500, stage: 'Principal Verification' },
      { id: 'EP-2026-014', studentName: 'Diya Reddy', category: 'EWS', amount: 6500, stage: 'District Officer' }
    ],
    apaarRecords: [
      { id: 'STU-901', name: 'Aarav Kumar', apaar: '912345678901', verified: true },
      { id: 'STU-802', name: 'Diya Reddy', apaar: '', verified: false }
    ],
    visitingLogs: [
      { id: 1, student: 'Aarav Kumar (KB-101)', visitor: 'Sri Rajesh Kumar', slot: 'Sun 10:30', verifiedBy: 'warden' }
    ],
    busSmsLogs: [
      { id: 1, route: 'Route 1 · Kazipet', delayMins: 15, lang: 'te', messageBody: 'రూట్ 1 బస్సు ఈరోజు 15 నిమిషాలు ఆలస్యంగా వస్తుంది.', createdAt: new Date().toISOString() }
    ],
    auditLogs: []
  };
  (st as any).telangana = tg;
  if (p === '/api/hostel/telangana/overview') return tg as T;
  if (p === '/api/hostel/telangana/settings' && method === 'POST') {
    tg.settings = { ...tg.settings, ...body };
    saveState(st);
    return tg.settings as T;
  }
  if (p === '/api/hostel/telangana/hall-tickets/override' && method === 'POST') {
    const row = tg.hallTickets.find((r: any) => r.id === body.studentId);
    if (row) { row.override = Boolean(body.override); row.reason = body.reason || ''; }
    tg.auditLogs.unshift({ id: st.nextId++, action: 'HALL_TICKET_OVERRIDE', actor: actor.username, details: `${body.studentId}: ${body.reason || 'revoked'}`, createdAt: new Date().toISOString() });
    saveState(st);
    return (row || {}) as T;
  }
  if (p === '/api/hostel/telangana/epass/advance' && method === 'POST') {
    const stages = ['Draft', 'Principal Verification', 'District Officer', 'Sanctioned', 'Disbursed'];
    const row = tg.epassClaims.find((r: any) => r.id === body.refId);
    if (row) { const i = stages.indexOf(row.stage); row.stage = stages[Math.min(stages.length - 1, i + 1)]; }
    saveState(st);
    return (row || {}) as T;
  }
  if (p === '/api/hostel/telangana/apaar' && method === 'POST') {
    const row = tg.apaarRecords.find((r: any) => r.id === body.studentId);
    if (row) { row.apaar = body.apaar; row.verified = /^\d{12}$/.test(String(body.apaar || '')); }
    saveState(st);
    return (row || {}) as T;
  }
  if (p === '/api/hostel/telangana/visits' && method === 'POST') {
    const v = { id: st.nextId++, ...body, verifiedBy: actor.username };
    tg.visitingLogs.unshift(v);
    saveState(st);
    return v as T;
  }
  if (p === '/api/hostel/telangana/bus-sms' && method === 'POST') {
    const sms = { id: st.nextId++, ...body, createdAt: new Date().toISOString() };
    tg.busSmsLogs.unshift(sms);
    saveState(st);
    return sms as T;
  }

  // --- AI ---
  if (p === '/api/ai/models') {
    return { models: ['qwen3.5:4b', 'llama3.2:3b'], activeModel: 'qwen3.5:4b', mode: 'demo', assistantMode: 'deterministic', llmEnabled: false } as T;
  }
  if (p === '/api/ai/assistant/query' && method === 'POST') {
    const raw = `${body.query || ''} ${body.topic || ''}`.trim();
    const clean = maskPii(raw);
    const intent = String(body.intent || 'help');
    const topic = maskPii(String(body.topic || '[topic]'));
    const cls = maskPii(String(body.classSubject || '[class / subject]'));
    const date = maskPii(String(body.date || '[date]'));
    const who = body.studentName ? maskPii(String(body.studentName)) : 'your ward';
    const amount = Number(body.amount) > 0 ? `₹${Number(body.amount).toLocaleString('en-IN')}` : '₹[amount]';
    const replies: Record<string, { title: string; body: string; actions: { label: string; href: string }[] }> = {
      parent_circular: {
        title: 'Parent Circular',
        body: `Dear Parent / Guardian,\n\nKindly note: ${topic} is scheduled on ${date} for ${cls}. Please ensure your ward attends on time with the required materials.\n\nWarm regards,\nPrincipal, Jananvarta`,
        actions: [{ label: 'Communication centre', href: '/communication' }]
      },
      fee_reminder: {
        title: 'Fee Reminder',
        body: `Dear Parent / Guardian,\n\nThis is a gentle reminder that the school fee of ${amount} for ${who} is still pending (due by ${date}).\n\nAccounts Office, Jananvarta`,
        actions: [{ label: 'Open fee ledger', href: '/finance?tab=ledger' }]
      },
      question_paper: {
        title: 'Question Paper Blueprint',
        body: `${cls} · ${topic} · 40 marks · 90 minutes\n\nSection A – MCQs: 10 × 1 = 10 marks\nSection B – Very short answer: 5 × 2 = 10 marks\nSection C – Short answer: 4 × 3 = 12 marks\nSection D – Long answer / case-based: 2 × 4 = 8 marks`,
        actions: [{ label: 'Academics · Exams', href: '/academics' }]
      },
      lesson_plan: {
        title: 'Lesson Plan Outline',
        body: `Lesson Plan · ${cls} · ${topic} · 40 minutes\n\n1. Starter (4 min)\n2. Teach (14 min)\n3. Activity (12 min)\n4. Check (6 min)\n5. Recap (4 min)`,
        actions: [{ label: 'Academics · Class recap', href: '/academics' }]
      },
      attendance_help: {
        title: 'Attendance Guidance',
        body: 'Mark the morning roll-call under Attendance → Today. Check Messages & Notices → Automated alerts for absence alerts.',
        actions: [{ label: 'Mark attendance', href: '/attendance' }]
      },
      help: {
        title: 'How can I help?',
        body: 'I can draft parent circulars, fee reminders, question paper blueprints, lesson plans and revision checklists. Pick a quick intent or describe what you need.',
        actions: []
      }
    };
    const reply = replies[intent] || replies.help;
    st.aiAudit.unshift({ id: st.nextId++, username: actor.username, role: actor.role, sanitizedPrompt: clean, promptSanitized: clean, model: 'deterministic-router', reply: reply.body, responsePreview: reply.body, riskFlag: 'None', safetyFlag: 'None', createdAt: new Date().toISOString() } as any);
    saveState(st);
    return {
      intent: replies[intent] ? intent : 'help',
      title: reply.title,
      body: reply.body,
      templates: [],
      actions: reply.actions,
      mode: 'deterministic',
      piiSanitized: clean !== raw,
      riskFlag: 'None',
      lang: 'en'
    } as T;
  }
  if (p === '/api/ai/generate' && method === 'POST') {
    const raw = String(body.prompt || '').trim();
    const clean = maskPii(raw);
    const reply = `[Static Demo Tutor · ${actor.role}] Received sanitized query: "${clean}". In full Docker mode this calls local Ollama (qwen3.5:4b). Tip: Break the topic into definitions, worked Warangal/CBSE textbook examples, and check step-by-step reasoning.`;
    st.aiAudit.unshift({ id: st.nextId++, username: actor.username, role: actor.role, sanitizedPrompt: clean, promptSanitized: clean, model: 'qwen3.5:4b', reply, responsePreview: reply, riskFlag: 'None', safetyFlag: 'None', createdAt: new Date().toISOString() } as any);
    saveState(st);
    return { reply, model: 'qwen3.5:4b', piiSanitized: clean !== raw, promptSanitized: clean, riskFlag: 'None', safetyFlag: 'None' } as T;
  }
  if (p === '/api/ai/audit') return { logs: st.aiAudit } as T;

  return {} as T;
}

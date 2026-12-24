export interface SeedStudent {
  id: string;
  rollNo: string;
  name: string;
  grade: number;
  section: 'A' | 'B';
  locality: string;
  guardianName: string;
  guardianPhone: string;
  bloodGroup: string;
  todayStatus: 'Present' | 'Absent' | 'Late';
  attendancePct: number;
  feeTerm: number;
  feePaid: number;
  feeStatus: 'Paid' | 'Partial' | 'Overdue';
  upiRef: string;
  dueDate: string;
  apaar: string;
  sscGpa: number | null;
  epassCat: 'OC' | 'BC-B' | 'BC-D' | 'SC' | 'ST' | 'Minority';
  epassStatus: 'Sanctioned' | 'Pending' | 'Disbursed' | 'N/A';
  hostelBlock: string | null;
  busRoute: string | null;
}

export interface SeedTeacher {
  id: string;
  name: string;
  subject: string;
  classTeacher: string;
  phone: string;
  qualification: string;
  weeklyPeriods: number;
}

export interface SeedBusRoute {
  id: string;
  name: string;
  busNo: string;
  driver: string;
  phone: string;
  stops: string[];
  students: number;
  status: 'On Route' | 'Delayed 10m' | 'Reached';
}

export interface SeedNotice {
  id: string;
  title: string;
  date: string;
  category: 'Holiday' | 'Exam' | 'PTM' | 'Fee' | 'Campus';
  body: string;
}

const NAMES: [string, string, 'OC' | 'BC-B' | 'BC-D' | 'SC' | 'ST' | 'Minority'][] = [
  ['Sravya Reddy', 'Venkat Reddy', 'OC'],
  ['Akhil Kumar Goud', 'Ramesh Goud', 'BC-B'],
  ['Manasa Devi', 'Narasimha Rao', 'OC'],
  ['Karthikeya Chary', 'Suresh Chary', 'BC-B'],
  ['Ananya Varma', 'Rajesh Varma', 'OC'],
  ['Sai Kiran Yadav', 'Mahesh Yadav', 'BC-D'],
  ['Sahasra Naidu', 'Prasad Naidu', 'OC'],
  ['Mohammed Ayaan', 'Imran Ali', 'Minority'],
  ['Lakshmi Priya', 'Srinivasulu', 'SC'],
  ['Vivaan Deshpande', 'Anand Deshpande', 'OC'],
  ['Hasini Kandula', 'Ravinder Kandula', 'BC-D'],
  ['Reyansh Mudiraj', 'Kishan Mudiraj', 'BC-D'],
  ['Divya Sri Bandi', 'Padma Bandi', 'BC-B'],
  ['Nikhil Katakam', 'Raju Katakam', 'OC'],
  ['Charvi Marri', 'Shankar Marri', 'SC'],
  ['Rishabh Kulkarni', 'Vijay Kulkarni', 'OC'],
  ['Tanvi Polishetty', 'Raghav Polishetty', 'OC'],
  ['Pranav Nalla', 'Sathish Nalla', 'BC-B'],
  ['Aadhya Sharma', 'Harish Sharma', 'OC'],
  ['Siddharth Naik', 'Babu Naik', 'ST'],
  ['Keerthi Chinthala', 'Sudha Chinthala', 'BC-D'],
  ['Arjun Murthy', 'Kiran Murthy', 'OC'],
  ['Niharika Begum', 'Farooq Ahmed', 'Minority'],
  ['Harsha Vardhan', 'Gopal Rao', 'OC'],
  ['Vaishnavi Gundla', 'Mohan Gundla', 'BC-B'],
  ['Ishaan Reddy', 'Thirupathi Reddy', 'OC'],
  ['Meghana Sree', 'Ramulu', 'SC'],
  ['Rohan Vangapally', 'Prabhakar', 'BC-D'],
  ['Bhavya Shree', 'Anitha Devi', 'BC-B'],
  ['Teja Sai', 'Naresh Kumar', 'ST'],
  ['Shruti Rao', 'Madhav Rao', 'OC'],
  ['Varun Kumar', 'Srinivas', 'SC'],
  ['Pavani Latha', 'Lakshman', 'BC-D'],
  ['Deepak Reddy', 'Sudhakar Reddy', 'OC'],
  ['Riya Fathima', 'Salman Pasha', 'Minority'],
  ['Goutham Krishna', 'Subbarao', 'OC']
];

const LOCALITIES = [
  'Subedari, Hanamkonda',
  'Nakkalagutta, Hanamkonda',
  'Balasamudram, Hanamkonda',
  'Kazipet Dargah Road',
  'NIT Quarters, Kazipet',
  'Hasanparthy Main Rd',
  'Excise Colony, Warangal',
  'Waddepally, Hanamkonda',
  'Hunter Road, Warangal',
  'Fort Road, Warangal'
];

const BLOOD = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-'];
const GRADES = [6, 6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 8, 8, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9, 9, 9, 10, 10, 10, 10, 10, 10, 10];
const BUS_NAMES = ['Subedari Line', 'Kazipet Express', 'Hasanparthy Loop', 'Excise Colony'];

export const SCHOOL_INFO = {
  name: 'TS Model High School',
  brand: 'Jananvarta',
  campus: 'Hanamkonda · Warangal, Telangana',
  udise: '36090100101',
  board: 'TG SSC & CBSE',
  phone: '+91 870 245 0100',
  email: 'office@tsmodelhmk.edu.in',
  upi: 'jananvarta.fees@sbi',
  academicYear: '2026–27'
};

export const SEED_STUDENTS: SeedStudent[] = NAMES.map(([name, guardianName, epassCat], i) => {
  const grade = GRADES[i];
  const section: 'A' | 'B' = i % 2 === 0 ? 'A' : 'B';
  const feeTerm = grade >= 9 ? 7500 : grade >= 7 ? 6000 : 4800;
  // Exact distribution: 21 Paid, 8 Partial, 7 Overdue
  let feeStatus: SeedStudent['feeStatus'] = 'Paid';
  let feePaid = feeTerm;
  if (i >= 21 && i < 29) {
    feeStatus = 'Partial';
    feePaid = Math.round(feeTerm * 0.5);
  } else if (i >= 29) {
    feeStatus = 'Overdue';
    feePaid = 0;
  }

  // Exact today attendance: 33 Present, 2 Absent, 1 Late
  let todayStatus: SeedStudent['todayStatus'] = 'Present';
  if (i === 11 || i === 27) todayStatus = 'Absent';
  if (i === 19) todayStatus = 'Late';

  const epassStatus: SeedStudent['epassStatus'] =
    epassCat === 'OC' ? 'N/A' : i % 3 === 0 ? 'Disbursed' : i % 3 === 1 ? 'Sanctioned' : 'Pending';

  const hostelBlock =
    i < 14 ? 'Boys Block A (Kakatiya)' : i >= 14 && i < 24 ? 'Girls Block B (Godavari)' : null;

  return {
    id: `STU-${901 + i}`,
    rollNo: `${grade}${section}-${String((i % 7) + 1).padStart(2, '0')}`,
    name,
    grade,
    section,
    locality: LOCALITIES[i % LOCALITIES.length],
    guardianName,
    guardianPhone: `+91 98490 ${String(12000 + i * 137).slice(0, 5)}`,
    bloodGroup: BLOOD[i % BLOOD.length],
    todayStatus,
    attendancePct: todayStatus === 'Absent' ? 78 : 86 + (i % 13),
    feeTerm,
    feePaid,
    feeStatus,
    upiRef: feePaid > 0 ? `UPI4358${String(1000 + i * 29)}` : '—',
    dueDate: feeStatus === 'Paid' ? 'Cleared' : feeStatus === 'Partial' ? '2026-12-28' : '2026-11-15',
    apaar: `91428374${String(1000 + i * 31).slice(0, 4)}`,
    sscGpa: grade === 10 ? Number((7.2 + ((i * 7) % 27) / 10).toFixed(1)) : null,
    epassCat,
    epassStatus,
    hostelBlock,
    busRoute: hostelBlock ? null : BUS_NAMES[i % BUS_NAMES.length]
  };
});

export const SEED_TEACHERS: SeedTeacher[] = [
  { id: 'T-01', name: 'Sri Ramesh Sharma', subject: 'Mathematics', classTeacher: '10-A', phone: '+91 98400 10011', qualification: 'M.Sc., B.Ed.', weeklyPeriods: 24 },
  { id: 'T-02', name: 'Smt. Lakshmi Nair', subject: 'Physical Science', classTeacher: '10-B', phone: '+91 98400 10012', qualification: 'M.Sc., B.Ed.', weeklyPeriods: 22 },
  { id: 'T-03', name: 'Sri Padmaiah Goud', subject: 'Telugu', classTeacher: '9-A', phone: '+91 98400 10013', qualification: 'M.A. Telugu', weeklyPeriods: 24 },
  { id: 'T-04', name: 'Smt. Fatima Begum', subject: 'Urdu / Hindi', classTeacher: '9-B', phone: '+91 98400 10014', qualification: 'M.A., B.Ed.', weeklyPeriods: 20 },
  { id: 'T-05', name: 'Sri Venkateshwarlu', subject: 'Social Studies', classTeacher: '8-A', phone: '+91 98400 10015', qualification: 'M.A., B.Ed.', weeklyPeriods: 22 },
  { id: 'T-06', name: 'Smt. Swapna Reddy', subject: 'English', classTeacher: '8-B', phone: '+91 98400 10016', qualification: 'M.A. English', weeklyPeriods: 23 },
  { id: 'T-07', name: 'Sri Naveen Kumar', subject: 'Biology', classTeacher: '7-A', phone: '+91 98400 10017', qualification: 'M.Sc., B.Ed.', weeklyPeriods: 21 },
  { id: 'T-08', name: 'Smt. Kavitha Rao', subject: 'Computer Sci', classTeacher: '7-B', phone: '+91 98400 10018', qualification: 'MCA, B.Ed.', weeklyPeriods: 20 },
  { id: 'T-09', name: 'Sri Mahender Naik', subject: 'Physical Ed.', classTeacher: '6-A', phone: '+91 98400 10019', qualification: 'M.P.Ed.', weeklyPeriods: 18 },
  { id: 'T-10', name: 'Smt. Archana Devi', subject: 'Primary Math', classTeacher: '6-B', phone: '+91 98400 10020', qualification: 'B.Sc., D.Ed.', weeklyPeriods: 24 },
  { id: 'T-11', name: 'Sri Prakash Reddy', subject: 'Hostel Warden (Boys)', classTeacher: 'Block A', phone: '+91 98400 10031', qualification: 'Residential Care', weeklyPeriods: 0 },
  { id: 'T-12', name: 'Smt. Sunitha Rani', subject: 'Hostel Warden (Girls)', classTeacher: 'Block B', phone: '+91 98400 10032', qualification: 'M.A., Care', weeklyPeriods: 0 }
];

export const SEED_BUS_ROUTES: SeedBusRoute[] = [
  { id: 'R-01', name: 'Subedari Line', busNo: 'TS-03-UA-1042', driver: 'Ramesh Yadav', phone: '+91 94401 20101', stops: ['Subedari', 'Nakkalagutta', 'Adalath Circle', 'Campus'], students: 4, status: 'On Route' },
  { id: 'R-02', name: 'Kazipet Express', busNo: 'TS-03-UA-1088', driver: 'Srinivas Naik', phone: '+91 94401 20102', stops: ['Kazipet Station', 'NIT Gate', 'Madikonda', 'Campus'], students: 3, status: 'On Route' },
  { id: 'R-03', name: 'Hasanparthy Loop', busNo: 'TS-03-UA-1120', driver: 'Kiran Goud', phone: '+91 94401 20103', stops: ['Hasanparthy', 'Erragattugutta', 'Bheemaram', 'Campus'], students: 3, status: 'Delayed 10m' },
  { id: 'R-04', name: 'Excise Colony', busNo: 'TS-03-UA-1145', driver: 'Bhaskar Rao', phone: '+91 94401 20104', stops: ['Excise Colony', 'Hunter Road', 'Waddepally', 'Campus'], students: 2, status: 'On Route' }
];

export const SEED_NOTICES: SeedNotice[] = [
  { id: 'N-1', title: 'Sankranti Festival Holidays (Jan 12–17)', date: '2026-12-23', category: 'Holiday', body: 'School & buses remain closed from 12 Jan to 17 Jan 2027. Hostel students may depart from 11 Jan afternoon with OTP outpass.' },
  { id: 'N-2', title: 'Parent–Teacher Meeting (PTM) · Dec 27', date: '2026-12-22', category: 'PTM', body: 'Quarterly progress cards and FA-3 scripts will be reviewed from 09:00 AM to 01:00 PM in respective classrooms.' },
  { id: 'N-3', title: 'TG SSC Pre-Final Timetable Published', date: '2026-12-21', category: 'Exam', body: 'Grade 10 pre-final examinations start 22 Jan 2027. Clear Term-2 dues or contact Principal desk for fee instalment review.' },
  { id: 'N-4', title: 'TS ePass Scholarship Document Deadline', date: '2026-12-20', category: 'Fee', body: 'SC/ST/BC/Minority students must submit bank passbook copy and 12-digit APAAR ID to the office clerk by 30 Dec.' },
  { id: 'N-5', title: 'Winter Bus Pickup Schedule Update', date: '2026-12-19', category: 'Campus', body: 'All four Hanamkonda/Kazipet routes start 15 minutes earlier during foggy mornings until 31 Jan.' },
  { id: 'N-6', title: 'Annual Health & Eye Checkup Camp', date: '2026-12-18', category: 'Campus', body: 'MGM Hospital team visits campus on 04 Jan for Grades 6–10 dental, vision, and hemoglobin screening.' },
  { id: 'N-7', title: 'Grade 9 Science Fair Project Submissions', date: '2026-12-16', category: 'Exam', body: 'Submit working model abstracts to Smt. Lakshmi Nair before Friday afternoon.' },
  { id: 'N-8', title: 'Term-2 Hostel Mess Menu Updated', date: '2026-12-14', category: 'Campus', body: 'Added hot ragi malt at 06:30 AM and egg/paneer curry rotation on Wednesdays and Sundays.' }
];

export const SEED_TIMETABLE_NOW = [
  { period: 'Period 1 · 09:00–09:45', subject: 'Mathematics (10-A)', teacher: 'Sri Ramesh Sharma', room: 'Room 201' },
  { period: 'Period 2 · 09:45–10:30', subject: 'Physical Science (9-A)', teacher: 'Smt. Lakshmi Nair', room: 'Lab 01' },
  { period: 'Period 3 · 10:45–11:30', subject: 'Telugu Literature (8-A)', teacher: 'Sri Padmaiah Goud', room: 'Room 106' },
  { period: 'Period 4 · 11:30–12:15', subject: 'Social Studies (10-B)', teacher: 'Sri Venkateshwarlu', room: 'Room 204' }
];

export const SEED_HOSTEL_BLOCKS = [
  { name: 'Boys Block A (Kakatiya)', warden: 'Sri Prakash Reddy', occupied: 14, capacity: 16, menu: 'Idli & Sambar · Pappu Rice · Egg Curry' },
  { name: 'Girls Block B (Godavari)', warden: 'Smt. Sunitha Rani', occupied: 10, capacity: 14, menu: 'Upma & Chutney · Tomato Dal · Paneer Fry' }
];

export const GRADE_ATTENDANCE = [6, 7, 8, 9, 10].map((g) => {
  const list = SEED_STUDENTS.filter((s) => s.grade === g);
  const present = list.filter((s) => s.todayStatus !== 'Absent').length;
  return { grade: g, present, total: list.length, pct: Math.round((present / list.length) * 100) };
});

export function summarizeSeed() {
  const totalStudents = SEED_STUDENTS.length;
  const presentToday = SEED_STUDENTS.filter((s) => s.todayStatus !== 'Absent').length;
  const absentToday = SEED_STUDENTS.filter((s) => s.todayStatus === 'Absent').length;
  const lateToday = SEED_STUDENTS.filter((s) => s.todayStatus === 'Late').length;
  const totalFees = SEED_STUDENTS.reduce((a, s) => a + s.feeTerm, 0);
  const collectedFees = SEED_STUDENTS.reduce((a, s) => a + s.feePaid, 0);
  const paidCount = SEED_STUDENTS.filter((s) => s.feeStatus === 'Paid').length;
  const partialCount = SEED_STUDENTS.filter((s) => s.feeStatus === 'Partial').length;
  const overdueCount = SEED_STUDENTS.filter((s) => s.feeStatus === 'Overdue').length;
  const hostelOcc = SEED_HOSTEL_BLOCKS.reduce((a, b) => a + b.occupied, 0);
  const hostelCap = SEED_HOSTEL_BLOCKS.reduce((a, b) => a + b.capacity, 0);
  return {
    totalStudents,
    presentToday,
    absentToday,
    lateToday,
    totalFees,
    collectedFees,
    paidCount,
    partialCount,
    overdueCount,
    hostelOcc,
    hostelCap,
    busCount: SEED_BUS_ROUTES.length
  };
}

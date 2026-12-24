import { demoApiFetch } from './demo-api';

export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';
const BASE_PATH = String(import.meta.env.VITE_BASE_PATH || '').replace(/\/$/, '');

export function appHref(path: string): string {
  if (!path.startsWith('/')) return path;
  if (!BASE_PATH || path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) return path;
  return path === '/' ? `${BASE_PATH}/` : `${BASE_PATH}${path}`;
}

export type Role = 'Admin' | 'Principal' | 'Teacher' | 'Parent' | 'Student' | 'Accountant' | 'Staff';

export interface UserProfile {
  id: number;
  username: string;
  fullName: string;
  role: Role;
  email?: string;
  grade?: string;
  linkedStudentId?: string | null;
  linkedStudentIds?: string[];
  admissionNo?: string;
  section?: string;
  bloodGroup?: string;
  guardianPhone?: string;
  medicalNotes?: string;
  qualification?: string;
  homeroomClass?: string;
  weeklyHours?: number;
  officeHours?: string;
  campusId?: string;
  tenantId?: string;
}

export interface SiteSettings {
  tagline: string;
  heroHeadline: string;
  heroSubhead: string;
  announcementBanner: string;
  upiId: string;
  officialEmail: string;
  campusAddress: string;
  accentTheme: AccentTheme;
  themeMode: 'light' | 'dark';
  defaultLang: Lang;
  // Core Campus & Academic Controls (Full Principal Toggle Control)
  enableAttendance: boolean;
  enableAcademics: boolean;
  enableTimetable: boolean;
  enableAdmissions: boolean;
  enableFees: boolean;
  enablePayroll: boolean;
  enableReports: boolean;
  enableHostel: boolean;
  enableTransport: boolean;
  enableLibrary: boolean;
  enableCertificates: boolean;
  enableNotices: boolean;
  enableTelanganaOps: boolean;
  enableHallTicketGate: boolean;
  enableEpass: boolean;
  enableParentOtp: boolean;
  enableAiHelper: boolean;
  enableOnlinePay: boolean;
  enableMultilingual: boolean;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  tagline: 'Telangana SSC / CBSE · Residential & Day-Scholar Campus',
  heroHeadline: 'Everything your school runs, organized in one clear app.',
  heroSubhead:
    'Attendance, FA/SA & TG SSC GPA marks, UPI fee receipts, bus delay SMS, hostel & mess management, ePass tracking, and a private local AI assistant in one self-hosted platform.',
  announcementBanner: 'Admissions Open 2026–27 (Classes 1–10) · Telangana SSC & CBSE · Boarding Available',
  upiId: 'jananvarta.fees@sbi',
  officialEmail: 'office@jananvarta.edu',
  campusAddress: 'Subedari Road, Hanamkonda, Warangal Urban, Telangana 506001',
  accentTheme: 'indigo',
  themeMode: 'light',
  defaultLang: 'en',
  enableAttendance: true,
  enableAcademics: true,
  enableTimetable: true,
  enableAdmissions: true,
  enableFees: true,
  enablePayroll: true,
  enableReports: true,
  enableHostel: true,
  enableTransport: true,
  enableLibrary: true,
  enableCertificates: true,
  enableNotices: true,
  enableTelanganaOps: true,
  enableHallTicketGate: true,
  enableEpass: true,
  enableParentOtp: true,
  enableAiHelper: true,
  enableOnlinePay: true,
  enableMultilingual: true
};

export interface TenantConfig {
  id: string;
  schoolName: string;
  board: string;
  udiseCode: string;
  city: string;
  state: string;
  phone: string;
  feePrefix: string;
  academicYear: string;
  accentColor: string;
  setupCompleted: boolean;
  siteSettings?: Partial<SiteSettings>;
}

export function getSiteSettings(t: TenantConfig = tenantState.value): SiteSettings {
  return { ...DEFAULT_SITE_SETTINGS, ...(t.siteSettings || {}) };
}

export const tenantState = $state<{ value: TenantConfig }>({
  value: {
    id: 'TS-WARANGAL-01',
    schoolName: 'Telangana State Model High School',
    board: 'Telangana SSC / CBSE',
    udiseCode: '36090100101',
    city: 'Hanamkonda',
    state: 'Telangana',
    phone: '+91-870-2450100',
    feePrefix: 'RCPT',
    academicYear: '2026-27',
    accentColor: '#1e3a8a',
    setupCompleted: true,
    siteSettings: { ...DEFAULT_SITE_SETTINGS }
  }
});

export const ALL_ROLES: Role[] = ['Admin', 'Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'];

export const ROLE_META: Record<Role, { label: string; tag: string; desc: string }> = {
  Admin: { label: 'Administrator', tag: 'Group Control · All Branches', desc: 'Manage every school branch, assign principals, configure alert channels, import users & review audit logs.' },
  Principal: { label: 'Principal', tag: 'Full School Control', desc: 'Check morning attendance, approve progress cards, manage logins, admissions, salaries & parent requests.' },
  Teacher: { label: 'Teacher', tag: 'Class & Marks', desc: 'Mark daily roll-call, share today’s class recap, give homework, enter FA/SA marks & syllabus.' },
  Parent: { label: 'Parent', tag: 'Parent View', desc: 'Check child attendance, timetable, daily class recap, book PTM & pay school fees (₹).' },
  Student: { label: 'Student', tag: 'Student View', desc: 'See class timetable, attendance %, submit homework, take quizzes & ask the Study Helper.' },
  Accountant: { label: 'Accountant', tag: 'Fees & Accounts', desc: 'Create ₹ fee bills, record UPI/cash payments, manage fee rules, salaries & school expenses.' },
  Staff: { label: 'Office Clerk', tag: 'School Office', desc: 'Handle new admissions, issue Bonafide/TC certificates, manage library books, notices & bus routes.' }
};

export type NavGroup = 'daily' | 'campus' | 'office';

export const NAV_GROUP_LABELS: Record<NavGroup, string> = {
  daily: 'Daily Work',
  campus: 'People & Campus',
  office: 'Money & Admin'
};

export interface NavItem {
  id: string;
  href: string;
  label: string;
  shortLabel?: string;
  group: NavGroup;
  roles: Role[];
  roleLabels?: Partial<Record<Role, string>>;
  roleShortLabels?: Partial<Record<Role, string>>;
}

export function moduleLabel(item: NavItem, role?: Role): string {
  return (role && item.roleLabels?.[role]) || item.label;
}

export function moduleShortLabel(item: NavItem, role?: Role): string {
  return (role && item.roleShortLabels?.[role]) || item.shortLabel || moduleLabel(item, role);
}

const MOBILE_PRIORITY_BY_ROLE: Record<Role, string[]> = {
  Admin: ['home', 'principal', 'finance', 'hostel'],
  Principal: ['home', 'principal', 'hostel', 'finance'],
  Teacher: ['home', 'attendance', 'academics', 'timetable'],
  Parent: ['home', 'parent', 'finance', 'hostel'],
  Student: ['home', 'academics', 'hostel', 'dossier'],
  Accountant: ['home', 'finance', 'payroll', 'reports'],
  Staff: ['home', 'admissions', 'hostel', 'campus']
};

export function getMobileNavModules(role: Role | undefined, allowedModules: NavItem[]): NavItem[] {
  const byId = new Map(allowedModules.map((m) => [m.id, m]));
  const ids = role ? MOBILE_PRIORITY_BY_ROLE[role] || [] : [];
  const picked = ids.map((id) => byId.get(id)).filter((x): x is NavItem => Boolean(x));
  for (const m of allowedModules) {
    if (picked.length >= 4) break;
    if (!picked.some((p) => p.id === m.id)) picked.push(m);
  }
  return picked.slice(0, 4);
}

export const MODULES: NavItem[] = [
  { id: 'home', href: '/overview', label: 'Home', shortLabel: 'Home', group: 'daily', roles: ALL_ROLES },
  { id: 'principal', href: '/principal-ops', label: 'Principal Desk', shortLabel: 'Desk', group: 'daily', roles: ['Principal'] },
  { id: 'parent', href: '/parent-portal', label: 'Parent Desk', shortLabel: 'Recap', group: 'daily', roles: ['Teacher', 'Parent'], roleLabels: { Teacher: 'Class Recap & PTM' } },
  { id: 'attendance', href: '/attendance', label: 'Attendance', shortLabel: 'Roll-Call', group: 'daily', roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'], roleShortLabels: { Parent: 'Attendance', Student: 'Attendance', Staff: 'Attendance' } },
  { id: 'timetable', href: '/timetable', label: 'Timetable', shortLabel: 'Schedule', group: 'daily', roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'] },
  { id: 'academics', href: '/academics', label: 'Marks & Homework', shortLabel: 'Marks', group: 'daily', roles: ['Principal', 'Teacher', 'Parent', 'Student'] },
  { id: 'students', href: '/students', label: 'Students', shortLabel: 'Students', group: 'campus', roles: ['Principal', 'Teacher', 'Staff'] },
  { id: 'dossier', href: '/student-profile', label: 'My Profile', shortLabel: 'Profile', group: 'campus', roles: ['Parent', 'Student'] },
  { id: 'teachers', href: '/teachers', label: 'Teachers', shortLabel: 'Faculty', group: 'campus', roles: ['Principal', 'Teacher', 'Parent', 'Staff'] },
  { id: 'admissions', href: '/admissions', label: 'Admissions', shortLabel: 'Admit', group: 'campus', roles: ['Principal', 'Staff', 'Teacher'] },
  { id: 'campus', href: '/schoolinfo', label: 'Bus, Holidays & Docs', shortLabel: 'Campus', group: 'campus', roles: ALL_ROLES },
  { id: 'hostel', href: '/hostel', label: 'Hostel, Mess & Canteen', shortLabel: 'Hostel', group: 'campus', roles: ALL_ROLES },
  { id: 'finance', href: '/finance', label: 'Fees (₹)', shortLabel: 'Fees (₹)', group: 'office', roles: ['Principal', 'Accountant', 'Parent', 'Student'] },
  { id: 'payroll', href: '/payroll', label: 'Salaries & Expenses', shortLabel: 'Payroll', group: 'office', roles: ['Principal', 'Accountant', 'Teacher', 'Staff'], roleLabels: { Teacher: 'My Payslips', Staff: 'Payslips & Bills' }, roleShortLabels: { Teacher: 'Payslips', Staff: 'Payslips' } },
  { id: 'comms', href: '/communication', label: 'Notices & Alerts', shortLabel: 'Notices', group: 'office', roles: ALL_ROLES },
  { id: 'reports', href: '/reports', label: 'Reports & Export', shortLabel: 'Reports', group: 'office', roles: ['Principal', 'Teacher', 'Accountant', 'Staff'] },
  { id: 'ai', href: '/ai', label: 'Study Helper', shortLabel: 'Tutor', group: 'office', roles: ['Principal', 'Teacher', 'Parent', 'Student'] },
  { id: 'settings', href: '/settings', label: 'Setup & Settings', shortLabel: 'Settings', group: 'office', roles: ALL_ROLES }
];

export const MODULE_CHILDREN: Record<string, { href: string; label: string; roles?: Role[] }[]> = {
  principal: [
    { href: '/principal-ops', label: 'Morning Check', roles: ['Principal'] },
    { href: '/logins', label: 'Logins & Passwords', roles: ['Principal'] },
    { href: '/settings?tab=setup', label: 'School Setup Wizard', roles: ['Principal'] }
  ],
  students: [
    { href: '/students', label: 'All Students', roles: ['Principal', 'Teacher', 'Staff'] },
    { href: '/parents', label: 'Parents Directory', roles: ['Principal', 'Teacher', 'Staff'] },
    { href: '/student-profile', label: '360° Student Card', roles: ['Principal', 'Teacher', 'Staff'] }
  ],
  dossier: [
    { href: '/student-profile?tab=overview', label: 'Overview & ID' },
    { href: '/student-profile?tab=report', label: 'Report Card PDF' },
    { href: '/student-profile?tab=admit', label: 'Hall Ticket PDF' }
  ],
  academics: [
    { href: '/academics?tab=courses', label: 'Subjects' },
    { href: '/academics?tab=asgn', label: 'Homework' },
    { href: '/academics?tab=grades', label: 'FA / SA Marks' },
    { href: '/academics?tab=quizzes', label: 'Practice Quizzes' }
  ],
  attendance: [
    { href: '/attendance?tab=bulk', label: 'Morning Roll-Call', roles: ['Principal', 'Teacher', 'Staff'] },
    { href: '/attendance?tab=roll', label: 'Attendance Log' },
    { href: '/attendance?tab=leaves', label: 'Leave Requests' }
  ],
  campus: [
    { href: '/schoolinfo?tab=holidays', label: 'Holiday Calendar' },
    { href: '/schoolinfo?tab=transport', label: 'School Bus Routes' },
    { href: '/schoolinfo?tab=library', label: 'Library Register' },
    { href: '/schoolinfo?tab=certs', label: 'Certificates (TC/Bonafide)' },
    { href: '/schoolinfo?tab=docs', label: 'Document Vault' }
  ],
  hostel: [
    { href: '/hostel?tab=rollcall', label: 'Night & Morning Roll-Call', roles: ['Principal', 'Teacher', 'Staff'] },
    { href: '/hostel?tab=rooms', label: 'Rooms & Bed Matrix' },
    { href: '/hostel?tab=outpass', label: 'Outing & Home-Pass OTP' },
    { href: '/hostel?tab=menu', label: 'Telangana Mess Menu' },
    { href: '/hostel?tab=canteen', label: 'Canteen Wallet (₹)' }
  ],
  finance: [
    { href: '/finance?tab=ledger', label: 'Fee Ledger & Receipts' },
    { href: '/finance?tab=struct', label: 'Fee Structures (₹)' },
    { href: '/finance?tab=credit', label: 'Credit Notes' }
  ],
  comms: [
    { href: '/communication?tab=notices', label: 'Notice Board' },
    { href: '/communication?tab=messages', label: 'Direct Messages' },
    { href: '/communication?tab=alerts', label: 'Automated Alerts', roles: ['Principal', 'Teacher', 'Staff', 'Accountant'] }
  ],
  settings: [
    { href: '/settings?tab=profile', label: 'Profile & Theme' },
    { href: '/settings?tab=setup', label: 'School Setup Wizard', roles: ['Principal'] },
    { href: '/settings?tab=tenants', label: 'Multi-School Branches', roles: ['Principal'] }
  ]
};

export interface IntentAction {
  title: string;
  subtitle: string;
  keywords: string;
  href: string;
  roles: Role[];
}

export const INTENT_ACTIONS: IntentAction[] = [
  { title: 'Mark Today Attendance / Roll-Call', subtitle: 'Action · Quick Attendance', keywords: 'absent present roll call qr gate attendance', href: '/attendance', roles: ['Principal', 'Teacher', 'Staff'] },
  { title: 'Issue Bonafide / TC Certificate PDF', subtitle: 'Office · Certificates', keywords: 'tc bonafide admission certificate transfer pdf', href: '/schoolinfo?tab=certs', roles: ['Principal', 'Staff'] },
  { title: 'Upload or Download Campus Document', subtitle: 'Office · Document Vault', keywords: 'upload document vault scan homework file pdf', href: '/schoolinfo?tab=docs', roles: ALL_ROLES },
  { title: 'Pay Fee / Generate UPI Receipt PDF', subtitle: 'Finance · Fees (₹)', keywords: 'pay fee upi receipt qr invoice pending due pdf', href: '/finance?tab=ledger', roles: ['Principal', 'Accountant', 'Parent', 'Student'] },
  { title: 'Export Tally Accounting CSV / Credit Note', subtitle: 'Finance · Audit & Tally', keywords: 'tally csv ca export credit note cancel refund accounting', href: '/finance?tab=ledger', roles: ['Principal', 'Accountant'] },
  { title: 'Check Class Fee Structures', subtitle: 'Finance · Fee Bands', keywords: 'fee structure tuition bus lab band csv', href: '/finance?tab=struct', roles: ['Principal', 'Accountant', 'Parent'] },
  { title: 'Progress Report Card PDF', subtitle: 'Student · Marks & CGPA', keywords: 'report card marks grade cbse transcript approve lock pdf', href: '/student-profile?tab=report', roles: ALL_ROLES },
  { title: 'SA-1 Exam Hall Ticket / Admit Card', subtitle: 'Student · Exams', keywords: 'hall ticket admit card exam room pdf', href: '/student-profile?tab=admit', roles: ALL_ROLES },
  { title: 'Automated Absence & Fee Alert Rules', subtitle: 'Alerts · WhatsApp/SMS/Email', keywords: 'whatsapp sms alert automation digest rule', href: '/communication?tab=alerts', roles: ['Principal', 'Staff', 'Accountant', 'Teacher'] },
  { title: 'Import Students CSV / UDISE+ Export', subtitle: 'Directory · Bulk Tools', keywords: 'csv import bulk udise enroll student', href: '/students', roles: ['Principal', 'Teacher', 'Staff'] },
  { title: 'School Onboarding & Branding Setup Wizard', subtitle: 'Admin · School Settings', keywords: 'setup wizard onboarding school name logo udise tenant branch', href: '/settings?tab=setup', roles: ['Principal'] },
  { title: 'Manage User Accounts & Reset Passwords', subtitle: 'Admin · RBAC & Logins', keywords: 'login password role user rbac parent link', href: '/logins', roles: ['Principal'] },
  { title: 'School Bus Routes & Holidays', subtitle: 'Campus · Transport', keywords: 'bus transport route holiday driver', href: '/schoolinfo?tab=transport', roles: ALL_ROLES },
  { title: 'Hostel Rooms, Outpass OTP & Mess Menu', subtitle: 'Hostel & Mess · Boarding', keywords: 'hostel mess menu canteen wallet outpass room bed warden', href: '/hostel', roles: ALL_ROLES }
];

export const SUBMENUS: Record<string, { href: string; label: string; roles: Role[] }[]> = {
  home: [
    { href: '/overview', label: 'School Summary', roles: ALL_ROLES },
    { href: '/reports', label: 'School Reports', roles: ['Principal', 'Teacher', 'Accountant', 'Staff'] },
    { href: '/settings', label: 'Account Settings', roles: ALL_ROLES }
  ],
  principal: [
    { href: '/principal-ops', label: 'Morning Attendance & Marks', roles: ['Principal'] },
    { href: '/logins', label: 'School Logins & Passwords', roles: ['Principal'] }
  ],
  parent: [
    { href: '/parent-portal', label: 'Daily Class Recap & PTM', roles: ['Teacher', 'Parent'] }
  ],
  students: [
    { href: '/students', label: 'All Students', roles: ['Principal', 'Teacher', 'Staff'] },
    { href: '/student-profile', label: 'Student Progress Card', roles: ['Principal', 'Teacher', 'Staff'] },
    { href: '/parents', label: 'Parents List', roles: ['Principal', 'Teacher', 'Staff'] }
  ],
  dossier: [
    { href: '/student-profile', label: 'Progress Report Card', roles: ['Parent', 'Student'] }
  ],
  teachers: [
    { href: '/teachers', label: 'Teachers & Leaves', roles: ['Principal', 'Teacher', 'Parent', 'Staff'] }
  ],
  academics: [
    { href: '/academics', label: 'Marks, Homework & Quizzes', roles: ['Principal', 'Teacher', 'Parent', 'Student'] }
  ],
  attendance: [
    { href: '/attendance', label: 'Roll-Call, QR & Leaves', roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'] }
  ],
  timetable: [
    { href: '/timetable', label: 'Weekly Timetable & Exams', roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'] }
  ],
  finance: [
    { href: '/finance', label: 'Fee Bills & UPI Receipts', roles: ['Principal', 'Accountant', 'Parent', 'Student'] }
  ],
  payroll: [
    { href: '/payroll', label: 'Salary Slips & Expenses (₹)', roles: ['Principal', 'Accountant', 'Teacher', 'Staff'] }
  ],
  admissions: [
    { href: '/admissions', label: 'New Admissions Pipeline', roles: ['Principal', 'Staff', 'Teacher'] }
  ],
  campus: [
    { href: '/schoolinfo', label: 'Holidays, Bus, Library & TC', roles: ALL_ROLES }
  ],
  hostel: [
    { href: '/hostel', label: 'Hostel Rooms, Mess & Canteen (₹)', roles: ALL_ROLES }
  ],
  comms: [
    { href: '/communication', label: 'Notices & Direct Messages', roles: ALL_ROLES }
  ],
  ai: [
    { href: '/ai', label: 'Study & Teaching Helper', roles: ['Principal', 'Teacher', 'Parent', 'Student'] }
  ]
};

const STORAGE_TOKEN = 'school_os_enterprise_jwt_token';
const STORAGE_USER = 'school_os_enterprise_user_profile';
const STORAGE_THEME = 'jananvarta_theme';
const STORAGE_ACCENT = 'jananvarta_accent';
const STORAGE_TENANT = 'school_os_enterprise_tenant_id';

// Single signature palette (parchment + forest ink). The AccentTheme union is
// kept for tenant-settings API compatibility; legacy values are accepted but
// no longer change the visual identity.
export type AccentTheme = 'indigo' | 'emerald' | 'ocean' | 'sunset';
export const ACCENT_THEMES: { id: AccentTheme; label: string; swatch: string }[] = [
  { id: 'indigo', label: 'Forest Ink', swatch: '#1b4332' }
];

export function getAccentTheme(): AccentTheme {
  return 'indigo';
}

export function applyAccentTheme(accent: AccentTheme) {
  if (typeof document === 'undefined') return;
  localStorage.setItem(STORAGE_ACCENT, accent);
}

export function getActiveTenantId(): string {
  if (typeof window === 'undefined') return 'TS-WARANGAL-01';
  return localStorage.getItem(STORAGE_TENANT) || 'TS-WARANGAL-01';
}

export function setActiveTenantId(tid: string) {
  if (typeof window !== 'undefined') {
    const prev = localStorage.getItem(STORAGE_TENANT) || 'TS-WARANGAL-01';
    localStorage.setItem(STORAGE_TENANT, tid);
    if (prev !== tid) clearApiCache();
  }
}

export async function refreshTenantBranding(applyVisualDefaults = false): Promise<TenantConfig | null> {
  try {
    const res = await apiFetch<{ tenant: TenantConfig }>('/api/auth/tenants/current');
    if (res?.tenant) {
      tenantState.value = res.tenant;
      const ss = getSiteSettings(res.tenant);
      if (applyVisualDefaults) {
        applyAccentTheme(ss.accentTheme);
        applyTheme(ss.themeMode);
        setLang(ss.defaultLang);
      }
      return res.tenant;
    }
  } catch {}
  return null;
}

export const toastData = $state<{ value: { message: string; isError: boolean } | null }>({ value: null });
export const pwaState = $state<{ prompt: any; installed: boolean }>({ prompt: null, installed: false });

export async function triggerPwaInstall(): Promise<boolean> {
  const deferred = pwaState.prompt;
  if (!deferred) return false;
  await deferred.prompt();
  const res = await deferred.userChoice.catch(() => ({ outcome: 'dismissed' }));
  if (res?.outcome === 'accepted') {
    pwaState.prompt = null;
    pwaState.installed = true;
    showToast('App added to your home screen!');
    return true;
  }
  return false;
}
let toastTimer: number | undefined;

export function showToast(message: string, isError = false) {
  toastData.value = { message, isError };
  if (typeof window !== 'undefined') {
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastData.value = null;
    }, 3200);
  }
}

// Lightweight in-memory SWR cache keyed by token+path for instant back-navigation
const swrStore = new Map<string, { data: any; ts: number }>();

export function clearApiCache() {
  swrStore.clear();
}

export function getToken(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem(STORAGE_TOKEN) || '';
}

export function getStoredUser(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSession(token: string, profile: UserProfile) {
  localStorage.setItem(STORAGE_TOKEN, token);
  localStorage.setItem(STORAGE_USER, JSON.stringify(profile));
}

export function clearSession() {
  localStorage.removeItem(STORAGE_TOKEN);
  localStorage.removeItem(STORAGE_USER);
  localStorage.removeItem(STORAGE_TENANT);
  tenantState.value = { ...tenantState.value, id: 'TS-WARANGAL-01' };
  clearApiCache();
}

export function getTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return localStorage.getItem(STORAGE_THEME) === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  document.body.classList.toggle('theme-dark', theme === 'dark');
  localStorage.setItem(STORAGE_THEME, theme);
}

const STORAGE_LANG = 'school_os_enterprise_lang';
export type Lang = 'en' | 'te';
export const langState = $state<{ value: Lang }>({ value: 'en' });

export function initLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  const saved = localStorage.getItem(STORAGE_LANG) === 'te' ? 'te' : 'en';
  langState.value = saved;
  return saved;
}

export function setLang(lang: Lang) {
  langState.value = lang;
  if (typeof window !== 'undefined') localStorage.setItem(STORAGE_LANG, lang);
}

export function tr(en: string, te?: string): string {
  return langState.value === 'te' && te ? te : en;
}

export function whatsappShareUrl(text: string, phone?: string): string {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  const withCc = digits.length === 10 ? `91${digits}` : digits;
  const base = withCc ? `https://wa.me/${withCc}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function getLandingPage(_userOrRole?: UserProfile | Role | null): string {
  return '/overview';
}

export function getChildIds(user: UserProfile | null): string[] {
  if (!user) return [];
  if (Array.isArray(user.linkedStudentIds) && user.linkedStudentIds.length) return user.linkedStudentIds;
  return user.linkedStudentId ? [user.linkedStudentId] : [];
}

export function canAccess(user: UserProfile | null, ...roles: Role[]): boolean {
  if (!user) return false;
  // Admin is a group-level super-role and satisfies every role gate.
  if (user.role === 'Admin') return true;
  return roles.includes(user.role);
}

export function inr(amount: number | string | undefined): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function avatarInitials(name?: string): string {
  const clean = String(name || 'JS').replace(/^(Sri|Smt\.?|Dr\.?)\s+/i, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase() || 'JS';
}

export function inferModuleKey(pathname: string, role?: Role): string {
  const stripped = BASE_PATH && pathname.startsWith(BASE_PATH) ? pathname.slice(BASE_PATH.length) || '/' : pathname;
  const p = stripped.replace(/\/$/, '') || '/overview';
  const isPS = role === 'Parent' || role === 'Student';
  if (p === '/principal-ops' || p === '/logins') return 'principal';
  if (p === '/settings') return 'settings';
  if (p === '/reports') return 'reports';
  if (p === '/parent-portal') return 'parent';
  if (p === '/students' || p === '/parents') return 'students';
  if (p === '/student-profile') return isPS ? 'dossier' : 'students';
  if (p === '/teachers') return 'teachers';
  if (p === '/academics') return 'academics';
  if (p === '/attendance' || p === '/attendance-class') return 'attendance';
  if (p === '/timetable') return 'timetable';
  if (p === '/finance') return 'finance';
  if (p === '/payroll') return 'payroll';
  if (p === '/admissions') return 'admissions';
  if (p === '/schoolinfo') return 'campus';
  if (p === '/hostel') return 'hostel';
  if (p === '/communication') return 'comms';
  if (p === '/ai') return 'ai';
  return 'home';
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const tenantId = getActiveTenantId();
  const cacheKey = `${tenantId}:${token.slice(-12)}:${path}`;
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET') swrStore.clear();

  if (IS_STATIC_DEMO) {
    const data = await demoApiFetch<T>(path, options);
    if (method === 'GET') {
      swrStore.set(cacheKey, { data, ts: Date.now() });
    }
    return data;
  }

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    'X-Tenant-Id': tenantId,
    ...((options.headers as Record<string, string>) || {})
  };
  const hasContentType = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type');
  if (options.body && !isFormData && !hasContentType) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token && typeof window !== 'undefined' && !path.includes('/api/auth/login') && !path.includes('/api/auth/change-password') && !path.includes('/api/auth/otp/')) {
      clearSession();
      if (!window.location.pathname.endsWith('/login') && window.location.pathname !== appHref('/')) {
        showToast('Session expired — please sign in again.', true);
        window.location.assign(appHref('/login'));
      }
    }
    const err: any = new Error(data.error || data.details || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }

  if (method === 'GET') {
    swrStore.set(cacheKey, { data, ts: Date.now() });
  }
  return data as T;
}

export async function cachedFetch<T = any>(path: string, onFresh?: (data: T) => void): Promise<T> {
  const token = getToken();
  const key = `${getActiveTenantId()}:${token.slice(-12)}:${path}`;
  const hit = swrStore.get(key);
  if (hit && Date.now() - hit.ts < 30_000) {
    apiFetch<T>(path).then((fresh) => onFresh?.(fresh)).catch(() => {});
    return hit.data as T;
  }
  return apiFetch<T>(path);
}

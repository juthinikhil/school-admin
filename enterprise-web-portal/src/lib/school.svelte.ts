import { demoApiFetch } from './demo-api';

export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';
const BASE_PATH = String(import.meta.env.VITE_BASE_PATH || '').replace(/\/$/, '');

export function appHref(path: string): string {
  if (!path.startsWith('/')) return path;
  if (!BASE_PATH || path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) return path;
  return path === '/' ? `${BASE_PATH}/` : `${BASE_PATH}${path}`;
}

export type Role = 'Principal' | 'Teacher' | 'Parent' | 'Student' | 'Accountant' | 'Staff';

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
}

export const ALL_ROLES: Role[] = ['Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'];

export const ROLE_META: Record<Role, { label: string; tag: string; desc: string }> = {
  Principal: { label: 'Principal', tag: 'Full School Control', desc: 'Check morning attendance, approve progress cards, manage logins, admissions, salaries & parent requests.' },
  Teacher: { label: 'Teacher', tag: 'Class & Marks', desc: 'Mark daily roll-call, share today’s class recap, give homework, enter FA/SA marks & syllabus.' },
  Parent: { label: 'Parent', tag: 'Parent View', desc: 'Check child attendance, timetable, daily class recap, book PTM & pay school fees (₹).' },
  Student: { label: 'Student', tag: 'Student View', desc: 'See class timetable, attendance %, submit homework, take quizzes & ask the Study Helper.' },
  Accountant: { label: 'Accountant', tag: 'Fees & Accounts', desc: 'Create ₹ fee bills, record UPI/cash payments, manage fee rules, salaries & school expenses.' },
  Staff: { label: 'Office Clerk', tag: 'School Office', desc: 'Handle new admissions, issue Bonafide/TC certificates, manage library books, notices & bus routes.' }
};

export interface NavItem {
  id: string;
  href: string;
  label: string;
  roles: Role[];
}

export const MODULES: NavItem[] = [
  { id: 'home', href: '/overview', label: 'Home', roles: ALL_ROLES },
  { id: 'principal', href: '/principal-ops', label: 'Principal Desk', roles: ['Principal'] },
  { id: 'parent', href: '/parent-portal', label: 'Parent Desk', roles: ['Principal', 'Teacher', 'Parent'] },
  { id: 'students', href: '/students', label: 'Students', roles: ['Principal', 'Teacher', 'Staff'] },
  { id: 'dossier', href: '/student-profile', label: 'My Profile', roles: ['Parent', 'Student'] },
  { id: 'teachers', href: '/teachers', label: 'Teachers', roles: ['Principal', 'Teacher', 'Parent', 'Staff'] },
  { id: 'academics', href: '/academics', label: 'Marks & Homework', roles: ['Principal', 'Teacher', 'Parent', 'Student'] },
  { id: 'attendance', href: '/attendance', label: 'Attendance', roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'] },
  { id: 'timetable', href: '/timetable', label: 'Timetable', roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'] },
  { id: 'finance', href: '/finance', label: 'Fees (₹)', roles: ['Principal', 'Accountant', 'Parent', 'Student'] },
  { id: 'payroll', href: '/payroll', label: 'Salaries & Expenses', roles: ['Principal', 'Accountant', 'Teacher', 'Staff'] },
  { id: 'admissions', href: '/admissions', label: 'Admissions', roles: ['Principal', 'Staff', 'Teacher'] },
  { id: 'campus', href: '/schoolinfo', label: 'Bus, Holidays & Library', roles: ALL_ROLES },
  { id: 'comms', href: '/communication', label: 'Notices', roles: ALL_ROLES },
  { id: 'ai', href: '/ai', label: 'Study Helper', roles: ['Principal', 'Teacher', 'Parent', 'Student'] }
];

export const SUBMENUS: Record<string, { href: string; label: string; roles: Role[] }[]> = {
  home: [
    { href: '/overview', label: 'School Summary', roles: ALL_ROLES },
    { href: '/schoolinfo', label: 'Bus, Holidays & Library', roles: ALL_ROLES },
    { href: '/reports', label: 'School Reports', roles: ['Principal', 'Teacher', 'Accountant', 'Staff'] }
  ],
  principal: [
    { href: '/principal-ops', label: 'Morning Attendance & Marks', roles: ['Principal'] },
    { href: '/logins', label: 'School Logins & Passwords', roles: ['Principal'] },
    { href: '/reports', label: 'Low Marks & School Reports', roles: ['Principal'] },
    { href: '/settings', label: 'Account Settings', roles: ['Principal'] }
  ],
  parent: [
    { href: '/parent-portal', label: 'Daily Class Recap & PTM', roles: ['Principal', 'Teacher', 'Parent'] },
    { href: '/student-profile', label: 'Child Progress Card & ID', roles: ['Principal', 'Teacher', 'Parent'] },
    { href: '/attendance', label: 'Child Attendance', roles: ['Principal', 'Teacher', 'Parent'] },
    { href: '/finance', label: 'School Fees & Receipts (₹)', roles: ['Principal', 'Parent'] }
  ],
  students: [
    { href: '/students', label: 'All Students', roles: ['Principal', 'Teacher', 'Staff'] },
    { href: '/student-profile', label: 'Student Progress Card', roles: ['Principal', 'Teacher', 'Staff'] },
    { href: '/parents', label: 'Parents List', roles: ['Principal', 'Teacher', 'Staff'] }
  ],
  dossier: [
    { href: '/student-profile', label: 'Progress Report Card', roles: ['Parent', 'Student'] },
    { href: '/attendance', label: 'Attendance & Leave', roles: ['Parent', 'Student'] },
    { href: '/timetable', label: 'Class Timetable', roles: ['Parent', 'Student'] },
    { href: '/finance', label: 'Fee Receipts (₹)', roles: ['Parent', 'Student'] }
  ],
  teachers: [
    { href: '/teachers', label: 'Teachers List', roles: ['Principal', 'Teacher', 'Parent', 'Staff'] },
    { href: '/principal-ops', label: 'Substitute Teachers', roles: ['Principal'] },
    { href: '/academics', label: 'Class Recaps & Marks', roles: ['Principal', 'Teacher'] }
  ],
  academics: [
    { href: '/academics', label: 'Subjects, Homework & Marks', roles: ['Principal', 'Teacher', 'Parent', 'Student'] },
    { href: '/timetable', label: 'Timetable & Exams', roles: ['Principal', 'Teacher', 'Parent', 'Student'] },
    { href: '/ai', label: 'Study & Teaching Helper', roles: ['Principal', 'Teacher', 'Parent', 'Student'] }
  ],
  attendance: [
    { href: '/attendance', label: 'Attendance & Leave', roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'] },
    { href: '/principal-ops', label: 'Morning Check', roles: ['Principal'] }
  ],
  timetable: [
    { href: '/timetable', label: 'Weekly Timetable & Exams', roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'] },
    { href: '/academics', label: 'Subjects & Homework', roles: ['Principal', 'Teacher', 'Parent', 'Student'] }
  ],
  finance: [
    { href: '/finance', label: 'Fee Bills & Receipts', roles: ['Principal', 'Accountant', 'Parent', 'Student'] },
    { href: '/payroll', label: 'Staff Salaries & Expenses', roles: ['Principal', 'Accountant'] },
    { href: '/reports', label: 'Fee Collection Report', roles: ['Principal', 'Accountant'] }
  ],
  payroll: [
    { href: '/payroll', label: 'Salary Slips & Expenses (₹)', roles: ['Principal', 'Accountant', 'Teacher', 'Staff'] },
    { href: '/finance', label: 'Student Fee Bills', roles: ['Principal', 'Accountant'] },
    { href: '/teachers', label: 'Teachers List', roles: ['Principal', 'Teacher', 'Staff'] }
  ],
  admissions: [
    { href: '/admissions', label: 'New Admissions', roles: ['Principal', 'Staff', 'Teacher'] },
    { href: '/students', label: 'All Students', roles: ['Principal', 'Staff', 'Teacher'] },
    { href: '/parents', label: 'Parents List', roles: ['Principal', 'Staff', 'Teacher'] }
  ],
  campus: [
    { href: '/schoolinfo', label: 'Holidays, Bus, Library & TC', roles: ALL_ROLES },
    { href: '/students', label: 'All Students', roles: ['Principal', 'Teacher', 'Staff'] },
    { href: '/parents', label: 'Parents List', roles: ['Principal', 'Teacher', 'Staff'] }
  ],
  comms: [
    { href: '/communication', label: 'Notices & Messages', roles: ALL_ROLES },
    { href: '/principal-ops', label: 'Parent Requests', roles: ['Principal'] },
    { href: '/parent-portal', label: 'Write to Principal', roles: ['Parent'] }
  ],
  ai: [
    { href: '/ai', label: 'Study & Teaching Helper', roles: ['Principal', 'Teacher', 'Parent', 'Student'] },
    { href: '/academics', label: 'Subjects & Homework', roles: ['Principal', 'Teacher', 'Parent', 'Student'] }
  ]
};

const STORAGE_TOKEN = 'school_os_enterprise_jwt_token';
const STORAGE_USER = 'school_os_enterprise_user_profile';
const STORAGE_THEME = 'school_os_enterprise_theme';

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

export function getLandingPage(userOrRole?: UserProfile | Role | null): string {
  const role = typeof userOrRole === 'string' ? userOrRole : userOrRole?.role;
  const sid = typeof userOrRole === 'object' ? userOrRole?.linkedStudentId : '';
  if (role === 'Principal') return '/principal-ops';
  if (role === 'Teacher') return '/overview';
  if (role === 'Parent') return '/parent-portal';
  if (role === 'Student') return sid ? `/student-profile?id=${encodeURIComponent(sid)}` : '/student-profile';
  if (role === 'Accountant') return '/finance';
  if (role === 'Staff') return '/communication';
  return '/overview';
}

export function getChildIds(user: UserProfile | null): string[] {
  if (!user) return [];
  if (Array.isArray(user.linkedStudentIds) && user.linkedStudentIds.length) return user.linkedStudentIds;
  return user.linkedStudentId ? [user.linkedStudentId] : [];
}

export function canAccess(user: UserProfile | null, ...roles: Role[]): boolean {
  return Boolean(user && roles.includes(user.role));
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
  if (p === '/principal-ops' || p === '/logins' || (p === '/settings' && role === 'Principal')) return 'principal';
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
  if (p === '/communication') return 'comms';
  if (p === '/ai') return 'ai';
  return 'home';
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET') swrStore.clear();

  if (IS_STATIC_DEMO) {
    const data = await demoApiFetch<T>(path, options);
    if (method === 'GET') {
      swrStore.set(`${token.slice(-12)}:${path}`, { data, ts: Date.now() });
    }
    return data;
  }

  const headers: Record<string, string> = { ...((options.headers as Record<string, string>) || {}) };
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.details || `HTTP ${res.status}`);

  if (method === 'GET') {
    swrStore.set(`${token.slice(-12)}:${path}`, { data, ts: Date.now() });
  }
  return data as T;
}

export async function cachedFetch<T = any>(path: string, onFresh?: (data: T) => void): Promise<T> {
  const token = getToken();
  const key = `${token.slice(-12)}:${path}`;
  const hit = swrStore.get(key);
  if (hit && Date.now() - hit.ts < 30_000) {
    apiFetch<T>(path).then((fresh) => onFresh?.(fresh)).catch(() => {});
    return hit.data as T;
  }
  return apiFetch<T>(path);
}

import { untrack } from 'svelte';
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

export interface HomepageSettings {
  announcementText: string;
  announcementCtaLabel: string;
  announcementCtaHref: string;
  brandName: string;
  brandTagline: string;
  logoUrl: string;
  heroKicker: string;
  heroKickerNo: string;
  heroHeadlineLine1: string;
  heroHeadlineLine2: string;
  heroHeadlineEm: string;
  heroSubcopy: string;
  heroPrimaryCtaLabel: string;
  heroPrimaryCtaHref: string;
  heroSecondaryCtaLabel: string;
  heroSecondaryCtaHref: string;
  showAnnouncement: boolean;
  showTicker: boolean;
  showSandbox: boolean;
  showChapters: boolean;
  showModules: boolean;
  showScope: boolean;
  showLiveStats: boolean;
  showEnquiry: boolean;
  showClosing: boolean;
  closingKicker: string;
  closingTitle: string;
  closingTitleEm: string;
  closingNote: string;
  footerCopyright: string;
  footerStatusText: string;
  customAccentHex: string;
  defaultTheme: 'light' | 'dark' | 'system';
}

export const DEFAULT_HOMEPAGE_SETTINGS: HomepageSettings = {
  announcementText: 'Admissions Open 2026–27 (Classes 1–10) · Telangana SSC & CBSE · Boarding Available',
  announcementCtaLabel: 'Enquire →',
  announcementCtaHref: '#enquiry',
  brandName: 'Jananvarta',
  brandTagline: 'Campus operations',
  logoUrl: '',
  heroKicker: 'The campus operating system',
  heroKickerNo: 'No. 01',
  heroHeadlineLine1: 'Run the whole',
  heroHeadlineLine2: 'school from one',
  heroHeadlineEm: 'calm place.',
  heroSubcopy:
    'Attendance, fees, classrooms, notices and transport in one steady view — clear enough for every teacher, parent and student.',
  heroPrimaryCtaLabel: 'Open dashboard',
  heroPrimaryCtaHref: '/login',
  heroSecondaryCtaLabel: 'Read the features',
  heroSecondaryCtaHref: '#chapters',
  showAnnouncement: true,
  showTicker: true,
  showSandbox: true,
  showChapters: true,
  showModules: true,
  showScope: true,
  showLiveStats: true,
  showEnquiry: true,
  showClosing: true,
  closingKicker: 'Start the day',
  closingTitle: 'Bring the whole campus',
  closingTitleEm: 'into focus.',
  closingNote:
    'Principal, teacher, parent, student, accountant, clerk or admin — every role gets a clear view of its own.',
  footerCopyright: 'Jananvarta · Campus operations',
  footerStatusText: 'All services operational',
  customAccentHex: '',
  defaultTheme: 'light'
};

export function sanitizeHref(href?: string, fallback = '/'): string {
  const cleaned = String(href ?? '').trim();
  if (!cleaned) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(cleaned)) return fallback;
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) return cleaned;
  if (cleaned.startsWith('#')) return cleaned;
  if (/^(?:https?:\/\/|mailto:|tel:)/i.test(cleaned)) return cleaned;
  return fallback;
}

export function isValidHexColor(hex?: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(String(hex || '').trim());
}

export type ThemePresetId =
  | 'mist-slate'
  | 'forest-ink'
  | 'royal-navy'
  | 'deep-teal'
  | 'terracotta'
  | 'plum-ink'
  | 'espresso-brass'
  | 'midnight-indigo';

export interface ThemeSettings {
  preset: ThemePresetId | (string & {});
  accentHex: string;
  radius: 'sharp' | 'rounded' | 'soft';
  defaultMode: 'light' | 'dark' | 'system';
}

export const THEME_PRESETS: { id: ThemePresetId; label: string; hex: string }[] = [
  { id: 'mist-slate', label: 'Mist Slate', hex: '#3C5A78' },
  { id: 'forest-ink', label: 'Forest Ink', hex: '#1B4332' },
  { id: 'royal-navy', label: 'Royal Navy', hex: '#1E3A8A' },
  { id: 'deep-teal', label: 'Deep Teal', hex: '#0F766E' },
  { id: 'terracotta', label: 'Terracotta', hex: '#9A3412' },
  { id: 'plum-ink', label: 'Plum Ink', hex: '#581C87' },
  { id: 'espresso-brass', label: 'Espresso Brass', hex: '#78350F' },
  { id: 'midnight-indigo', label: 'Midnight Indigo', hex: '#312E81' }
];

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  preset: 'mist-slate',
  accentHex: '',
  radius: 'rounded',
  defaultMode: 'light'
};

const THEME_CSS_VARS = [
  '--accent-signal',
  '--accent-signal-hover',
  '--accent-wash',
  '--ink-on-accent',
  '--radius-panel',
  '--radius-control'
] as const;

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.trim().slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

function relativeLuminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function resolveThemeVars(
  theme?: Partial<ThemeSettings>,
  isDark = false
): Partial<Record<(typeof THEME_CSS_VARS)[number], string>> {
  const vars: Partial<Record<(typeof THEME_CSS_VARS)[number], string>> = {};
  if (!theme) return vars;

  let baseHex = '';
  if (isValidHexColor(theme.accentHex)) {
    baseHex = String(theme.accentHex).trim();
  } else if (theme.preset && theme.preset !== 'mist-slate') {
    const match = THEME_PRESETS.find((p) => p.id === theme.preset);
    if (match && isValidHexColor(match.hex)) {
      baseHex = match.hex;
    }
  }

  if (baseHex) {
    let { r, g, b } = hexToRgb(baseHex);
    let lum = relativeLuminance(r, g, b);
    let accent = baseHex;
    // Lift dark accents in dark mode so links and active states stay legible on dusk surfaces.
    if (isDark && lum < 0.18) {
      const lift = (c: number, target: number) => Math.max(0, Math.min(255, Math.round(c + (target - c) * 0.5)));
      r = lift(r, 240);
      g = lift(g, 245);
      b = lift(b, 250);
      accent = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      lum = relativeLuminance(r, g, b);
    }
    const contrastWhite = (1.0 + 0.05) / (lum + 0.05);
    const contrastDark = (lum + 0.05) / (0.0091 + 0.05);
    const inkOnAccent = contrastDark > contrastWhite ? '#101820' : '#F7FAFC';
    const shift = lum > 0.35 ? -0.14 : isDark ? 0.16 : -0.16;
    const adj = (c: number) =>
      Math.max(0, Math.min(255, Math.round(shift >= 0 ? c + (255 - c) * shift : c * (1 + shift))));
    const hover = `#${[adj(r), adj(g), adj(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    const wash = `rgba(${r}, ${g}, ${b}, ${isDark ? 0.2 : 0.12})`;

    vars['--accent-signal'] = accent;
    vars['--accent-signal-hover'] = hover;
    vars['--accent-wash'] = wash;
    vars['--ink-on-accent'] = inkOnAccent;
  }

  switch (theme.radius) {
    case 'sharp':
      vars['--radius-panel'] = '6px';
      vars['--radius-control'] = '4px';
      break;
    case 'soft':
      vars['--radius-panel'] = '28px';
      vars['--radius-control'] = '18px';
      break;
    case 'rounded':
    default:
      break;
  }

  return vars;
}

export function computeThemeStyle(theme?: Partial<ThemeSettings>, isDark = false): string {
  const vars = resolveThemeVars(theme, isDark);
  return THEME_CSS_VARS.filter((k) => Boolean(vars[k]))
    .map((k) => `${k}: ${vars[k]};`)
    .join(' ');
}

export function applyWholeSiteTheme(theme?: Partial<ThemeSettings>) {
  if (typeof document === 'undefined') return;
  const rootStyle = document.documentElement.style;
  const lightVars = resolveThemeVars(theme, false);
  for (const key of THEME_CSS_VARS) {
    const val = lightVars[key];
    if (val) rootStyle.setProperty(key, val);
    else rootStyle.removeProperty(key);
  }
  const body = document.body;
  if (!body) return;
  const isDark = body.classList.contains('theme-dark');
  if (isDark) {
    const darkVars = resolveThemeVars(theme, true);
    for (const key of THEME_CSS_VARS) {
      const val = darkVars[key];
      if (val) body.style.setProperty(key, val);
      else body.style.removeProperty(key);
    }
  } else {
    for (const key of THEME_CSS_VARS) {
      body.style.removeProperty(key);
    }
  }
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
  roleAccess?: Partial<Record<Role, string[]>>;
  theme?: Partial<ThemeSettings>;
  homepage?: Partial<HomepageSettings>;
}

export const DEFAULT_ROLE_ACCESS: Record<Role, string[]> = {
  Admin: [
    'home', 'admin', 'students', 'admissions', 'parents', 'teachers', 'academics', 'attendance',
    'timetable', 'parent-portal', 'finance', 'payroll', 'reports', 'hostel', 'schoolinfo',
    'telangana', 'communication', 'principal-ops', 'logins', 'ai', 'settings'
  ],
  Principal: [
    'home', 'principal-ops', 'students', 'admissions', 'parents', 'teachers', 'academics',
    'attendance', 'timetable', 'parent-portal', 'finance', 'payroll', 'reports', 'hostel',
    'schoolinfo', 'telangana', 'communication', 'ai', 'logins', 'settings'
  ],
  Teacher: [
    'home', 'attendance', 'academics', 'parent-portal', 'students', 'parents',
    'timetable', 'communication', 'schoolinfo', 'payroll', 'ai', 'settings'
  ],
  Accountant: [
    'home', 'finance', 'payroll', 'reports', 'telangana', 'teachers', 'communication', 'settings'
  ],
  Staff: [
    'home', 'admissions', 'students', 'schoolinfo', 'hostel', 'attendance',
    'parents', 'teachers', 'timetable', 'telangana', 'communication', 'payroll', 'settings'
  ],
  Parent: [
    'home', 'profile', 'parent-portal', 'academics', 'attendance', 'timetable',
    'finance', 'hostel', 'schoolinfo', 'communication', 'settings'
  ],
  Student: [
    'home', 'profile', 'academics', 'timetable', 'attendance', 'finance',
    'hostel', 'schoolinfo', 'communication', 'ai', 'settings'
  ]
};

export function getEffectiveRoleAccess(role: Role, site: SiteSettings = getSiteSettings()): string[] {
  if (role === 'Admin') return DEFAULT_ROLE_ACCESS.Admin;
  const custom = site.roleAccess?.[role];
  if (Array.isArray(custom) && custom.length > 0) {
    return Array.from(new Set(['home', 'settings', ...custom]));
  }
  return DEFAULT_ROLE_ACCESS[role] || ['home', 'settings'];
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
  enableMultilingual: true,
  theme: { ...DEFAULT_THEME_SETTINGS },
  homepage: { ...DEFAULT_HOMEPAGE_SETTINGS }
};

export interface TenantConfig {
  id: string;
  slug?: string;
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
  return {
    ...DEFAULT_SITE_SETTINGS,
    ...(t.siteSettings || {}),
    theme: {
      ...DEFAULT_THEME_SETTINGS,
      ...(t.siteSettings?.theme || {})
    },
    homepage: {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      ...(t.siteSettings?.homepage || {})
    }
  };
}

const DEFAULT_TENANT: TenantConfig = {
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
  siteSettings: {
    ...DEFAULT_SITE_SETTINGS,
    theme: { ...DEFAULT_THEME_SETTINGS },
    homepage: { ...DEFAULT_HOMEPAGE_SETTINGS }
  }
};

export const tenantState = $state<{ value: TenantConfig }>({
  value: {
    ...DEFAULT_TENANT,
    siteSettings: {
      ...DEFAULT_SITE_SETTINGS,
      theme: { ...DEFAULT_THEME_SETTINGS },
      homepage: { ...DEFAULT_HOMEPAGE_SETTINGS }
    }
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

export interface IntentAction {
  title: string;
  subtitle: string;
  keywords: string;
  href: string;
  roles: Role[];
}

export const INTENT_ACTIONS: IntentAction[] = [
  { title: 'Mark Today Attendance / Roll-Call', subtitle: 'Attendance · Quick Roll-Call', keywords: 'absent present roll call qr gate attendance', href: '/attendance', roles: ['Principal', 'Teacher', 'Staff'] },
  { title: 'Issue Bonafide / TC Certificate PDF', subtitle: 'Campus Services · Certificates', keywords: 'tc bonafide admission certificate transfer pdf', href: '/schoolinfo?tab=certs', roles: ['Principal', 'Staff'] },
  { title: 'Upload or Download Campus Document', subtitle: 'Campus Services · Document Vault', keywords: 'upload document vault scan homework file pdf', href: '/schoolinfo?tab=docs', roles: ALL_ROLES },
  { title: 'Pay Fee / Generate UPI Receipt PDF', subtitle: 'Finance · Fees (₹)', keywords: 'pay fee upi receipt qr invoice pending due pdf', href: '/finance?tab=ledger', roles: ['Principal', 'Accountant', 'Parent', 'Student'] },
  { title: 'Export Tally Accounting CSV / Credit Note', subtitle: 'Finance · Audit & Tally', keywords: 'tally csv ca export credit note cancel refund accounting', href: '/finance?tab=ledger', roles: ['Principal', 'Accountant'] },
  { title: 'Check Class Fee Structures', subtitle: 'Finance · Fee Bands', keywords: 'fee structure tuition bus lab band csv', href: '/finance?tab=struct', roles: ['Principal', 'Accountant', 'Parent'] },
  { title: 'Progress Report Card PDF', subtitle: 'Academics · Marks & CGPA', keywords: 'report card marks grade cbse transcript approve lock pdf', href: '/student-profile?tab=report', roles: ALL_ROLES },
  { title: 'SA-1 Exam Hall Ticket / Admit Card', subtitle: 'Academics · Exams', keywords: 'hall ticket admit card exam room pdf', href: '/student-profile?tab=admit', roles: ALL_ROLES },
  { title: 'Automated Absence & Fee Alert Rules', subtitle: 'Messages & Notices · WhatsApp/SMS/Email', keywords: 'whatsapp sms alert automation digest rule', href: '/communication?tab=alerts', roles: ['Principal', 'Staff', 'Accountant', 'Teacher'] },
  { title: 'Daily Class Diary & PTM Booking', subtitle: 'Class Desk · Parent-Teacher', keywords: 'class recap diary ptm booking ticket parent desk', href: '/parent-portal', roles: ['Principal', 'Teacher', 'Parent'] },
  { title: 'Import Students CSV / UDISE+ Export', subtitle: 'Students · Bulk Tools', keywords: 'csv import bulk udise enroll student', href: '/students', roles: ['Principal', 'Teacher', 'Staff'] },
  { title: 'School Onboarding & Branding Setup Wizard', subtitle: 'Settings · School Setup', keywords: 'setup wizard onboarding school name logo udise tenant branch', href: '/settings?tab=setup', roles: ['Principal'] },
  { title: 'Manage User Accounts & Reset Passwords', subtitle: 'Logins · RBAC & Accounts', keywords: 'login password role user rbac parent link', href: '/logins', roles: ['Principal'] },
  { title: 'Admin Console (Branches, Tenants & Audit)', subtitle: 'Admin Console · Group Control', keywords: 'admin console branches tenants audit system status multi-school', href: '/admin', roles: ['Admin'] },
  { title: 'State Ops (ePass / APAAR / Hall-Ticket Gate)', subtitle: 'State Ops · Telangana Compliance', keywords: 'telangana state ops epass apaar udise hall ticket ssc gpa scholarship', href: '/telangana', roles: ['Principal', 'Staff', 'Accountant'] },
  { title: 'School Bus Routes & Holidays', subtitle: 'Campus Services · Transport', keywords: 'bus transport route holiday driver delay', href: '/schoolinfo?tab=transport', roles: ALL_ROLES },
  { title: 'Hostel Rooms, Outpass OTP & Mess Menu', subtitle: 'Hostel & Mess · Boarding', keywords: 'hostel mess menu canteen wallet outpass room bed warden', href: '/hostel', roles: ALL_ROLES }
];

const STORAGE_TOKEN = 'school_os_enterprise_jwt_token';
const STORAGE_USER = 'school_os_enterprise_user_profile';
export const STORAGE_THEME = 'jananvarta_theme';
const STORAGE_ACCENT = 'jananvarta_accent';
const STORAGE_TENANT = 'school_os_enterprise_tenant_id';

// Single signature palette (Mist/Dusk slate). The AccentTheme union is kept for
// tenant-settings API compatibility; legacy values are accepted but no longer
// change the visual identity.
export type AccentTheme = 'indigo' | 'emerald' | 'ocean' | 'sunset';
export const ACCENT_THEMES: { id: AccentTheme; label: string; swatch: string }[] = [
  { id: 'indigo', label: 'Forest Ink', swatch: '#1b4332' }
];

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
      applyWholeSiteTheme(ss.theme);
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
  tenantState.value = {
    ...DEFAULT_TENANT,
    siteSettings: {
      ...DEFAULT_SITE_SETTINGS,
      theme: { ...DEFAULT_THEME_SETTINGS },
      homepage: { ...DEFAULT_HOMEPAGE_SETTINGS }
    }
  };
  applyWholeSiteTheme();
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
  applyWholeSiteTheme(untrack(() => getSiteSettings(tenantState.value).theme));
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
  if ((options.body || method === 'DELETE') && !isFormData && !hasContentType) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(appHref(path), { ...options, headers });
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

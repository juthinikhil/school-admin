import { getEffectiveRoleAccess, type Role, type SiteSettings, type UserProfile } from './school.svelte';

export type NavGroupId = 'core' | 'people' | 'campus' | 'comms' | 'ops' | 'admin';

export interface NavGroupMeta {
  id: NavGroupId;
  label: string;
  teLabel: string;
}

export const NAV_GROUPS: NavGroupMeta[] = [
  { id: 'core', label: 'Daily Work', teLabel: 'రోజువారీ పనులు' },
  { id: 'people', label: 'People', teLabel: 'వ్యక్తులు' },
  { id: 'campus', label: 'Campus', teLabel: 'క్యాంపస్' },
  { id: 'comms', label: 'Messages & Insights', teLabel: 'సందేశాలు & నివేదికలు' },
  { id: 'ops', label: 'Operations', teLabel: 'కార్యకలాపాలు' },
  { id: 'admin', label: 'Administration', teLabel: 'నిర్వహణ' }
];

export type SiteToggleKey = keyof Pick<
  SiteSettings,
  | 'enableAttendance'
  | 'enableAcademics'
  | 'enableTimetable'
  | 'enableAdmissions'
  | 'enableFees'
  | 'enablePayroll'
  | 'enableReports'
  | 'enableHostel'
  | 'enableNotices'
  | 'enableTelanganaOps'
  | 'enableAiHelper'
>;

export interface NavEntry {
  id: string;
  href: string;
  label: string;
  teLabel: string;
  mobileLabel?: string;
  mobileTeLabel?: string;
  group: NavGroupId;
  roles: Role[];
  roleLabels?: Partial<Record<Role, string>>;
  roleTeLabels?: Partial<Record<Role, string>>;
  aliases?: string[];
  adminOnly?: boolean;
  matchPrefixes?: string[];
  toggleKey?: SiteToggleKey;
}

const ALL_ROLES: Role[] = ['Admin', 'Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'];

// Single source of truth for topnav, grouped More menu, mobile dock/sheet, and CommandBar.
export const NAV_REGISTRY: NavEntry[] = [
  {
    id: 'home',
    href: '/overview',
    label: 'Today',
    teLabel: 'ఈరోజు',
    group: 'core',
    roles: ALL_ROLES,
    aliases: ['home', 'overview', 'dashboard', 'summary']
  },
  {
    id: 'students',
    href: '/students',
    label: 'Students',
    teLabel: 'విద్యార్థులు',
    group: 'people',
    roles: ['Principal', 'Teacher', 'Staff'],
    matchPrefixes: ['/students', '/student-profile'],
    aliases: ['pupils', 'roster', 'udise', 'student directory']
  },
  {
    id: 'profile',
    href: '/student-profile',
    label: 'My Profile',
    teLabel: 'ప్రొఫైల్',
    roleLabels: { Parent: 'My Child' },
    roleTeLabels: { Parent: 'పిల్లలు' },
    group: 'core',
    roles: ['Parent', 'Student'],
    matchPrefixes: ['/student-profile'],
    aliases: ['id card', 'report card', 'hall ticket', 'dossier', 'progress']
  },
  {
    id: 'academics',
    href: '/academics',
    label: 'Academics',
    teLabel: 'విద్య',
    group: 'core',
    roles: ['Principal', 'Teacher', 'Parent', 'Student'],
    toggleKey: 'enableAcademics',
    aliases: ['marks', 'homework', 'grades', 'quizzes', 'syllabus', 'subjects']
  },
  {
    id: 'attendance',
    href: '/attendance',
    label: 'Attendance',
    teLabel: 'హాజరు',
    group: 'core',
    roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'],
    matchPrefixes: ['/attendance', '/attendance-class'],
    toggleKey: 'enableAttendance',
    aliases: ['roll call', 'absent', 'present', 'leave', 'qr check-in']
  },
  {
    id: 'finance',
    href: '/finance',
    label: 'Finance',
    teLabel: 'ఫీజులు',
    roleLabels: { Parent: 'Fees', Student: 'Fees' },
    roleTeLabels: { Parent: 'ఫీజులు', Student: 'ఫీజులు' },
    group: 'ops',
    roles: ['Principal', 'Accountant', 'Parent', 'Student'],
    toggleKey: 'enableFees',
    aliases: ['fees', 'upi', 'receipt', 'invoice', 'tally', 'credit note']
  },
  {
    id: 'timetable',
    href: '/timetable',
    label: 'Timetable',
    teLabel: 'టైమ్‌టేబుల్',
    group: 'core',
    roles: ALL_ROLES,
    toggleKey: 'enableTimetable',
    aliases: ['schedule', 'periods', 'exam dates']
  },
  {
    id: 'communication',
    href: '/communication',
    label: 'Messages',
    teLabel: 'సందేశాలు',
    group: 'comms',
    roles: ALL_ROLES,
    toggleKey: 'enableNotices',
    aliases: ['notices', 'announcements', 'circulars', 'whatsapp', 'sms', 'alerts', 'dm']
  },
  {
    id: 'parent-portal',
    href: '/parent-portal',
    label: 'Class Desk',
    teLabel: 'క్లాస్ డెస్క్',
    group: 'core',
    roles: ['Principal', 'Teacher', 'Parent'],
    aliases: ['class recap', 'parent desk', 'ptm', 'tickets', 'diary']
  },
  {
    id: 'admissions',
    href: '/admissions',
    label: 'Admissions',
    teLabel: 'ప్రవేశాలు',
    group: 'people',
    roles: ['Principal', 'Teacher', 'Staff'],
    toggleKey: 'enableAdmissions',
    aliases: ['enquiry', 'enrollment', 'intake']
  },
  {
    id: 'parents',
    href: '/parents',
    label: 'Parents',
    teLabel: 'తల్లిదండ్రులు',
    group: 'people',
    roles: ['Principal', 'Teacher', 'Staff'],
    aliases: ['guardians', 'family directory']
  },
  {
    id: 'teachers',
    href: '/teachers',
    label: 'Teachers',
    teLabel: 'ఉపాధ్యాయులు',
    group: 'people',
    roles: ['Principal', 'Teacher', 'Parent', 'Staff', 'Accountant'],
    aliases: ['faculty', 'staff directory']
  },
  {
    id: 'hostel',
    href: '/hostel',
    label: 'Hostel & Mess',
    teLabel: 'హాస్టల్',
    group: 'campus',
    roles: ALL_ROLES,
    toggleKey: 'enableHostel',
    aliases: ['hostel & bus', 'boarding', 'outpass', 'canteen', 'mess menu', 'rooms']
  },
  {
    id: 'schoolinfo',
    href: '/schoolinfo',
    label: 'Campus Services',
    teLabel: 'సేవలు',
    mobileLabel: 'Campus',
    mobileTeLabel: 'సేవలు',
    group: 'campus',
    roles: ALL_ROLES,
    aliases: ['bus & certs', 'bus', 'transport', 'library', 'certificates', 'tc', 'bonafide', 'holidays', 'documents', 'vault']
  },
  {
    id: 'telangana',
    href: '/telangana',
    label: 'State Ops',
    teLabel: 'రాష్ట్ర సేవలు',
    group: 'ops',
    roles: ['Principal', 'Staff', 'Accountant'],
    toggleKey: 'enableTelanganaOps',
    aliases: ['telangana ops', 'epass', 'apaar', 'udise', 'hall ticket', 'ssc gpa']
  },
  {
    id: 'payroll',
    href: '/payroll',
    label: 'Payroll',
    teLabel: 'జీతాలు',
    roleLabels: { Teacher: 'My Payslips', Staff: 'My Payslips' },
    roleTeLabels: { Teacher: 'జీతాలు', Staff: 'జీతాలు' },
    group: 'ops',
    roles: ['Principal', 'Accountant', 'Teacher', 'Staff'],
    toggleKey: 'enablePayroll',
    aliases: ['salaries', 'expenses', 'payslip']
  },
  {
    id: 'reports',
    href: '/reports',
    label: 'Reports',
    teLabel: 'నివేదికలు',
    group: 'comms',
    roles: ['Principal', 'Teacher', 'Accountant', 'Staff'],
    toggleKey: 'enableReports',
    aliases: ['export', 'csv', 'analytics', 'tally']
  },
  {
    id: 'ai',
    href: '/ai',
    label: 'Assistant',
    teLabel: 'అసిస్టెంట్',
    group: 'comms',
    roles: ['Principal', 'Teacher', 'Parent', 'Student'],
    toggleKey: 'enableAiHelper',
    aliases: ['marks helper', 'study helper', 'ai', 'tutor', 'assistant', 'templates', 'circular', 'lesson plan']
  },
  {
    id: 'principal-ops',
    href: '/principal-ops',
    label: 'Principal Desk',
    teLabel: 'ప్రిన్సిపాల్',
    group: 'admin',
    roles: ['Principal'],
    aliases: ['morning check', 'substitutes', 'report lock', 'escalations', 'compliance']
  },
  {
    id: 'logins',
    href: '/logins',
    label: 'Logins',
    teLabel: 'లాగిన్లు',
    group: 'admin',
    roles: ['Principal'],
    aliases: ['passwords', 'accounts', 'rbac', 'users']
  },
  {
    id: 'admin',
    href: '/admin',
    label: 'Admin Console',
    teLabel: 'అడ్మిన్',
    mobileLabel: 'Admin',
    mobileTeLabel: 'అడ్మిన్',
    group: 'admin',
    roles: ['Admin'],
    adminOnly: true,
    aliases: ['branches', 'tenants', 'audit', 'system status', 'multi-school']
  },
  {
    id: 'settings',
    href: '/settings',
    label: 'Settings',
    teLabel: 'సెట్టింగులు',
    group: 'admin',
    roles: ALL_ROLES,
    aliases: ['profile', 'setup', 'theme', 'language', 'password']
  }
];

export const PRIMARY_NAV_BY_ROLE: Record<Role, string[]> = {
  Admin: ['home', 'admin', 'admissions', 'finance', 'settings'],
  Principal: ['home', 'principal-ops', 'students', 'finance', 'communication'],
  Teacher: ['home', 'attendance', 'academics', 'parent-portal', 'communication'],
  Accountant: ['home', 'finance', 'payroll', 'reports', 'communication'],
  Staff: ['home', 'admissions', 'students', 'schoolinfo', 'hostel'],
  Parent: ['home', 'profile', 'parent-portal', 'finance', 'communication'],
  Student: ['home', 'profile', 'academics', 'timetable', 'ai']
};

export const MOBILE_DOCK_BY_ROLE: Record<Role, string[]> = {
  Admin: ['home', 'admin', 'finance', 'communication'],
  Principal: ['home', 'principal-ops', 'students', 'finance'],
  Teacher: ['home', 'attendance', 'academics', 'communication'],
  Accountant: ['home', 'finance', 'payroll', 'reports'],
  Staff: ['home', 'admissions', 'students', 'schoolinfo'],
  Parent: ['home', 'profile', 'finance', 'communication'],
  Student: ['home', 'profile', 'academics', 'timetable']
};

export const DEFAULT_PINS_BY_ROLE: Record<Role, string[]> = {
  Admin: ['home', 'admin', 'finance', 'communication'],
  Principal: ['home', 'principal-ops', 'students', 'finance'],
  Teacher: ['home', 'attendance', 'academics', 'communication'],
  Accountant: ['home', 'finance', 'payroll', 'reports'],
  Staff: ['home', 'admissions', 'students', 'schoolinfo'],
  Parent: ['home', 'profile', 'finance', 'communication'],
  Student: ['home', 'profile', 'academics', 'timetable']
};

export function getNavLabel(entry: NavEntry, role?: Role): string {
  return (role && entry.roleLabels?.[role]) || entry.label;
}

export function getNavTeLabel(entry: NavEntry, role?: Role): string {
  return (role && entry.roleTeLabels?.[role]) || entry.teLabel;
}

export function isNavEntryVisible(entry: NavEntry, user: UserProfile | null, site: SiteSettings): boolean {
  if (!user) return false;
  if (entry.adminOnly) return user.role === 'Admin';
  if (user.role === 'Admin') {
    // Admin is the super-owner: access every workspace except personal My Profile card.
    return entry.id !== 'profile';
  }
  const roleAllowed = getEffectiveRoleAccess(user.role, site);
  if (!roleAllowed.includes(entry.id)) return false;
  // Principal still respects module toggle except for Principal-only essentials.
  if (user.role !== 'Principal' && entry.toggleKey && !site[entry.toggleKey]) return false;
  return true;
}

export function getNavEntryByPath(pathname: string, appHrefFn: (path: string) => string): NavEntry | null {
  return NAV_REGISTRY.find((entry) => isNavEntryActive(entry, pathname, appHrefFn)) || null;
}

export function getNavForUser(user: UserProfile | null, site: SiteSettings) {
  if (!user) {
    return {
      allVisible: [] as NavEntry[],
      primary: [] as NavEntry[],
      secondary: [] as NavEntry[],
      groupedMore: [] as { group: NavGroupMeta; items: NavEntry[] }[],
      mobileDock: [] as NavEntry[]
    };
  }
  const allVisible = NAV_REGISTRY.filter((entry) => isNavEntryVisible(entry, user, site));
  const byId = new Map(allVisible.map((e) => [e.id, e]));

  const primaryIds = PRIMARY_NAV_BY_ROLE[user.role] || ['home'];
  const primary = primaryIds.map((id) => byId.get(id)).filter((x): x is NavEntry => Boolean(x));
  const primarySet = new Set(primary.map((e) => e.id));
  const secondary = allVisible.filter((e) => !primarySet.has(e.id));

  const groupedMore = NAV_GROUPS.map((group) => ({
    group,
    items: secondary.filter((item) => item.group === group.id)
  })).filter((g) => g.items.length > 0);

  const dockIds = MOBILE_DOCK_BY_ROLE[user.role] || ['home'];
  const mobileDock = dockIds.map((id) => byId.get(id)).filter((x): x is NavEntry => Boolean(x));
  for (const item of allVisible) {
    if (mobileDock.length >= 4) break;
    if (!mobileDock.some((d) => d.id === item.id)) mobileDock.push(item);
  }

  return { allVisible, primary, secondary, groupedMore, mobileDock: mobileDock.slice(0, 4) };
}

export function isNavEntryActive(
  entry: NavEntry,
  pathname: string,
  appHrefFn: (path: string) => string
): boolean {
  const cleanPath = pathname.replace(/\/$/, '') || '/';
  const targets = entry.matchPrefixes?.length ? entry.matchPrefixes : [entry.href];
  return targets.some((t) => {
    const cleanTarget = appHrefFn(t).replace(/\/$/, '');
    return cleanPath === cleanTarget || cleanPath.startsWith(`${cleanTarget}/`);
  });
}

export function getSiblingTabs(entry: NavEntry | null, user: UserProfile | null, site: SiteSettings): NavEntry[] {
  if (!entry) return [];
  const siblings = NAV_REGISTRY.filter(
    (item) => item.group === entry.group && isNavEntryVisible(item, user, site)
  );
  return siblings.length >= 2 ? siblings : [];
}

export function searchNavEntries(query: string, entries: NavEntry[], role?: Role): NavEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;

  const scored: { entry: NavEntry; score: number }[] = [];
  for (const entry of entries) {
    const labels = [entry.label, getNavLabel(entry, role)].map((l) => l.toLowerCase());
    const teLabels = [entry.teLabel, getNavTeLabel(entry, role)].map((l) => l.toLowerCase());
    const aliases = (entry.aliases || []).map((a) => a.toLowerCase());

    let score = 0;
    if (labels.some((l) => l.startsWith(q))) score = 4;
    else if (labels.some((l) => l.includes(q))) score = 3;
    else if (aliases.some((a) => a.includes(q))) score = 2;
    else if (teLabels.some((l) => l.includes(q))) score = 1;

    if (score > 0) scored.push({ entry, score });
  }

  return scored.sort((a, b) => b.score - a.score).map((s) => s.entry);
}

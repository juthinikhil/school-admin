<script lang="ts">
  import { untrack } from 'svelte';
  import { readTabParam, selectTab } from '#lib/tabs.svelte';
  import {
    Activity,
    Building2,
    CheckCircle2,
    Clock,
    ExternalLink,
    FileSpreadsheet,
    Globe,
    Image as ImageIcon,
    KeyRound,
    Mail,
    MessageSquare,
    Plus,
    QrCode,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    Upload,
    Users
  } from '@lucide/svelte';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import AdminCloudPanel from '#lib/components/home/AdminCloudPanel.svelte';
  import HomepageEditorPanel from '#lib/components/admin/HomepageEditorPanel.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import QrSvg from '#lib/components/QrSvg.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import {
    DEFAULT_ROLE_ACCESS,
    THEME_PRESETS,
    apiFetch,
    appHref,
    getActiveTenantId,
    getSiteSettings,
    getToken,
    isValidHexColor,
    refreshTenantBranding,
    setActiveTenantId,
    showToast,
    tenantState,
    whatsappShareUrl,
    type Role,
    type TenantConfig,
    type UserProfile
  } from '#lib/school.svelte';

  type AdminTab = 'branches' | 'homepage' | 'system' | 'access' | 'enquiry' | 'setup' | 'people' | 'audit';

  interface BranchRecord extends TenantConfig {
    branchCode?: string | null;
    principalUsername?: string | null;
    address?: string | null;
    active?: boolean;
    createdAt?: string;
  }

  interface SetupStep {
    key: string;
    label: string;
    done: boolean;
  }

  interface SetupProgress {
    branch: BranchRecord;
    counts: Record<string, number>;
    steps: SetupStep[];
    completed: number;
    total: number;
    percent: number;
  }

  interface AuditLog {
    id?: number;
    username: string;
    role: string;
    action: string;
    createdAt: string;
  }

  interface CsvImportError {
    row: string;
    error: string;
  }

  interface CsvImportResult {
    dryRun: boolean;
    createdCount: number;
    skippedCount: number;
    errorCount: number;
    errors: CsvImportError[];
    skipped?: { username: string; reason: string }[];
  }

  const ALL_ADMIN_ROLES = ['Admin', 'Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'] as const;
  const MATRIX_ROLES: Role[] = ['Principal', 'Teacher', 'Accountant', 'Staff', 'Parent', 'Student'];
  const MATRIX_MODULES: { id: string; label: string }[] = [
    { id: 'principal-ops', label: 'Principal Desk' },
    { id: 'students', label: 'Students' },
    { id: 'admissions', label: 'Admissions' },
    { id: 'parents', label: 'Parents' },
    { id: 'teachers', label: 'Teachers' },
    { id: 'academics', label: 'Academics' },
    { id: 'attendance', label: 'Attendance' },
    { id: 'timetable', label: 'Timetable' },
    { id: 'parent-portal', label: 'Class Desk' },
    { id: 'profile', label: 'My Profile / Child' },
    { id: 'finance', label: 'Finance / Fees' },
    { id: 'payroll', label: 'Payroll' },
    { id: 'reports', label: 'Reports' },
    { id: 'hostel', label: 'Hostel & Mess' },
    { id: 'schoolinfo', label: 'Campus Services' },
    { id: 'telangana', label: 'State Ops' },
    { id: 'communication', label: 'Messages' },
    { id: 'ai', label: 'AI Desk' },
    { id: 'logins', label: 'Logins & RBAC' }
  ];

  let tab = $state<AdminTab>('branches');
  let loading = $state(true);
  let loadError = $state('');
  let activeTid = $state(getActiveTenantId());

  // Role Access Matrix state
  let roleMatrix = $state<Record<Role, string[]>>({
    Admin: [...DEFAULT_ROLE_ACCESS.Admin],
    Principal: [...DEFAULT_ROLE_ACCESS.Principal],
    Teacher: [...DEFAULT_ROLE_ACCESS.Teacher],
    Accountant: [...DEFAULT_ROLE_ACCESS.Accountant],
    Staff: [...DEFAULT_ROLE_ACCESS.Staff],
    Parent: [...DEFAULT_ROLE_ACCESS.Parent],
    Student: [...DEFAULT_ROLE_ACCESS.Student]
  });
  let savingMatrix = $state(false);

  // WhatsApp & Enquiry Console state
  let enqCfg = $state({
    enabled: true,
    displayPhone: '+91 70368 88559',
    whatsappNumber: '+917036888559',
    contactEmail: 'juthi.rao.97@gmail.com',
    supportHours: 'Mon–Sat · 9:00 AM – 7:00 PM IST',
    provider: 'wa_link',
    phoneNumberId: '',
    accessToken: '',
    hasAccessToken: false,
    accessTokenHint: '',
    webhookUrl: '',
    webhookVerifyToken: '',
    hasVerifyToken: false,
    welcomeTemplate: 'Namaste {{guardianName}}! Thank you for enquiring about Jananvarta School OS for {{studentName}}. We will reach out shortly.',
    autoNotifyOwner: true,
    autoNotifyEmail: true,
    autoNotifyVisitorEmail: true,
    emailSubjectTemplate: 'New Enquiry [{{applicationNo}}] — {{guardianName}} · {{brandName}}',
    emailCardTitle: 'New Website Enquiry',
    emailCardTheme: 'light' as 'light' | 'dark',
    emailFooterNote: 'Sent automatically from your Jananvarta School OS Enquiry Console.',
    waAlertFormat: 'image_card' as 'text' | 'image_card',
    waOwnerTemplate: '*{{brandName}} — New Enquiry* [{{applicationNo}}]\n*Name:* {{guardianName}}\n*Phone:* {{guardianPhone}}\n*School / Student:* {{studentName}}\n*Source:* {{source}}\n*Notes:* {{notes}}\n*Reply:* {{replyLink}}',
    waCardTheme: 'match' as 'match' | 'light' | 'dark'
  });
  const WA_PLACEHOLDERS = [
    '{{guardianName}}',
    '{{studentName}}',
    '{{applicationNo}}',
    '{{guardianPhone}}',
    '{{source}}',
    '{{notes}}',
    '{{brandName}}',
    '{{replyLink}}'
  ] as const;

  let waPreviewBusy = $state(false);
  let waPreviewUrl = $state('');
  let waPreviewError = $state('');

  function insertWaPlaceholder(token: string) {
    enqCfg.waOwnerTemplate = `${enqCfg.waOwnerTemplate || ''}${enqCfg.waOwnerTemplate && !enqCfg.waOwnerTemplate.endsWith(' ') && !enqCfg.waOwnerTemplate.endsWith('\n') ? ' ' : ''}${token}`.slice(0, 1024);
  }

  async function loadWaCardPreview() {
    waPreviewBusy = true;
    waPreviewError = '';
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Tenant-Id': getActiveTenantId()
      };
      const tok = getToken();
      if (tok) headers['Authorization'] = `Bearer ${tok}`;
      const r = await fetch(appHref('/api/admissions/enquiry-config/card-preview'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          emailCardTitle: enqCfg.emailCardTitle,
          emailCardTheme: enqCfg.emailCardTheme,
          emailFooterNote: enqCfg.emailFooterNote,
          waCardTheme: enqCfg.waCardTheme,
          waOwnerTemplate: enqCfg.waOwnerTemplate
        })
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err?.error || `HTTP ${r.status}`);
      }
      const blob = await r.blob();
      if (waPreviewUrl) URL.revokeObjectURL(waPreviewUrl);
      waPreviewUrl = URL.createObjectURL(blob);
    } catch (err: any) {
      waPreviewError = err?.message || 'Could not render live PNG card preview';
    } finally {
      waPreviewBusy = false;
    }
  }

  $effect(() => {
    return () => {
      if (waPreviewUrl) URL.revokeObjectURL(waPreviewUrl);
    };
  });
  const EMAIL_PLACEHOLDERS = [
    '{{guardianName}}',
    '{{studentName}}',
    '{{applicationNo}}',
    '{{guardianPhone}}',
    '{{source}}',
    '{{notes}}',
    '{{brandName}}'
  ] as const;

  let activeTemplateField = $state<'subject' | 'title' | 'footer'>('subject');

  function insertPlaceholder(token: string) {
    if (activeTemplateField === 'title') {
      enqCfg.emailCardTitle = `${enqCfg.emailCardTitle || ''}${enqCfg.emailCardTitle ? ' ' : ''}${token}`.slice(0, 120);
    } else if (activeTemplateField === 'footer') {
      enqCfg.emailFooterNote = `${enqCfg.emailFooterNote || ''}${enqCfg.emailFooterNote ? ' ' : ''}${token}`.slice(0, 240);
    } else {
      enqCfg.emailSubjectTemplate = `${enqCfg.emailSubjectTemplate || ''}${enqCfg.emailSubjectTemplate ? ' ' : ''}${token}`.slice(0, 200);
    }
  }

  function resolvePreviewAccent(): string {
    const site = getSiteSettings(tenantState.value);
    const themeHex = site.theme?.accentHex?.trim() || '';
    if (isValidHexColor(themeHex)) return themeHex;
    const hpHex = site.homepage?.customAccentHex?.trim() || '';
    if (isValidHexColor(hpHex)) return hpHex;
    const preset = THEME_PRESETS.find((p) => p.id === site.theme?.preset);
    if (preset) return preset.hex;
    if (isValidHexColor(tenantState.value?.accentColor)) return tenantState.value.accentColor;
    return '#3C5A78';
  }

  function fillPreviewTemplate(tpl: string): string {
    const brand = getSiteSettings(tenantState.value).homepage?.brandName || tenantState.value?.schoolName || 'Jananvarta';
    return String(tpl || '')
      .replaceAll('{{guardianName}}', 'Smt. Kavitha Rao')
      .replaceAll('{{studentName}}', 'Aarav Rao')
      .replaceAll('{{applicationNo}}', 'ADM-2026-104')
      .replaceAll('{{guardianPhone}}', '+91 98490 12345')
      .replaceAll('{{source}}', 'Homepage')
      .replaceAll('{{notes}}', 'Interested in Class 6 hostel admission & bus pickup.')
      .replaceAll('{{brandName}}', brand)
      .replaceAll('{{replyLink}}', 'https://wa.me/919849012345');
  }

  const waCaptionPreview = $derived(fillPreviewTemplate(enqCfg.waOwnerTemplate));

  const emailPreviewAccent = $derived(resolvePreviewAccent());
  const emailPreviewSubject = $derived(fillPreviewTemplate(enqCfg.emailSubjectTemplate));
  const emailPreviewTitle = $derived(fillPreviewTemplate(enqCfg.emailCardTitle || 'New Website Enquiry'));
  const emailPreviewFooter = $derived(fillPreviewTemplate(enqCfg.emailFooterNote || 'Sent automatically from your Jananvarta School OS Enquiry Console.'));
  const emailPreviewDark = $derived(enqCfg.emailCardTheme === 'dark');

  let confirmBranch = $state<{ branch: BranchRecord; hard: boolean } | null>(null);
  let confirmBranchBusy = $state(false);
  let enqBusy = $state(false);
  let enqTestResult = $state<{ ok: boolean; message: string } | null>(null);
  let enquiries = $state<any[]>([]);
  const emailPreviewTotal = $derived(enquiries.length);
  const emailPreviewWeb = $derived(enquiries.filter((e) => (e.source || 'Homepage') === 'Homepage').length);
  const emailPreviewPending = $derived(enquiries.filter((e) => (e.stage || 'Enquiry') === 'Enquiry').length);
  let enqSourceFilter = $state<'All' | 'Homepage' | 'Walk-in'>('All');
  let enqLoading = $state(false);

  // WhatsApp QR pairing state (Baileys bridge)
  let waQr = $state<{
    tenantId?: string;
    state: 'disconnected' | 'connecting' | 'qr_ready' | 'connected' | 'logged_out';
    qr: string | null;
    qrExpiresAt: number | null;
    pairedPhone: string | null;
    pairedName: string | null;
    lastError: string | null;
    lastConnectedAt: string | null;
  }>({
    state: 'disconnected',
    qr: null,
    qrExpiresAt: null,
    pairedPhone: null,
    pairedName: null,
    lastError: null,
    lastConnectedAt: null
  });
  let waQrBusy = $state(false);

  // Direct Gmail / SMTP setup state
  let smtpEnabled = $state(true);
  let smtpHost = $state('smtp.gmail.com');
  let smtpPort = $state(587);
  let smtpSecure = $state(false);
  let smtpUser = $state('');
  let smtpPass = $state('');
  let smtpHasPass = $state(false);
  let smtpConfigured = $state(false);
  let smtpFrom = $state('juthi.rao.97@gmail.com');
  let smtpTestTo = $state('juthi.rao.97@gmail.com');
  let smtpBusy = $state(false);
  let smtpTestBusy = $state(false);
  let smtpResult = $state<{ status: string; recipient?: string; providerRef?: string; errorMessage?: string } | null>(null);

  const filteredEnquiries = $derived(
    enqSourceFilter === 'All'
      ? enquiries
      : enquiries.filter((e) => (e.source || 'Homepage') === enqSourceFilter)
  );

  // Branches state
  let branches = $state<BranchRecord[]>([]);
  let createForm = $state({
    id: '',
    schoolName: '',
    city: 'Hyderabad',
    board: 'Telangana SSC / CBSE',
    academicYear: '2026-27',
    feePrefix: 'RCPT'
  });
  let creatingBranch = $state(false);
  let assignForms = $state<Record<string, { username: string; fullName: string }>>({});
  let busyBranchId = $state('');

  // Setup progress state
  let selectedBranchId = $state('');
  let setupLoading = $state(false);
  let setupError = $state('');
  let setupData = $state<SetupProgress | null>(null);

  // People & Roles state
  let users = $state<UserProfile[]>([]);
  let peopleLoading = $state(false);
  let peopleSearch = $state('');
  let peopleRoleFilter = $state('');
  let busyUserId = $state<number | null>(null);
  let csvText = $state('');
  let csvBusy = $state<'dry' | 'import' | ''>('');
  let csvResult = $state<CsvImportResult | null>(null);

  // Audit state
  let auditLogs = $state<AuditLog[]>([]);
  let auditLoading = $state(false);
  let auditFilter = $state('');

  $effect(() => {
    const t = readTabParam<AdminTab>(['branches', 'homepage', 'system', 'access', 'enquiry', 'setup', 'people', 'audit'], 'branches');
    if (t) tab = t;
  });

  // Fetch Baileys QR status once when entering Enquiries tab in QR mode (never track waQr here!)
  $effect(() => {
    if (typeof window === 'undefined') return;
    if (tab !== 'enquiry' || enqCfg.provider !== 'baileys_qr') return;
    untrack(() => {
      loadWaQrStatus();
    });
  });

  // Poll Baileys QR status every 3s ONLY while connecting or showing an unscanned QR
  $effect(() => {
    if (typeof window === 'undefined') return;
    if (tab !== 'enquiry' || enqCfg.provider !== 'baileys_qr') return;
    if (waQr.state !== 'connecting' && waQr.state !== 'qr_ready') return;
    const id = setInterval(() => {
      if (!document.hidden) loadWaQrStatus();
    }, 3000);
    return () => clearInterval(id);
  });

  function isAdmin(u: UserProfile | null): boolean {
    return Boolean(u && (u.role as string) === 'Admin');
  }

  function getAssignForm(id: string): { username: string; fullName: string } {
    return assignForms[id] || { username: '', fullName: '' };
  }

  function formatDateTime(raw?: string): string {
    if (!raw) return '—';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function roleBadgeClass(role: string): string {
    if (role === 'Admin' || role === 'Principal') return 'good';
    if (role === 'Accountant' || role === 'Staff') return 'warn';
    if (role === 'Teacher') return 'info';
    return '';
  }

  async function loadBranches() {
    const res = await apiFetch<{ tenants: BranchRecord[]; activeTenantId?: string }>('/api/auth/tenants');
    branches = res.tenants || [];
    const nextAssign: Record<string, { username: string; fullName: string }> = { ...assignForms };
    for (const b of branches) {
      if (!nextAssign[b.id]) {
        nextAssign[b.id] = { username: '', fullName: '' };
      }
    }
    assignForms = nextAssign;
    if (!selectedBranchId && branches[0]) {
      selectedBranchId = branches.find((b) => b.id === activeTid)?.id || branches[0].id;
    }
  }

  async function loadSetup(branchId = selectedBranchId) {
    if (!branchId) return;
    setupLoading = true;
    setupError = '';
    try {
      setupData = await apiFetch<SetupProgress>(`/api/auth/tenants/${encodeURIComponent(branchId)}/setup`);
    } catch (err: any) {
      setupError = err?.message || 'Could not load setup progress';
      showToast(setupError, true);
    } finally {
      setupLoading = false;
    }
  }

  async function loadUsers() {
    peopleLoading = true;
    try {
      const res = await apiFetch<{ users: UserProfile[] }>('/api/auth/users');
      users = res.users || [];
    } catch (err: any) {
      showToast(err?.message || 'Could not load users', true);
    } finally {
      peopleLoading = false;
    }
  }

  async function loadAudit() {
    auditLoading = true;
    try {
      const res = await apiFetch<{ logs: AuditLog[] }>('/api/auth/audit');
      auditLogs = res.logs || [];
    } catch (err: any) {
      showToast(err?.message || 'Could not load audit logs', true);
    } finally {
      auditLoading = false;
    }
  }

  async function loadRoleMatrix() {
    const cur = await refreshTenantBranding();
    if (!cur) return;
    const site = getSiteSettings(cur);
    const next = { ...roleMatrix };
    for (const r of MATRIX_ROLES) {
      const saved = site.roleAccess?.[r];
      next[r] = Array.isArray(saved) && saved.length > 0 ? [...saved] : [...DEFAULT_ROLE_ACCESS[r]];
    }
    roleMatrix = next;
  }

  function toggleRoleModule(role: Role, moduleId: string) {
    const cur = roleMatrix[role] || [];
    const has = cur.includes(moduleId);
    roleMatrix = {
      ...roleMatrix,
      [role]: has ? cur.filter((id) => id !== moduleId) : [...cur, moduleId]
    };
  }

  function resetRoleMatrixDefaults() {
    roleMatrix = {
      Admin: [...DEFAULT_ROLE_ACCESS.Admin],
      Principal: [...DEFAULT_ROLE_ACCESS.Principal],
      Teacher: [...DEFAULT_ROLE_ACCESS.Teacher],
      Accountant: [...DEFAULT_ROLE_ACCESS.Accountant],
      Staff: [...DEFAULT_ROLE_ACCESS.Staff],
      Parent: [...DEFAULT_ROLE_ACCESS.Parent],
      Student: [...DEFAULT_ROLE_ACCESS.Student]
    };
    showToast('Restored recommended defaults — click Save to apply live');
  }

  async function saveRoleMatrix() {
    savingMatrix = true;
    try {
      await apiFetch('/api/auth/tenants/current', {
        method: 'PUT',
        body: JSON.stringify({ siteSettings: { roleAccess: roleMatrix } })
      });
      await refreshTenantBranding();
      showToast('Role access matrix saved live across all menus & routes!');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save role access matrix', true);
    } finally {
      savingMatrix = false;
    }
  }

  async function loadWaQrStatus() {
    try {
      const res = await apiFetch<typeof waQr>('/api/whatsapp/status');
      if (res?.state) {
        waQr = {
          tenantId: res.tenantId,
          state: res.state,
          qr: res.qr ?? null,
          qrExpiresAt: res.qrExpiresAt ?? null,
          pairedPhone: res.pairedPhone ?? null,
          pairedName: res.pairedName ?? null,
          lastError: res.lastError ?? null,
          lastConnectedAt: res.lastConnectedAt ?? null
        };
      }
    } catch (err: any) {
      waQr = {
        ...untrack(() => waQr),
        lastError: err?.message || 'WhatsApp bridge unreachable'
      };
    }
  }

  async function startWaQrPairing() {
    waQrBusy = true;
    try {
      const res = await apiFetch<typeof waQr>('/api/whatsapp/start', { method: 'POST' });
      if (res?.state) waQr = { ...waQr, ...res };
      showToast('Generating WhatsApp pairing QR…');
    } catch (err: any) {
      showToast(err?.message || 'Could not start WhatsApp QR pairing', true);
    } finally {
      waQrBusy = false;
    }
  }

  async function logoutWaQr() {
    waQrBusy = true;
    try {
      const res = await apiFetch<typeof waQr>('/api/whatsapp/logout', { method: 'POST' });
      if (res?.state) waQr = { ...waQr, ...res };
      showToast('WhatsApp device unlinked');
    } catch (err: any) {
      showToast(err?.message || 'Could not unlink WhatsApp device', true);
    } finally {
      waQrBusy = false;
    }
  }

  function applyGmailPreset() {
    smtpHost = 'smtp.gmail.com';
    smtpPort = 587;
    smtpSecure = false;
    smtpEnabled = true;
    if (!smtpUser && enqCfg.contactEmail) smtpUser = enqCfg.contactEmail;
    if ((!smtpFrom || smtpFrom.includes('schoolos-enterprise.edu')) && (smtpUser || enqCfg.contactEmail)) {
      smtpFrom = smtpUser || enqCfg.contactEmail;
    }
    if (!smtpTestTo && enqCfg.contactEmail) smtpTestTo = enqCfg.contactEmail;
    showToast('Gmail preset filled — paste your 16-char Google App Password and Save');
  }

  async function saveSmtpSettings(e: Event) {
    e.preventDefault();
    smtpBusy = true;
    smtpResult = null;
    try {
      const res = await apiFetch<{ channel?: any }>('/api/notify/channels/config', {
        method: 'PUT',
        body: JSON.stringify({
          channel: 'email',
          enabled: smtpEnabled,
          provider: 'smtp',
          config: {
            host: smtpHost.trim(),
            port: Number(smtpPort || 587),
            secure: Boolean(smtpSecure),
            user: smtpUser.trim(),
            pass: smtpPass,
            from: smtpFrom.trim() || smtpUser.trim()
          }
        })
      });
      const ch = res?.channel;
      if (ch) {
        smtpConfigured = Boolean(ch.configured);
        smtpHasPass = Boolean(ch.hasPass ?? ch.config?.hasPass);
        smtpPass = '';
      }
      showToast(smtpConfigured ? 'SMTP saved — Email channel is LIVE!' : 'SMTP saved (add Host, Gmail & App Password to go live)');
    } catch (err: any) {
      showToast(err?.message || 'Could not save SMTP settings', true);
    } finally {
      smtpBusy = false;
    }
  }

  async function sendSmtpTest() {
    if (!smtpTestTo.trim()) {
      showToast('Enter a recipient email to test', true);
      return;
    }
    smtpTestBusy = true;
    smtpResult = null;
    try {
      const res = await apiFetch<{ delivery?: any }>('/api/notify/channels/test', {
        method: 'POST',
        body: JSON.stringify({ channel: 'email', recipient: smtpTestTo.trim() })
      });
      const d = res?.delivery || {};
      smtpResult = {
        status: d.status || 'failed',
        recipient: d.recipient || smtpTestTo.trim(),
        providerRef: d.providerRef,
        errorMessage: d.errorMessage
      };
      if (d.status === 'sent') showToast(`Test email sent to ${smtpResult.recipient}!`);
    } catch (err: any) {
      smtpResult = { status: 'failed', recipient: smtpTestTo.trim(), errorMessage: err?.message || 'Test email failed' };
    } finally {
      smtpTestBusy = false;
    }
  }

  async function loadEnquiryConsole() {
    enqLoading = true;
    try {
      const [cfgRes, listRes, chRes] = await Promise.all([
        apiFetch<{ config?: any }>('/api/admissions/enquiry-config').catch(() => ({ config: null })),
        apiFetch<{ enquiries?: any[] }>('/api/admissions/enquiries').catch(() => ({ enquiries: [] })),
        apiFetch<{ channels?: any }>('/api/notify/channels/config').catch(() => ({ channels: null }))
      ]);
      if (cfgRes?.config) {
        enqCfg = {
          ...enqCfg,
          ...cfgRes.config,
          accessToken: '',
          webhookVerifyToken: ''
        };
        if (!smtpTestTo && cfgRes.config.contactEmail) smtpTestTo = cfgRes.config.contactEmail;
      }
      const em = chRes?.channels?.email;
      if (em) {
        smtpEnabled = em.enabled !== false;
        smtpConfigured = Boolean(em.configured);
        smtpHost = em.config?.host || smtpHost || 'smtp.gmail.com';
        smtpPort = Number(em.config?.port || 587);
        smtpSecure = Boolean(em.config?.secure);
        smtpUser = em.config?.user || smtpUser;
        smtpFrom = em.config?.from || cfgRes?.config?.contactEmail || smtpFrom;
        smtpHasPass = Boolean(em.hasPass ?? em.config?.hasPass);
        smtpPass = '';
      }
      enquiries = listRes?.enquiries || [];
      if (enqCfg.provider === 'baileys_qr') loadWaQrStatus();
    } finally {
      enqLoading = false;
    }
  }

  async function saveEnquiryConfig(e: Event) {
    e.preventDefault();
    enqBusy = true;
    enqTestResult = null;
    try {
      const res = await apiFetch<{ config: any }>('/api/admissions/enquiry-config', {
        method: 'PUT',
        body: JSON.stringify(enqCfg)
      });
      if (res?.config) {
        enqCfg = { ...enqCfg, ...res.config, accessToken: '', webhookVerifyToken: '' };
      }
      showToast('WhatsApp & enquiry contact config saved live!');
    } catch (err: any) {
      showToast(err?.message || 'Could not save WhatsApp config', true);
    } finally {
      enqBusy = false;
    }
  }

  async function testEnquiryWhatsapp() {
    enqBusy = true;
    try {
      enqTestResult = await apiFetch('/api/admissions/enquiry-config/test', { method: 'POST' });
    } catch (err: any) {
      enqTestResult = { ok: false, message: err?.message || 'WhatsApp test failed' };
    } finally {
      enqBusy = false;
    }
  }

  async function updateEnquiryStage(id: number, stage: string) {
    try {
      await apiFetch(`/api/admissions/enquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ stage }) });
      showToast(`Enquiry #${id} → ${stage}`);
      await loadEnquiryConsole();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update enquiry', true);
    }
  }

  async function deleteEnquiry(id: number) {
    try {
      await apiFetch(`/api/admissions/enquiries/${id}`, { method: 'DELETE' });
      showToast(`Deleted enquiry #${id}`);
      await loadEnquiryConsole();
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete enquiry', true);
    }
  }

  async function loadAll(u: UserProfile) {
    if (!isAdmin(u)) {
      loading = false;
      return;
    }
    loading = true;
    loadError = '';
    activeTid = getActiveTenantId();
    try {
      await Promise.all([loadBranches(), loadUsers(), loadAudit(), loadRoleMatrix(), loadEnquiryConsole()]);
      if (selectedBranchId) {
        await loadSetup(selectedBranchId);
      }
    } catch (err: any) {
      loadError = err?.message || 'Could not load admin console data';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  async function switchBranch(id: string) {
    try {
      setActiveTenantId(id);
      activeTid = id;
      selectedBranchId = id;
      await refreshTenantBranding();
      showToast(`Switched active branch to ${id}`);
      await Promise.all([loadBranches(), loadSetup(id), loadUsers(), loadAudit(), loadRoleMatrix(), loadEnquiryConsole()]);
    } catch (err: any) {
      showToast(err?.message || 'Could not switch branch', true);
    }
  }

  async function handleCreateBranch(e: Event) {
    e.preventDefault();
    if (!createForm.id.trim() || !createForm.schoolName.trim()) {
      showToast('Branch ID and school name are required', true);
      return;
    }
    creatingBranch = true;
    try {
      const res = await apiFetch<{ tenant: BranchRecord; seededPrincipalUsername?: string }>('/api/auth/tenants', {
        method: 'POST',
        body: JSON.stringify({
          id: createForm.id.trim(),
          schoolName: createForm.schoolName.trim(),
          city: createForm.city.trim(),
          board: createForm.board.trim(),
          academicYear: createForm.academicYear.trim(),
          feePrefix: createForm.feePrefix.trim()
        })
      });
      showToast(
        `Created ${res.tenant?.schoolName || createForm.schoolName}${res.seededPrincipalUsername ? ` (Principal: ${res.seededPrincipalUsername})` : ''}`
      );
      createForm = {
        id: '',
        schoolName: '',
        city: 'Hyderabad',
        board: 'Telangana SSC / CBSE',
        academicYear: '2026-27',
        feePrefix: 'RCPT'
      };
      await loadBranches();
    } catch (err: any) {
      showToast(err?.message || 'Failed to create branch', true);
    } finally {
      creatingBranch = false;
    }
  }

  async function handleAssignPrincipal(e: Event, branchId: string) {
    e.preventDefault();
    const form = getAssignForm(branchId);
    if (!form.username.trim()) {
      showToast('Enter a principal username', true);
      return;
    }
    busyBranchId = branchId;
    try {
      const res = await apiFetch<{ branchId: string; principalUsername: string }>(
        `/api/auth/tenants/${encodeURIComponent(branchId)}/assign-principal`,
        {
          method: 'POST',
          body: JSON.stringify({
            username: form.username.trim().toLowerCase(),
            fullName: form.fullName.trim()
          })
        }
      );
      assignForms[branchId] = { username: '', fullName: '' };
      showToast(`Assigned ${res.principalUsername} as Principal for ${res.branchId}`);
      await Promise.all([loadBranches(), loadAudit()]);
      if (selectedBranchId === branchId) await loadSetup(branchId);
    } catch (err: any) {
      showToast(err?.message || 'Failed to assign principal', true);
    } finally {
      busyBranchId = '';
    }
  }

  function requestBranchDelete(branch: BranchRecord, hard: boolean) {
    if (branch.id === 'TS-WARANGAL-01') {
      showToast(hard ? 'Primary demo branch cannot be deleted' : 'Primary demo branch cannot be deactivated', true);
      return;
    }
    confirmBranch = { branch, hard };
  }

  async function executeBranchDelete() {
    if (!confirmBranch) return;
    const { branch, hard } = confirmBranch;
    confirmBranchBusy = true;
    busyBranchId = branch.id;
    try {
      const qs = hard ? '?hard=true' : '';
      await apiFetch(`/api/auth/tenants/${encodeURIComponent(branch.id)}${qs}`, { method: 'DELETE' });
      showToast(hard ? `Permanently deleted branch ${branch.id}` : `Deactivated branch ${branch.id}`);
      confirmBranch = null;
      if (hard && activeTid === branch.id) {
        setActiveTenantId('TS-WARANGAL-01');
        activeTid = 'TS-WARANGAL-01';
        selectedBranchId = 'TS-WARANGAL-01';
        await refreshTenantBranding();
      }
      await Promise.all([loadBranches(), loadAudit()]);
    } catch (err: any) {
      showToast(err?.message || (hard ? 'Failed to permanently delete branch' : 'Failed to deactivate branch'), true);
    } finally {
      confirmBranchBusy = false;
      busyBranchId = '';
    }
  }

  async function handleRoleChange(userRow: UserProfile, nextRole: string) {
    if (nextRole === (userRow.role as string)) return;
    busyUserId = userRow.id;
    try {
      await apiFetch(`/api/auth/users/${encodeURIComponent(String(userRow.id))}/role`, {
        method: 'PUT',
        body: JSON.stringify({ role: nextRole })
      });
      showToast(`Updated ${userRow.username} role to ${nextRole}`);
      await Promise.all([loadUsers(), loadAudit()]);
      if (selectedBranchId) await loadSetup(selectedBranchId);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update role', true);
    } finally {
      busyUserId = null;
    }
  }

  async function runCsvImport(dryRun: boolean) {
    if (!csvText.trim()) {
      showToast('Paste CSV rows before running import', true);
      return;
    }
    csvBusy = dryRun ? 'dry' : 'import';
    try {
      const res = await apiFetch<CsvImportResult>('/api/auth/users/import', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText, dryRun })
      });
      csvResult = res;
      showToast(
        dryRun
          ? `Dry run complete: ${res.createdCount} valid, ${res.errorCount} errors`
          : `Import complete: ${res.createdCount} created, ${res.skippedCount} skipped, ${res.errorCount} errors`,
        res.errorCount > 0 && res.createdCount === 0
      );
      if (!dryRun) {
        await Promise.all([loadUsers(), loadAudit()]);
        if (selectedBranchId) await loadSetup(selectedBranchId);
      }
    } catch (err: any) {
      showToast(err?.message || 'CSV import failed', true);
    } finally {
      csvBusy = '';
    }
  }

  const activeBranchCount = $derived(branches.filter((b) => b.active !== false).length);
  const setupDoneCount = $derived(branches.filter((b) => b.setupCompleted).length);
  const assignedPrincipalCount = $derived(branches.filter((b) => Boolean(b.principalUsername)).length);

  const filteredUsers = $derived.by(() => {
    const q = peopleSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (peopleRoleFilter && (u.role as string) !== peopleRoleFilter) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        (u.fullName || '').toLowerCase().includes(q) ||
        (u.grade || '').toLowerCase().includes(q) ||
        (u.tenantId || '').toLowerCase().includes(q)
      );
    });
  });

  const filteredAudit = $derived.by(() => {
    const q = auditFilter.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.username.toLowerCase().includes(q) ||
        l.role.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q)
    );
  });

  const roleCountEntries = $derived.by(() => {
    const counts = setupData?.counts || {};
    const ordered: string[] = [...ALL_ADMIN_ROLES];
    for (const k of Object.keys(counts)) {
      if (!ordered.includes(k)) ordered.push(k);
    }
    return ordered.map((role) => ({ role, count: Number(counts[role] || 0) }));
  });
</script>

<SchoolShell
  title="Admin Console"
  eyebrow="Group Branches · Onboarding Progress · Roles &amp; Audit"
  allowedRoles={['Admin']}
  onUser={loadAll}
>
  {#snippet children(user)}
    {#if !isAdmin(user)}
      <section class="card" style="text-align: center; padding: 36px 24px;" role="alert">
        <div style="display: inline-flex; padding: 12px; border-radius: var(--radius); background: var(--danger-bg); color: var(--danger); margin-bottom: 12px;">
          <ShieldAlert size={24} />
        </div>
        <h2 style="margin: 0 0 6px;">Admin access only</h2>
        <p style="margin: 0 auto; max-width: 48ch; color: var(--muted);">
          This console is restricted to group-level <strong>Admin</strong> accounts. Your current role is
          <span class="badge info">{user.role}</span>. Contact your group administrator if you need branch provisioning access.
        </p>
      </section>
    {:else}
      {#if loadError && !loading}
        <ErrorState message={loadError} onRetry={() => loadAll(user)} />
      {/if}

      <div class="tabs" role="tablist" aria-label="Admin Console sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'branches'}
          class={`tab-btn ${tab === 'branches' ? 'active' : ''}`}
          onclick={() => selectTab('branches', 'branches')}
        >
          <Building2 size={14} style="vertical-align: -2px; margin-right: 5px;" />
          Branches ({branches.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'homepage'}
          class={`tab-btn ${tab === 'homepage' ? 'active' : ''}`}
          onclick={() => selectTab('homepage', 'branches')}
        >
          <Globe size={14} style="vertical-align: -2px; margin-right: 5px;" />
          Webpage Editor
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'system'}
          class={`tab-btn ${tab === 'system' ? 'active' : ''}`}
          onclick={() => selectTab('system', 'branches')}
        >
          <Activity size={14} style="vertical-align: -2px; margin-right: 5px;" />
          System &amp; Server
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'access'}
          class={`tab-btn ${tab === 'access' ? 'active' : ''}`}
          onclick={() => selectTab('access', 'branches')}
        >
          <KeyRound size={14} style="vertical-align: -2px; margin-right: 5px;" />
          Role Access
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'enquiry'}
          class={`tab-btn ${tab === 'enquiry' ? 'active' : ''}`}
          onclick={() => selectTab('enquiry', 'branches')}
        >
          <MessageSquare size={14} style="vertical-align: -2px; margin-right: 5px;" />
          Enquiries &amp; WhatsApp ({enquiries.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'setup'}
          class={`tab-btn ${tab === 'setup' ? 'active' : ''}`}
          onclick={() => {
            selectTab('setup', 'branches');
            if (selectedBranchId && !setupData) loadSetup(selectedBranchId);
          }}
        >
          <CheckCircle2 size={14} style="vertical-align: -2px; margin-right: 5px;" />
          Setup Progress
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'people'}
          class={`tab-btn ${tab === 'people' ? 'active' : ''}`}
          onclick={() => selectTab('people', 'branches')}
        >
          <Users size={14} style="vertical-align: -2px; margin-right: 5px;" />
          People &amp; Roles ({users.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'audit'}
          class={`tab-btn ${tab === 'audit' ? 'active' : ''}`}
          onclick={() => selectTab('audit', 'branches')}
        >
          <ShieldCheck size={14} style="vertical-align: -2px; margin-right: 5px;" />
          Audit ({auditLogs.length})
        </button>
      </div>

      {#if loading}
        <div class="dash-grid">
          <div class="card dash-6">
            <div class="skeleton" style="width: 48%; height: 18px; margin-bottom: 12px;"></div>
            <div class="skeleton" style="width: 82%; height: 14px; margin-bottom: 8px;"></div>
            <div class="skeleton" style="width: 65%; height: 14px;"></div>
          </div>
          <div class="card dash-6">
            <div class="skeleton" style="width: 42%; height: 18px; margin-bottom: 12px;"></div>
            <div class="skeleton" style="width: 78%; height: 14px; margin-bottom: 8px;"></div>
            <div class="skeleton" style="width: 60%; height: 14px;"></div>
          </div>
        </div>
      {:else}
        {#key tab}
          <div class="tab-stage">
            {#if tab === 'branches'}
              <section class="dash-grid" style="margin-bottom: 16px;">
                <div class="stat-tile dash-3">
                  <div class="stat-label"><Building2 size={14} /> Total Branches</div>
                  <div class="stat-value">{branches.length}</div>
                  <div class="stat-foot">
                    <span class="delta up">{activeBranchCount} active</span>
                  </div>
                </div>
                <div class="stat-tile dash-3">
                  <div class="stat-label"><CheckCircle2 size={14} /> Setup Completed</div>
                  <div class="stat-value">{setupDoneCount}/{branches.length || 0}</div>
                  <div class="stat-foot">
                    <span class={`delta ${branches.length && setupDoneCount === branches.length ? 'up' : 'flat'}`}>
                      {branches.length ? Math.round((setupDoneCount / branches.length) * 100) : 0}% ready
                    </span>
                  </div>
                </div>
                <div class="stat-tile dash-3">
                  <div class="stat-label"><Users size={14} /> Principals Assigned</div>
                  <div class="stat-value">{assignedPrincipalCount}</div>
                  <div class="stat-foot">
                    <span class={`delta ${assignedPrincipalCount < activeBranchCount ? 'down' : 'up'}`}>
                      {activeBranchCount - assignedPrincipalCount > 0
                        ? `${activeBranchCount - assignedPrincipalCount} pending`
                        : 'All covered'}
                    </span>
                  </div>
                </div>
                <div class="stat-tile dash-3">
                  <div class="stat-label"><ShieldCheck size={14} /> Active Workspace</div>
                  <div class="stat-value" style="font-size: 1.25rem; word-break: break-all;">{activeTid}</div>
                  <div class="stat-foot">
                    <span class="delta flat">Current tenant</span>
                  </div>
                </div>
              </section>

              <div class="section-title">
                <h2>School Branches</h2>
                <small>Switch context, assign a principal, or deactivate non-primary branches.</small>
              </div>

              {#if branches.length}
                <div class="dash-grid" style="margin-bottom: 18px;">
                  {#each branches as b (b.id)}
                    {@const isActiveWorkspace = activeTid === b.id}
                    {@const isEnabled = b.active !== false}
                    <article class="card dash-6" style="display: flex; flex-direction: column; gap: 12px;">
                      <div class="card-header" style="margin-bottom: 0; align-items: flex-start;">
                        <div>
                          <h3 style="margin: 0 0 4px;">{b.schoolName}</h3>
                          <small class="mono" style="color: var(--muted);">
                            {b.id}{b.branchCode ? ` · ${b.branchCode}` : ''}
                          </small>
                          {#if b.slug}
                            <div style="margin-top: 4px;">
                              <span class="badge info mono">/school?slug={b.slug}</span>
                            </div>
                          {/if}
                        </div>
                        <div class="chip-row" style="justify-content: flex-end;">
                          <span class={`badge ${isEnabled ? 'good' : 'bad'}`}>
                            {isEnabled ? 'Active' : 'Inactive'}
                          </span>
                          <span class={`badge ${b.setupCompleted ? 'good' : 'warn'}`}>
                            {b.setupCompleted ? 'Setup Done' : 'Pending'}
                          </span>
                        </div>
                      </div>

                      <div class="chip-row">
                        <span class="badge info">{b.city || '—'}</span>
                        <span class="badge">{b.board || '—'}</span>
                        <span class="badge">{b.academicYear || '2026-27'}</span>
                      </div>

                      <div class="soft-panel" style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
                        <div>
                          <small style="display: block; color: var(--muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em;">Assigned Principal</small>
                          {#if b.principalUsername}
                            <strong class="mono">{b.principalUsername}</strong>
                          {:else}
                            <span class="invoice-pill pending">Unassigned</span>
                          {/if}
                        </div>
                        <div class="chip-row">
                          <button
                            type="button"
                            class={`btn btn-sm ${isActiveWorkspace ? 'btn-primary' : 'btn-soft'}`}
                            onclick={() => switchBranch(b.id)}
                          >
                            {isActiveWorkspace ? 'Active branch' : 'Switch to branch'}
                          </button>
                          <a
                            class="btn btn-sm"
                            href={appHref(`/school?slug=${encodeURIComponent(b.slug || b.id)}`)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open Homepage <ExternalLink size={12} />
                          </a>
                          <button
                            type="button"
                            class="btn btn-sm"
                            onclick={() => {
                              selectedBranchId = b.id;
                              selectTab('setup', 'branches');
                              loadSetup(b.id);
                            }}
                          >
                            Setup
                          </button>
                          <button
                            type="button"
                            class="btn btn-danger btn-sm"
                            disabled={busyBranchId === b.id || !isEnabled || b.id === 'TS-WARANGAL-01'}
                            title={b.id === 'TS-WARANGAL-01' ? 'Primary demo branch cannot be deactivated' : 'Deactivate branch'}
                            onclick={() => requestBranchDelete(b, false)}
                          >
                            Deactivate
                          </button>
                          <button
                            type="button"
                            class="btn btn-danger-solid btn-sm"
                            disabled={busyBranchId === b.id || b.id === 'TS-WARANGAL-01'}
                            title={b.id === 'TS-WARANGAL-01' ? 'Primary demo branch cannot be deleted' : 'Permanently delete branch'}
                            onclick={() => requestBranchDelete(b, true)}
                          >
                            <Trash2 size={13} /> Delete Permanently
                          </button>
                        </div>
                      </div>

                      {#if assignForms[b.id]}
                        <form
                          onsubmit={(e) => handleAssignPrincipal(e, b.id)}
                          style="display: flex; flex-direction: column; gap: 8px; padding-top: 8px; border-top: 1px solid var(--border);"
                        >
                          <small style="font-weight: 600; color: var(--text-strong);">Assign principal</small>
                          <div class="form-row">
                            <label class="field">
                              Username
                              <input
                                required
                                placeholder="e.g. principal.hyd"
                                bind:value={assignForms[b.id].username}
                              />
                            </label>
                            <label class="field">
                              Full name (optional)
                              <input
                                placeholder="e.g. Smt. Kavitha Rao"
                                bind:value={assignForms[b.id].fullName}
                              />
                            </label>
                          </div>
                          <div>
                            <button
                              type="submit"
                              class="btn btn-soft btn-sm"
                              disabled={busyBranchId === b.id}
                            >
                              {busyBranchId === b.id ? 'Assigning…' : 'Assign Principal'}
                            </button>
                          </div>
                        </form>
                      {/if}
                    </article>
                  {/each}
                </div>
              {:else}
                <EmptyState title="No branches configured" hint="Create your first school branch using the form below." />
              {/if}

              <section class="card" style="margin-top: 16px;">
                <div class="card-header">
                  <div>
                    <h3 style="margin: 0;">Create branch</h3>
                    <small style="color: var(--muted);">Provisions a new tenant workspace and seeds its initial Principal login.</small>
                  </div>
                  <span class="badge info"><Plus size={12} style="vertical-align: -1px;" /> New Tenant</span>
                </div>
                <form class="form-grid" onsubmit={handleCreateBranch}>
                  <label class="field">
                    Branch ID
                    <input required placeholder="TS-KNR-03" bind:value={createForm.id} />
                  </label>
                  <label class="field">
                    School Name
                    <input required placeholder="Kakatiya Vidya Niketan" bind:value={createForm.schoolName} />
                  </label>
                  <label class="field">
                    City
                    <input required placeholder="Karimnagar" bind:value={createForm.city} />
                  </label>
                  <label class="field">
                    Board
                    <input required placeholder="CBSE (Classes 1-10)" bind:value={createForm.board} />
                  </label>
                  <label class="field">
                    Academic Year
                    <input required placeholder="2026-27" bind:value={createForm.academicYear} />
                  </label>
                  <label class="field">
                    Fee Prefix
                    <input required placeholder="KVN" bind:value={createForm.feePrefix} />
                  </label>
                  <div style="grid-column: 1 / -1; display: flex; justify-content: flex-end;">
                    <button type="submit" class="btn btn-primary" disabled={creatingBranch}>
                      <Plus size={15} /> {creatingBranch ? 'Creating…' : 'Create Branch'}
                    </button>
                  </div>
                </form>
              </section>

            {:else if tab === 'setup'}
              <section class="card" style="margin-bottom: 16px;">
                <div class="card-header" style="margin-bottom: 0;">
                  <div>
                    <h3 style="margin: 0;">Branch Setup Progress</h3>
                    <small style="color: var(--muted);">Select a branch to inspect onboarding completion and role headcount.</small>
                  </div>
                  <div class="chip-row">
                    <label class="field" style="min-width: 240px;">
                      Branch
                      <select
                        bind:value={selectedBranchId}
                        onchange={() => loadSetup(selectedBranchId)}
                      >
                        {#each branches as b (b.id)}
                          <option value={b.id}>{b.schoolName} ({b.id})</option>
                        {/each}
                      </select>
                    </label>
                    <button
                      type="button"
                      class="btn btn-soft btn-sm"
                      disabled={setupLoading || !selectedBranchId}
                      onclick={() => loadSetup(selectedBranchId)}
                      style="align-self: flex-end;"
                    >
                      <RefreshCw size={13} /> Refresh
                    </button>
                  </div>
                </div>
              </section>

              {#if setupError && !setupLoading}
                <ErrorState message={setupError} onRetry={() => loadSetup(selectedBranchId)} />
              {:else if setupLoading}
                <div class="dash-grid">
                  <div class="card dash-4"><div class="skeleton" style="height: 84px;"></div></div>
                  <div class="card dash-8"><div class="skeleton" style="height: 84px;"></div></div>
                </div>
              {:else if setupData}
                <div class="dash-grid" style="margin-bottom: 16px;">
                  <div class="stat-tile dash-4">
                    <div class="stat-label">Onboarding Completion</div>
                    <div class="stat-value">{setupData.percent}%</div>
                    <div class="meter" aria-label={`Setup completion ${setupData.percent}%`}>
                      <i style:width={`${Math.max(0, Math.min(100, setupData.percent))}%`}></i>
                    </div>
                    <div class="stat-foot">
                      <span class={`delta ${setupData.percent >= 80 ? 'up' : setupData.percent >= 40 ? 'flat' : 'down'}`}>
                        {setupData.completed} of {setupData.total} steps done
                      </span>
                      <small class="mono" style="color: var(--muted);">{setupData.branch?.id}</small>
                    </div>
                  </div>

                  <div class="card dash-8">
                    <div class="card-header">
                      <h3 style="margin: 0;">Checklist Steps</h3>
                      <span class={`badge ${setupData.completed === setupData.total ? 'good' : 'warn'}`}>
                        {setupData.completed}/{setupData.total} complete
                      </span>
                    </div>
                    <div class="list">
                      {#each setupData.steps as step (step.key)}
                        <div class="list-item">
                          <span style="display: inline-flex; align-items: center; gap: 8px;">
                            {#if step.done}
                              <CheckCircle2 size={16} style="color: var(--success);" />
                            {:else}
                              <Clock size={16} style="color: var(--muted);" />
                            {/if}
                            <strong style="color: var(--text-strong);">{step.label}</strong>
                          </span>
                          <span class={`badge ${step.done ? 'good' : ''}`}>
                            {step.done ? 'done' : 'pending'}
                          </span>
                        </div>
                      {/each}
                    </div>
                  </div>
                </div>

                <div class="section-title">
                  <h2>Role Headcount</h2>
                  <small>Accounts provisioned in {setupData.branch?.schoolName || selectedBranchId}</small>
                </div>
                <section class="kpi-grid">
                  {#each roleCountEntries as item (item.role)}
                    <div class="kpi-card">
                      <div class="kpi-label">{item.role}</div>
                      <div class="kpi-value">{item.count}</div>
                      <div class="kpi-sub">
                        <span class={`badge ${item.count > 0 ? roleBadgeClass(item.role) : ''}`}>
                          {item.count > 0 ? 'Active' : 'None yet'}
                        </span>
                      </div>
                    </div>
                  {/each}
                </section>
              {:else}
                <EmptyState title="Select a branch" hint="Choose a branch above to review its setup checklist." />
              {/if}

            {:else if tab === 'people'}
              <section class="card" style="margin-bottom: 16px;">
                <div class="card-header">
                  <div>
                    <h3 style="margin: 0;">People &amp; Roles</h3>
                    <small style="color: var(--muted);">Directory for active tenant <code class="mono">{activeTid}</code>. Change roles inline.</small>
                  </div>
                  <div class="chip-row">
                    <a class="btn btn-soft btn-sm" href={appHref('/logins')}>
                      <KeyRound size={13} /> Passwords &amp; Logins
                    </a>
                    <button type="button" class="btn btn-soft btn-sm" disabled={peopleLoading} onclick={loadUsers}>
                      <RefreshCw size={13} /> Refresh
                    </button>
                  </div>
                </div>

                <div class="form-row" style="margin-bottom: 12px; align-items: flex-end;">
                  <label class="field">
                    Search directory
                    <input placeholder="Username, full name, grade, tenant…" bind:value={peopleSearch} />
                  </label>
                  <div class="chip-row" style="flex-wrap: wrap;">
                    <button
                      type="button"
                      class={`chip ${peopleRoleFilter === '' ? 'active' : ''}`}
                      onclick={() => (peopleRoleFilter = '')}
                    >
                      All ({users.length})
                    </button>
                    {#each ALL_ADMIN_ROLES as r}
                      <button
                        type="button"
                        class={`chip ${peopleRoleFilter === r ? 'active' : ''}`}
                        onclick={() => (peopleRoleFilter = peopleRoleFilter === r ? '' : r)}
                      >
                        {r}
                      </button>
                    {/each}
                  </div>
                </div>

                {#if peopleLoading}
                  <div class="skeleton" style="height: 160px;"></div>
                {:else if filteredUsers.length}
                  <div class="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Username</th>
                          <th>Full Name</th>
                          <th>Role</th>
                          <th>Grade</th>
                          <th>Tenant</th>
                        </tr>
                      </thead>
                      <tbody>
                        {#each filteredUsers as u (u.id)}
                          <tr>
                            <td><code class="mono">{u.username}</code></td>
                            <td>
                              <strong>{u.fullName}</strong>
                              {#if u.email}<br /><small style="color: var(--muted);">{u.email}</small>{/if}
                            </td>
                            <td>
                              <select
                                value={u.role}
                                disabled={busyUserId === u.id}
                                aria-label={`Role for ${u.username}`}
                                onchange={(e) => handleRoleChange(u, (e.target as HTMLSelectElement).value)}
                                style="min-width: 132px; padding: 5px 8px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--surface-subtle);"
                              >
                                {#each ALL_ADMIN_ROLES as r}
                                  <option value={r}>{r}</option>
                                {/each}
                              </select>
                            </td>
                            <td><small>{u.grade || '—'}</small></td>
                            <td><span class="badge">{u.tenantId || activeTid}</span></td>
                          </tr>
                        {/each}
                      </tbody>
                    </table>
                  </div>
                {:else}
                  <EmptyState title="No matching users" hint="Adjust the search or role filter, or import accounts below." />
                {/if}
              </section>

              <section class="card">
                <div class="card-header">
                  <div>
                    <h3 style="margin: 0;">CSV Bulk Import</h3>
                    <small style="color: var(--muted);">
                      Sample header: <code class="mono">username,fullName,role,grade,section,email,guardianPhone</code>
                    </small>
                  </div>
                  <span class="badge info"><FileSpreadsheet size={12} style="vertical-align: -1px;" /> Dry run supported</span>
                </div>

                <div class="list">
                  <label class="field">
                    CSV Content
                    <textarea
                      rows={6}
                      class="mono"
                      placeholder={'username,fullName,role,grade,section,email,guardianPhone\narjun.9a,Arjun Rao,Student,Class 9,A,arjun@school.edu,+919849011223\nsunita.t,Sunita Nair,Teacher,Class 9,A,sunita@school.edu,+919849044556'}
                      bind:value={csvText}
                    ></textarea>
                  </label>
                  <div class="chip-row">
                    <button
                      type="button"
                      class="btn btn-soft"
                      disabled={csvBusy !== ''}
                      onclick={() => runCsvImport(true)}
                    >
                      {csvBusy === 'dry' ? 'Validating…' : 'Dry run'}
                    </button>
                    <button
                      type="button"
                      class="btn btn-primary"
                      disabled={csvBusy !== ''}
                      onclick={() => runCsvImport(false)}
                    >
                      <Upload size={14} /> {csvBusy === 'import' ? 'Importing…' : 'Import'}
                    </button>
                  </div>
                </div>

                {#if csvResult}
                  <div class="soft-panel" style="margin-top: 14px;">
                    <div class="card-header" style="margin-bottom: 10px;">
                      <strong style="color: var(--text-strong);">
                        {csvResult.dryRun ? 'Dry Run Preview' : 'Import Summary'}
                      </strong>
                      <div class="chip-row">
                        <span class="invoice-pill paid">Created: {csvResult.createdCount}</span>
                        <span class="invoice-pill pending">Skipped: {csvResult.skippedCount}</span>
                        <span class={`invoice-pill ${csvResult.errorCount > 0 ? 'overdue' : 'partial'}`}>
                          Errors: {csvResult.errorCount}
                        </span>
                      </div>
                    </div>

                    {#if csvResult.errors?.length}
                      <div class="table-wrap">
                        <table>
                          <thead><tr><th>Row</th><th>Error</th></tr></thead>
                          <tbody>
                            {#each csvResult.errors as er}
                              <tr>
                                <td><code class="mono">{er.row}</code></td>
                                <td style="color: var(--danger);">{er.error}</td>
                              </tr>
                            {/each}
                          </tbody>
                        </table>
                      </div>
                    {:else}
                      <small style="color: var(--success);">No validation errors reported.</small>
                    {/if}
                  </div>
                {/if}
              </section>

            {:else if tab === 'access'}
              <section class="card">
                <div class="card-header">
                  <div>
                    <h3 style="margin: 0;">Role Access Control Matrix</h3>
                    <small style="color: var(--muted);">
                      Control exactly which pages each role sees in navigation, mobile dock, and direct URL access. <strong>Admin</strong> always retains full super-access to edit every page.
                    </small>
                  </div>
                  <div class="chip-row">
                    <a class="btn btn-sm" href={appHref('/settings?tab=setup')}>Website &amp; Module Toggles ↗</a>
                    <button type="button" class="btn btn-soft btn-sm" onclick={resetRoleMatrixDefaults}>Reset Defaults</button>
                    <button type="button" class="btn btn-primary btn-sm" disabled={savingMatrix} onclick={saveRoleMatrix}>
                      {savingMatrix ? 'Saving…' : 'Save Access Matrix Live'}
                    </button>
                  </div>
                </div>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Workspace / Page</th>
                        {#each MATRIX_ROLES as r}
                          <th style="text-align: center;">{r}</th>
                        {/each}
                      </tr>
                    </thead>
                    <tbody>
                      {#each MATRIX_MODULES as mod (mod.id)}
                        <tr>
                          <td><strong>{mod.label}</strong><br /><small class="mono" style="color: var(--muted);">{mod.id}</small></td>
                          {#each MATRIX_ROLES as r}
                            <td style="text-align: center;">
                              <input
                                type="checkbox"
                                checked={(roleMatrix[r] || []).includes(mod.id)}
                                onchange={() => toggleRoleModule(r, mod.id)}
                                aria-label={`${r} access to ${mod.label}`}
                              />
                            </td>
                          {/each}
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </div>
              </section>

            {:else if tab === 'enquiry'}
              <div class="two-col" style="align-items: start;">
                <section class="card">
                  <div class="card-header">
                    <div>
                      <h3 style="margin: 0;">WhatsApp &amp; Homepage Enquiry Console</h3>
                      <small style="color: var(--muted);">Live updates to the public homepage contact cards, WhatsApp link, and auto-forwarding.</small>
                    </div>
                    <a class="btn btn-soft btn-sm" href={appHref('/#enquiry')} target="_blank" rel="noopener">Preview #enquiry ↗</a>
                  </div>
                  <form class="list" style="gap: 0.75rem;" onsubmit={saveEnquiryConfig}>
                    <label class="list-item" style="cursor: pointer;">
                      <span><strong>Enable Homepage Enquiry &amp; WhatsApp Routing</strong><small>Show Call/WhatsApp/Email &amp; accept visitor callbacks</small></span>
                      <input type="checkbox" bind:checked={enqCfg.enabled} />
                    </label>
                    <label class="list-item" style="cursor: pointer;">
                      <span><strong>Auto-Notify Owner on WhatsApp</strong><small>Trigger Meta Cloud API, Webhook, or central WhatsApp channel</small></span>
                      <input type="checkbox" bind:checked={enqCfg.autoNotifyOwner} />
                    </label>
                    <label class="list-item" style="cursor: pointer;">
                      <span><strong>Auto-Email Owner on Homepage Enquiry</strong><small>Send instant email alert to Enquiry Email + live Admin bell alert</small></span>
                      <input type="checkbox" bind:checked={enqCfg.autoNotifyEmail} />
                    </label>
                    <label class="list-item" style="cursor: pointer;">
                      <span><strong>Auto-Email Confirmation to Visitor</strong><small>Send receipt email when visitor fills the optional Email field</small></span>
                      <input type="checkbox" bind:checked={enqCfg.autoNotifyVisitorEmail} />
                    </label>
                    <div class="form-row">
                      <label class="field">Display Phone<input required bind:value={enqCfg.displayPhone} placeholder="+91 70368 88559" /></label>
                      <label class="field">WhatsApp Number (E.164)<input required bind:value={enqCfg.whatsappNumber} placeholder="+917036888559" /></label>
                    </div>
                    <div class="form-row">
                      <label class="field">Enquiry Email<input type="email" required bind:value={enqCfg.contactEmail} /></label>
                      <label class="field">Support Hours<input bind:value={enqCfg.supportHours} /></label>
                    </div>
                    <label class="field">
                      WhatsApp Integration Mode
                      <select bind:value={enqCfg.provider}>
                        <option value="baileys_qr">Scan-to-Setup WhatsApp (QR Pairing — Self-Hosted)</option>
                        <option value="wa_link">Direct WhatsApp Link (wa.me — zero API fees, manual click)</option>
                        <option value="meta_cloud">Meta WhatsApp Business Cloud API (Official)</option>
                        <option value="webhook">Custom HTTPS Webhook (n8n / Zapier / Gupshup / Wati)</option>
                      </select>
                      <small style="color: var(--muted);">No Meta Business API signup needed for QR Pairing — link your regular WhatsApp phone app (Linked Devices → Link a Device).</small>
                    </label>
                    {#if enqCfg.provider === 'baileys_qr'}
                      <div class="soft-panel" style="display:flex;flex-direction:column;gap:0.75rem;">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                          <span style="display:inline-flex;align-items:center;gap:0.4rem;font-weight:600;">
                            <QrCode size={15} /> WhatsApp Device Pairing
                          </span>
                          <span class={`badge ${waQr.state === 'connected' ? 'good' : waQr.state === 'qr_ready' || waQr.state === 'connecting' ? 'warn' : ''}`}>
                            {waQr.state === 'connected'
                              ? 'Connected'
                              : waQr.state === 'qr_ready'
                              ? 'Scan QR'
                              : waQr.state === 'connecting'
                              ? 'Connecting…'
                              : waQr.state === 'logged_out'
                              ? 'Unlinked'
                              : 'Not paired'}
                          </span>
                        </div>
                        {#if waQr.state === 'connected'}
                          <small style="color:var(--ink-secondary);">
                            Paired with <strong>{waQr.pairedName || 'WhatsApp Device'}</strong>{waQr.pairedPhone ? ` (${waQr.pairedPhone})` : ''}. Enquiry alerts will send automatically to {enqCfg.whatsappNumber}.
                          </small>
                          <div class="chip-row">
                            <button type="button" class="btn btn-soft btn-sm" onclick={loadWaQrStatus}><RefreshCw size={13} /> Refresh Status</button>
                            <button type="button" class="btn btn-danger btn-sm" disabled={waQrBusy} onclick={logoutWaQr}>Disconnect / Unlink</button>
                          </div>
                        {:else if waQr.state === 'qr_ready' && waQr.qr}
                          <div style="display:flex;flex-direction:column;align-items:center;gap:0.625rem;padding:0.75rem;background:var(--bg-surface);border-radius:var(--radius-control);border:1px solid var(--border-subtle);">
                            <QrSvg value={waQr.qr} size={220} margin={2} />
                            <small style="text-align:center;color:var(--ink-muted);">
                              Open <strong>WhatsApp → Linked Devices → Link a Device</strong> and scan this code. Refreshes automatically.
                            </small>
                          </div>
                          <div class="chip-row">
                            <button type="button" class="btn btn-soft btn-sm" disabled={waQrBusy} onclick={startWaQrPairing}><RefreshCw size={13} /> Regenerate QR</button>
                            <button type="button" class="btn btn-sm" onclick={loadWaQrStatus}>Check Now</button>
                          </div>
                        {:else}
                          <small style="color:var(--ink-muted);">
                            Pair your WhatsApp once by scanning a QR code (uses self-hosted Baileys WebSocket — transactional alerts only, no bulk blasting).
                            {#if waQr.lastError}<br /><span style="color:var(--status-danger);">{waQr.lastError}</span>{/if}
                          </small>
                          <div class="chip-row">
                            <button type="button" class="btn btn-primary btn-sm" disabled={waQrBusy} onclick={startWaQrPairing}>
                              <QrCode size={13} /> {waQrBusy ? 'Starting…' : 'Generate Pairing QR'}
                            </button>
                            <button type="button" class="btn btn-soft btn-sm" onclick={loadWaQrStatus}><RefreshCw size={13} /> Refresh</button>
                          </div>
                        {/if}
                      </div>
                    {:else if enqCfg.provider === 'meta_cloud'}
                      <div class="form-row">
                        <label class="field">Phone Number ID<input bind:value={enqCfg.phoneNumberId} placeholder="123456789012345" /></label>
                        <label class="field">
                          Access Token {enqCfg.hasAccessToken ? `(saved ${enqCfg.accessTokenHint})` : ''}
                          <input type="password" bind:value={enqCfg.accessToken} placeholder="Leave blank to keep existing" />
                        </label>
                      </div>
                      <label class="field">
                        Webhook Verify Token {enqCfg.hasVerifyToken ? '(saved)' : ''}
                        <input type="password" bind:value={enqCfg.webhookVerifyToken} placeholder="Custom verify secret" />
                      </label>
                    {:else if enqCfg.provider === 'webhook'}
                      <label class="field">Webhook POST URL<input bind:value={enqCfg.webhookUrl} placeholder="https://hooks.example.com/whatsapp-enquiry" /></label>
                    {/if}
                    <label class="field">
                      Welcome Reply Template
                      <textarea rows="3" bind:value={enqCfg.welcomeTemplate}></textarea>
                    </label>

                    <div class="soft-panel" style="display:flex;flex-direction:column;gap:0.75rem;">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                        <span style="display:inline-flex;align-items:center;gap:0.4rem;font-weight:600;">
                          <ImageIcon size={15} /> Dynamic WhatsApp Alert &amp; Image Card
                        </span>
                        <div class="chip-row" role="group" aria-label="WhatsApp alert format">
                          <button
                            type="button"
                            class={`chip ${enqCfg.waAlertFormat === 'image_card' ? 'active' : ''}`}
                            onclick={() => (enqCfg.waAlertFormat = 'image_card')}
                          >Image Card + Caption</button>
                          <button
                            type="button"
                            class={`chip ${enqCfg.waAlertFormat === 'text' ? 'active' : ''}`}
                            onclick={() => (enqCfg.waAlertFormat = 'text')}
                          >Text Only</button>
                        </div>
                      </div>
                      {#if enqCfg.waAlertFormat === 'image_card'}
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                          <small style="color:var(--muted);">PNG Dashboard Card Theme (uses your school's accent hex &amp; live lead counts):</small>
                          <div class="chip-row" role="group" aria-label="WhatsApp PNG card theme">
                            <button type="button" class={`chip ${enqCfg.waCardTheme === 'match' ? 'active' : ''}`} onclick={() => (enqCfg.waCardTheme = 'match')}>Match Email</button>
                            <button type="button" class={`chip ${enqCfg.waCardTheme === 'light' ? 'active' : ''}`} onclick={() => (enqCfg.waCardTheme = 'light')}>☀ Light</button>
                            <button type="button" class={`chip ${enqCfg.waCardTheme === 'dark' ? 'active' : ''}`} onclick={() => (enqCfg.waCardTheme = 'dark')}>☾ Dark</button>
                          </div>
                        </div>
                      {/if}
                      <label class="field">
                        WhatsApp Owner Alert / Caption Template
                        <textarea
                          rows="5"
                          class="mono"
                          style="font-size:0.78rem;"
                          maxlength={1024}
                          bind:value={enqCfg.waOwnerTemplate}
                        ></textarea>
                      </label>
                      <div>
                        <small style="display:block;color:var(--muted);margin-bottom:0.35rem;">
                          Tap to insert placeholder (supports WhatsApp <code>*bold*</code> and <code>_italic_</code>):
                        </small>
                        <div class="chip-row">
                          {#each WA_PLACEHOLDERS as tok (tok)}
                            <button
                              type="button"
                              class="chip mono"
                              style="font-size:0.7rem;"
                              onclick={() => insertWaPlaceholder(tok)}
                            >{tok}</button>
                          {/each}
                        </div>
                      </div>
                      <div class="wa-bubble-preview">
                        {#if enqCfg.waAlertFormat === 'image_card'}
                          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.45rem;">
                            <small style="font-weight:600;color:var(--ink-secondary);">Rendered WhatsApp PNG Card</small>
                            <button type="button" class="btn btn-soft btn-sm" disabled={waPreviewBusy} onclick={loadWaCardPreview}>
                              <ImageIcon size={13} /> {waPreviewBusy ? 'Rendering…' : waPreviewUrl ? 'Refresh PNG Preview' : 'Preview Real PNG'}
                            </button>
                          </div>
                          {#if waPreviewError}
                            <small style="color:var(--status-danger);display:block;margin-bottom:0.4rem;">{waPreviewError}</small>
                          {/if}
                          {#if waPreviewUrl}
                            <img
                              src={waPreviewUrl}
                              alt="Live rendered WhatsApp enquiry dashboard card"
                              class="wa-png-preview"
                            />
                          {/if}
                        {/if}
                        <pre class="wa-caption-text">{waCaptionPreview}</pre>
                      </div>
                    </div>

                    <div class="soft-panel" style="display:flex;flex-direction:column;gap:0.75rem;">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                        <span style="display:inline-flex;align-items:center;gap:0.4rem;font-weight:600;">
                          <Mail size={15} /> Dynamic Dashboard Email Template
                        </span>
                        <div class="chip-row" role="group" aria-label="Email card theme">
                          <button
                            type="button"
                            class={`chip ${enqCfg.emailCardTheme === 'light' ? 'active' : ''}`}
                            onclick={() => (enqCfg.emailCardTheme = 'light')}
                          >☀ Light Mist</button>
                          <button
                            type="button"
                            class={`chip ${enqCfg.emailCardTheme === 'dark' ? 'active' : ''}`}
                            onclick={() => (enqCfg.emailCardTheme = 'dark')}
                          >☾ Dark Dusk</button>
                        </div>
                      </div>
                      <label class="field">
                        Email Subject Template
                        <input
                          bind:value={enqCfg.emailSubjectTemplate}
                          maxlength={200}
                          onfocus={() => (activeTemplateField = 'subject')}
                          placeholder={'New Enquiry [{{applicationNo}}] — {{guardianName}} · {{brandName}}'}
                        />
                      </label>
                      <div class="form-row">
                        <label class="field">
                          Card Title
                          <input
                            bind:value={enqCfg.emailCardTitle}
                            maxlength={120}
                            onfocus={() => (activeTemplateField = 'title')}
                            placeholder="New Website Enquiry"
                          />
                        </label>
                        <label class="field">
                          Footer Note
                          <input
                            bind:value={enqCfg.emailFooterNote}
                            maxlength={240}
                            onfocus={() => (activeTemplateField = 'footer')}
                            placeholder="Sent automatically from your Jananvarta School OS Enquiry Console."
                          />
                        </label>
                      </div>
                      <div>
                        <small style="display:block;color:var(--muted);margin-bottom:0.35rem;">
                          Click a placeholder to insert into <strong>{activeTemplateField}</strong>:
                        </small>
                        <div class="chip-row">
                          {#each EMAIL_PLACEHOLDERS as tok (tok)}
                            <button
                              type="button"
                              class="chip mono"
                              style="font-size:0.7rem;"
                              onclick={() => insertPlaceholder(tok)}
                            >{tok}</button>
                          {/each}
                        </div>
                      </div>

                      <!-- Live Themed Dashboard Email Preview -->
                      <div
                        class={`em-preview ${emailPreviewDark ? 'is-dark' : ''}`}
                        style={`--em-accent: ${emailPreviewAccent};`}
                        aria-label="Live enquiry dashboard email preview"
                      >
                        <div class="em-prev-subject">
                          <span>Subject:</span>
                          <strong>{emailPreviewSubject}</strong>
                        </div>
                        <div class="em-prev-card">
                          <div class="em-prev-head">
                            <div>
                              <span class="em-prev-badge">HOMEPAGE LEAD</span>
                              <h4>{emailPreviewTitle}</h4>
                              <small>{getSiteSettings(tenantState.value).homepage?.brandName || tenantState.value?.schoolName || 'Jananvarta'} · ADM-2026-104</small>
                            </div>
                          </div>
                          <div class="em-prev-stats">
                            <div><span>Total Leads</span><strong>{emailPreviewTotal}</strong></div>
                            <div><span>Web Leads</span><strong>{emailPreviewWeb}</strong></div>
                            <div><span>Pending</span><strong>{emailPreviewPending}</strong></div>
                          </div>
                          <div class="em-prev-grid">
                            <div><span>Guardian</span><strong>Smt. Kavitha Rao</strong></div>
                            <div><span>Student</span><strong>Aarav Rao</strong></div>
                            <div><span>Phone</span><strong>+91 98490 12345</strong></div>
                            <div><span>Source</span><strong>Homepage</strong></div>
                          </div>
                          <div class="em-prev-notes">
                            Interested in Class 6 hostel admission &amp; bus pickup.
                          </div>
                          <div class="em-prev-ctas">
                            <span class="em-cta-solid">Reply on WhatsApp ↗</span>
                            <span class="em-cta-ghost">Call Visitor</span>
                            <span class="em-cta-ghost">Open Admin Inbox →</span>
                          </div>
                          <div class="em-prev-foot">{emailPreviewFooter}</div>
                        </div>
                      </div>
                    </div>

                    {#if enqTestResult}
                      <div class="role-info-banner" style={enqTestResult.ok ? '' : 'border-color: var(--status-danger);'}>
                        <strong>{enqTestResult.ok ? 'Test Alert Dispatched' : 'Check Config'}</strong>
                        <small>{enqTestResult.message}</small>
                      </div>
                    {/if}
                    <div class="chip-row">
                      <button type="submit" class="btn btn-primary" disabled={enqBusy}>{enqBusy ? 'Saving…' : 'Save Alert & WhatsApp Config'}</button>
                      <button type="button" class="btn btn-soft" disabled={enqBusy} onclick={testEnquiryWhatsapp}>Test Email &amp; WhatsApp</button>
                    </div>
                  </form>

                  <div style="margin-top: 1.25rem; padding-top: 1.25rem; border-top: 1px solid var(--border-subtle);">
                    <div class="card-header" style="margin-bottom: 0.75rem;">
                      <div>
                        <h4 style="margin: 0; display:inline-flex; align-items:center; gap:0.4rem;"><Mail size={15} /> Direct Email Setup (Gmail / SMTP)</h4>
                        <small style="color: var(--muted); display:block;">No Google Workspace or own mail server needed — a free <code>@gmail.com</code> works with a 16-char Google App Password (or use Brevo free SMTP: <code>smtp-relay.brevo.com:587</code>).</small>
                      </div>
                      <span class={`badge ${smtpConfigured && smtpEnabled ? 'good' : 'warn'}`}>
                        {smtpConfigured && smtpEnabled ? 'Live (SMTP Ready)' : 'Sandbox (Not Sending)'}
                      </span>
                    </div>
                    <form class="list" style="gap: 0.65rem;" onsubmit={saveSmtpSettings}>
                      <label class="list-item" style="cursor:pointer;">
                        <span><strong>Enable Direct Email Delivery</strong><small>Send owner enquiry alerts &amp; optional visitor receipts live</small></span>
                        <input type="checkbox" bind:checked={smtpEnabled} />
                      </label>
                      <div class="chip-row">
                        <button type="button" class="btn btn-soft btn-sm" onclick={applyGmailPreset}>Use Gmail Preset</button>
                      </div>
                      <div class="form-row">
                        <label class="field">SMTP Host<input required bind:value={smtpHost} placeholder="smtp.gmail.com" /></label>
                        <label class="field">Port<input type="number" min="1" max="65535" required bind:value={smtpPort} /></label>
                      </div>
                      <label style="display:inline-flex;align-items:center;gap:0.5rem;cursor:pointer;font-size:0.82rem;color:var(--ink-secondary);">
                        <input type="checkbox" bind:checked={smtpSecure} /> Use direct TLS (port 465; leave off for STARTTLS port 587)
                      </label>
                      <div class="form-row">
                        <label class="field">SMTP Username / Gmail<input required bind:value={smtpUser} placeholder="juthi.rao.97@gmail.com" /></label>
                        <label class="field">
                          App Password {smtpHasPass ? '(saved)' : ''}
                          <input type="password" bind:value={smtpPass} placeholder={smtpHasPass ? 'Leave blank to keep existing' : '16-char Google App Password'} autocomplete="new-password" />
                        </label>
                      </div>
                      <label class="field">From Address<input bind:value={smtpFrom} placeholder="juthi.rao.97@gmail.com" /></label>
                      <div class="form-row" style="align-items:end;">
                        <label class="field">Test Recipient Email<input type="email" bind:value={smtpTestTo} placeholder="juthi.rao.97@gmail.com" /></label>
                        <button type="button" class="btn btn-soft" disabled={smtpTestBusy} onclick={sendSmtpTest}>
                          {smtpTestBusy ? 'Sending…' : 'Send Test Email'}
                        </button>
                      </div>
                      {#if smtpResult}
                        <div class="role-info-banner" style={smtpResult.status === 'sent' ? '' : smtpResult.status === 'sandbox' ? '' : 'border-color: var(--status-danger);'}>
                          <strong>
                            {smtpResult.status === 'sent'
                              ? `Email Sent to ${smtpResult.recipient}`
                              : smtpResult.status === 'sandbox'
                              ? 'Still in Sandbox Mode'
                              : `Email Failed (${smtpResult.status})`}
                          </strong>
                          <small>
                            {smtpResult.status === 'sent'
                              ? `Ref: ${smtpResult.providerRef || 'SMTP accepted'}`
                              : smtpResult.errorMessage || 'Save Host, Gmail address, and 16-char App Password, then test again.'}
                          </small>
                        </div>
                      {/if}
                      <div class="chip-row">
                        <button type="submit" class="btn btn-primary" disabled={smtpBusy}>{smtpBusy ? 'Saving…' : 'Save SMTP Settings'}</button>
                      </div>
                    </form>
                  </div>
                </section>

                <section class="card">
                  <div class="card-header">
                    <div>
                      <h3 style="margin: 0;">Live Enquiry Inbox ({filteredEnquiries.length})</h3>
                      <small style="color: var(--muted);">Submissions from the homepage #enquiry form &amp; walk-ins.</small>
                    </div>
                    <div class="chip-row">
                      {#each ['All', 'Homepage', 'Walk-in'] as src}
                        <button
                          type="button"
                          class={`chip ${enqSourceFilter === src ? 'active' : ''}`}
                          onclick={() => (enqSourceFilter = src as 'All' | 'Homepage' | 'Walk-in')}
                        >{src}</button>
                      {/each}
                      <button type="button" class="btn btn-soft btn-sm" disabled={enqLoading} onclick={loadEnquiryConsole}>
                        <RefreshCw size={13} /> Refresh
                      </button>
                    </div>
                  </div>
                  {#if filteredEnquiries.length}
                    <div class="list" style="max-height: 48rem; overflow-y: auto; padding-right: 0.25rem;">
                      {#each filteredEnquiries as enq (enq.id)}
                        {@const replyMsg = (enqCfg.welcomeTemplate || 'Namaste {{guardianName}}!')
                          .replaceAll('{{guardianName}}', enq.guardianName || '')
                          .replaceAll('{{studentName}}', enq.studentName || '')}
                        <div class="list-item" style="align-items: flex-start;">
                          <div>
                            <strong>{enq.guardianName} · {enq.studentName}</strong>
                            <small><code>{enq.applicationNo}</code> · {enq.source || 'Homepage'} · {enq.guardianPhone}{enq.guardianEmail ? ` · ${enq.guardianEmail}` : ''}</small>
                            {#if enq.notes}<small>{enq.notes}</small>{/if}
                          </div>
                          <div class="chip-row">
                            <select
                              value={enq.stage}
                              aria-label="Enquiry stage"
                              style="height: 2rem; font-size: 0.78rem; padding: 0 0.5rem;"
                              onchange={(e) => updateEnquiryStage(enq.id, (e.target as HTMLSelectElement).value)}
                            >
                              {#each ['Enquiry', 'Document Check', 'Assessment', 'Offered', 'Enrolled', 'Waitlisted', 'Declined'] as st}
                                <option value={st}>{st}</option>
                              {/each}
                            </select>
                            <a
                              class="btn btn-soft btn-sm"
                              href={whatsappShareUrl(replyMsg, enq.guardianPhone)}
                              target="_blank"
                              rel="noopener"
                            >WhatsApp ↗</a>
                            <button type="button" class="btn btn-danger btn-sm" onclick={() => deleteEnquiry(enq.id)}>
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      {/each}
                    </div>
                  {:else}
                    <EmptyState title="No enquiries yet" hint="Homepage callback submissions will appear here immediately." />
                  {/if}
                </section>
              </div>

            {:else if tab === 'homepage'}
              <HomepageEditorPanel />

            {:else if tab === 'system'}
              <AdminCloudPanel {user} />

            {:else if tab === 'audit'}
              <section class="card">
                <div class="card-header">
                  <div>
                    <h3 style="margin: 0;">Authentication &amp; Admin Audit Log</h3>
                    <small style="color: var(--muted);">Recent sign-ins, branch changes, role updates, and imports.</small>
                  </div>
                  <div class="chip-row">
                    <input
                      placeholder="Filter username, role, action…"
                      bind:value={auditFilter}
                      style="padding: 6px 10px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--surface-subtle); min-width: 210px;"
                    />
                    <button type="button" class="btn btn-soft btn-sm" disabled={auditLoading} onclick={loadAudit}>
                      <RefreshCw size={13} /> Refresh
                    </button>
                  </div>
                </div>

                {#if auditLoading}
                  <div class="skeleton" style="height: 180px;"></div>
                {:else if filteredAudit.length}
                  <div class="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Timestamp</th>
                          <th>Username</th>
                          <th>Role</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {#each filteredAudit as log, idx (`${log.id ?? idx}-${log.createdAt}`)}
                          <tr>
                            <td><small class="mono">{formatDateTime(log.createdAt)}</small></td>
                            <td><code class="mono">{log.username}</code></td>
                            <td><span class={`badge ${roleBadgeClass(log.role)}`}>{log.role}</span></td>
                            <td><code class="mono" style="color: var(--text-strong);">{log.action}</code></td>
                          </tr>
                        {/each}
                      </tbody>
                    </table>
                  </div>
                {:else}
                  <EmptyState title="No audit events found" hint="Try clearing the filter or performing an admin action." />
                {/if}
              </section>
            {/if}
          </div>
        {/key}
      {/if}
    {/if}
  {/snippet}
</SchoolShell>

<ConfirmDialog
  open={Boolean(confirmBranch)}
  danger={true}
  busy={confirmBranchBusy}
  title={confirmBranch?.hard ? 'Delete school permanently?' : 'Deactivate school branch?'}
  message={confirmBranch?.hard
    ? `This permanently deletes "${confirmBranch.branch.schoolName}" (${confirmBranch.branch.id}) and cannot be undone.`
    : `Deactivate "${confirmBranch?.branch.schoolName || ''}" (${confirmBranch?.branch.id || ''})? Its public homepage will stop responding until reactivated.`}
  confirmLabel={confirmBranch?.hard ? 'Delete Permanently' : 'Deactivate'}
  onConfirm={executeBranchDelete}
  onCancel={() => {
    if (!confirmBranchBusy) confirmBranch = null;
  }}
/>

<style>
  .em-preview {
    --em-bg: #E9EEF2;
    --em-card: #FFFFFF;
    --em-well: #F4F7FA;
    --em-ink: #1C2630;
    --em-muted: #5C6B79;
    --em-border: rgba(118, 137, 156, 0.28);
    background: var(--em-bg);
    border: 1px solid var(--em-border);
    border-radius: var(--radius-control);
    padding: 0.75rem;
    color: var(--em-ink);
  }

  .em-preview.is-dark {
    --em-bg: #0F141A;
    --em-card: #1A212B;
    --em-well: #121821;
    --em-ink: #EDF2F7;
    --em-muted: #9FB0C2;
    --em-border: rgba(180, 200, 218, 0.16);
  }

  .em-prev-subject {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    font-size: 0.72rem;
    margin-bottom: 0.6rem;
    color: var(--em-muted);
  }

  .em-prev-subject strong {
    color: var(--em-ink);
  }

  .em-prev-card {
    background: var(--em-card);
    border: 1px solid var(--em-border);
    border-top: 4px solid var(--em-accent);
    border-radius: 12px;
    padding: 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .em-prev-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .em-prev-badge {
    display: inline-block;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    padding: 0.15rem 0.45rem;
    border-radius: 999px;
    background: var(--em-accent);
    color: #F7FAFC;
    margin-bottom: 0.35rem;
  }

  .em-prev-head h4 {
    margin: 0;
    font-size: 0.96rem;
    color: var(--em-ink);
  }

  .em-prev-head small {
    color: var(--em-muted);
    font-size: 0.72rem;
  }

  .em-prev-stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.45rem;
  }

  .em-prev-stats > div {
    background: var(--em-well);
    border: 1px solid var(--em-border);
    border-radius: 8px;
    padding: 0.45rem 0.55rem;
    display: flex;
    flex-direction: column;
  }

  .em-prev-stats span {
    font-size: 0.62rem;
    color: var(--em-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .em-prev-stats strong {
    font-size: 0.95rem;
    color: var(--em-ink);
  }

  .em-prev-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.45rem;
  }

  @media (max-width: 520px) {
    .em-prev-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .em-prev-grid > div {
    background: var(--em-well);
    border: 1px solid var(--em-border);
    border-radius: 8px;
    padding: 0.4rem 0.55rem;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .em-prev-grid span {
    font-size: 0.6rem;
    color: var(--em-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .em-prev-grid strong {
    font-size: 0.78rem;
    color: var(--em-ink);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .em-prev-notes {
    background: var(--em-well);
    border-left: 3px solid var(--em-accent);
    border-radius: 6px;
    padding: 0.5rem 0.65rem;
    font-size: 0.74rem;
    color: var(--em-ink);
  }

  .em-prev-ctas {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .em-cta-solid {
    font-size: 0.68rem;
    font-weight: 600;
    padding: 0.35rem 0.65rem;
    border-radius: 7px;
    background: var(--em-accent);
    color: #F7FAFC;
  }

  .em-cta-ghost {
    font-size: 0.68rem;
    font-weight: 600;
    padding: 0.35rem 0.65rem;
    border-radius: 7px;
    border: 1px solid var(--em-border);
    color: var(--em-ink);
    background: var(--em-well);
  }

  .em-prev-foot {
    border-top: 1px solid var(--em-border);
    padding-top: 0.5rem;
    font-size: 0.66rem;
    color: var(--em-muted);
  }

  .wa-bubble-preview {
    background: color-mix(in srgb, var(--status-success) 9%, var(--bg-surface));
    border: 1px solid color-mix(in srgb, var(--status-success) 26%, var(--border-subtle));
    border-radius: 12px;
    padding: 0.7rem;
  }

  .wa-png-preview {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 10px;
    border: 1px solid var(--border-subtle);
    margin-bottom: 0.55rem;
  }

  .wa-caption-text {
    margin: 0;
    font-family: var(--font-sans);
    font-size: 0.76rem;
    line-height: 1.48;
    color: var(--ink-primary);
    white-space: pre-wrap;
    word-break: break-word;
  }
</style>

<script lang="ts">
  import {
    Activity,
    BarChart3,
    CheckCircle2,
    FileText,
    Mail,
    MessageSquare,
    Plus,
    RefreshCw,
    ShieldCheck,
    Smartphone,
    Sparkles,
    Trash2
  } from '@lucide/svelte';
  import { readTabParam, selectTab } from '#lib/tabs.svelte';

  const COMMS_TABS = ['notices', 'messages', 'alerts', 'templates', 'routing', 'consent', 'analytics'] as const;
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import AreaChart from '#lib/components/charts/AreaChart.svelte';
  import { apiFetch, showToast, tr, whatsappShareUrl, type UserProfile } from '#lib/school.svelte';

  type CommsTab = 'notices' | 'messages' | 'alerts' | 'templates' | 'routing' | 'consent' | 'analytics';

  interface MessageTemplate {
    id: number;
    eventKey: string;
    channel: 'email' | 'whatsapp' | 'sms';
    lang: 'en' | 'te' | 'ur';
    name: string;
    body: string;
    subject?: string;
    waTemplateName?: string;
    dltTemplateId?: string;
    updatedBy?: string;
    updatedAt?: string;
  }

  interface RoutingRow {
    eventKey: string;
    channels: string[];
    enabled: boolean;
    updatedBy?: string;
    updatedAt?: string;
  }

  interface ConsentRow {
    id?: number;
    studentId: string;
    channel: 'email' | 'whatsapp' | 'sms';
    optedIn: boolean;
    lang: 'en' | 'te' | 'ur';
    guardianPhone?: string;
    email?: string;
    updatedAt?: string;
  }

  interface AnalyticsChannelRow {
    channel: string;
    total: number;
    sent: number;
    sandbox: number;
    failed: number;
    skipped: number;
  }

  interface AnalyticsDayRow {
    day: string;
    total: number;
    sent?: number;
    sandbox?: number;
    failed?: number;
    skipped?: number;
  }

  interface DeliveryAnalytics {
    total: number;
    byStatus: { sent: number; sandbox: number; failed: number; skipped: number };
    byChannel: AnalyticsChannelRow[];
    days: AnalyticsDayRow[];
    successRate: number;
  }

  const ROUTING_CHANNELS = ['in_app', 'email', 'whatsapp', 'sms'] as const;
  const EVENT_KEY_SUGGESTIONS = [
    'attendance_absent',
    'fee_due',
    'fee_receipt',
    'hall_ticket',
    'bus_delay',
    'hostel_outpass',
    'notice',
    'ptm',
    'principal_digest'
  ];

  // Admin is a group-level super-role and passes every Principal/Staff guard.
  function hasRole(u: UserProfile | null, ...roles: string[]): boolean {
    if (!u) return false;
    const role = u.role as string;
    return role === 'Admin' || roles.includes(role);
  }

  let tab = $state<CommsTab>('notices');
  let loading = $state(true);
  let loadError = $state('');
  let notices = $state<any[]>([]);
  let messages = $state<any[]>([]);
  let users = $state<UserProfile[]>([]);
  let deliveries = $state<any[]>([]);
  let deliverySum = $state({ sent: 0, sandbox: 0, failed: 0, skipped: 0 });
  let channels = $state<Record<string, any>>({});
  let rules = $state<any[]>([]);
  let runningRule = $state('');

  // Templates state
  let templates = $state<MessageTemplate[]>([]);
  let tplFilterChannel = $state('');
  let tplFilterLang = $state('');
  let tplSearch = $state('');
  let tplSaving = $state(false);
  let tplDeletingId = $state<number | null>(null);
  let tplForm = $state({
    eventKey: 'attendance_absent',
    channel: 'whatsapp' as 'email' | 'whatsapp' | 'sms',
    lang: 'en' as 'en' | 'te' | 'ur',
    name: '',
    subject: '',
    body: '',
    waTemplateName: '',
    dltTemplateId: ''
  });

  // Routing state
  let routing = $state<RoutingRow[]>([]);
  let routingBusyKey = $state('');

  // Consent state
  let consentRows = $state<ConsentRow[]>([]);
  let consentSaving = $state(false);
  let consentForm = $state({
    studentId: '',
    channel: 'whatsapp' as 'email' | 'whatsapp' | 'sms',
    optedIn: true,
    lang: 'en' as 'en' | 'te' | 'ur',
    guardianPhone: '',
    email: ''
  });

  // Analytics state
  let analytics = $state<DeliveryAnalytics>({
    total: 0,
    byStatus: { sent: 0, sandbox: 0, failed: 0, skipped: 0 },
    byChannel: [],
    days: [],
    successRate: 0
  });

  $effect(() => {
    const t = readTabParam(COMMS_TABS, 'notices');
    if (t) tab = t;
  });

  let noticeOpen = $state(false);
  let noticeForm = $state({ title: '', target: 'All', message: '' });
  let noticeToDelete = $state<any | null>(null);
  let noticeDeleting = $state(false);

  const NOTICE_QUICK_TEMPLATES = [
    {
      label: 'Rain Holiday',
      labelTe: 'వర్ష సెలవు',
      title: 'Rain Holiday Tomorrow / రేపు వర్ష సెలవు',
      target: 'All',
      message:
        'Dear Parents & Students, due to heavy rain, the school will remain closed tomorrow for all classes. Stay safe.\nప్రియమైన తల్లిదండ్రులు మరియు విద్యార్థులకు, భారీ వర్షం కారణంగా రేపు పాఠశాలకు సెలవు. జాగ్రత్తగా ఉండండి.'
    },
    {
      label: 'Bus Delay',
      labelTe: 'బస్ ఆలస్యం',
      title: 'Morning Bus Delay / ఉదయం బస్ ఆలస్యం',
      target: 'All',
      message:
        "Dear Parents, this morning's school bus is running about 15 minutes late due to traffic. Please plan accordingly.\nప్రియమైన తల్లిదండ్రులకు, ఈ ఉదయం పాఠశాల బస్సు ట్రాఫిక్ కారణంగా సుమారు 15 నిమిషాలు ఆలస్యంగా నడుస్తోంది."
    },
    {
      label: 'Fee Reminder',
      labelTe: 'ఫీజు రిమైండర్',
      title: 'Term Fee Reminder / టర్మ్ ఫీజు రిమైండర్',
      target: 'Parents',
      message:
        'Dear Parents, kindly pay the current term school fees before the 10th to avoid late charges. Contact the accounts office for assistance.\nప్రియమైన తల్లిదండ్రులు, ఆలస్య రుసుము నివారించడానికి ఈ నెల 10వ తేదీలోపు టర్మ్ ఫీజు చెల్లించగలరు.'
    },
    {
      label: 'PTM Tomorrow',
      labelTe: 'రేపు PTM',
      title: 'Parent-Teacher Meeting Tomorrow / రేపు తల్లిదండ్రుల-ఉపాధ్యాయ సమావేశం',
      target: 'Parents',
      message:
        'Dear Parents, the Parent-Teacher Meeting is scheduled tomorrow from 10:00 AM to 1:00 PM. Please attend with your child to review progress.\nప్రియమైన తల్లిదండ్రులు, రేపు ఉదయం 10:00 నుండి మధ్యాహ్నం 1:00 వరకు తల్లిదండ్రుల-ఉపాధ్యాయ సమావేశం జరుగుతుంది.'
    }
  ];

  function applyNoticeTemplate(tpl: (typeof NOTICE_QUICK_TEMPLATES)[number]) {
    noticeForm = { title: tpl.title, target: tpl.target, message: tpl.message };
  }

  let msgOpen = $state(false);
  let msgForm = $state({ recipientUsername: '', recipientRole: 'Teacher', subject: '', body: '' });

  let alertOpen = $state(false);
  let alertForm = $state({
    title: '',
    message: '',
    targetRole: 'Parent',
    studentId: '',
    chInApp: true,
    chEmail: true,
    chWhatsapp: true,
    chSms: true
  });

  let cfgOpen = $state(false);
  let cfgChannel = $state<'email' | 'whatsapp' | 'sms'>('email');
  let cfgEnabled = $state(true);
  let cfgProvider = $state('smtp');
  let cfgFields = $state<Record<string, any>>({});
  let testRecipient = $state('');
  let testing = $state(false);

  async function loadAll(u?: UserProfile) {
    loading = true;
    loadError = '';
    try {
      const canAlerts = u ? hasRole(u, 'Principal', 'Teacher', 'Staff', 'Accountant') : false;
      const canRouteConsent = u ? hasRole(u, 'Principal', 'Staff', 'Accountant') : false;
      const [nRes, mRes, uRes, dRes, cRes, rRes, tplRes, rtRes, csRes, anRes] = await Promise.all([
        apiFetch('/api/comms/notices'),
        apiFetch('/api/comms/messages'),
        apiFetch('/api/auth/users').catch(() => ({ users: [] })),
        canAlerts ? apiFetch('/api/notify/deliveries').catch(() => ({ deliveries: [], summary: {} })) : Promise.resolve({ deliveries: [], summary: {} }),
        canAlerts ? apiFetch('/api/notify/channels/config').catch(() => ({ channels: {} })) : Promise.resolve({ channels: {} }),
        canAlerts ? apiFetch('/api/notify/automation/rules').catch(() => ({ rules: [] })) : Promise.resolve({ rules: [] }),
        canAlerts ? apiFetch<{ templates?: MessageTemplate[] }>('/api/notify/templates').catch(() => ({ templates: [] })) : Promise.resolve({ templates: [] }),
        canRouteConsent ? apiFetch<{ routing?: RoutingRow[] }>('/api/notify/routing').catch(() => ({ routing: [] })) : Promise.resolve({ routing: [] }),
        canRouteConsent ? apiFetch<{ consent?: ConsentRow[] }>('/api/notify/consent').catch(() => ({ consent: [] })) : Promise.resolve({ consent: [] }),
        canAlerts
          ? apiFetch<{
              total?: number;
              byStatus?: { sent: number; sandbox: number; failed: number; skipped: number };
              byChannel?: AnalyticsChannelRow[];
              days?: AnalyticsDayRow[];
              last7Days?: AnalyticsDayRow[];
              successRate?: number;
            }>('/api/notify/deliveries/analytics').catch(() => null)
          : Promise.resolve(null)
      ]);
      notices = nRes.notices || [];
      messages = mRes.messages || [];
      deliveries = dRes.deliveries || [];
      deliverySum = dRes.summary || { sent: 0, sandbox: 0, failed: 0, skipped: 0 };
      channels = cRes.channels || {};
      rules = rRes.rules || [];
      templates = tplRes.templates || [];
      routing = rtRes.routing || [];
      consentRows = csRes.consent || [];
      if (anRes) {
        analytics = {
          total: Number(anRes.total || 0),
          byStatus: {
            sent: Number(anRes.byStatus?.sent || 0),
            sandbox: Number(anRes.byStatus?.sandbox || 0),
            failed: Number(anRes.byStatus?.failed || 0),
            skipped: Number(anRes.byStatus?.skipped || 0)
          },
          byChannel: anRes.byChannel || [],
          days: anRes.last7Days || anRes.days || [],
          successRate: Number(anRes.successRate || 0)
        };
      }
      const uList = (uRes.users || []).filter((x: UserProfile) => x.username !== u?.username);
      users = uList;
      if (!msgForm.recipientUsername && uList[0]) {
        msgForm.recipientUsername = uList[0].username;
        msgForm.recipientRole = uList[0].role;
      }
    } catch (err: any) {
      loadError = err?.message || 'Could not load notices and messages';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  function channelBadgeClass(ch: string): string {
    if (ch === 'whatsapp') return 'good';
    if (ch === 'sms') return 'warn';
    if (ch === 'email') return 'info';
    return '';
  }

  function editTemplate(tpl: MessageTemplate) {
    tplForm = {
      eventKey: tpl.eventKey,
      channel: tpl.channel,
      lang: tpl.lang,
      name: tpl.name,
      subject: tpl.subject || '',
      body: tpl.body,
      waTemplateName: tpl.waTemplateName || '',
      dltTemplateId: tpl.dltTemplateId || ''
    };
  }

  function resetTemplateForm() {
    tplForm = {
      eventKey: 'attendance_absent',
      channel: 'whatsapp',
      lang: 'en',
      name: '',
      subject: '',
      body: '',
      waTemplateName: '',
      dltTemplateId: ''
    };
  }

  async function saveTemplate(e: Event, user: UserProfile) {
    e.preventDefault();
    if (!tplForm.eventKey.trim() || !tplForm.name.trim() || !tplForm.body.trim()) {
      showToast('Event key, template name, and body are required', true);
      return;
    }
    tplSaving = true;
    try {
      await apiFetch('/api/notify/templates', {
        method: 'POST',
        body: JSON.stringify({
          eventKey: tplForm.eventKey.trim(),
          channel: tplForm.channel,
          lang: tplForm.lang,
          name: tplForm.name.trim(),
          subject: tplForm.subject.trim(),
          body: tplForm.body,
          waTemplateName: tplForm.waTemplateName.trim(),
          dltTemplateId: tplForm.dltTemplateId.trim()
        })
      });
      showToast(`Saved template "${tplForm.name.trim()}"`);
      await loadAll(user);
    } catch (err: any) {
      showToast(err?.message || 'Could not save template', true);
    } finally {
      tplSaving = false;
    }
  }

  async function deleteTemplate(tpl: MessageTemplate, user: UserProfile) {
    const ok = window.confirm(`Delete template "${tpl.name}" (${tpl.eventKey} · ${tpl.channel} · ${tpl.lang})?`);
    if (!ok) return;
    tplDeletingId = tpl.id;
    try {
      await apiFetch(`/api/notify/templates/${encodeURIComponent(String(tpl.id))}`, { method: 'DELETE' });
      showToast(`Deleted template "${tpl.name}"`);
      await loadAll(user);
    } catch (err: any) {
      showToast(err?.message || 'Could not delete template', true);
    } finally {
      tplDeletingId = null;
    }
  }

  async function updateRoutingRow(row: RoutingRow, nextChannels: string[], nextEnabled: boolean, user: UserProfile) {
    routingBusyKey = row.eventKey;
    try {
      const updated = await apiFetch<RoutingRow>(`/api/notify/routing/${encodeURIComponent(row.eventKey)}`, {
        method: 'PUT',
        body: JSON.stringify({ channels: nextChannels, enabled: nextEnabled })
      });
      routing = routing.map((r) => (r.eventKey === row.eventKey ? { ...r, ...updated } : r));
      showToast(`Updated routing for ${row.eventKey}`);
    } catch (err: any) {
      showToast(err?.message || 'Could not update routing', true);
      await loadAll(user);
    } finally {
      routingBusyKey = '';
    }
  }

  function toggleRoutingChannel(row: RoutingRow, ch: string, user: UserProfile) {
    const cur = Array.isArray(row.channels) ? row.channels : [];
    const next = cur.includes(ch) ? cur.filter((c) => c !== ch) : [...cur, ch];
    updateRoutingRow(row, next, row.enabled, user);
  }

  function editConsentRow(row: ConsentRow) {
    consentForm = {
      studentId: row.studentId,
      channel: row.channel,
      optedIn: Boolean(row.optedIn),
      lang: row.lang || 'en',
      guardianPhone: row.guardianPhone || '',
      email: row.email || ''
    };
  }

  async function saveConsent(e: Event, user: UserProfile) {
    e.preventDefault();
    if (!consentForm.studentId.trim()) {
      showToast('Student ID is required', true);
      return;
    }
    consentSaving = true;
    try {
      await apiFetch('/api/notify/consent', {
        method: 'PUT',
        body: JSON.stringify({
          studentId: consentForm.studentId.trim(),
          channel: consentForm.channel,
          optedIn: Boolean(consentForm.optedIn),
          lang: consentForm.lang,
          guardianPhone: consentForm.guardianPhone.trim(),
          email: consentForm.email.trim()
        })
      });
      showToast(`Saved ${consentForm.channel} consent for ${consentForm.studentId.trim()}`);
      await loadAll(user);
    } catch (err: any) {
      showToast(err?.message || 'Could not save consent preference', true);
    } finally {
      consentSaving = false;
    }
  }

  const filteredTemplates = $derived.by(() => {
    const q = tplSearch.trim().toLowerCase();
    return templates.filter((t) => {
      if (tplFilterChannel && t.channel !== tplFilterChannel) return false;
      if (tplFilterLang && t.lang !== tplFilterLang) return false;
      if (!q) return true;
      return (
        t.eventKey.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q)
      );
    });
  });

  const analyticsLabels = $derived(analytics.days.map((d) => String(d.day || '').slice(5) || d.day));
  const analyticsSeries = $derived([
    { label: 'Total', color: 'var(--viz-1)', points: analytics.days.map((d) => Number(d.total || 0)) },
    { label: 'Sent live', color: 'var(--viz-2)', points: analytics.days.map((d) => Number(d.sent || 0)) },
    { label: 'Sandbox', color: 'var(--viz-3)', points: analytics.days.map((d) => Number(d.sandbox || 0)) }
  ]);
  const liveSharePct = $derived(
    analytics.total > 0 ? Math.round((analytics.byStatus.sent / analytics.total) * 1000) / 10 : 0
  );
  const sandboxSharePct = $derived(
    analytics.total > 0 ? Math.round((analytics.byStatus.sandbox / analytics.total) * 1000) / 10 : 0
  );
  const unconfiguredChannels = $derived(
    (['email', 'whatsapp', 'sms'] as const).filter((ch) => !channels[ch]?.configured)
  );

  function openChannelConfig(ch: 'email' | 'whatsapp' | 'sms') {
    cfgChannel = ch;
    const item = channels[ch] || {};
    cfgEnabled = item.enabled ?? true;
    cfgProvider = item.provider || (ch === 'email' ? 'smtp' : ch === 'whatsapp' ? 'meta-cloud-api' : 'msg91');
    const c = item.config || {};
    if (ch === 'email') {
      cfgFields = { host: c.host || '', port: c.port || 587, secure: Boolean(c.secure), user: c.user || '', pass: '', from: c.from || '' };
      testRecipient = 'rajesh.kumar@gmail.com';
    } else if (ch === 'whatsapp') {
      cfgFields = { phoneNumberId: c.phoneNumberId || '', accessToken: '', templateName: c.templateName || '', templateLang: c.templateLang || 'en', webhookUrl: c.webhookUrl || '' };
      testRecipient = '+919849020001';
    } else {
      cfgFields = { senderId: c.senderId || 'SCHLOS', dltTeId: c.dltTeId || '', flowId: c.flowId || '', apiKey: '', webhookUrl: c.webhookUrl || '' };
      testRecipient = '+919849020001';
    }
    cfgOpen = true;
  }

  async function saveChannelConfig(e: Event, user: UserProfile) {
    e.preventDefault();
    try {
      await apiFetch('/api/notify/channels/config', {
        method: 'PUT',
        body: JSON.stringify({ channel: cfgChannel, enabled: cfgEnabled, provider: cfgProvider, config: cfgFields })
      });
      cfgOpen = false;
      showToast(`${cfgChannel.toUpperCase()} settings saved`);
      await loadAll(user);
    } catch (err: any) {
      showToast(err.message, true);
    }
  }

  async function sendTestAlert(user: UserProfile) {
    if (!testRecipient.trim()) return;
    testing = true;
    try {
      const res = await apiFetch<{ delivery: any }>('/api/notify/channels/test', {
        method: 'POST',
        body: JSON.stringify({ channel: cfgChannel, recipient: testRecipient.trim() })
      });
      const st = res.delivery?.status || 'ok';
      showToast(`Test ${cfgChannel} -> ${st} (${res.delivery?.providerRef || res.delivery?.errorMessage || 'logged'})`);
      await loadAll(user);
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      testing = false;
    }
  }
</script>

<SchoolShell title={tr('Messages & Notices', 'సందేశాలు & ప్రకటనలు')} eyebrow="School Announcements · Templates · Routing · Consent · Analytics" onUser={loadAll}>
  {#snippet children(user)}
    {@const canPostNotice = hasRole(user, 'Principal', 'Teacher', 'Staff')}
    {@const canDeleteNotice = hasRole(user, 'Principal', 'Teacher')}
    {@const canAlerts = hasRole(user, 'Principal', 'Teacher', 'Staff', 'Accountant')}
    {@const canRouteConsent = hasRole(user, 'Principal', 'Staff', 'Accountant')}
    {@const canManageComms = hasRole(user, 'Principal', 'Staff')}
    {@const canEditConsent = hasRole(user, 'Principal', 'Staff', 'Parent')}
    {@const isPrincipal = hasRole(user, 'Principal')}

    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadAll(user)} />
    {/if}

    <section class="card">
      <div class="card-header">
        <div class="tabs comms-tabs">
          <div class="tab-group" role="tablist" aria-label="Messaging">
            <button type="button" class={`tab-btn ${tab === 'notices' ? 'active' : ''}`} onclick={() => selectTab('notices', 'notices')}>Notice Board ({notices.length})</button>
            <button type="button" class={`tab-btn ${tab === 'messages' ? 'active' : ''}`} onclick={() => selectTab('messages', 'notices')}>Direct Messages ({messages.length})</button>
          </div>
          {#if canAlerts}
            <span class="tab-divider" aria-hidden="true"></span>
            <span class="tab-kicker">Delivery Setup:</span>
            <div class="tab-group" role="tablist" aria-label="Delivery setup">
              <button type="button" class={`tab-btn ${tab === 'alerts' ? 'active' : ''}`} onclick={() => selectTab('alerts', 'notices')}>Alert Channels &amp; Logs ({deliveries.length})</button>
              <button type="button" class={`tab-btn ${tab === 'templates' ? 'active' : ''}`} onclick={() => selectTab('templates', 'notices')}>Templates ({templates.length})</button>
              {#if canRouteConsent}
                <button type="button" class={`tab-btn ${tab === 'routing' ? 'active' : ''}`} onclick={() => selectTab('routing', 'notices')}>Routing ({routing.length})</button>
                <button type="button" class={`tab-btn ${tab === 'consent' ? 'active' : ''}`} onclick={() => selectTab('consent', 'notices')}>Consent ({consentRows.length})</button>
              {/if}
              <button type="button" class={`tab-btn ${tab === 'analytics' ? 'active' : ''}`} onclick={() => selectTab('analytics', 'notices')}>Analytics</button>
            </div>
          {/if}
        </div>
        <div class="chip-row">
          {#if canAlerts}<button class="btn btn-soft btn-sm" type="button" onclick={() => (alertOpen = true)}>📣 Multi-Channel Alert</button>{/if}
          {#if canPostNotice}<button class="btn btn-soft btn-sm" type="button" onclick={() => (noticeOpen = true)}>+ Post Notice</button>{/if}
          <button class="btn btn-primary btn-sm" type="button" onclick={() => (msgOpen = true)}>+ Send Message</button>
        </div>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'notices'}
        <div class="list">
          {#if notices.length}
            {#each notices as n}
              <div class="list-item" style="align-items: flex-start;">
                <div>
                  <strong>{n.title}</strong> <span class="badge info">{n.target || 'All'}</span>
                  <div style="margin-top: 4px;">{n.message}</div>
                  <small>Posted by {n.author || 'Admin'} · {n.date || ''}</small>
                </div>
                {#if canDeleteNotice || canPostNotice}
                  <div class="chip-row notice-actions">
                    {#if canPostNotice}
                      <a
                        class="btn btn-soft btn-sm"
                        target="_blank"
                        rel="noopener"
                        href={whatsappShareUrl(`${n.title}\n${n.message}`)}
                      >
                        WhatsApp
                      </a>
                    {/if}
                    {#if canDeleteNotice}
                      <button class="btn btn-danger btn-sm" type="button" onclick={() => (noticeToDelete = n)}>
                        Delete
                      </button>
                    {/if}
                  </div>
                {/if}
              </div>
            {/each}
          {:else}
            <p><small>No notices posted yet.</small></p>
          {/if}
        </div>
      {:else if tab === 'messages'}
        <div class="list">
          {#if messages.length}
            {#each messages as m}
              <div class="list-item" style="align-items: flex-start;">
                <div>
                  <strong>{m.subject}</strong>
                  <div style="margin-top: 4px;">{m.body}</div>
                  <small>From <code>{m.senderUsername}</code> ({m.senderRole}) → To <code>{m.recipientUsername}</code> ({m.recipientRole})</small>
                </div>
                <span class="badge info">{m.senderUsername === user.username ? 'Sent' : 'Inbox'}</span>
              </div>
            {/each}
          {:else}
            <p><small>No direct messages in your inbox.</small></p>
          {/if}
        </div>
      {:else if tab === 'alerts' && canAlerts}
        <div class="kpi-grid" style="margin-bottom: 14px;">
          {#each ['email', 'whatsapp', 'sms'] as ch}
            {@const c = channels[ch] || {}}
            <div class="kpi-card">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <strong style="text-transform: uppercase;">{ch}</strong>
                <span class={`badge ${c.configured ? 'good' : 'warn'}`}>{c.configured ? 'Live' : 'Sandbox'}</span>
              </div>
              <div class="kpi-sub" style="margin: 6px 0;">
                Provider: <code>{c.provider || 'default'}</code> · {c.enabled ? 'Enabled' : 'Disabled'}
              </div>
              {#if isPrincipal}
                <button class="btn btn-soft btn-sm" type="button" onclick={() => openChannelConfig(ch as 'email' | 'whatsapp' | 'sms')}>
                  Configure / Test
                </button>
              {/if}
            </div>
          {/each}
          <div class="kpi-card">
            <div class="kpi-label">Delivery Audit</div>
            <div class="kpi-value" style="font-size: 20px;">{deliverySum.sent} sent · {deliverySum.sandbox} sandbox</div>
            <div class="kpi-sub">{deliverySum.failed} failed · {deliverySum.skipped} skipped</div>
          </div>
        </div>

        {#if rules.length}
          <div style="margin-bottom: 16px;">
            <div class="card-header" style="margin-bottom: 8px;">
              <div>
                <strong>Automated Daily Alert Rules</strong><br />
                <small>Scheduled digests for absences, fee reminders, and PTM notifications</small>
              </div>
              <span class="badge info">{rules.filter((r) => r.enabled).length} Active</span>
            </div>
            <div class="list">
              {#each rules as rule}
                <div class="list-item">
                  <div>
                    <strong>{rule.label}</strong> · <code>{rule.scheduleTime}</code>
                    <small>{rule.description} · Channels: {Array.isArray(rule.channels) ? rule.channels.join(', ') : 'in_app'}{rule.lastRunAt ? ` · Last run: ${String(rule.lastRunAt).slice(0, 16).replace('T', ' ')}` : ''}</small>
                  </div>
                  <div class="chip-row">
                    {#if isPrincipal}
                      <button
                        class={`chip ${rule.enabled ? 'active' : ''}`}
                        type="button"
                        onclick={async () => {
                          try {
                            await apiFetch(`/api/notify/automation/rules/${encodeURIComponent(rule.ruleKey)}`, {
                              method: 'PUT',
                              body: JSON.stringify({ enabled: !rule.enabled })
                            });
                            showToast(`${rule.label} ${!rule.enabled ? 'enabled' : 'paused'}`);
                            loadAll(user);
                          } catch (err: any) {
                            showToast(err.message, true);
                          }
                        }}
                      >
                        {rule.enabled ? 'Enabled' : 'Paused'}
                      </button>
                      <button
                        class="btn btn-soft btn-sm"
                        type="button"
                        disabled={runningRule === rule.ruleKey}
                        onclick={async () => {
                          runningRule = rule.ruleKey;
                          try {
                            await apiFetch(`/api/notify/automation/rules/${encodeURIComponent(rule.ruleKey)}/run`, { method: 'POST' });
                            showToast(`Triggered ${rule.label}`);
                            await loadAll(user);
                          } catch (err: any) {
                            showToast(err.message, true);
                          } finally {
                            runningRule = '';
                          }
                        }}
                      >
                        {runningRule === rule.ruleKey ? 'Running...' : 'Run Now'}
                      </button>
                    {:else}
                      <span class={`badge ${rule.enabled ? 'good' : 'warn'}`}>{rule.enabled ? 'Active' : 'Paused'}</span>
                    {/if}
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/if}

        <div class="table-wrap">
          <table>
            <thead><tr><th>Channel</th><th>Recipient</th><th>Status</th><th>Provider / Ref</th><th>Preview</th></tr></thead>
            <tbody>
              {#if deliveries.length}
                {#each deliveries as d}
                  <tr>
                    <td><span class="badge info" style="text-transform: uppercase;">{d.channel}</span></td>
                    <td><strong>{d.recipientName || 'Recipient'}</strong><br /><small><code>{d.recipient}</code></small></td>
                    <td><span class={`badge ${d.status === 'sent' ? 'good' : d.status === 'sandbox' ? 'warn' : d.status === 'failed' ? 'bad' : 'info'}`}>{d.status}</span></td>
                    <td><small>{d.provider}{d.providerRef ? ` · ${d.providerRef}` : ''}{d.errorMessage ? ` (${d.errorMessage})` : ''}</small></td>
                    <td><small>{d.payloadPreview}</small></td>
                  </tr>
                {/each}
              {:else}
                <tr><td colspan="5"><small>No multi-channel alerts dispatched yet. Send one or record a fee/absence to see delivery logs.</small></td></tr>
              {/if}
            </tbody>
          </table>
        </div>
      {:else if tab === 'templates' && canAlerts}
        <div class="dash-grid">
          <div class={canManageComms ? 'dash-8' : 'dash-12'} style="display: flex; flex-direction: column; gap: 12px;">
            <div class="form-row" style="align-items: flex-end;">
              <label class="field">
                Search templates
                <input placeholder="Event key, name, or text…" bind:value={tplSearch} />
              </label>
              <label class="field">
                Channel
                <select bind:value={tplFilterChannel}>
                  <option value="">All channels</option>
                  <option value="email">email</option>
                  <option value="whatsapp">whatsapp</option>
                  <option value="sms">sms</option>
                </select>
              </label>
              <label class="field">
                Language
                <select bind:value={tplFilterLang}>
                  <option value="">All languages</option>
                  <option value="en">English (en)</option>
                  <option value="te">Telugu (te)</option>
                  <option value="ur">Urdu (ur)</option>
                </select>
              </label>
            </div>

            {#if filteredTemplates.length}
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Channel</th>
                      <th>Lang</th>
                      <th>Name</th>
                      <th>Body Preview</th>
                      {#if canManageComms}<th>Actions</th>{/if}
                    </tr>
                  </thead>
                  <tbody>
                    {#each filteredTemplates as tpl (tpl.id)}
                      <tr>
                        <td><code class="mono">{tpl.eventKey}</code></td>
                        <td><span class={`badge ${channelBadgeClass(tpl.channel)}`} style="text-transform: uppercase;">{tpl.channel}</span></td>
                        <td><span class="badge">{tpl.lang.toUpperCase()}</span></td>
                        <td>
                          <strong>{tpl.name}</strong>
                          {#if tpl.subject}<br /><small style="color: var(--muted);">{tpl.subject}</small>{/if}
                        </td>
                        <td style="max-width: 280px;">
                          <small style="display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">{tpl.body}</small>
                        </td>
                        {#if canManageComms}
                          <td>
                            <div class="chip-row" style="flex-wrap: nowrap;">
                              <button type="button" class="btn btn-soft btn-sm" onclick={() => editTemplate(tpl)}>Edit</button>
                              <button
                                type="button"
                                class="btn btn-danger btn-sm"
                                disabled={tplDeletingId === tpl.id}
                                onclick={() => deleteTemplate(tpl, user)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        {/if}
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            {:else}
              <EmptyState title="No templates match" hint="Adjust filters or create a new template in the editor." />
            {/if}
          </div>

          {#if canManageComms}
            <div class="card dash-4" style="align-self: flex-start;">
              <div class="card-header">
                <div>
                  <h3 style="margin: 0;">Template Editor</h3>
                  <small style="color: var(--muted);">Upserts by event, channel &amp; language.</small>
                </div>
                <button type="button" class="btn btn-sm" onclick={resetTemplateForm}>New</button>
              </div>
              <form class="list" onsubmit={(e) => saveTemplate(e, user)}>
                <label class="field">
                  Event Key
                  <input required list="comms-event-keys" bind:value={tplForm.eventKey} placeholder="attendance_absent" />
                  <datalist id="comms-event-keys">
                    {#each EVENT_KEY_SUGGESTIONS as ek}<option value={ek}></option>{/each}
                  </datalist>
                </label>
                <div class="form-row">
                  <label class="field">
                    Channel
                    <select bind:value={tplForm.channel}>
                      <option value="email">email</option>
                      <option value="whatsapp">whatsapp</option>
                      <option value="sms">sms</option>
                    </select>
                  </label>
                  <label class="field">
                    Language
                    <select bind:value={tplForm.lang}>
                      <option value="en">English (en)</option>
                      <option value="te">Telugu (te)</option>
                      <option value="ur">Urdu (ur)</option>
                    </select>
                  </label>
                </div>
                <label class="field">
                  Template Name
                  <input required bind:value={tplForm.name} placeholder="Fee Due Reminder (WhatsApp)" />
                </label>
                <label class="field">
                  Subject (Email)
                  <input bind:value={tplForm.subject} placeholder={'Term Fee Reminder: {{studentName}}'} />
                </label>
                <label class="field">
                  Body
                  <textarea required rows={5} bind:value={tplForm.body} placeholder={'Namaste Guardian, {{studentName}} ...'}></textarea>
                </label>
                <small style="color: var(--muted);">
                  Placeholders: <code class="mono">{'{{studentName}}'}</code>, <code class="mono">{'{{className}}'}</code>, <code class="mono">{'{{date}}'}</code>, <code class="mono">{'{{schoolName}}'}</code>
                </small>
                <div class="form-row">
                  <label class="field">
                    WA Template Name
                    <input bind:value={tplForm.waTemplateName} placeholder="attendance_absent_en" />
                  </label>
                  <label class="field">
                    DLT Template ID
                    <input bind:value={tplForm.dltTemplateId} placeholder="120716..." />
                  </label>
                </div>
                <button type="submit" class="btn btn-primary" disabled={tplSaving}>
                  <Plus size={14} /> {tplSaving ? 'Saving…' : 'Save Template'}
                </button>
              </form>
            </div>
          {/if}
        </div>
      {:else if tab === 'routing' && canRouteConsent}
        <div class="section-title" style="margin-bottom: 10px;">
          <h2>Event Routing Matrix</h2>
          <small>{canManageComms ? 'Toggle channels or disable events directly.' : 'Read-only view — Principal or Staff required to edit.'}</small>
        </div>
        {#if routing.length}
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event Key</th>
                  <th>Channels</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {#each routing as row (row.eventKey)}
                  {@const busy = routingBusyKey === row.eventKey}
                  <tr>
                    <td><code class="mono">{row.eventKey}</code></td>
                    <td>
                      <div class="chip-row">
                        {#each ROUTING_CHANNELS as ch}
                          {@const active = Array.isArray(row.channels) && row.channels.includes(ch)}
                          <button
                            type="button"
                            class={`chip ${active ? 'active' : ''}`}
                            disabled={!canManageComms || busy}
                            onclick={() => toggleRoutingChannel(row, ch, user)}
                          >
                            {#if ch === 'email'}<Mail size={12} style="vertical-align: -1px;" />
                            {:else if ch === 'whatsapp'}<MessageSquare size={12} style="vertical-align: -1px;" />
                            {:else if ch === 'sms'}<Smartphone size={12} style="vertical-align: -1px;" />
                            {:else}<Activity size={12} style="vertical-align: -1px;" />
                            {/if}
                            {ch}
                          </button>
                        {/each}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        class={`invoice-pill ${row.enabled ? 'paid' : 'overdue'}`}
                        style="border: none; cursor: pointer;"
                        disabled={!canManageComms || busy}
                        onclick={() => updateRoutingRow(row, row.channels || [], !row.enabled, user)}
                      >
                        {row.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <EmptyState title="No routing rules loaded" hint="Event routing rows will appear once configured in the notification service." />
        {/if}
      {:else if tab === 'consent' && canRouteConsent}
        <div class="dash-grid">
          <div class={canEditConsent ? 'dash-8' : 'dash-12'}>
            <div class="section-title" style="margin-bottom: 10px;">
              <h2>Guardian Channel Consent</h2>
              <small>Opt-in status and preferred language per student &amp; channel.</small>
            </div>
            {#if consentRows.length}
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Student ID</th>
                      <th>Channel</th>
                      <th>Consent</th>
                      <th>Lang</th>
                      <th>Phone</th>
                      <th>Email</th>
                      {#if canEditConsent}<th>Action</th>{/if}
                    </tr>
                  </thead>
                  <tbody>
                    {#each consentRows as c (`${c.studentId}-${c.channel}`)}
                      <tr>
                        <td><code class="mono">{c.studentId}</code></td>
                        <td><span class={`badge ${channelBadgeClass(c.channel)}`} style="text-transform: uppercase;">{c.channel}</span></td>
                        <td>
                          <span class={`invoice-pill ${c.optedIn ? 'paid' : 'overdue'}`}>
                            {c.optedIn ? 'Opted in' : 'Opted out'}
                          </span>
                        </td>
                        <td><span class="badge">{String(c.lang || 'en').toUpperCase()}</span></td>
                        <td><small class="mono">{c.guardianPhone || '—'}</small></td>
                        <td><small>{c.email || '—'}</small></td>
                        {#if canEditConsent}
                          <td>
                            <button type="button" class="btn btn-soft btn-sm" onclick={() => editConsentRow(c)}>Edit</button>
                          </td>
                        {/if}
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            {:else}
              <EmptyState title="No consent records yet" hint="Use the form to add or update guardian opt-in preferences." />
            {/if}
          </div>

          {#if canEditConsent}
            <div class="card dash-4" style="align-self: flex-start;">
              <div class="card-header">
                <div>
                  <h3 style="margin: 0;">Update Consent</h3>
                  <small style="color: var(--muted);">Set opt-in, language &amp; contact details.</small>
                </div>
                <ShieldCheck size={16} style="color: var(--primary);" />
              </div>
              <form class="list" onsubmit={(e) => saveConsent(e, user)}>
                <label class="field">
                  Student ID
                  <input required bind:value={consentForm.studentId} placeholder="STU-901" />
                </label>
                <div class="form-row">
                  <label class="field">
                    Channel
                    <select bind:value={consentForm.channel}>
                      <option value="whatsapp">whatsapp</option>
                      <option value="sms">sms</option>
                      <option value="email">email</option>
                    </select>
                  </label>
                  <label class="field">
                    Language
                    <select bind:value={consentForm.lang}>
                      <option value="en">English (en)</option>
                      <option value="te">Telugu (te)</option>
                      <option value="ur">Urdu (ur)</option>
                    </select>
                  </label>
                </div>
                <label class="field">
                  Guardian Phone
                  <input bind:value={consentForm.guardianPhone} placeholder="+919849020001" />
                </label>
                <label class="field">
                  Email
                  <input type="email" bind:value={consentForm.email} placeholder="guardian@example.com" />
                </label>
                <label class="soft-panel" style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                  <input type="checkbox" bind:checked={consentForm.optedIn} />
                  <span><strong>Opted in</strong> to receive {consentForm.channel} alerts</span>
                </label>
                <button type="submit" class="btn btn-primary" disabled={consentSaving}>
                  {consentSaving ? 'Saving…' : 'Save Consent'}
                </button>
              </form>
            </div>
          {/if}
        </div>
      {:else if tab === 'analytics' && canAlerts}
        <div class="dash-grid" style="margin-bottom: 16px;">
          <div class="stat-tile dash-3">
            <div class="stat-label"><BarChart3 size={14} /> Total Dispatched</div>
            <div class="stat-value">{analytics.total}</div>
            <div class="stat-foot">
              <span class="delta flat">All channels</span>
              <button type="button" class="btn btn-sm" onclick={() => loadAll(user)} aria-label="Refresh analytics">
                <RefreshCw size={12} />
              </button>
            </div>
          </div>
          <div class="stat-tile dash-3">
            <div class="stat-label"><CheckCircle2 size={14} /> Success Rate</div>
            <div class="stat-value">{analytics.successRate}%</div>
            <div class="stat-foot">
              <span class={`delta ${analytics.successRate >= 90 ? 'up' : analytics.successRate >= 60 ? 'flat' : 'down'}`}>
                {analytics.byStatus.failed} failed
              </span>
            </div>
          </div>
          <div class="stat-tile dash-3">
            <div class="stat-label"><FileText size={14} /> Sent Live</div>
            <div class="stat-value money-pos">{analytics.byStatus.sent}</div>
            <div class="stat-foot">
              <span class={`delta ${liveSharePct > 0 ? 'up' : 'flat'}`}>{liveSharePct}% of total</span>
            </div>
          </div>
          <div class="stat-tile dash-3">
            <div class="stat-label"><Activity size={14} /> Sandbox</div>
            <div class="stat-value">{analytics.byStatus.sandbox}</div>
            <div class="stat-foot">
              <span class={`delta ${analytics.byStatus.sandbox > 0 ? 'flat' : 'up'}`}>
                {analytics.byStatus.skipped} skipped
              </span>
            </div>
          </div>
        </div>

        <div class="dash-grid" style="margin-bottom: 16px;">
          <div class="chart-card dash-8">
            <div class="chart-head">
              <div>
                <h3>Last 7 Days Delivery Volume</h3>
                <small>Daily multi-channel alert dispatches (total, live sent, sandbox).</small>
              </div>
              <div class="viz-legend">
                <span class="legend-dot"><i style="background: var(--viz-1);"></i> Total</span>
                <span class="legend-dot"><i style="background: var(--viz-2);"></i> Sent live</span>
                <span class="legend-dot"><i style="background: var(--viz-3);"></i> Sandbox</span>
              </div>
            </div>
            {#if analytics.days.length}
              <AreaChart
                series={analyticsSeries}
                labels={analyticsLabels}
                height={220}
                valueFormat={(n) => String(Math.round(n))}
              />
            {:else}
              <EmptyState title="No 7-day delivery activity yet" hint="Send a test or broadcast alert to populate trend analytics." />
            {/if}
          </div>

          <aside class="insight-card dash-4">
            <div class="insight-head">
              <span class="insight-ico"><Sparkles size={16} /></span>
              <h3>Delivery Health</h3>
              <span class="ai-tag">Summary</span>
            </div>
            <p>
              <strong>{liveSharePct}%</strong> delivered live ({analytics.byStatus.sent});
              <strong>{sandboxSharePct}%</strong> in sandbox ({analytics.byStatus.sandbox})
              {#if analytics.byStatus.sandbox > 0}
                — add provider credentials to go live.
              {:else if analytics.total === 0}
                — no deliveries recorded for this branch yet.
              {:else}
                — live delivery pipeline is active.
              {/if}
            </p>
            <ul class="insight-list">
              <li>
                <CheckCircle2 size={15} />
                <span>Combined reach (sent + sandbox) stands at <strong>{analytics.successRate}%</strong>.</span>
              </li>
              <li>
                <Activity size={15} />
                <span>
                  {#if analytics.byStatus.failed > 0}
                    {analytics.byStatus.failed} failed delivery attempt(s) queued for automatic retry.
                  {:else}
                    Zero failed deliveries across recorded traffic.
                  {/if}
                </span>
              </li>
              <li>
                <ShieldCheck size={15} />
                <span>
                  {#if unconfiguredChannels.length}
                    Sandbox channels: <code class="mono">{unconfiguredChannels.join(', ')}</code>.
                  {:else}
                    All external channels (email, whatsapp, sms) have live credentials.
                  {/if}
                </span>
              </li>
            </ul>
          </aside>
        </div>

        <div class="chart-card dash-12">
          <div class="chart-head">
            <div>
              <h3>Per-Channel Breakdown</h3>
              <small>Status distribution and live delivery share per messaging channel.</small>
            </div>
          </div>
          {#if analytics.byChannel.length}
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Channel</th>
                    <th>Total</th>
                    <th>Sent</th>
                    <th>Sandbox</th>
                    <th>Failed</th>
                    <th>Skipped</th>
                    <th style="min-width: 140px;">Live Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {#each analytics.byChannel as row (row.channel)}
                    {@const chLivePct = row.total > 0 ? Math.round((row.sent / row.total) * 100) : 0}
                    <tr>
                      <td><span class={`badge ${channelBadgeClass(row.channel)}`} style="text-transform: uppercase;">{row.channel}</span></td>
                      <td class="mono"><strong>{row.total}</strong></td>
                      <td><span class="invoice-pill paid">{row.sent}</span></td>
                      <td><span class="invoice-pill partial">{row.sandbox}</span></td>
                      <td><span class={`invoice-pill ${row.failed > 0 ? 'overdue' : 'pending'}`}>{row.failed}</span></td>
                      <td><span class="invoice-pill pending">{row.skipped}</span></td>
                      <td>
                        <div style="display: flex; align-items: center; gap: 8px;">
                          <div class="meter" style="flex: 1;">
                            <i style:width={`${chLivePct}%`}></i>
                          </div>
                          <small class="mono" style="min-width: 34px; text-align: right;">{chLivePct}%</small>
                        </div>
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {:else}
            <EmptyState title="No per-channel data yet" hint="Channel metrics populate automatically after dispatches occur." />
          {/if}
        </div>
      {/if}
        </div>
      {/key}
    </section>

    <Drawer open={noticeOpen} title="Publish School Notice" onClose={() => (noticeOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/comms/notices', { method: 'POST', body: JSON.stringify(noticeForm) }); noticeOpen = false; noticeForm = { title: '', target: 'All', message: '' }; showToast('Notice published'); loadAll(user); } catch (err: any) { showToast(err.message, true); } }}>
        <div class="quick-tpl-row">
          <span class="quick-tpl-label">Quick templates:</span>
          <div class="chip-row">
            {#each NOTICE_QUICK_TEMPLATES as tpl}
              <button type="button" class="chip" onclick={() => applyNoticeTemplate(tpl)}>
                {tr(tpl.label, tpl.labelTe)}
              </button>
            {/each}
          </div>
        </div>
        <label class="field">Headline<input required bind:value={noticeForm.title} /></label>
        <label class="field">
          Target Audience
          <select bind:value={noticeForm.target}>
            <option value="All">All Campus</option>
            <option value="Parents">Parents</option>
            <option value="Teachers">Teachers</option>
            <option value="Students">Students</option>
          </select>
        </label>
        <label class="field">Announcement Details<textarea required rows={4} bind:value={noticeForm.message}></textarea></label>
        <button class="btn btn-primary" type="submit">Publish Notice</button>
      </form>
    </Drawer>

    <Drawer open={msgOpen} title="Compose Direct Message" onClose={() => (msgOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/comms/messages', { method: 'POST', body: JSON.stringify(msgForm) }); msgOpen = false; msgForm = { ...msgForm, subject: '', body: '' }; showToast('Message sent'); loadAll(user); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field">
          Recipient
          {#if users.length}
            <select
              value={msgForm.recipientUsername}
              onchange={(e) => {
                const un = (e.target as HTMLSelectElement).value;
                const found = users.find((x) => x.username === un);
                msgForm.recipientUsername = un;
                if (found) msgForm.recipientRole = found.role;
              }}
            >
              {#each users as u}<option value={u.username}>{u.fullName} ({u.role})</option>{/each}
            </select>
          {:else}
            <input required bind:value={msgForm.recipientUsername} placeholder="Recipient username" />
          {/if}
        </label>
        <label class="field">Subject<input required bind:value={msgForm.subject} /></label>
        <label class="field">Message<textarea required rows={4} bind:value={msgForm.body}></textarea></label>
        <button class="btn btn-primary" type="submit">Send Message</button>
      </form>
    </Drawer>

    <Drawer open={alertOpen} title="Send Multi-Channel Alert" onClose={() => (alertOpen = false)}>
      <form
        class="list"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            const chs = [
              alertForm.chInApp ? 'in_app' : '',
              alertForm.chEmail ? 'email' : '',
              alertForm.chWhatsapp ? 'whatsapp' : '',
              alertForm.chSms ? 'sms' : ''
            ].filter(Boolean);
            const res = await apiFetch<{ deliveries?: any[] }>('/api/notify/notifications/publish', {
              method: 'POST',
              body: JSON.stringify({
                title: alertForm.title,
                message: alertForm.message,
                category: 'Broadcast',
                severity: 'info',
                targetRole: alertForm.targetRole,
                studentId: alertForm.studentId,
                channels: chs,
                linkHref: '/communication'
              })
            });
            alertOpen = false;
            alertForm = { ...alertForm, title: '', message: '', studentId: '' };
            showToast(`Alert dispatched (${res.deliveries?.length || 0} external deliveries)`);
            selectTab('alerts', 'notices');
            await loadAll(user);
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field">Alert Title<input required bind:value={alertForm.title} placeholder="e.g. Fee Due Reminder / Holiday Notice" /></label>
        <label class="field">
          Target Role
          <select bind:value={alertForm.targetRole}>
            <option value="Parent">Parents</option>
            <option value="Teacher">Teachers</option>
            <option value="Student">Students</option>
            <option value="All">All Roles</option>
          </select>
        </label>
        <label class="field">Specific Student ID (optional)<input bind:value={alertForm.studentId} placeholder="e.g. STU-901" /></label>
        <label class="field">Alert Message<textarea required rows={4} bind:value={alertForm.message}></textarea></label>
        <div class="chip-row" style="gap: 0.75rem;">
          <label style="display:inline-flex;align-items:center;gap:0.45rem;cursor:pointer;"><input type="checkbox" bind:checked={alertForm.chInApp} /> In-App SSE</label>
          <label style="display:inline-flex;align-items:center;gap:0.45rem;cursor:pointer;"><input type="checkbox" bind:checked={alertForm.chEmail} /> Email</label>
          <label style="display:inline-flex;align-items:center;gap:0.45rem;cursor:pointer;"><input type="checkbox" bind:checked={alertForm.chWhatsapp} /> WhatsApp</label>
          <label style="display:inline-flex;align-items:center;gap:0.45rem;cursor:pointer;"><input type="checkbox" bind:checked={alertForm.chSms} /> SMS</label>
        </div>
        <button class="btn btn-primary" type="submit">Dispatch Alert</button>
      </form>
    </Drawer>

    <Drawer open={cfgOpen} title={`Configure ${cfgChannel.toUpperCase()} Channel`} onClose={() => (cfgOpen = false)}>
      <form class="list" style="gap:0.75rem;" onsubmit={(e) => saveChannelConfig(e, user)}>
        <label class="list-item" style="cursor:pointer;"><span><strong>Channel Enabled</strong><small>Route outbound alerts through this provider</small></span><input type="checkbox" bind:checked={cfgEnabled} /></label>
        {#if cfgChannel === 'email'}
          <label class="field">SMTP Host<input bind:value={cfgFields.host} placeholder="smtp.gmail.com or smtp-relay.brevo.com" /></label>
          <label class="field">SMTP Port<input type="number" bind:value={cfgFields.port} /></label>
          <label style="display:inline-flex;align-items:center;gap:0.5rem;cursor:pointer;"><input type="checkbox" bind:checked={cfgFields.secure} /> Use TLS (port 465)</label>
          <label class="field">SMTP Username<input bind:value={cfgFields.user} /></label>
          <label class="field">SMTP Password / App Key (blank keeps existing)<input type="password" bind:value={cfgFields.pass} /></label>
          <label class="field">From Header<input bind:value={cfgFields.from} /></label>
        {:else if cfgChannel === 'whatsapp'}
          <label class="field">
            Provider
            <select bind:value={cfgProvider}>
              <option value="meta-cloud-api">Meta WhatsApp Cloud API</option>
              <option value="webhook">Custom Webhook / Baileys Bridge</option>
            </select>
          </label>
          {#if cfgProvider === 'meta-cloud-api'}
            <label class="field">Phone Number ID<input bind:value={cfgFields.phoneNumberId} /></label>
            <label class="field">Access Token (blank keeps existing)<input type="password" bind:value={cfgFields.accessToken} /></label>
            <label class="field">Approved Template Name (optional)<input bind:value={cfgFields.templateName} /></label>
          {:else}
            <label class="field">Webhook POST URL<input bind:value={cfgFields.webhookUrl} placeholder="http://172.17.0.1:3010/send" /></label>
          {/if}
        {:else}
          <label class="field">
            SMS Provider
            <select bind:value={cfgProvider}>
              <option value="msg91">MSG91 (DLT Flow v5)</option>
              <option value="fast2sms">Fast2SMS</option>
              <option value="webhook">Custom SMS Webhook</option>
            </select>
          </label>
          <label class="field">Sender ID<input bind:value={cfgFields.senderId} /></label>
          <label class="field">DLT Template ID<input bind:value={cfgFields.dltTeId} /></label>
          {#if cfgProvider === 'msg91'}
            <label class="field">MSG91 Flow ID<input bind:value={cfgFields.flowId} /></label>
          {/if}
          {#if cfgProvider === 'webhook'}
            <label class="field">Webhook POST URL<input bind:value={cfgFields.webhookUrl} /></label>
          {:else}
            <label class="field">API Key (blank keeps existing)<input type="password" bind:value={cfgFields.apiKey} /></label>
          {/if}
        {/if}
        <button class="btn btn-primary" type="submit">Save Channel Settings</button>
      </form>
      <hr style="margin: 16px 0; border-color: var(--border);" />
      <div class="list">
        <label class="field">Test Recipient ({cfgChannel === 'email' ? 'Email' : 'Phone +91...'})<input bind:value={testRecipient} /></label>
        <button class="btn btn-soft" type="button" disabled={testing} onclick={() => sendTestAlert(user)}>
          {testing ? 'Sending Test...' : `Send Test ${cfgChannel.toUpperCase()} Alert`}
        </button>
      </div>
    </Drawer>

    <ConfirmDialog
      open={Boolean(noticeToDelete)}
      title="Delete Notice"
      message={noticeToDelete ? `Delete notice "${noticeToDelete.title}"? This action cannot be undone.` : ''}
      confirmLabel="Delete Notice"
      danger
      busy={noticeDeleting}
      onConfirm={async () => {
        if (!noticeToDelete) return;
        noticeDeleting = true;
        try {
          await apiFetch(`/api/comms/notices/${encodeURIComponent(noticeToDelete.id)}`, { method: 'DELETE' });
          showToast('Notice deleted');
          noticeToDelete = null;
          await loadAll(user);
        } catch (err: any) {
          showToast(err.message, true);
        } finally {
          noticeDeleting = false;
        }
      }}
      onCancel={() => (noticeToDelete = null)}
    />
  {/snippet}
</SchoolShell>

<style>
  .comms-tabs {
    background: transparent;
    box-shadow: none;
    padding: 0;
    gap: 0.5rem;
    flex-direction: column;
    align-items: stretch;
  }

  .tab-group {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding: 0.25rem;
    border-radius: var(--radius-panel);
    background: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
  }

  .tab-group::-webkit-scrollbar {
    display: none;
  }

  @media (min-width: 1024px) {
    .comms-tabs {
      flex-direction: row;
      align-items: center;
      flex-wrap: wrap;
    }
  }

  @media (max-width: 1023px) {
    .tab-divider {
      display: none;
    }
  }

  .tab-divider {
    width: 1px;
    height: 1.35rem;
    flex: 0 0 auto;
    background: var(--border-subtle);
  }

  .tab-kicker {
    flex: 0 0 auto;
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    white-space: nowrap;
    color: var(--ink-secondary);
  }

  .notice-actions {
    flex: 0 0 auto;
    justify-content: flex-end;
  }

  .quick-tpl-row {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    padding: 0.625rem 0.75rem;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-control);
    background: var(--bg-subtle);
  }

  .quick-tpl-label {
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ink-secondary);
  }
</style>

<script lang="ts">
  import {
    Activity,
    ArrowUpRight,
    Building2,
    Cpu,
    Database,
    HardDrive,
    KeyRound,
    MemoryStick,
    MessageSquare,
    Radio,
    RefreshCw,
    Server,
    Settings,
    ShieldCheck,
    Sparkles,
    Wallet
  } from '@lucide/svelte';
  import BrowserAiStrip from '#lib/components/os/BrowserAiStrip.svelte';
  import { apiFetch, appHref, getActiveTenantId, getToken, tr, type UserProfile } from '#lib/school.svelte';

  let { user, compact = false }: { user: UserProfile; compact?: boolean } = $props();

  interface ServiceDef {
    key: string;
    label: string;
    url: string;
  }

  interface ServiceStatus extends ServiceDef {
    ok: boolean;
    httpStatus: number;
    latencyMs: number;
    db?: string;
    redis?: string;
    extra?: string;
  }

  interface SystemMetrics {
    timestamp: string;
    demoMode: boolean;
    nodeVersion: string;
    platform: string;
    hostname: string;
    osUptimeSec: number;
    processUptimeSec: number;
    db: { connected: boolean; latencyMs: number };
    cpu: { count: number; load1: number; load5: number; load15: number; pct: number };
    memory: { totalBytes: number; usedBytes: number; freeBytes: number; pct: number };
    disk: { totalBytes: number; usedBytes: number; freeBytes: number; pct: number } | null;
    tenants: { total: number; active: number };
    users: { total: number; byRole: Record<string, number> };
  }

  const SERVICES: ServiceDef[] = [
    { key: 'auth', label: 'Identity & Access', url: '/api/auth/health' },
    { key: 'academic', label: 'Academics & Marks', url: '/api/academic/health' },
    { key: 'attendance', label: 'Attendance & Bus', url: '/api/attendance/health' },
    { key: 'billing', label: 'Fees & Payments', url: '/api/billing/health' },
    { key: 'comms', label: 'Comms, Library & Certs', url: '/api/comms/health' },
    { key: 'hr', label: 'HR & Payroll', url: '/api/hr/health' },
    { key: 'admissions', label: 'Admissions & Enquiry', url: '/api/admissions/health' },
    { key: 'notify', label: 'Alerts & SSE Stream', url: '/api/notify/health' },
    { key: 'hostel', label: 'Hostel & Mess', url: '/api/hostel/health' },
    { key: 'whatsapp', label: 'WhatsApp QR Bridge', url: '/api/whatsapp/health' },
    { key: 'ai', label: 'AI Copilot Gateway', url: '/api/ai/health' }
  ];

  let loading = $state(true);
  let refreshing = $state(false);
  let autoRefresh = $state(true);
  let lastChecked = $state('');
  let metrics = $state<SystemMetrics | null>(null);
  let metricsError = $state('');
  let services = $state<ServiceStatus[]>([]);
  let sseClients = $state<number | null>(null);
  let alertChannels = $state<Record<string, string> | null>(null);
  let aiInfo = $state<{ model?: string; ollama?: string; llamaServer?: string } | null>(null);
  let waConfig = $state<{ provider?: string; enabled?: boolean; displayPhone?: string } | null>(null);
  let gwConfig = $state<{ provider?: string; mode?: string; enabled?: boolean; readyForCheckout?: boolean } | null>(null);
  let enquiryCount = $state(0);
  let enquiriesList = $state<any[]>([]);

  function fmtBytes(bytes?: number): string {
    if (!bytes || !Number.isFinite(bytes)) return '0 GB';
    const gb = bytes / 1024 ** 3;
    return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
  }

  function fmtUptime(sec?: number): string {
    if (!sec) return '0m';
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  async function probeService(def: ServiceDef): Promise<{ status: ServiceStatus; raw: any }> {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const headers: Record<string, string> = {};
      const tok = getToken();
      if (tok) headers['Authorization'] = `Bearer ${tok}`;
      const res = await fetch(appHref(def.url), { headers, cache: 'no-store' });
      const latencyMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start));
      const raw = await res.json().catch(() => ({}));
      let extra = '';
      if (def.key === 'notify' && typeof raw.sseClients === 'number') extra = `${raw.sseClients} live SSE`;
      else if (def.key === 'ai' && raw.model) extra = String(raw.model);
      else if (def.key === 'auth' && typeof raw.demoMode === 'boolean') extra = raw.demoMode ? 'Demo ON' : 'Prod mode';
      return {
        raw,
        status: {
          ...def,
          ok: res.ok && (raw.status === 'ok' || raw.status === 'healthy' || !raw.status),
          httpStatus: res.status,
          latencyMs,
          db: raw.db,
          redis: raw.redis,
          extra
        }
      };
    } catch {
      const latencyMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start));
      return {
        raw: null,
        status: { ...def, ok: false, httpStatus: 0, latencyMs, extra: 'Unreachable' }
      };
    }
  }

  async function refresh(silent = false) {
    if (user.role !== 'Admin') return;
    if (silent) refreshing = true;
    else loading = true;
    metricsError = '';

    try {
      const [mRes, svcResults, enqCfg, enqList, gwRes] = await Promise.all([
        apiFetch<SystemMetrics>('/api/auth/system-metrics').catch((err: any) => {
          metricsError = err?.message || 'Host metrics unavailable';
          return null;
        }),
        Promise.all(SERVICES.map((s) => probeService(s))),
        apiFetch<{ config?: any }>('/api/admissions/enquiry-config').catch(() => ({ config: null })),
        apiFetch<{ enquiries?: any[] }>('/api/admissions/enquiries').catch(() => ({ enquiries: [] })),
        apiFetch<{ config?: any }>('/api/billing/gateway/config').catch(() => ({ config: null }))
      ]);

      if (mRes) metrics = mRes;
      services = svcResults.map((r) => r.status);
      const notifyRaw = svcResults.find((r) => r.status.key === 'notify')?.raw;
      sseClients = typeof notifyRaw?.sseClients === 'number' ? notifyRaw.sseClients : null;
      alertChannels = notifyRaw?.channels || null;
      const aiRaw = svcResults.find((r) => r.status.key === 'ai')?.raw;
      aiInfo = aiRaw ? { model: aiRaw.model, ollama: aiRaw.ollama, llamaServer: aiRaw.llamaServer } : null;
      waConfig = enqCfg?.config || null;
      enquiriesList = Array.isArray(enqList?.enquiries) ? enqList.enquiries : [];
      enquiryCount = enquiriesList.length;
      gwConfig = gwRes?.config || null;
      lastChecked = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } finally {
      loading = false;
      refreshing = false;
    }
  }

  $effect(() => {
    refresh(false);
  });

  $effect(() => {
    if (!autoRefresh || typeof window === 'undefined') return;
    const id = setInterval(() => {
      if (!document.hidden) refresh(true);
    }, 30_000);
    return () => clearInterval(id);
  });

  const healthyCount = $derived(services.filter((s) => s.ok).length);
  const totalCount = $derived(services.length || SERVICES.length);
  const allHealthy = $derived(totalCount > 0 && healthyCount === totalCount);
  const avgLatency = $derived(
    services.length ? Math.round(services.reduce((sum, s) => sum + s.latencyMs, 0) / services.length) : 0
  );
  const maxLatency = $derived(Math.max(50, ...services.map((s) => s.latencyMs)));
</script>

{#if user.role === 'Admin'}
  <section class="cloud-panel card">
    <div class="cloud-head">
      <div class="cloud-title-group">
        <div class="cloud-kicker">
          <Server size={13} />
          <span>{tr('SELF-HOSTED CLOUD CONTROL', 'సెల్ఫ్-హోస్టెడ్ క్లౌడ్ కంట్రోల్')}</span>
          <span class={`badge ${allHealthy ? 'good' : services.length ? 'warn' : ''}`}>
            {services.length ? `${healthyCount}/${totalCount} Online` : 'Checking…'}
          </span>
          {#if metrics}
            <span class={`badge ${metrics.demoMode ? 'warn' : 'good'}`}>
              {metrics.demoMode ? 'Demo Mode ON' : 'Prod Locked'}
            </span>
          {/if}
        </div>
        <h2 class="cloud-heading">
          {compact ? tr('Server & Service Health', 'సర్వర్ & సేవల స్థితి') : tr('Cloud & Infrastructure Console', 'క్లౌడ్ & ఇన్‌ఫ్రాస్ట్రక్చర్ కన్సోల్')}
        </h2>
        <small class="cloud-sub">
          {#if metrics}
            <span class="mono">{metrics.hostname}</span> · {metrics.platform} · Node <span class="mono">{metrics.nodeVersion}</span>
            · Uptime {fmtUptime(metrics.osUptimeSec)}
          {:else}
            Real-time health, latency, resource utilization &amp; integration readiness
          {/if}
          {#if lastChecked} · Updated {lastChecked}{/if}
        </small>
      </div>

      <div class="chip-row">
        <label class="cloud-auto-pill">
          <input type="checkbox" bind:checked={autoRefresh} />
          <span>Auto 30s</span>
        </label>
        <button type="button" class="btn btn-soft btn-sm" disabled={loading || refreshing} onclick={() => refresh(true)}>
          <RefreshCw size={13} class={refreshing ? 'spin' : ''} />
          {refreshing ? 'Syncing…' : 'Refresh'}
        </button>
        {#if compact}
          <a class="btn btn-primary btn-sm" href={appHref('/admin?tab=system')}>
            Full Console <ArrowUpRight size={13} />
          </a>
        {/if}
      </div>
    </div>

    {#if loading && !services.length}
      <div class="dash-grid">
        <div class="stat-tile dash-3"><div class="skeleton" style="height: 68px;"></div></div>
        <div class="stat-tile dash-3"><div class="skeleton" style="height: 68px;"></div></div>
        <div class="stat-tile dash-3"><div class="skeleton" style="height: 68px;"></div></div>
        <div class="stat-tile dash-3"><div class="skeleton" style="height: 68px;"></div></div>
      </div>
    {:else}
      <div class="dash-grid">
        <div class="stat-tile dash-3">
          <div class="stat-label"><Activity size={13} /> Microservices</div>
          <div class="stat-value tabular">{healthyCount}/{totalCount}</div>
          <div class="meter"><i style={`width:${Math.round((healthyCount / totalCount) * 100)}%`}></i></div>
          <div class="stat-foot">
            <span class={`delta ${allHealthy ? 'up' : 'down'}`}>{avgLatency} ms avg</span>
            <small class="mono" style="color: var(--ink-muted);">DB {metrics?.db?.latencyMs ?? '—'} ms</small>
          </div>
        </div>

        <div class="stat-tile dash-3">
          <div class="stat-label"><Cpu size={13} /> CPU Load</div>
          <div class="stat-value tabular">{metrics ? `${metrics.cpu.pct}%` : '—'}</div>
          <div class="meter"><i style={`width:${metrics?.cpu?.pct ?? 0}%`}></i></div>
          <div class="stat-foot">
            <span class={`delta ${(metrics?.cpu?.pct ?? 0) < 75 ? 'up' : 'down'}`}>
              {metrics ? `${metrics.cpu.count} cores` : 'Unavailable'}
            </span>
            <small class="mono" style="color: var(--ink-muted);">
              {metrics ? `1m: ${metrics.cpu.load1}` : metricsError}
            </small>
          </div>
        </div>

        <div class="stat-tile dash-3">
          <div class="stat-label"><MemoryStick size={13} /> Memory (RAM)</div>
          <div class="stat-value tabular">{metrics ? `${metrics.memory.pct}%` : '—'}</div>
          <div class="meter"><i style={`width:${metrics?.memory?.pct ?? 0}%`}></i></div>
          <div class="stat-foot">
            <span class={`delta ${(metrics?.memory?.pct ?? 0) < 82 ? 'up' : 'down'}`}>
              {metrics ? fmtBytes(metrics.memory.usedBytes) : '—'}
            </span>
            <small class="mono" style="color: var(--ink-muted);">
              {metrics ? `of ${fmtBytes(metrics.memory.totalBytes)}` : ''}
            </small>
          </div>
        </div>

        <div class="stat-tile dash-3">
          <div class="stat-label"><HardDrive size={13} /> Storage (Disk)</div>
          <div class="stat-value tabular">{metrics?.disk ? `${metrics.disk.pct}%` : '—'}</div>
          <div class="meter"><i style={`width:${metrics?.disk?.pct ?? 0}%`}></i></div>
          <div class="stat-foot">
            <span class={`delta ${(metrics?.disk?.pct ?? 0) < 85 ? 'up' : 'down'}`}>
              {metrics?.disk ? fmtBytes(metrics.disk.freeBytes) : '—'} free
            </span>
            <small class="mono" style="color: var(--ink-muted);">
              {metrics?.disk ? `of ${fmtBytes(metrics.disk.totalBytes)}` : ''}
            </small>
          </div>
        </div>
      </div>

      <div class="cloud-readiness">
        <a class="readiness-pill" href={appHref('/admin?tab=branches')}>
          <Building2 size={15} />
          <div>
            <small>Branches &amp; Accounts</small>
            <strong>{metrics?.tenants?.active ?? '—'} active · {metrics?.users?.total ?? '—'} users</strong>
          </div>
        </a>
        <a class="readiness-pill" href={appHref('/admin?tab=enquiry')}>
          <MessageSquare size={15} />
          <div>
            <small>WhatsApp &amp; Enquiries</small>
            <strong>{waConfig?.provider || 'wa_link'} · {enquiryCount} leads</strong>
          </div>
        </a>
        <a class="readiness-pill" href={appHref('/finance?tab=payments')}>
          <Wallet size={15} />
          <div>
            <small>Payment Gateway</small>
            <strong>
              {gwConfig?.provider || 'upi_direct'} · {gwConfig?.mode || 'sandbox'}
              {gwConfig?.enabled ? '' : ' (off)'}
            </strong>
          </div>
        </a>
        <a class="readiness-pill" href={appHref('/communication?tab=alerts')}>
          <Radio size={15} />
          <div>
            <small>Live SSE &amp; AI</small>
            <strong>
              {sseClients ?? 0} live · {aiInfo?.model || 'AI ready'}
            </strong>
          </div>
        </a>
      </div>

      {#if compact}
        <div class="service-dot-grid" aria-label="Microservice status summary">
          {#each services as svc (svc.key)}
            <a class={`service-chip ${svc.ok ? 'ok' : 'down'}`} href={appHref('/admin?tab=system')}>
              <span class="svc-dot"></span>
              <span class="svc-name">{svc.label}</span>
              <span class="svc-ms mono tabular">{svc.latencyMs}ms</span>
            </a>
          {/each}
        </div>
      {:else}
        <div class="cloud-mesh-head">
          <div>
            <h3 style="margin: 0;">Service Mesh &amp; Live Latency</h3>
            <small style="color: var(--ink-muted);">All {SERVICES.length} School OS microservices probed directly from your browser.</small>
          </div>
          <div class="chip-row">
            <a class="btn btn-sm" href={appHref('/admin?tab=access')}><KeyRound size={13} /> Role Access</a>
            <a class="btn btn-sm" href={appHref('/settings?tab=setup')}><Settings size={13} /> Customizer</a>
            <a class="btn btn-sm" href={appHref('/admin?tab=audit')}><ShieldCheck size={13} /> Audit Log</a>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th>Health Endpoint</th>
                <th>Status</th>
                <th>Latency</th>
                <th>Dependencies / Notes</th>
              </tr>
            </thead>
            <tbody>
              {#each services as svc (svc.key)}
                <tr>
                  <td><strong>{svc.label}</strong></td>
                  <td><code class="mono">{svc.url}</code></td>
                  <td>
                    <span class={`badge ${svc.ok ? (svc.latencyMs > 500 ? 'warn' : 'good') : 'bad'}`}>
                      {svc.ok ? (svc.latencyMs > 500 ? 'Slow' : 'Healthy') : `HTTP ${svc.httpStatus || 'ERR'}`}
                    </span>
                  </td>
                  <td style="min-width: 140px;">
                    <div class="latency-cell">
                      <span class="mono tabular">{svc.latencyMs} ms</span>
                      <div class="meter latency-bar">
                        <i style={`width:${Math.max(4, Math.round((svc.latencyMs / maxLatency) * 100))}%`}></i>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div class="chip-row" style="gap: 0.375rem;">
                      {#if svc.db}<span class="badge info"><Database size={10} style="vertical-align:-1px;" /> DB {svc.db}</span>{/if}
                      {#if svc.redis}<span class="badge info">Redis {svc.redis}</span>{/if}
                      {#if svc.extra}<span class="badge">{svc.extra}</span>{/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        {#if alertChannels || aiInfo || metrics?.users?.byRole}
          <div class="dash-grid" style="margin-top: 0.25rem;">
            <div class="soft-panel dash-6">
              <div class="panel-mini-title"><Radio size={14} /> Alert Channels &amp; Local AI</div>
              <div class="chip-row" style="margin-top: 0.5rem;">
                {#if alertChannels}
                  {#each Object.entries(alertChannels) as [ch, mode]}
                    <span class={`badge ${mode === 'live' ? 'good' : 'warn'}`}>{ch.toUpperCase()}: {mode}</span>
                  {/each}
                {/if}
                {#if aiInfo?.ollama}
                  <span class={`badge ${aiInfo.ollama === 'connected' ? 'good' : 'warn'}`}>
                    <Sparkles size={10} style="vertical-align:-1px;" /> Ollama: {aiInfo.ollama}
                  </span>
                {/if}
                {#if aiInfo?.llamaServer}
                  <span class={`badge ${aiInfo.llamaServer === 'connected' ? 'good' : 'warn'}`}>
                    llama-server: {aiInfo.llamaServer}
                  </span>
                {/if}
              </div>
            </div>

            <div class="soft-panel dash-6">
              <div class="panel-mini-title"><ShieldCheck size={14} /> Account Headcount by Role</div>
              <div class="chip-row" style="margin-top: 0.5rem;">
                {#each Object.entries(metrics?.users?.byRole || {}) as [role, cnt]}
                  <span class="badge">{role}: <strong class="tabular">{cnt}</strong></span>
                {/each}
              </div>
            </div>
          </div>
        {/if}

        <BrowserAiStrip
          context="admin"
          tenantId={getActiveTenantId()}
          {metrics}
          {services}
          enquiries={enquiriesList}
        />
      {/if}
    {/if}
  </section>
{/if}

<style>
  .cloud-panel {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .cloud-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.875rem;
  }

  .cloud-title-group {
    min-width: 0;
    flex: 1 1 20rem;
  }

  .cloud-kicker {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.45rem;
    font-family: var(--font-mono);
    font-size: 0.64rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    color: var(--ink-muted);
    margin-bottom: 0.25rem;
  }

  .cloud-heading {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.25rem, 2vw, 1.55rem);
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--ink-primary);
  }

  .cloud-sub {
    display: block;
    margin-top: 0.2rem;
    font-size: 0.78rem;
    color: var(--ink-muted);
  }

  .cloud-auto-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.3125rem 0.625rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--ink-secondary);
    cursor: pointer;
    user-select: none;
  }

  .cloud-readiness {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.75rem;
  }

  @media (max-width: 960px) {
    .cloud-readiness {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 540px) {
    .cloud-readiness {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .readiness-pill {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 0.875rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    box-shadow: var(--shadow-raised-xs);
    text-decoration: none;
    color: var(--ink-primary);
    min-width: 0;
    transition: border-color var(--dur-ui) var(--ease-os), box-shadow var(--dur-ui) var(--ease-os);
  }

  .readiness-pill:hover {
    border-color: var(--accent-signal);
    box-shadow: var(--shadow-raised-sm);
  }

  .readiness-pill :global(svg) {
    flex-shrink: 0;
    color: var(--accent-signal);
  }

  .readiness-pill > div {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
  }

  .readiness-pill small {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--ink-muted);
  }

  .readiness-pill strong {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--ink-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .service-dot-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .service-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.35rem 0.65rem;
    border-radius: 999px;
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-raised-xs);
    text-decoration: none;
    font-size: 0.74rem;
    color: var(--ink-primary);
    transition: border-color var(--dur-ui) var(--ease-os);
  }

  .service-chip:hover {
    border-color: var(--accent-signal);
  }

  .svc-dot {
    width: 0.48rem;
    height: 0.48rem;
    border-radius: 999px;
    background-color: var(--status-success);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--status-success) 25%, transparent);
    flex-shrink: 0;
  }

  .service-chip.down .svc-dot {
    background-color: var(--status-danger);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--status-danger) 25%, transparent);
  }

  .svc-name {
    font-weight: 500;
  }

  .svc-ms {
    font-size: 0.68rem;
    color: var(--ink-muted);
  }

  .cloud-mesh-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.75rem;
    padding-top: 0.25rem;
  }

  .latency-cell {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    white-space: nowrap;
  }

  .latency-cell > span {
    min-width: 3.25rem;
    flex: 0 0 auto;
    white-space: nowrap;
  }

  .latency-bar {
    flex: 1 1 auto;
    min-width: 4.5rem;
    height: 0.4rem;
  }

  .panel-mini-title {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  :global(.spin) {
    animation: cloud-spin 0.8s linear infinite;
  }

  @keyframes cloud-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
</style>

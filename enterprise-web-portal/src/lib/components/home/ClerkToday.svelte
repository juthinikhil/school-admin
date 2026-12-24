<script lang="ts">
  import {
    ArrowRight,
    BedDouble,
    Bus,
    ClipboardCheck,
    FileText,
    ShieldAlert,
    Sparkles,
    TrendingUp,
    UserPlus
  } from '@lucide/svelte';
  import DonutChart from '#lib/components/DonutChart.svelte';
  import SkeletonList from '#lib/components/SkeletonList.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, showToast, type UserProfile } from '#lib/school.svelte';

  let { user }: { user: UserProfile } = $props();

  let loading = $state(true);
  let loadError = $state('');
  let outpasses = $state<any[]>([]);
  let transport = $state<any[]>([]);
  let hostelSummary = $state({ totalBeds: 0, occupiedBeds: 0, activeOutpasses: 0, todayRollcalls: 0, canteenFloatInr: 0 });
  let otpInputs = $state<Record<string, string>>({});
  let verifyBusy = $state<Record<string, boolean>>({});
  let delayBusy = $state(false);

  async function load() {
    loading = true;
    loadError = '';
    try {
      const [opRes, trRes, hsRes] = await Promise.all([
        apiFetch('/api/hostel/outpasses').catch(() => ({ outpasses: [] })),
        apiFetch('/api/attendance/transport').catch(() => ({ routes: [] })),
        apiFetch('/api/hostel/summary').catch(() => ({ totalBeds: 0, occupiedBeds: 0, activeOutpasses: 0, todayRollcalls: 0, canteenFloatInr: 0 }))
      ]);
      outpasses = opRes.outpasses || [];
      transport = trRes.routes || [];
      hostelSummary = hsRes;
    } catch (err: any) {
      loadError = err?.message || 'Could not load front-desk queue';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    load();
  });

  const bedPct = $derived(hostelSummary.totalBeds ? Math.round((hostelSummary.occupiedBeds / hostelSummary.totalBeds) * 100) : 0);
  const pendingOutpasses = $derived(outpasses.filter((o) => o.status !== 'Checked Out' && o.status !== 'Returned').length);
  const delayedRoutes = $derived(transport.filter((r) => String(r.status || '').toLowerCase().includes('delay')).length);

  const insights = $derived.by(() => {
    const out: string[] = [];
    if (pendingOutpasses > 0) {
      out.push(`${pendingOutpasses} hostel outpass(es) await gate OTP verification before student checkout.`);
    } else {
      out.push('Gate outpass queue is clear — no pending releases awaiting OTP.');
    }
    out.push(`Hostel occupancy stands at ${hostelSummary.occupiedBeds}/${hostelSummary.totalBeds} beds (${bedPct}%) with ${hostelSummary.todayRollcalls} roll-call(s) logged today.`);
    if (transport.length) {
      out.push(`${transport.length} school bus route(s) monitored${delayedRoutes ? ` · ${delayedRoutes} currently delayed` : ' · all routes ready for +15m SMS alerts'}.`);
    } else {
      out.push('No school bus routes are configured yet — add routes in Transport settings.');
    }
    return out.slice(0, 4);
  });

  async function checkoutOutpass(op: any) {
    const key = String(op.id);
    const entered = (otpInputs[key] || '').trim();
    if (!entered) {
      showToast('Enter the guardian/student OTP before releasing at gate.', true);
      return;
    }
    verifyBusy = { ...verifyBusy, [key]: true };
    try {
      await apiFetch(`/api/hostel/outpasses/${op.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Checked Out', otpCode: entered })
      });
      showToast(`${op.studentName} verified and checked out.`);
      await load();
    } catch (err: any) {
      showToast(err.message || 'Verification failed', true);
    } finally {
      verifyBusy = { ...verifyBusy, [key]: false };
    }
  }

  async function sendBusDelay(routeName: string) {
    delayBusy = true;
    try {
      await apiFetch('/api/notify/notifications/publish', {
        method: 'POST',
        body: JSON.stringify({
          title: `${routeName} Delay (+15 min)`,
          message: `${routeName} is running approximately 15 minutes behind schedule.`,
          category: 'Transport Alert',
          severity: 'warn',
          targetRole: 'Parent',
          linkHref: '/schoolinfo?tab=transport',
          channels: ['in_app', 'whatsapp', 'sms']
        })
      });
      showToast('Delay alert sent to parents.');
    } catch (err: any) {
      showToast(err.message || 'Could not send alert', true);
    } finally {
      delayBusy = false;
    }
  }
</script>

<div class="section-title" style="margin-bottom:14px;">
  <div>
    <div class="mono" style="font-size:0.68rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--accent);font-weight:600;">
      Front Desk &amp; Gate Daybook · {user.fullName}
    </div>
    <h2 style="font-size:clamp(1.3rem,2.2vw,1.65rem);margin-top:2px;">Tickets, Gate OTP &amp; Campus Ops</h2>
    <small>{hostelSummary.activeOutpasses} active outpass(es) · {hostelSummary.occupiedBeds}/{hostelSummary.totalBeds} hostel beds occupied.</small>
  </div>
  <div class="chip-row">
    <a class="btn btn-primary" href={appHref('/admissions')}><UserPlus size={14} /> Admissions Desk</a>
    <a class="btn" href={appHref('/schoolinfo?tab=certs')}><FileText size={14} /> Bonafide / TC</a>
  </div>
</div>

{#if loading}
  <div class="card"><SkeletonList rows={4} /></div>
{:else if loadError}
  <ErrorState message={loadError} onRetry={load} />
{:else}
  <div class="insight-card" style="margin-bottom:16px;">
    <div class="insight-head">
      <span class="insight-ico"><Sparkles size={16} /></span>
      <h3>Today’s front-desk briefing</h3>
      <span class="ai-tag">AI Summary</span>
    </div>
    <ul class="insight-list">
      {#each insights as line, i}
        <li>
          {#if i === 0}<TrendingUp size={14} />{:else if i === 1}<BedDouble size={14} />{:else}<Bus size={14} />{/if}
          <span>{line}</span>
        </li>
      {/each}
    </ul>
    <div class="insight-actions">
      <a class="btn btn-soft btn-sm" href={appHref('/hostel?tab=outpass')}>All Outpasses</a>
      <a class="btn btn-sm" href={appHref('/schoolinfo?tab=transport')}>Route Sheet</a>
    </div>
  </div>

  <div class="dash-grid" style="margin-bottom:16px;">
    <div class="stat-tile dash-3">
      <div class="stat-label"><ShieldAlert size={13} /> Active Outpasses</div>
      <div class="stat-value">{hostelSummary.activeOutpasses}</div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{pendingOutpasses} awaiting gate</small>
        <span class={`delta ${pendingOutpasses > 0 ? 'down' : 'up'}`}>{pendingOutpasses > 0 ? 'Pending' : 'Clear'}</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><BedDouble size={13} /> Hostel Occupancy</div>
      <div class="stat-value">{hostelSummary.occupiedBeds}/{hostelSummary.totalBeds}</div>
      <div class="meter"><i style={`width:${bedPct}%`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">Beds filled</small>
        <span class="delta flat">{bedPct}%</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><Bus size={13} /> Bus Routes</div>
      <div class="stat-value">{transport.length}</div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{delayedRoutes ? `${delayedRoutes} delayed` : 'All monitored'}</small>
        <span class={`delta ${delayedRoutes ? 'down' : 'up'}`}>{delayedRoutes ? 'Delay' : 'Ready'}</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><ClipboardCheck size={13} /> Hostel Roll-Calls</div>
      <div class="stat-value">{hostelSummary.todayRollcalls}</div>
      <div class="stat-foot">
        <small style="color:var(--muted);">Logged today</small>
        <span class="delta flat">Hostel</span>
      </div>
    </div>
  </div>

  <div class="dash-grid">
    <div class="dash-8" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <BedDouble size={16} style="color:var(--primary);" />
            <div>
              <h3>Gate &amp; Hostel Outpass Queue</h3>
              <small>Verify OTP before releasing students at gate</small>
            </div>
          </div>
          <a class="btn btn-sm" href={appHref('/hostel?tab=outpass')}>All Outpasses</a>
        </div>
        {#if outpasses.length}
          <div class="list-stack">
            {#each outpasses.slice(0, 8) as op}
              {@const key = String(op.id)}
              <div class="list-item">
                <div>
                  <strong>{op.studentName} ({op.studentId || '—'})</strong>
                  <small>{op.reason || 'Guardian pickup'} · Status: {op.status}</small>
                </div>
                <div class="chip-row">
                  {#if op.status !== 'Checked Out' && op.status !== 'Returned'}
                    <input
                      class="input-sm mono"
                      style="width:90px;"
                      placeholder="OTP"
                      value={otpInputs[key] ?? ''}
                      oninput={(e) => (otpInputs = { ...otpInputs, [key]: (e.target as HTMLInputElement).value })}
                    />
                    <button type="button" class="btn btn-soft btn-sm" disabled={verifyBusy[key]} onclick={() => checkoutOutpass(op)}>
                      {verifyBusy[key] ? '…' : 'Check Out'}
                    </button>
                  {:else}
                    <span class="badge good">{op.status}</span>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <div style="color:var(--muted);font-size:0.84rem;">No hostel outpasses logged today.</div>
        {/if}
      </section>

      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <Bus size={16} style="color:var(--accent);" />
            <div>
              <h3>School Bus Routes</h3>
              <small>Broadcast +15 min traffic delay to parents</small>
            </div>
          </div>
          <a class="btn btn-sm" href={appHref('/schoolinfo?tab=transport')}>Route Sheet</a>
        </div>
        {#if transport.length}
          <div class="list-stack">
            {#each transport as r}
              <div class="list-item">
                <div>
                  <strong>{r.routeName}</strong>
                  <small>{r.driverName || 'Assigned driver'} · {r.status || 'On Time'}</small>
                </div>
                <button type="button" class="btn btn-danger btn-sm" disabled={delayBusy} onclick={() => sendBusDelay(r.routeName)}>
                  <ShieldAlert size={13} /> +15m Alert
                </button>
              </div>
            {/each}
          </div>
        {:else}
          <div style="color:var(--muted);font-size:0.84rem;">No bus routes configured yet.</div>
        {/if}
      </section>
    </div>

    <div class="dash-4" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      {#if hostelSummary.totalBeds > 0}
        <div class="chart-card">
          <div class="chart-head">
            <div><h3>Hostel Occupancy</h3><small>Beds filled across blocks</small></div>
          </div>
          <div style="display:flex;align-items:center;gap:18px;">
            <DonutChart pct={bedPct} color="var(--viz-2)" />
            <div style="display:flex;flex-direction:column;gap:6px;">
              <div><div style="font-size:0.72rem;color:var(--muted);">Occupied</div><strong style="color:var(--text-strong);">{hostelSummary.occupiedBeds} beds</strong></div>
              <div><div style="font-size:0.72rem;color:var(--muted);">Available</div><strong style="color:var(--text-strong);">{Math.max(0, hostelSummary.totalBeds - hostelSummary.occupiedBeds)} beds</strong></div>
            </div>
          </div>
        </div>
      {/if}

      <section class="card">
        <div class="card-header">
          <div><h3>Front-Desk Shortcuts</h3><small>Daily administrative queues</small></div>
        </div>
        <div class="list-stack">
          <a class="task-card" href={appHref('/admissions')}>
            <strong style="display:inline-flex;align-items:center;gap:6px;">New Admissions Pipeline <ArrowRight size={13} /></strong>
            <small>Log walk-in inquiries &amp; approve enrollments</small>
          </a>
          <a class="task-card" href={appHref('/schoolinfo?tab=certs')}>
            <strong style="display:inline-flex;align-items:center;gap:6px;">Issue Bonafide / TC PDF <ArrowRight size={13} /></strong>
            <small>Generate stamped school certificates</small>
          </a>
          <a class="task-card" href={appHref('/hostel?tab=rollcall')}>
            <strong style="display:inline-flex;align-items:center;gap:6px;">Hostel Roll-Call <ArrowRight size={13} /></strong>
            <small>{hostelSummary.todayRollcalls} logged today</small>
          </a>
          <a class="task-card" href={appHref('/schoolinfo?tab=library')}>
            <strong style="display:inline-flex;align-items:center;gap:6px;">Library &amp; Document Vault <ArrowRight size={13} /></strong>
            <small>Book issues, circulars &amp; scanned records</small>
          </a>
        </div>
      </section>
    </div>
  </div>
{/if}

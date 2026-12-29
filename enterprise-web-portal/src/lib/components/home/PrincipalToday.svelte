<script lang="ts">
  import { AlertTriangle, ArrowRight, Bell, CheckCircle2, FileText, IndianRupee, Settings, ShieldCheck, Sparkles, TrendingUp, Users, BedDouble, Wallet } from '@lucide/svelte';
  import AreaChart from '#lib/components/charts/AreaChart.svelte';
  import DonutChart from '#lib/components/DonutChart.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import SkeletonList from '#lib/components/SkeletonList.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, inr, showToast, tenantState, tr, type UserProfile } from '#lib/school.svelte';

  let { user }: { user: UserProfile } = $props();

  let loading = $state(true);
  let loadError = $state('');
  let lastSynced = $state('');
  let confirmBroadcast = $state(false);
  let attSummary = $state({ rate: 100, present: 0, total: 0 });
  let billSummary = $state({ totalAmount: 0, paidAmount: 0, pendingAmount: 0 });
  let hostelSummary = $state({ totalBeds: 0, occupiedBeds: 0, activeOutpasses: 0, todayRollcalls: 0, canteenFloatInr: 0 });
  let pendingOutpasses = $state<any[]>([]);
  let risks = $state<{ title: string; detail: string; level: 'bad' | 'warn'; href: string }[]>([]);
  let notices = $state<any[]>([]);
  let analytics = $state<{ total: number; successRate: number; byStatus: Record<string, number>; last7Days: { day: string; total: number }[] }>({ total: 0, successRate: 0, byStatus: {}, last7Days: [] });

  let alertTitle = $state('');
  let alertMsg = $state('');
  let alertBusy = $state(false);

  async function load() {
    loading = true;
    loadError = '';
    try {
      const [attRes, bRes, gRes, hsRes, opRes, nRes, anRes] = await Promise.all([
        apiFetch('/api/attendance/attendance'),
        apiFetch('/api/billing/invoices'),
        apiFetch('/api/academic/grades').catch(() => ({ grades: [] })),
        apiFetch('/api/hostel/summary').catch(() => ({ totalBeds: 0, occupiedBeds: 0, activeOutpasses: 0, todayRollcalls: 0, canteenFloatInr: 0 })),
        apiFetch('/api/hostel/outpasses').catch(() => ({ outpasses: [] })),
        apiFetch('/api/comms/notices').catch(() => ({ notices: [] })),
        apiFetch('/api/notify/deliveries/analytics').catch(() => ({ total: 0, successRate: 0, byStatus: {}, last7Days: [] }))
      ]);
      attSummary = attRes.summary || { rate: 100, present: 0, total: 0 };
      billSummary = bRes.summary || { totalAmount: 0, paidAmount: 0, pendingAmount: 0 };
      hostelSummary = hsRes;
      analytics = anRes;
      notices = (nRes.notices || []).slice(0, 4);
      pendingOutpasses = (opRes.outpasses || []).filter((o: any) => o.status === 'Pending' || o.status === 'Requested').slice(0, 5);

      const q: { title: string; detail: string; level: 'bad' | 'warn'; href: string }[] = [];
      for (const x of (attRes.records || []).filter((r: any) => r.status === 'absent').slice(0, 4)) {
        q.push({ title: `Absent: ${x.studentName || x.studentId}`, detail: `${x.classId} · ${x.date}`, level: 'warn', href: '/attendance' });
      }
      for (const g of (gRes.grades || []).filter((r: any) => Number(r.score) < 75).slice(0, 4)) {
        q.push({ title: `Low score: ${g.studentName}`, detail: `${g.courseId} · ${g.score}% (${g.gradeLetter})`, level: 'bad', href: '/academics?tab=grades' });
      }
      risks = q;
      lastSynced = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    } catch (err: any) {
      loadError = err?.message || 'Could not load principal overview';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    load();
  });

  const feePct = $derived(billSummary.totalAmount ? Math.round((billSummary.paidAmount / billSummary.totalAmount) * 100) : 100);
  const bedPct = $derived(hostelSummary.totalBeds ? Math.round((hostelSummary.occupiedBeds / hostelSummary.totalBeds) * 100) : 0);
  const dayLabels = $derived((analytics.last7Days || []).map((d) => String(d.day).slice(5)));
  const dayPoints = $derived((analytics.last7Days || []).map((d) => Number(d.total) || 0));
  const sandboxCount = $derived(analytics.byStatus?.sandbox || 0);

  const insights = $derived.by(() => {
    const out: string[] = [];
    out.push(`Fee recovery is at ${feePct}% — ${inr(billSummary.pendingAmount)} still pending across the campus.`);
    if (attSummary.rate < 90) out.push(`Attendance dipped to ${attSummary.rate}% today; ${attSummary.total - attSummary.present} students unchecked. Consider a parent SMS blast.`);
    else out.push(`Attendance is healthy at ${attSummary.rate}% (${attSummary.present}/${attSummary.total} checked in).`);
    if (pendingOutpasses.length) out.push(`${pendingOutpasses.length} hostel outpass(es) await gate approval — clear them before the evening pickup rush.`);
    if (sandboxCount > 0) out.push(`${sandboxCount} alerts ran in sandbox. Add WhatsApp/SMS/email credentials in Comms Center to deliver live.`);
    return out.slice(0, 4);
  });

  function requestBroadcast(e: Event) {
    e.preventDefault();
    if (!alertMsg.trim()) return;
    confirmBroadcast = true;
  }

  async function publishAlert() {
    if (!alertMsg.trim()) return;
    alertBusy = true;
    try {
      await apiFetch('/api/notify/notifications/publish', {
        method: 'POST',
        body: JSON.stringify({
          title: alertTitle.trim() || 'Campus Alert',
          message: alertMsg.trim(),
          category: 'Campus Alert',
          severity: 'warn',
          targetRole: 'All',
          linkHref: '/communication',
          channels: ['in_app', 'whatsapp', 'sms']
        })
      });
      showToast('Campus alert published.');
      confirmBroadcast = false;
      alertTitle = '';
      alertMsg = '';
      load();
    } catch (err: any) {
      showToast(err?.message || 'Could not publish alert', true);
    } finally {
      alertBusy = false;
    }
  }
</script>

<section class="gradient-hero" style="display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap;margin-bottom:16px;">
  <div style="min-width:0;">
    <small style="text-transform:uppercase;letter-spacing:0.1em;font-weight:600;">{tenantState.value.schoolName} · Command Dashboard</small>
    <h2 style="margin:6px 0 4px;font-size:1.7rem;">{tr('Namaste', 'నమస్తే')}, {user.fullName}</h2>
    <p style="margin:0;color:rgba(255,255,255,0.85);font-size:0.9rem;">
      {risks.length} {tr('item(s) need attention today.', 'అంశాలు పరిశీలన అవసరం.')}
      {#if lastSynced} · {tr('Synced', 'అప్‌డేట్')} {lastSynced}{/if}
    </p>
  </div>
  <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;">
    <div style="text-align:right;">
      <div style="font-family:var(--font-sans);font-variant-numeric:tabular-nums lining-nums;font-size:2rem;font-weight:700;line-height:1;">{feePct}%</div>
      <small style="color:rgba(255,255,255,0.8);">fees collected</small>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      <a class="btn" style="background:var(--ink-on-chalk);color:var(--bg-chalk);border-color:var(--ink-on-chalk);" href={appHref(user.role === 'Admin' ? '/admin' : '/principal-ops')}>
        {user.role === 'Admin' ? tr('Admin Console', 'అడ్మిన్') : tr('Principal Desk', 'ప్రిన్సిపాల్')} <ArrowRight size={14} />
      </a>
      <a class="btn" style="background:rgba(244,239,228,0.08);color:var(--ink-on-chalk);border-color:rgba(244,239,228,0.34);" href={appHref('/settings?tab=setup')}><Settings size={14} /> {tr('School Setup', 'పాఠశాల సెటప్')}</a>
    </div>
  </div>
</section>

{#if loading}
  <div class="card"><SkeletonList rows={4} /></div>
{:else if loadError}
  <ErrorState message={loadError} onRetry={load} />
{:else}
  <!-- AI insight summary -->
  <div class="insight-card" style="margin-bottom:16px;">
    <div class="insight-head">
      <span class="insight-ico"><Sparkles size={16} /></span>
      <h3>{tr('Today’s briefing', 'నేటి సారాంశం')}</h3>
      <span class="ai-tag">AI Summary</span>
    </div>
    <ul class="insight-list">
      {#each insights as line}
        <li><TrendingUp size={14} /><span>{line}</span></li>
      {/each}
    </ul>
    <div class="insight-actions">
      <a class="btn btn-soft btn-sm" href={appHref('/communication')}>Open Comms Center</a>
      <a class="btn btn-sm" href={appHref('/reports')}>View reports</a>
    </div>
  </div>

  <!-- KPI stat tiles -->
  <div class="dash-grid" style="margin-bottom:16px;">
    <div class="stat-tile dash-3">
      <div class="stat-label"><Users size={13} /> Attendance Today</div>
      <div class="stat-value">{attSummary.rate}%</div>
      <div class="meter"><i style={`width:${attSummary.rate}%`}></i></div>
      <div class="stat-foot"><small style="color:var(--muted);">{attSummary.present}/{attSummary.total} checked in</small><span class={`delta ${attSummary.rate >= 90 ? 'up' : 'down'}`}>{attSummary.rate >= 90 ? 'Healthy' : 'Low'}</span></div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><Wallet size={13} /> Fees Collected</div>
      <div class="stat-value">{inr(billSummary.paidAmount)}</div>
      <div class="meter"><i style={`width:${feePct}%`}></i></div>
      <div class="stat-foot"><small style="color:var(--muted);">{feePct}% of {inr(billSummary.totalAmount)}</small><span class="delta up">{feePct}%</span></div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><IndianRupee size={13} /> Pending Dues</div>
      <div class="stat-value">{inr(billSummary.pendingAmount)}</div>
      <div class="meter"><i style={`width:${100 - feePct}%;background:linear-gradient(90deg,var(--warning),var(--danger));`}></i></div>
      <div class="stat-foot"><a href={appHref('/finance')} style="font-size:0.74rem;text-decoration:underline;">Open fee ledger</a><span class="delta down">{100 - feePct}%</span></div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><BedDouble size={13} /> Hostel Occupancy</div>
      <div class="stat-value">{hostelSummary.occupiedBeds}/{hostelSummary.totalBeds}</div>
      <div class="meter"><i style={`width:${bedPct}%`}></i></div>
      <div class="stat-foot"><small style="color:var(--muted);">{pendingOutpasses.length} pending outpass(es)</small><span class="delta flat">{bedPct}%</span></div>
    </div>
  </div>

  <!-- Charts row -->
  <div class="dash-grid" style="margin-bottom:16px;">
    <div class="chart-card dash-8">
      <div class="chart-head">
        <div><h3>Alerts Delivered</h3><small>Last 7 days across WhatsApp · SMS · Email</small></div>
        <span class="delta up">{analytics.successRate ?? 0}% live</span>
      </div>
      {#if dayPoints.length}
        <AreaChart series={[{ label: 'Deliveries', color: 'var(--viz-2)', points: dayPoints }]} labels={dayLabels} height={210} />
      {:else}
        <div style="color:var(--muted);font-size:0.84rem;padding:24px 0;">No delivery history yet.</div>
      {/if}
      <div class="viz-legend">
        <span class="legend-dot"><i style="background:var(--viz-2);"></i> Total {analytics.total}</span>
        <span class="legend-dot"><i style="background:var(--viz-1);"></i> Sent {analytics.byStatus?.sent || 0}</span>
        <span class="legend-dot"><i style="background:var(--viz-3);"></i> Sandbox {sandboxCount}</span>
        <span class="legend-dot"><i style="background:var(--viz-4);"></i> Failed {analytics.byStatus?.failed || 0}</span>
      </div>
    </div>
    <div class="chart-card dash-4">
      <div class="chart-head"><div><h3>Fee Recovery</h3><small>Paid vs pending this term</small></div></div>
      <div style="display:flex;align-items:center;gap:18px;">
        <DonutChart pct={feePct} color="var(--viz-1)" />
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div><div style="font-size:0.72rem;color:var(--muted);">Collected</div><strong class="money-pos" style="font-size:1rem;">{inr(billSummary.paidAmount)}</strong></div>
          <div><div style="font-size:0.72rem;color:var(--muted);">Pending</div><strong class="money-neg" style="font-size:1rem;">{inr(billSummary.pendingAmount)}</strong></div>
        </div>
      </div>
      <div class="soft-panel" style="font-size:0.78rem;color:var(--muted);">Hostel beds filled: <strong style="color:var(--text-strong);">{bedPct}%</strong> · Canteen float: <strong style="color:var(--text-strong);">{inr(hostelSummary.canteenFloatInr || 0)}</strong></div>
    </div>
  </div>

  <div class="dash-grid" style="align-items:start;">
    <div class="dash-8" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <AlertTriangle size={16} style="color:var(--warning);" />
            <div><h3>Needs Attention Today</h3><small>Exceptions across attendance, grades &amp; hostel outpasses</small></div>
          </div>
          <span class={`badge ${risks.length ? 'warn' : 'good'}`}>{risks.length} open</span>
        </div>
        {#if risks.length}
          <div class="list-stack">
            {#each risks as r}
              <div class="list-item">
                <div><strong>{r.title}</strong><small>{r.detail}</small></div>
                <div class="chip-row">
                  <span class={`badge ${r.level}`}>{r.level === 'bad' ? 'Academic' : 'Review'}</span>
                  <a class="btn btn-sm" href={appHref(r.href)}>Open <ArrowRight size={12} /></a>
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <div style="display:flex;align-items:center;gap:8px;color:var(--success);"><CheckCircle2 size={16} /> <strong>All campus indicators look clear today.</strong></div>
        {/if}
      </section>
    </div>

    <div class="dash-4" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;"><Bell size={16} style="color:var(--accent);" /><div><h3>{tr('Quick Broadcast', 'త్వరిత ప్రకటన')}</h3><small>{tr('Rain holiday, bus delay, or urgent circular', 'వర్షం సెలవు, బస్సు ఆలస్యం లేదా అత్యవసర ప్రకటన')}</small></div></div>
        </div>
        <form class="list-stack" onsubmit={requestBroadcast}>
          <label class="field">{tr('Subject', 'విషయం')}<input bind:value={alertTitle} placeholder="e.g. Rain Holiday Notice" /></label>
          <label class="field">{tr('Message', 'సందేశం')}<textarea bind:value={alertMsg} required placeholder="Write the exact announcement before broadcasting to parents & staff…"></textarea></label>
          <button type="submit" class="btn btn-danger btn-sm" disabled={alertBusy}>{alertBusy ? tr('Publishing…', 'పంపిస్తున్నాము…') : tr('Review & Send Alert', 'పరిశీలించి పంపండి')}</button>
        </form>
      </section>

      <ConfirmDialog
        open={confirmBroadcast}
        title={tr('Send campus-wide alert?', 'పాఠశాల మొత్తం ప్రకటన పంపాలా?')}
        message={`Audience: ALL parents, students & staff. Subject: "${alertTitle.trim() || 'Campus Alert'}". Message: "${alertMsg.trim()}"`}
        confirmLabel={alertBusy ? 'Sending…' : 'Send Broadcast'}
        danger
        onCancel={() => (confirmBroadcast = false)}
        onConfirm={publishAlert}
      />

      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;"><FileText size={16} style="color:var(--primary);" /><div><h3>Recent Notices</h3><small>Latest circulars published to campus</small></div></div>
          <a class="btn btn-sm" href={appHref('/communication')}>Manage</a>
        </div>
        {#if notices.length}
          <div class="list-stack">
            {#each notices as n}
              <div class="list-item"><div><strong>{n.title}</strong><small>{n.target || 'All'} · {n.category || 'Circular'}</small></div><span class="badge info">{n.target || 'All'}</span></div>
            {/each}
          </div>
        {:else}
          <div style="color:var(--muted);font-size:0.82rem;">No notices posted yet.</div>
        {/if}
      </section>
    </div>
  </div>
{/if}

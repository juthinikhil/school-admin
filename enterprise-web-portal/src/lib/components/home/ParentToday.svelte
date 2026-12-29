<script lang="ts">
  import {
    ArrowRight,
    BookOpen,
    Bus,
    Calendar,
    IndianRupee,
    Sparkles,
    TrendingUp,
    Users,
    Utensils,
    Wallet
  } from '@lucide/svelte';
  import DonutChart from '#lib/components/DonutChart.svelte';
  import QrSvg from '#lib/components/QrSvg.svelte';
  import SkeletonList from '#lib/components/SkeletonList.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import {
    apiFetch,
    appHref,
    getChildIds,
    getSiteSettings,
    inr,
    showToast,
    tenantState,
    tr,
    whatsappShareUrl,
    type UserProfile
  } from '#lib/school.svelte';

  let { user }: { user: UserProfile } = $props();

  const childIds = $derived(getChildIds(user));
  let selectedChildId = $state('');
  let loading = $state(true);
  let loadError = $state('');

  let attSummary = $state({ rate: 100, present: 0, total: 0 });
  let invoices = $state<any[]>([]);
  let recaps = $state<any[]>([]);
  let assignments = $state<any[]>([]);
  let transport = $state<any[]>([]);
  let messMenu = $state<any[]>([]);
  let wallets = $state<any[]>([]);
  let holidays = $state<any[]>([]);
  let courses = $state<any[]>([]);
  let leaveForm = $state({ classId: '', leaveDate: new Date().toISOString().split('T')[0], reason: '' });
  let leaveBusy = $state(false);

  const activeChildId = $derived(selectedChildId || childIds[0] || user.username);
  const site = $derived(getSiteSettings(tenantState.value));
  const activeUpi = $derived(site.upiId || 'jananvarta.fees@sbi');
  const todayDay = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  async function load(childId: string) {
    loading = true;
    loadError = '';
    try {
      const attQs = childId ? `?studentId=${encodeURIComponent(childId)}` : '';
      const [attRes, bRes, rcRes, aRes, trRes, mmRes, cwRes, hlRes, cRes] = await Promise.all([
        apiFetch(`/api/attendance/attendance${attQs}`),
        apiFetch('/api/billing/invoices'),
        apiFetch('/api/academic/recaps').catch(() => ({ recaps: [] })),
        apiFetch('/api/academic/assignments').catch(() => ({ assignments: [] })),
        apiFetch('/api/attendance/transport').catch(() => ({ routes: [] })),
        apiFetch('/api/hostel/mess/menu').catch(() => ({ menu: [] })),
        apiFetch('/api/hostel/canteen/wallets').catch(() => ({ wallets: [] })),
        apiFetch('/api/attendance/holidays').catch(() => ({ holidays: [] })),
        apiFetch('/api/academic/courses').catch(() => ({ courses: [] }))
      ]);
      attSummary = attRes.summary || { rate: 100, present: 0, total: 0 };
      invoices = bRes.invoices || [];
      recaps = rcRes.recaps || [];
      assignments = aRes.assignments || [];
      transport = trRes.routes || [];
      messMenu = mmRes.menu || [];
      wallets = cwRes.wallets || [];
      holidays = (hlRes.holidays || []).slice(0, 3);
      courses = cRes.courses || [];
      if (!leaveForm.classId && courses.length) leaveForm.classId = courses[0].id;
    } catch (err: any) {
      loadError = err?.message || 'Could not load family daybook';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    load(activeChildId);
  });

  const childInvoices = $derived(invoices.filter((i) => i.studentId === activeChildId && i.status !== 'Cancelled'));
  const pendingInv = $derived(
    invoices.find((i) => i.status !== 'Paid' && i.status !== 'Cancelled' && i.studentId === activeChildId) || null
  );
  const feeTotals = $derived.by(() => {
    let total = 0, paid = 0, pending = 0;
    for (const inv of childInvoices) {
      const amt = Number(inv.amount || 0);
      total += amt;
      if (inv.status === 'Paid') paid += amt;
      else pending += amt;
    }
    return { total, paid, pending };
  });
  const feePct = $derived(feeTotals.total ? Math.round((feeTotals.paid / feeTotals.total) * 100) : 100);
  const todayMenu = $derived(messMenu.find((m) => m.dayOfWeek === todayDay) || messMenu[0] || null);
  const wallet = $derived(wallets.find((w) => w.studentId === activeChildId) || null);

  const insights = $derived.by(() => {
    const out: string[] = [];
    if (attSummary.rate < 90) {
      out.push(`Attendance for ${activeChildId} is ${attSummary.rate}% (${attSummary.present}/${attSummary.total} days) — below the 90% target.`);
    } else {
      out.push(`Attendance for ${activeChildId} is on track at ${attSummary.rate}% (${attSummary.present}/${attSummary.total} days).`);
    }
    if (pendingInv) {
      out.push(`${inr(pendingInv.amount)} fee is due for ${pendingInv.term} (Receipt #${pendingInv.id}). Pay via UPI QR below.`);
    } else {
      out.push(`All term fee invoices for ${activeChildId} are cleared.`);
    }
    out.push(`${recaps.length} class recap(s) and ${assignments.length} homework assignment(s) available to review.`);
    if (transport[0]) {
      out.push(`School bus ${transport[0].routeName} is currently marked ${transport[0].status || 'On Time'}.`);
    } else if (site.enableHostel) {
      out.push(`Hostel canteen wallet balance is ${inr(wallet?.balance || 0)}.`);
    }
    return out.slice(0, 4);
  });

  async function submitLeave(e: Event) {
    e.preventDefault();
    if (!leaveForm.reason.trim()) return;
    leaveBusy = true;
    try {
      await apiFetch('/api/attendance/leaves', {
        method: 'POST',
        body: JSON.stringify({
          studentId: activeChildId,
          classId: leaveForm.classId,
          leaveDate: leaveForm.leaveDate,
          reason: leaveForm.reason.trim()
        })
      });
      showToast('Leave request sent to class teacher.');
      leaveForm.reason = '';
    } catch (err: any) {
      showToast(err.message || 'Could not submit leave', true);
    } finally {
      leaveBusy = false;
    }
  }
</script>

<div class="section-title" style="margin-bottom:14px;">
  <div>
    <div class="mono" style="font-size:0.68rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--accent);font-weight:600;">
      Family Dashboard · Student {activeChildId}
    </div>
    <h2 style="font-size:clamp(1.3rem,2.2vw,1.65rem);margin-top:2px;">{tr('Namaste', 'నమస్తే')}, {user.fullName}</h2>
    <small>Attendance is {attSummary.rate}%. {pendingInv ? `${inr(pendingInv.amount)} fee due for ${pendingInv.term}.` : 'All fee terms are paid.'}</small>
  </div>
  <div class="chip-row">
    <a class="btn btn-primary" href={appHref('/finance')}>
      {pendingInv ? `Pay ${inr(pendingInv.amount)}` : 'Fee Receipts'} <ArrowRight size={14} />
    </a>
    <a class="btn" href={appHref(`/student-profile?id=${encodeURIComponent(activeChildId)}`)}>Report Card</a>
  </div>
</div>

{#if childIds.length > 1}
  <div class="soft-panel chip-row" style="margin-bottom:14px;">
    <span class="mono" style="font-size:0.72rem;color:var(--muted);text-transform:uppercase;">Child:</span>
    {#each childIds as cid}
      <button type="button" class={`chip ${activeChildId === cid ? 'active' : ''}`} onclick={() => (selectedChildId = cid)}>{cid}</button>
    {/each}
  </div>
{/if}

{#if loading}
  <div class="card"><SkeletonList rows={4} /></div>
{:else if loadError}
  <ErrorState message={loadError} onRetry={() => load(activeChildId)} />
{:else}
  <div class="insight-card" style="margin-bottom:16px;">
    <div class="insight-head">
      <span class="insight-ico"><Sparkles size={16} /></span>
      <h3>{tr('Today’s family briefing', 'నేటి కుటుంబ సారాంశం')}</h3>
      <span class="ai-tag">AI Summary</span>
    </div>
    <ul class="insight-list">
      {#each insights as line, i}
        <li>
          {#if i === 0}<TrendingUp size={14} />{:else if i === 1}<IndianRupee size={14} />{:else if i === 2}<BookOpen size={14} />{:else}<Bus size={14} />{/if}
          <span>{line}</span>
        </li>
      {/each}
    </ul>
    <div class="insight-actions">
      <a class="btn btn-soft btn-sm" href={appHref('/academics')}>Open Subjects</a>
      <a class="btn btn-sm" href={appHref(`/student-profile?id=${encodeURIComponent(activeChildId)}`)}>View Report Card</a>
    </div>
  </div>

  <div class="dash-grid" style="margin-bottom:16px;">
    <div class="stat-tile dash-3">
      <div class="stat-label"><Users size={13} /> Attendance</div>
      <div class="stat-value">{attSummary.rate}%</div>
      <div class="meter"><i style={`width:${attSummary.rate}%`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{attSummary.present}/{attSummary.total} days</small>
        <span class={`delta ${attSummary.rate >= 90 ? 'up' : 'down'}`}>{attSummary.rate >= 90 ? 'Healthy' : 'Low'}</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><IndianRupee size={13} /> Fee Balance</div>
      <div class="stat-value">{pendingInv ? inr(pendingInv.amount) : 'Cleared'}</div>
      <div class="meter"><i style={`width:${feePct}%`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{pendingInv ? pendingInv.term : 'No pending dues'}</small>
        <span class={`delta ${pendingInv ? 'down' : 'up'}`}>{feePct}% paid</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><BookOpen size={13} /> Diary &amp; Homework</div>
      <div class="stat-value">{assignments.length}</div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{recaps.length} class recap(s)</small>
        <span class="delta flat">Active</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      {#if site.enableHostel}
        <div class="stat-label"><Wallet size={13} /> Canteen Wallet</div>
        <div class="stat-value">{inr(wallet?.balance || 0)}</div>
        <div class="stat-foot">
          <small style="color:var(--muted);">{todayMenu ? `${todayMenu.dayOfWeek} menu ready` : 'Hostel account'}</small>
          <span class="delta up">Hostel</span>
        </div>
      {:else}
        <div class="stat-label"><Bus size={13} /> School Bus</div>
        <div class="stat-value" style="font-size:1.3rem;">{transport[0]?.status || 'On Time'}</div>
        <div class="stat-foot">
          <small style="color:var(--muted);">{transport[0]?.routeName || 'Campus Route'}</small>
          <span class="delta up">Route</span>
        </div>
      {/if}
    </div>
  </div>

  <div class="dash-grid">
    <div class="dash-8" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <BookOpen size={16} style="color:var(--primary);" />
            <div>
              <h3>{tr("Today's Class Diary & Homework", 'నేటి క్లాస్ డైరీ & హోంవర్క్')}</h3>
              <small>Latest updates posted by teachers</small>
            </div>
          </div>
          <a class="btn btn-sm" href={appHref('/academics')}>All Subjects</a>
        </div>
        {#if recaps.length || assignments.length}
          <div class="list-stack">
            {#each recaps.slice(0, 3) as rc}
              <div class="list-item">
                <div>
                  <strong>{rc.courseId} · {rc.topic}</strong>
                  <small>{rc.homework || 'Revised in class'} · {rc.teacherName || 'Teacher'}</small>
                </div>
                <span class="badge info">Recap</span>
              </div>
            {/each}
            {#each assignments.slice(0, 4) as a}
              <div class="list-item">
                <div>
                  <strong>{a.title}</strong>
                  <small>{a.courseId} · Due {a.dueDate}</small>
                </div>
                <span class="badge warn">{a.maxPoints}m</span>
              </div>
            {/each}
          </div>
        {:else}
          <div style="color:var(--muted);font-size:0.84rem;">No diary updates or homework posted yet.</div>
        {/if}
      </section>

      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <Bus size={16} style="color:var(--accent);" />
            <div>
              <h3>School Bus &amp; Quick Leave</h3>
              <small>{transport[0]?.routeName || 'Campus Route'} · {transport[0]?.status || 'On Time'}</small>
            </div>
          </div>
          <a class="btn btn-sm" target="_blank" rel="noopener" href={whatsappShareUrl(`Namaste! Checking bus/attendance status for ${activeChildId}.`)}>WhatsApp Office</a>
        </div>
        <form class="list-stack" onsubmit={submitLeave}>
          <div class="chip-row" role="group" aria-label={tr('Quick absence reasons', 'త్వరిత సెలవు కారణాలు')}>
            {#each [
              { en: 'Fever / Mild Illness', te: 'జ్వరం / అనారోగ్యం' },
              { en: 'Family Function', te: 'కుటుంబ కార్యక్రమం' },
              { en: 'Out of Town / Travel', te: 'ప్రయాణం' },
              { en: 'Medical Checkup', te: 'వైద్య పరీక్ష' }
            ] as preset}
              <button
                type="button"
                class="chip"
                onclick={() => (leaveForm.reason = preset.en)}
              >
                {tr(preset.en, preset.te)}
              </button>
            {/each}
          </div>
          <div class="form-row">
            <label class="field">
              Class
              <select bind:value={leaveForm.classId} required>
                {#each courses as c}<option value={c.id}>{c.title}</option>{/each}
              </select>
            </label>
            <label class="field">
              Leave Date
              <input type="date" bind:value={leaveForm.leaveDate} required />
            </label>
            <label class="field">
              Reason
              <input bind:value={leaveForm.reason} required placeholder="e.g. Family function / mild fever" />
            </label>
          </div>
          <button type="submit" class="btn btn-soft btn-sm" style="width:fit-content;" disabled={leaveBusy}>
            {leaveBusy ? 'Sending…' : 'Submit Leave Request'}
          </button>
        </form>
      </section>
    </div>

    <div class="dash-4" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      {#if feeTotals.total > 0}
        <div class="chart-card">
          <div class="chart-head">
            <div><h3>Term Fee Status</h3><small>Paid vs pending for {activeChildId}</small></div>
          </div>
          <div style="display:flex;align-items:center;gap:18px;">
            <DonutChart pct={feePct} color="var(--viz-1)" />
            <div style="display:flex;flex-direction:column;gap:6px;">
              <div><div style="font-size:0.72rem;color:var(--muted);">Paid</div><strong class="money-pos">{inr(feeTotals.paid)}</strong></div>
              <div><div style="font-size:0.72rem;color:var(--muted);">Pending</div><strong class="money-neg">{inr(feeTotals.pending)}</strong></div>
            </div>
          </div>
        </div>
      {/if}

      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <IndianRupee size={16} style="color:var(--primary);" />
            <div>
              <h3>Fee Payment (UPI)</h3>
              <small>{pendingInv ? pendingInv.term : 'No pending dues'}</small>
            </div>
          </div>
          <span class={`badge ${pendingInv ? 'warn' : 'good'}`}>{pendingInv ? inr(pendingInv.amount) : 'Cleared'}</span>
        </div>
        {#if pendingInv}
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
            <QrSvg value={`upi://pay?pa=${encodeURIComponent(activeUpi)}&pn=${encodeURIComponent(tenantState.value.schoolName)}&am=${pendingInv.amount}&cu=INR&tn=${pendingInv.id}`} size={92} />
            <div style="flex:1;min-width:140px;display:flex;flex-direction:column;gap:6px;">
              <strong style="color:var(--text-strong);">{inr(pendingInv.amount)}</strong>
              <small style="color:var(--muted);">Scan with GPay / PhonePe · Receipt #{pendingInv.id}</small>
              <a class="btn btn-soft btn-sm" href={appHref('/finance')}>Open Receipt &amp; Pay</a>
            </div>
          </div>
        {:else}
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.84rem;">All term fees for {activeChildId} are paid.</p>
          <a class="btn btn-sm" href={appHref('/finance')}>Download Receipts</a>
        {/if}
      </section>

      {#if site.enableHostel}
        <section class="card">
          <div class="card-header">
            <div style="display:flex;align-items:center;gap:9px;">
              <Utensils size={16} style="color:var(--accent);" />
              <div>
                <h3>Mess &amp; Canteen</h3>
                <small>{todayMenu ? `${todayMenu.dayOfWeek} menu` : 'Hostel'}</small>
              </div>
            </div>
            <span class="badge good">{inr(wallet?.balance || 0)}</span>
          </div>
          {#if todayMenu}
            <div class="list-stack" style="font-size:0.82rem;gap:6px;">
              <div class="soft-panel"><strong>Breakfast:</strong> {todayMenu.breakfast}</div>
              <div class="soft-panel"><strong>Lunch:</strong> {todayMenu.lunch}</div>
              <div class="soft-panel"><strong>Dinner:</strong> {todayMenu.dinner}</div>
              <a class="btn btn-sm" style="width:fit-content;margin-top:4px;" href={appHref('/hostel')}>Outpass &amp; Top-Up</a>
            </div>
          {/if}
        </section>
      {/if}

      {#if holidays.length}
        <section class="card">
          <div class="card-header">
            <div style="display:flex;align-items:center;gap:9px;">
              <Calendar size={16} style="color:var(--primary);" />
              <div><h3>Upcoming Holidays</h3><small>Campus calendar</small></div>
            </div>
          </div>
          <div class="list-stack">
            {#each holidays as h}
              <div class="list-item">
                <div><strong>{h.title}</strong><small>{h.category}</small></div>
                <span class="mono" style="font-size:0.74rem;color:var(--muted);">{h.holidayDate}</span>
              </div>
            {/each}
          </div>
        </section>
      {/if}
    </div>
  </div>
{/if}

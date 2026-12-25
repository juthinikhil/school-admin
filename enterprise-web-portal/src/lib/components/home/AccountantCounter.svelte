<script lang="ts">
  import {
    ArrowRight,
    CreditCard,
    IndianRupee,
    Receipt,
    Search,
    Sparkles,
    TrendingUp,
    Wallet
  } from '@lucide/svelte';
  import DonutChart from '#lib/components/DonutChart.svelte';
  import BarChart from '#lib/components/BarChart.svelte';
  import QrSvg from '#lib/components/QrSvg.svelte';
  import SkeletonList from '#lib/components/SkeletonList.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, getSiteSettings, inr, showToast, tenantState, whatsappShareUrl, type UserProfile } from '#lib/school.svelte';

  let { user }: { user: UserProfile } = $props();

  let loading = $state(true);
  let loadError = $state('');
  let invoices = $state<any[]>([]);
  let summary = $state({ totalAmount: 0, paidAmount: 0, pendingAmount: 0 });
  let query = $state('');
  let statusFilter = $state<'all' | 'pending' | 'paid'>('pending');
  let busyId = $state('');
  let confirmUpiId = $state('');
  let upiRef = $state('');
  let searchEl = $state<HTMLInputElement | null>(null);

  const site = $derived(getSiteSettings(tenantState.value));
  const activeUpi = $derived(site.upiId || 'jananvarta.fees@sbi');

  async function load() {
    loading = true;
    loadError = '';
    try {
      const bRes = await apiFetch('/api/billing/invoices');
      invoices = bRes.invoices || [];
      summary = bRes.summary || { totalAmount: 0, paidAmount: 0, pendingAmount: 0 };
    } catch (err: any) {
      loadError = err?.message || 'Could not load fee ledger';
    } finally {
      loading = false;
      setTimeout(() => searchEl?.focus({ preventScroll: true }), 40);
    }
  }

  $effect(() => {
    load();
  });

  const pct = $derived(summary.totalAmount ? Math.round((summary.paidAmount / summary.totalAmount) * 100) : 100);
  const pendingCount = $derived(invoices.filter((i) => i.status !== 'Paid' && i.status !== 'Cancelled').length);

  const filtered = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return invoices
      .filter((i) => {
        if (statusFilter === 'pending' && (i.status === 'Paid' || i.status === 'Cancelled')) return false;
        if (statusFilter === 'paid' && i.status !== 'Paid') return false;
        if (!q) return true;
        return `${i.studentName} ${i.studentId} ${i.term} ${i.id}`.toLowerCase().includes(q);
      })
      .slice(0, 18);
  });

  const split = $derived.by(() => {
    let upi = 0, cash = 0, other = 0;
    for (const inv of invoices) {
      if (inv.status !== 'Paid') continue;
      const m = String(inv.paymentMode || '').toLowerCase();
      if (m.includes('upi')) upi += Number(inv.amount || 0);
      else if (m.includes('cash')) cash += Number(inv.amount || 0);
      else other += Number(inv.amount || 0);
    }
    return { upi, cash, other };
  });

  const paidTotal = $derived(split.upi + split.cash + split.other);
  const upiShare = $derived(paidTotal ? Math.round((split.upi / paidTotal) * 100) : 0);
  const cashShare = $derived(paidTotal ? Math.round((split.cash / paidTotal) * 100) : 0);

  const insights = $derived.by(() => {
    const out: string[] = [];
    out.push(`Fee recovery is at ${pct}% — ${inr(summary.paidAmount)} collected of ${inr(summary.totalAmount)} billed.`);
    if (pendingCount > 0) {
      out.push(`${pendingCount} unpaid receipt(s) totaling ${inr(summary.pendingAmount)} remain open for collection.`);
    } else {
      out.push('All billed receipts are settled — zero pending dues in the ledger.');
    }
    if (paidTotal > 0) {
      out.push(`Collection channel split: UPI ${upiShare}% (${inr(split.upi)}), Cash ${cashShare}% (${inr(split.cash)}), NEFT/Card ${inr(split.other)}.`);
    }
    out.push('Search by student name, ID, or receipt # below to record UPI UTR or Cash payments immediately.');
    return out.slice(0, 4);
  });

  async function collect(inv: any, mode: 'UPI' | 'Cash', ref?: string) {
    const cleanRef = (ref || '').trim();
    if (mode === 'UPI' && !cleanRef) {
      confirmUpiId = String(inv.id);
      upiRef = '';
      showToast('Enter the UPI UTR / transaction reference to mark Paid.', true);
      return;
    }
    busyId = String(inv.id);
    try {
      await apiFetch(`/api/billing/invoices/${encodeURIComponent(inv.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'Paid',
          paymentMode: mode,
          paymentRef: mode === 'UPI' ? cleanRef : `CASH-${String(Date.now()).slice(-6)}`
        })
      });
      showToast(`Collected ${inr(inv.amount)} via ${mode} (${inv.studentName})`);
      confirmUpiId = '';
      upiRef = '';
      await load();
    } catch (err: any) {
      showToast(err.message || 'Collection failed', true);
    } finally {
      busyId = '';
    }
  }
</script>

<div class="section-title" style="margin-bottom:14px;">
  <div>
    <div class="mono" style="font-size:0.68rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--accent);font-weight:600;">
      Fee Counter POS · {user.fullName}
    </div>
    <h2 style="font-size:clamp(1.3rem,2.2vw,1.65rem);margin-top:2px;">Collect Fees &amp; Issue Receipts</h2>
    <small>{pendingCount} unpaid receipt(s) open · {pct}% collected of {inr(summary.totalAmount)} billed.</small>
  </div>
  <div class="chip-row">
    <a class="btn btn-primary" href={appHref('/finance')}>Full Ledger &amp; Tally <ArrowRight size={14} /></a>
    <a class="btn" href={appHref('/payroll')}><Wallet size={14} /> Staff Payroll</a>
  </div>
</div>

{#if loading}
  <div class="card"><SkeletonList rows={5} /></div>
{:else if loadError}
  <ErrorState message={loadError} onRetry={load} />
{:else}
  <div class="insight-card" style="margin-bottom:16px;">
    <div class="insight-head">
      <span class="insight-ico"><Sparkles size={16} /></span>
      <h3>Today’s counter briefing</h3>
      <span class="ai-tag">AI Summary</span>
    </div>
    <ul class="insight-list">
      {#each insights as line, i}
        <li>
          {#if i === 0}<TrendingUp size={14} />{:else if i === 1}<Receipt size={14} />{:else if i === 2}<CreditCard size={14} />{:else}<IndianRupee size={14} />{/if}
          <span>{line}</span>
        </li>
      {/each}
    </ul>
    <div class="insight-actions">
      <a class="btn btn-soft btn-sm" href={appHref('/finance?tab=struct')}>Fee Structures</a>
      <a class="btn btn-sm" href={appHref('/reports')}>Export Reports</a>
    </div>
  </div>

  <div class="dash-grid" style="margin-bottom:16px;">
    <div class="stat-tile dash-3">
      <div class="stat-label"><Wallet size={13} /> Collected</div>
      <div class="stat-value">{inr(summary.paidAmount)}</div>
      <div class="meter"><i style={`width:${pct}%`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{pct}% recovered</small>
        <span class="delta up">{pct}%</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><IndianRupee size={13} /> Pending Dues</div>
      <div class="stat-value">{inr(summary.pendingAmount)}</div>
      <div class="meter"><i style={`width:${100 - pct}%;background:linear-gradient(90deg,var(--warning),var(--danger));`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{pendingCount} receipts open</small>
        <span class={`delta ${pendingCount > 0 ? 'down' : 'up'}`}>{100 - pct}%</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><CreditCard size={13} /> UPI Channel</div>
      <div class="stat-value">{inr(split.upi)}</div>
      <div class="meter"><i style={`width:${upiShare}%;background:var(--viz-2);`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">Digital receipts</small>
        <span class="delta flat">{upiShare}%</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><Receipt size={13} /> Cash Drawer</div>
      <div class="stat-value">{inr(split.cash)}</div>
      <div class="meter"><i style={`width:${cashShare}%;background:var(--viz-3);`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">NEFT/Card: {inr(split.other)}</small>
        <span class="delta flat">{cashShare}%</span>
      </div>
    </div>
  </div>

  {#if summary.totalAmount > 0}
    <div class="dash-grid" style="margin-bottom:16px;">
      <div class="chart-card dash-6">
        <div class="chart-head">
          <div><h3>Collection Split</h3><small>Paid receipts by payment mode</small></div>
        </div>
        <BarChart
          items={[
            { label: 'UPI', value: split.upi, max: paidTotal || 1, color: 'var(--viz-2)', hint: `${inr(split.upi)} (${upiShare}%)` },
            { label: 'Cash', value: split.cash, max: paidTotal || 1, color: 'var(--viz-3)', hint: `${inr(split.cash)} (${cashShare}%)` },
            { label: 'NEFT / Card', value: split.other, max: paidTotal || 1, color: 'var(--viz-5)', hint: inr(split.other) }
          ]}
        />
      </div>
      <div class="chart-card dash-6">
        <div class="chart-head">
          <div><h3>Fee Recovery</h3><small>Collected vs pending this term</small></div>
        </div>
        <div style="display:flex;align-items:center;gap:18px;">
          <DonutChart pct={pct} color="var(--viz-1)" />
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div><div style="font-size:0.72rem;color:var(--muted);">Collected</div><strong class="money-pos" style="font-size:1rem;">{inr(summary.paidAmount)}</strong></div>
            <div><div style="font-size:0.72rem;color:var(--muted);">Pending</div><strong class="money-neg" style="font-size:1rem;">{inr(summary.pendingAmount)}</strong></div>
          </div>
        </div>
        <div class="soft-panel" style="font-size:0.78rem;color:var(--muted);">
          Total billed: <strong style="color:var(--text-strong);">{inr(summary.totalAmount)}</strong> · Receipts logged: <strong style="color:var(--text-strong);">{invoices.length}</strong>
        </div>
      </div>
    </div>
  {/if}

  <div class="dash-grid">
    <section class="card dash-8" style="min-width:0;">
      <div class="card-header">
        <div class="chip-row">
          <button type="button" class={`chip ${statusFilter === 'pending' ? 'active' : ''}`} onclick={() => (statusFilter = 'pending')}>Pending ({pendingCount})</button>
          <button type="button" class={`chip ${statusFilter === 'paid' ? 'active' : ''}`} onclick={() => (statusFilter = 'paid')}>Paid</button>
          <button type="button" class={`chip ${statusFilter === 'all' ? 'active' : ''}`} onclick={() => (statusFilter = 'all')}>All ({invoices.length})</button>
        </div>
        <div style="position:relative;flex:1;min-width:210px;max-width:300px;">
          <span style="position:absolute;left:9px;top:50%;transform:translateY(-50%);color:var(--muted);display:flex;"><Search size={14} /></span>
          <input
            bind:this={searchEl}
            type="search"
            bind:value={query}
            placeholder="Name, student ID, receipt #…"
            style="padding-left:30px;min-height:32px;"
          />
        </div>
      </div>

      {#if filtered.length}
        <div class="table-wrap" style="border:none;border-radius:0;">
          <table class="mob-cards">
            <thead>
              <tr>
                <th>Student / Receipt</th>
                <th>Term</th>
                <th style="text-align:right;">Amount</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {#each filtered as inv}
                <tr>
                  <td data-label="Student">
                    <strong style="color:var(--text-strong);">{inv.studentName}</strong>
                    <div class="mono" style="font-size:0.72rem;color:var(--muted);">{inv.studentId} · #{inv.id}</div>
                  </td>
                  <td data-label="Term">{inv.term}</td>
                  <td data-label="Amount" class="mono" style="text-align:right;font-weight:600;color:var(--text-strong);">{inr(inv.amount)}</td>
                  <td data-label="Status">
                    <span class={`badge ${inv.status === 'Paid' ? 'good' : 'warn'}`}>{inv.status}</span>
                  </td>
                  <td data-label="Action">
                    {#if inv.status !== 'Paid' && inv.status !== 'Cancelled'}
                      {#if confirmUpiId === String(inv.id)}
                        <div class="chip-row">
                          <input class="input-sm mono" style="width:128px;" bind:value={upiRef} placeholder="UTR / Ref #" />
                          <button type="button" class="btn btn-soft btn-sm" disabled={busyId === String(inv.id)} onclick={() => collect(inv, 'UPI', upiRef)}>
                            {busyId === String(inv.id) ? '…' : 'Confirm'}
                          </button>
                          <button type="button" class="btn btn-sm" onclick={() => { confirmUpiId = ''; upiRef = ''; }}>Cancel</button>
                        </div>
                      {:else}
                        <div class="chip-row">
                          <button type="button" class="btn btn-soft btn-sm" disabled={busyId === String(inv.id)} onclick={() => { confirmUpiId = String(inv.id); upiRef = ''; }}>
                            UPI
                          </button>
                          <button type="button" class="btn btn-sm" disabled={busyId === String(inv.id)} onclick={() => collect(inv, 'Cash')}>
                            Cash
                          </button>
                          <a
                            class="btn btn-sm"
                            target="_blank"
                            rel="noopener"
                            href={whatsappShareUrl(`Namaste! Fee reminder: ${inv.studentName} (${inv.studentId}) has ${inr(inv.amount)} pending for ${inv.term} (Receipt #${inv.id}).`)}
                          >
                            Remind
                          </a>
                        </div>
                      {/if}
                    {:else}
                      <span class="mono" style="font-size:0.72rem;color:var(--muted);">{inv.paymentMode || 'Settled'}</span>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <div style="color:var(--muted);text-align:center;padding:20px 0;">No matching receipts found.</div>
      {/if}
    </section>

    <div class="dash-4" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <IndianRupee size={16} style="color:var(--primary);" />
            <div>
              <h3>Counter UPI Standee</h3>
              <small>Scan directly to school account</small>
            </div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;">
          <QrSvg value={`upi://pay?pa=${encodeURIComponent(activeUpi)}&pn=${encodeURIComponent(tenantState.value.schoolName)}&cu=INR`} size={136} />
          <code style="font-size:0.78rem;color:var(--text-strong);">{activeUpi}</code>
          <div style="width:100%;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--border);">
            <a class="btn btn-sm" href={appHref('/finance?tab=struct')}>Fee Structures</a>
            <a class="btn btn-sm" href={appHref('/reports')}>Exports</a>
          </div>
        </div>
      </section>
    </div>
  </div>
{/if}

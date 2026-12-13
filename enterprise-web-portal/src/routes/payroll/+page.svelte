<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, canAccess, inr, showToast, type UserProfile } from '#lib/school.svelte';

  let tab = $state<'slips' | 'expenses' | 'structures' | 'audit'>('slips');
  let loading = $state(true);
  let loadError = $state('');
  let slips = $state<any[]>([]);
  let paySummary = $state({ totalNet: 0, paidTotal: 0, pendingTotal: 0 });
  let expenses = $state<any[]>([]);
  let structures = $state<any[]>([]);
  let hrAudit = $state<any[]>([]);
  let staffUsers = $state<UserProfile[]>([]);

  let runOpen = $state(false);
  let monthLabel = $state('2026-12 (Dec)');

  let expOpen = $state(false);
  let expForm = $state({ category: 'Science Lab', title: '', vendor: '', amount: 4500, expenseDate: new Date().toISOString().split('T')[0] });

  async function loadAll(u?: UserProfile) {
    const isFinance = u ? canAccess(u, 'Principal', 'Accountant') : false;
    const canViewExpenses = u ? canAccess(u, 'Principal', 'Accountant', 'Staff') : false;
    loading = true;
    loadError = '';
    try {
      const [pRes, eRes, sRes] = await Promise.all([
        apiFetch('/api/hr/payroll'),
        canViewExpenses ? apiFetch('/api/hr/expenses') : Promise.resolve({ expenses: [] }),
        isFinance ? apiFetch('/api/hr/salary-structures') : Promise.resolve({ structures: [] })
      ]);
      slips = pRes.slips || [];
      paySummary = pRes.summary || { totalNet: 0, paidTotal: 0, pendingTotal: 0 };
      expenses = eRes.expenses || [];
      structures = sRes.structures || [];

      if (isFinance) {
        const [uRes, aRes] = await Promise.all([
          apiFetch('/api/auth/users').catch(() => ({ users: [] })),
          apiFetch('/api/hr/audit').catch(() => ({ logs: [] }))
        ]);
        staffUsers = (uRes.users || []).filter((x: UserProfile) => ['Principal', 'Teacher', 'Accountant', 'Staff'].includes(x.role));
        hrAudit = aRes.logs || [];
      }
    } catch (err: any) {
      loadError = err?.message || 'Could not load payroll data';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  const totalExp = $derived(expenses.reduce((a, x) => a + Number(x.amount || 0), 0));
  const pendingExp = $derived(expenses.filter((x) => x.status === 'Pending').length);
</script>

<SchoolShell
  title="Salaries & School Expenses (₹)"
  eyebrow="Monthly Staff Salary Slips · School Expense Approvals"
  allowedRoles={['Principal', 'Accountant', 'Teacher', 'Staff']}
  onUser={loadAll}
>
  {#snippet children(user)}
    {@const isFinance = canAccess(user, 'Principal', 'Accountant')}
    {@const canExpenses = canAccess(user, 'Principal', 'Accountant', 'Staff')}

    {#if !isFinance}
      <div class="role-scope-banner">
        <span><strong>{user.role} Payslips:</strong> Showing personal salary slips for <code>{user.username}</code>.</span>
        <span class="badge info">Personal Scope</span>
      </div>
    {/if}

    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadAll(user)} />
    {/if}

    <section class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Payroll (₹)</div><div class="kpi-value">{inr(paySummary.totalNet)}</div><div class="kpi-sub">{slips.length} salary slips</div></div>
      <div class="kpi-card"><div class="kpi-label">Disbursed Salaries</div><div class="kpi-value">{inr(paySummary.paidTotal)}</div><div class="kpi-sub">NEFT / Bank settled</div></div>
      <div class="kpi-card"><div class="kpi-label">Pending Payroll</div><div class="kpi-value">{inr(paySummary.pendingTotal)}</div><div class="kpi-sub">Awaiting payout</div></div>
      {#if canExpenses}
        <div class="kpi-card"><div class="kpi-label">School Expenses</div><div class="kpi-value">{inr(totalExp)}</div><div class="kpi-sub">{pendingExp} pending approval</div></div>
      {/if}
    </section>

    <section class="card">
      <div class="card-header">
        <div class="tabs" style="margin-bottom: 0; border-bottom: none; width: auto;">
          <button type="button" class={`tab-btn ${tab === 'slips' ? 'active' : ''}`} onclick={() => (tab = 'slips')}>Monthly Payslips ({slips.length})</button>
          {#if canExpenses}
            <button type="button" class={`tab-btn ${tab === 'expenses' ? 'active' : ''}`} onclick={() => (tab = 'expenses')}>School Expenses ({expenses.length})</button>
          {/if}
          {#if isFinance}
            <button type="button" class={`tab-btn ${tab === 'structures' ? 'active' : ''}`} onclick={() => (tab = 'structures')}>Pay Bands</button>
            <button type="button" class={`tab-btn ${tab === 'audit' ? 'active' : ''}`} onclick={() => (tab = 'audit')}>Activity Log ({hrAudit.length})</button>
          {/if}
        </div>
        <div class="chip-row no-print">
          <button class="btn btn-sm" type="button" onclick={() => window.print()}>Print Statement</button>
          {#if canExpenses}
            <button class="btn btn-soft btn-sm" type="button" onclick={() => (expOpen = true)}>+ Log Expense</button>
          {/if}
          {#if isFinance}
            <button class="btn btn-primary btn-sm" type="button" onclick={() => (runOpen = true)}>+ Run Monthly Payroll</button>
          {/if}
        </div>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'slips'}
        {#if slips.length}
        <div class="table-wrap">
          <table class="mob-cards">
            <thead><tr><th>Slip #</th><th>Employee</th><th>Month</th><th>Basic + Allow − PF</th><th>Net Pay (₹)</th><th>Status</th>{#if isFinance}<th>Action</th>{/if}</tr></thead>
            <tbody>
              {#each slips as s}
                <tr>
                  <td data-label="Slip #"><code>{s.id}</code></td>
                  <td data-label="Employee"><strong>{s.staffName}</strong><br /><small>{s.staffRole} · @{s.staffUsername}</small></td>
                  <td data-label="Month">{s.monthLabel}</td>
                  <td data-label="Breakdown"><small>{inr(s.baseSalary)} + {inr(s.allowances)} − {inr(s.deductions)}</small></td>
                  <td data-label="Net Pay"><strong>{inr(s.netPay)}</strong></td>
                  <td data-label="Status">
                    <span class={`badge ${s.status === 'Paid' ? 'good' : 'warn'}`}>{s.status}</span>
                    {#if s.paymentRef}<br /><small style="color: var(--primary);">{s.paymentMode} · {s.paymentRef}</small>{/if}
                  </td>
                  {#if isFinance}
                    <td>
                      {#if s.status !== 'Paid'}
                        <button class="btn btn-primary btn-sm" type="button" onclick={async () => { await apiFetch(`/api/hr/payroll/${encodeURIComponent(s.id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'Paid', paymentMode: 'NEFT' }) }); showToast(`Disbursed ${s.staffName}`); loadAll(user); }}>
                          Disburse NEFT
                        </button>
                      {:else}
                        <small style="color: var(--muted);">Settled</small>
                      {/if}
                    </td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No payslips generated" hint="Monthly salary slips will appear here after a payroll run." />
        {/if}
      {:else if tab === 'expenses'}
        {#if expenses.length}
        <div class="table-wrap">
          <table class="mob-cards">
            <thead><tr><th>Expense Item</th><th>Category &amp; Vendor</th><th>Date</th><th>Amount (₹)</th><th>Status</th>{#if isFinance}<th>Action</th>{/if}</tr></thead>
            <tbody>
              {#each expenses as x}
                <tr>
                  <td data-label="Expense"><strong>{x.title}</strong><br /><small>By {x.requestedBy}</small></td>
                  <td data-label="Category"><span class="badge info">{x.category}</span><br /><small>{x.vendor || '—'}</small></td>
                  <td data-label="Date">{x.expenseDate}</td>
                  <td data-label="Amount"><strong>{inr(x.amount)}</strong></td>
                  <td data-label="Status"><span class={`badge ${x.status === 'Paid' || x.status === 'Approved' ? 'good' : x.status === 'Rejected' ? 'bad' : 'warn'}`}>{x.status}</span></td>
                  {#if isFinance}
                    <td class="chip-row">
                      {#if x.status === 'Pending'}
                        <button class="btn btn-soft btn-sm" type="button" onclick={async () => { await apiFetch(`/api/hr/expenses/${x.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Approved' }) }); showToast('Approved'); loadAll(user); }}>Approve</button>
                      {/if}
                      {#if x.status !== 'Paid' && x.status !== 'Rejected'}
                        <button class="btn btn-primary btn-sm" type="button" onclick={async () => { await apiFetch(`/api/hr/expenses/${x.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Paid' }) }); showToast('Marked Paid'); loadAll(user); }}>Mark Paid</button>
                      {/if}
                    </td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No expenses logged" hint="Log operational expenses to track approvals and payouts." />
        {/if}
      {:else if tab === 'structures'}
        {#if structures.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Role Band</th><th>Basic Pay (₹)</th><th>HRA (₹)</th><th>DA (₹)</th><th>PF Deduction (₹)</th><th>Net Monthly (₹)</th></tr></thead>
            <tbody>
              {#each structures as st}
                <tr>
                  <td><strong>{st.role}</strong></td>
                  <td>{inr(st.baseSalary)}</td>
                  <td>{inr(st.hra)}</td>
                  <td>{inr(st.da)}</td>
                  <td>{inr(st.pfDeduction)}</td>
                  <td><strong>{inr(st.netSalary)}</strong></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No pay bands configured" hint="Salary structures define basic pay, HRA, DA, and PF for each role." />
        {/if}
      {:else}
        <div class="list">
          {#if hrAudit.length}
            {#each hrAudit.slice(0, 25) as log}
              <div class="list-item">
                <div><strong>{log.action}</strong> · <code>{log.actor}</code><small>{log.details || log.createdAt || ''}</small></div>
                <span class="badge info">{log.createdAt?.slice(0, 10) || 'HR'}</span>
              </div>
            {/each}
          {:else if !loading}
            <EmptyState title="No payroll activity yet" hint="Salary and expense actions will be logged here." />
          {/if}
        </div>
      {/if}
        </div>
      {/key}
    </section>

    <Drawer open={runOpen} title="Generate Monthly Payroll Run" onClose={() => (runOpen = false)}>
      <form
        class="list"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            const res = await apiFetch('/api/hr/payroll/generate', { method: 'POST', body: JSON.stringify({ monthLabel, staffMembers: staffUsers }) });
            runOpen = false;
            showToast(`Generated ${res.generatedCount} payroll slips for ${monthLabel}`);
            loadAll(user);
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <p><small>Generates payslips for all {staffUsers.length} active faculty and school staff members without duplicating existing slips.</small></p>
        <label class="field">Payroll Month<input required bind:value={monthLabel} placeholder="2027-01 (Jan)" /></label>
        <button class="btn btn-primary" type="submit">Generate All Slips</button>
      </form>
    </Drawer>

    <Drawer open={expOpen} title="Log Operational Expense (₹)" onClose={() => (expOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/hr/expenses', { method: 'POST', body: JSON.stringify(expForm) }); expOpen = false; expForm = { ...expForm, title: '', vendor: '' }; showToast('Expense logged'); loadAll(user); } catch (err: any) { showToast(err.message, true); } }}>
        <div class="form-row">
          <label class="field">Category<select bind:value={expForm.category}><option>Science Lab</option><option>Transport Diesel</option><option>Utilities &amp; Power</option><option>IT &amp; Smartboards</option><option>Sports &amp; Events</option></select></label>
          <label class="field">Date<input type="date" required bind:value={expForm.expenseDate} /></label>
        </div>
        <label class="field">Expense Title<input required bind:value={expForm.title} /></label>
        <div class="form-row">
          <label class="field">Vendor<input bind:value={expForm.vendor} /></label>
          <label class="field">Amount (₹)<input type="number" min={1} required bind:value={expForm.amount} /></label>
        </div>
        <button class="btn btn-primary" type="submit">Submit Expense</button>
      </form>
    </Drawer>
  {/snippet}
</SchoolShell>

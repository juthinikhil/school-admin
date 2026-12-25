<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, canAccess, inr, showToast, type UserProfile } from '#lib/school.svelte';
  import { readTabParam, selectTab } from '#lib/tabs.svelte';

  let tab = $state<'slips' | 'expenses' | 'structures' | 'audit'>('slips');

  $effect(() => {
    const t = readTabParam(['slips', 'expenses', 'structures', 'audit'] as const, 'slips');
    if (t) tab = t;
  });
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

  let bandOpen = $state(false);
  let bandEditing = $state(false);
  let bandBusy = $state(false);
  let bandForm = $state({ role: 'Teacher', baseSalary: 42000, hra: 8400, da: 4200, pfDeduction: 2400 });
  let deleteBandTarget = $state<any | null>(null);
  let deleteBandBusy = $state(false);

  let disburseTarget = $state<any | null>(null);
  let disburseBusy = $state(false);
  let disburseForm = $state({ paymentMode: 'NEFT', paymentRef: '' });
  let deleteSlipTarget = $state<any | null>(null);
  let deleteSlipBusy = $state(false);

  let deleteExpenseTarget = $state<any | null>(null);
  let deleteExpenseBusy = $state(false);

  function openBand(st?: any) {
    bandEditing = Boolean(st);
    bandForm = st
      ? { role: st.role, baseSalary: Number(st.baseSalary || 0), hra: Number(st.hra || 0), da: Number(st.da || 0), pfDeduction: Number(st.pfDeduction || 0) }
      : { role: 'Teacher', baseSalary: 42000, hra: 8400, da: 4200, pfDeduction: 2400 };
    bandOpen = true;
  }

  const bandNet = $derived(Math.max(0, Number(bandForm.baseSalary || 0) + Number(bandForm.hra || 0) + Number(bandForm.da || 0) - Number(bandForm.pfDeduction || 0)));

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
        <div class="tabs">
          <button type="button" class={`tab-btn ${tab === 'slips' ? 'active' : ''}`} onclick={() => selectTab('slips', 'slips')}>Monthly Payslips ({slips.length})</button>
          {#if canExpenses}
            <button type="button" class={`tab-btn ${tab === 'expenses' ? 'active' : ''}`} onclick={() => selectTab('expenses', 'slips')}>School Expenses ({expenses.length})</button>
          {/if}
          {#if isFinance}
            <button type="button" class={`tab-btn ${tab === 'structures' ? 'active' : ''}`} onclick={() => selectTab('structures', 'slips')}>Pay Bands</button>
            <button type="button" class={`tab-btn ${tab === 'audit' ? 'active' : ''}`} onclick={() => selectTab('audit', 'slips')}>Activity Log ({hrAudit.length})</button>
          {/if}
        </div>
        <div class="chip-row no-print">
          <button class="btn btn-sm" type="button" onclick={() => window.print()}>Print Statement</button>
          {#if canExpenses}
            <button class="btn btn-soft btn-sm" type="button" onclick={() => (expOpen = true)}>+ Log Expense</button>
          {/if}
          {#if tab === 'structures' && isFinance}
            <button class="btn btn-soft btn-sm" type="button" onclick={() => openBand()}>+ Add Pay Band</button>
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
                    <td class="chip-row">
                      {#if s.status !== 'Paid'}
                        <button class="btn btn-primary btn-sm" type="button" onclick={() => { disburseTarget = s; disburseForm = { paymentMode: 'NEFT', paymentRef: '' }; }}>
                          Disburse Salary
                        </button>
                        {#if canAccess(user, 'Principal')}
                          <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteSlipTarget = s)}>Delete</button>
                        {/if}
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
                        <button class="btn btn-soft btn-sm" type="button" onclick={async () => {
                          try {
                            await apiFetch(`/api/hr/expenses/${x.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Approved' }) });
                            showToast('Approved');
                            loadAll(user);
                          } catch (err: any) {
                            showToast(err.message, true);
                          }
                        }}>Approve</button>
                        <button class="btn btn-danger btn-sm" type="button" onclick={async () => {
                          try {
                            await apiFetch(`/api/hr/expenses/${x.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Rejected' }) });
                            showToast('Rejected');
                            loadAll(user);
                          } catch (err: any) {
                            showToast(err.message, true);
                          }
                        }}>Reject</button>
                      {/if}
                      {#if x.status !== 'Paid' && x.status !== 'Rejected'}
                        <button class="btn btn-primary btn-sm" type="button" onclick={async () => {
                          try {
                            await apiFetch(`/api/hr/expenses/${x.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Paid' }) });
                            showToast('Marked Paid');
                            loadAll(user);
                          } catch (err: any) {
                            showToast(err.message, true);
                          }
                        }}>Mark Paid</button>
                      {/if}
                      {#if canAccess(user, 'Principal')}
                        <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteExpenseTarget = x)}>Delete</button>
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
            <thead><tr><th>Role Band</th><th>Basic Pay (₹)</th><th>HRA (₹)</th><th>DA (₹)</th><th>PF Deduction (₹)</th><th>Net Monthly (₹)</th>{#if isFinance}<th>Action</th>{/if}</tr></thead>
            <tbody>
              {#each structures as st}
                <tr>
                  <td><strong>{st.role}</strong></td>
                  <td>{inr(st.baseSalary)}</td>
                  <td>{inr(st.hra)}</td>
                  <td>{inr(st.da)}</td>
                  <td>{inr(st.pfDeduction)}</td>
                  <td><strong>{inr(st.netSalary)}</strong></td>
                  {#if isFinance}
                    <td class="chip-row">
                      <button class="btn btn-sm" type="button" onclick={() => openBand(st)}>Edit</button>
                      <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteBandTarget = st)}>Delete</button>
                    </td>
                  {/if}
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

    <Drawer open={bandOpen} title={bandEditing ? `Edit Pay Band · ${bandForm.role}` : 'Add / Update Pay Band'} onClose={() => (bandOpen = false)}>
      <form
        class="list"
        onsubmit={async (e) => {
          e.preventDefault();
          bandBusy = true;
          try {
            await apiFetch('/api/hr/salary-structures', {
              method: 'POST',
              body: JSON.stringify({
                role: bandForm.role.trim(),
                baseSalary: Number(bandForm.baseSalary),
                hra: Number(bandForm.hra),
                da: Number(bandForm.da),
                pfDeduction: Number(bandForm.pfDeduction)
              })
            });
            bandOpen = false;
            showToast(`Saved pay band for ${bandForm.role}`);
            loadAll(user);
          } catch (err: any) {
            showToast(err?.message || 'Could not save pay band', true);
          } finally {
            bandBusy = false;
          }
        }}
      >
        <label class="field">Role Name<input required bind:value={bandForm.role} readonly={bandEditing} placeholder="e.g. Teacher, Lab Assistant, Warden" /></label>
        <div class="form-row">
          <label class="field">Basic Pay (₹)<input type="number" min={0} required bind:value={bandForm.baseSalary} /></label>
          <label class="field">HRA (₹)<input type="number" min={0} required bind:value={bandForm.hra} /></label>
        </div>
        <div class="form-row">
          <label class="field">DA (₹)<input type="number" min={0} required bind:value={bandForm.da} /></label>
          <label class="field">PF Deduction (₹)<input type="number" min={0} required bind:value={bandForm.pfDeduction} /></label>
        </div>
        <div class="soft-panel">
          <small>Estimated Net Monthly</small>
          <strong>{inr(bandNet)}</strong>
        </div>
        <button class="btn btn-primary" type="submit" disabled={bandBusy}>{bandBusy ? 'Saving…' : 'Save Pay Band'}</button>
      </form>
    </Drawer>

    <Drawer open={disburseTarget !== null} title={disburseTarget ? `Disburse Salary · ${disburseTarget.staffName}` : 'Disburse Salary'} onClose={() => (disburseTarget = null)}>
      {#if disburseTarget}
        <form
          class="list"
          onsubmit={async (e) => {
            e.preventDefault();
            disburseBusy = true;
            try {
              await apiFetch(`/api/hr/payroll/${encodeURIComponent(disburseTarget.id)}`, {
                method: 'PATCH',
                body: JSON.stringify({
                  status: 'Paid',
                  paymentMode: disburseForm.paymentMode,
                  paymentRef: disburseForm.paymentRef.trim() || undefined
                })
              });
              showToast(`Disbursed ${inr(disburseTarget.netPay)} to ${disburseTarget.staffName}`);
              disburseTarget = null;
              loadAll(user);
            } catch (err: any) {
              showToast(err?.message || 'Disbursement failed', true);
            } finally {
              disburseBusy = false;
            }
          }}
        >
          <div class="soft-panel">
            <small>{disburseTarget.monthLabel} · {disburseTarget.staffRole}</small>
            <strong>Net Pay: {inr(disburseTarget.netPay)}</strong>
          </div>
          <label class="field">
            Payment Mode
            <select bind:value={disburseForm.paymentMode}>
              <option value="NEFT">NEFT</option>
              <option value="UPI">UPI</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cheque">Cheque</option>
            </select>
          </label>
          <label class="field">UTR / Reference No (optional)<input bind:value={disburseForm.paymentRef} placeholder="e.g. UTR-20261225-001" /></label>
          <button class="btn btn-primary" type="submit" disabled={disburseBusy}>{disburseBusy ? 'Processing…' : 'Confirm Disbursement'}</button>
        </form>
      {/if}
    </Drawer>

    <ConfirmDialog
      open={deleteBandTarget !== null}
      title={deleteBandTarget ? `Delete pay band "${deleteBandTarget.role}"?` : 'Delete Pay Band'}
      message="Existing generated payslips are kept, but future payroll runs will no longer use this band."
      confirmLabel={deleteBandBusy ? 'Deleting…' : 'Delete Band'}
      danger
      busy={deleteBandBusy}
      onCancel={() => (deleteBandTarget = null)}
      onConfirm={async () => {
        if (!deleteBandTarget) return;
        deleteBandBusy = true;
        try {
          await apiFetch(`/api/hr/salary-structures/${deleteBandTarget.id}`, { method: 'DELETE' });
          showToast(`Deleted pay band ${deleteBandTarget.role}`);
          deleteBandTarget = null;
          loadAll(user);
        } catch (err: any) {
          showToast(err?.message || 'Delete failed', true);
        } finally {
          deleteBandBusy = false;
        }
      }}
    />

    <ConfirmDialog
      open={deleteSlipTarget !== null}
      title={deleteSlipTarget ? `Delete payslip ${deleteSlipTarget.id}?` : 'Delete Payslip'}
      message={deleteSlipTarget ? `Removes pending payslip for ${deleteSlipTarget.staffName} (${deleteSlipTarget.monthLabel}). Settled slips cannot be deleted.` : ''}
      confirmLabel={deleteSlipBusy ? 'Deleting…' : 'Delete Slip'}
      danger
      busy={deleteSlipBusy}
      onCancel={() => (deleteSlipTarget = null)}
      onConfirm={async () => {
        if (!deleteSlipTarget) return;
        deleteSlipBusy = true;
        try {
          await apiFetch(`/api/hr/payroll/${encodeURIComponent(deleteSlipTarget.id)}`, { method: 'DELETE' });
          showToast(`Deleted payslip ${deleteSlipTarget.id}`);
          deleteSlipTarget = null;
          loadAll(user);
        } catch (err: any) {
          showToast(err?.message || 'Delete failed', true);
        } finally {
          deleteSlipBusy = false;
        }
      }}
    />

    <ConfirmDialog
      open={deleteExpenseTarget !== null}
      title={deleteExpenseTarget ? `Delete expense "${deleteExpenseTarget.title}"?` : 'Delete Expense'}
      message="Removes this expense record permanently from the payroll register."
      confirmLabel={deleteExpenseBusy ? 'Deleting…' : 'Delete Expense'}
      danger
      busy={deleteExpenseBusy}
      onCancel={() => (deleteExpenseTarget = null)}
      onConfirm={async () => {
        if (!deleteExpenseTarget) return;
        deleteExpenseBusy = true;
        try {
          await apiFetch(`/api/hr/expenses/${deleteExpenseTarget.id}`, { method: 'DELETE' });
          showToast(`Deleted expense "${deleteExpenseTarget.title}"`);
          deleteExpenseTarget = null;
          loadAll(user);
        } catch (err: any) {
          showToast(err?.message || 'Delete failed', true);
        } finally {
          deleteExpenseBusy = false;
        }
      }}
    />
  {/snippet}
</SchoolShell>

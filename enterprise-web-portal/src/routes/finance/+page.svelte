<script lang="ts">
  import SchoolShell from '$lib/components/SchoolShell.svelte';
  import Drawer from '$lib/components/Drawer.svelte';
  import QrSvg from '$lib/components/QrSvg.svelte';
  import { apiFetch, canAccess, getChildIds, inr, showToast, type UserProfile } from '$lib/school.svelte';

  let tab = $state<'ledger' | 'struct'>('ledger');
  let statusFilter = $state('');
  let invoices = $state<any[]>([]);
  let summary = $state({ totalAmount: 0, paidAmount: 0, pendingAmount: 0 });
  let structures = $state<any[]>([]);
  let students = $state<UserProfile[]>([]);

  let invOpen = $state(false);
  let invForm = $state<Record<string, any>>({ _editing: '', studentId: '', term: 'Term 3 Tuition', amount: 14500, status: 'Pending', paymentMode: '', paymentRef: '' });
  let payInv = $state<any>(null);
  let payMode = $state('UPI');
  let payRef = $state('');
  let fsOpen = $state(false);
  let fsForm = $state({ classGrade: '', tuitionFee: 12500, transportFee: 2400, examFee: 800, labFee: 900 });
  let bulkOpen = $state(false);
  let bulkForm = $state({ term: 'Term 3 Tuition', gradeFilter: 'Class 9', discountPct: 0, lateFee: 0, concessionNote: '' });
  let pageNum = $state(1);
  const perPage = 15;

  async function loadAll() {
    try {
      const q = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const [res, sRes, fsRes] = await Promise.all([
        apiFetch(`/api/billing/invoices${q}`),
        apiFetch('/api/auth/users?role=Student'),
        apiFetch('/api/billing/fee-structures')
      ]);
      invoices = res.invoices || [];
      summary = res.summary || { totalAmount: 0, paidAmount: 0, pendingAmount: 0 };
      students = sRes.users || [];
      structures = fsRes.structures || [];
      if (!invForm.studentId) invForm.studentId = sRes.users?.[0]?.linkedStudentId || '';
      pageNum = 1;
    } catch (err: any) {
      showToast(err.message, true);
    }
  }
  const totalPages = $derived(Math.max(1, Math.ceil(invoices.length / perPage)));
  const pagedInvoices = $derived(invoices.slice((pageNum - 1) * perPage, pageNum * perPage));
</script>

<SchoolShell
  title="Fees & Receipts (₹)"
  eyebrow="School Fee Ledger (INR)"
  allowedRoles={['Principal', 'Accountant', 'Parent', 'Student']}
  onUser={loadAll}
>
  {#snippet children(user)}
    {@const isFinanceAdmin = canAccess(user, 'Principal', 'Accountant')}
    {@const canPay = canAccess(user, 'Principal', 'Accountant', 'Parent')}
    {@const isScoped = canAccess(user, 'Parent', 'Student')}

    {#if isScoped}
      <div class="role-scope-banner">
        <span><strong>{user.role} Fee Ledger:</strong> Showing receipts for <code>{getChildIds(user).join(', ') || user.username}</code>.</span>
        <span class="badge info">{user.role === 'Parent' ? 'UPI / Print Receipt' : 'Read-Only'}</span>
      </div>
    {/if}

    <div class="print-only-seal">
      <div><h2 style="margin: 0;">School OS Enterprise — Institutional Fee Statement</h2><small>Official Tuition &amp; Fee Receipt Statement · Term 2026–27</small></div>
      <div style="text-align: right;"><strong>Enterprise Finance &amp; Accounts Office</strong><br /><small>All amounts in Indian Rupees (₹)</small></div>
    </div>

    <section class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Billed</div><div class="kpi-value">{inr(summary.totalAmount)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Collected (₹)</div><div class="kpi-value">{inr(summary.paidAmount)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Pending Dues (₹)</div><div class="kpi-value">{inr(summary.pendingAmount)}</div></div>
    </section>

    <section class="card">
      <div class="card-header">
        <div class="tabs" style="margin-bottom: 0; border-bottom: none; width: auto;">
          <button type="button" class={`tab-btn ${tab === 'ledger' ? 'active' : ''}`} onclick={() => (tab = 'ledger')}>Fee Ledger &amp; Receipts</button>
          <button type="button" class={`tab-btn ${tab === 'struct' ? 'active' : ''}`} onclick={() => (tab = 'struct')}>Class Fee Structure (₹)</button>
        </div>
        <div class="chip-row no-print">
          <button class="btn btn-sm" onclick={() => window.print()} type="button">Print Receipts</button>
          {#if isFinanceAdmin}
            <button class="btn btn-soft btn-sm" type="button" onclick={() => (bulkOpen = true)}>⚡ Bulk Generate Fees</button>
            <button class="btn btn-soft btn-sm" type="button" onclick={() => (fsOpen = true)}>+ Fee Structure</button>
            <button
              class="btn btn-primary btn-sm"
              type="button"
              onclick={() => {
                invForm = { _editing: '', studentId: students[0]?.linkedStudentId || '', term: 'Term 3 Tuition', amount: 14500, status: 'Pending', paymentMode: '', paymentRef: '' };
                invOpen = true;
              }}
            >
              + New Fee Receipt
            </button>
          {/if}
        </div>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'ledger'}
        <div class="chip-row" style="margin-bottom: 12px;">
          {#each ['', 'Paid', 'Pending', 'Overdue'] as st}
            <button
              type="button"
              class={`chip ${statusFilter === st ? 'active' : ''}`}
              onclick={() => {
                statusFilter = st;
                loadAll();
              }}
            >
              {st || 'All'}
            </button>
          {/each}
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Receipt #</th><th>Student</th><th>Fee Term &amp; Mode</th><th>Amount (₹)</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {#each pagedInvoices as inv}
                {@const modeTxt = inv.paymentMode ? `${inv.paymentMode}${inv.paymentRef ? ` · ${inv.paymentRef}` : ''}` : ''}
                <tr>
                  <td><code>{inv.id}</code></td>
                  <td><strong>{inv.studentName}</strong><br /><small style="color: var(--muted);">{inv.studentId}</small></td>
                  <td>{inv.term}{#if modeTxt}<br /><small style="color: var(--primary);">{modeTxt}</small>{/if}</td>
                  <td><strong>{inr(inv.amount)}</strong></td>
                  <td><span class={`badge ${inv.status === 'Paid' ? 'good' : inv.status === 'Pending' ? 'warn' : 'bad'}`}>{inv.status}</span></td>
                  <td class="no-print" style="display: flex; gap: 5px; flex-wrap: wrap;">
                    {#if canPay && inv.status !== 'Paid'}
                      <button class="btn btn-soft btn-sm" type="button" onclick={() => { payInv = inv; payRef = `UTR-${Date.now().toString().slice(-6)}`; }}>
                        {isFinanceAdmin ? 'Record Payment' : 'Pay Fee'}
                      </button>
                    {/if}
                    {#if isFinanceAdmin}
                      <button class="btn btn-sm" type="button" onclick={() => { invForm = { ...inv, _editing: inv.id }; invOpen = true; }}>Edit</button>
                      <button class="btn btn-danger btn-sm" type="button" onclick={async () => { try { await apiFetch(`/api/billing/invoices/${encodeURIComponent(inv.id)}`, { method: 'DELETE' }); showToast('Deleted'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>Delete</button>
                    {:else}
                      <button class="btn btn-sm" type="button" onclick={() => window.print()}>Receipt</button>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div class="card-header" style="margin-top: 12px; margin-bottom: 0;">
          <small>Showing {pagedInvoices.length} of {invoices.length} fee receipts</small>
          <div class="chip-row">
            <button class="btn btn-sm" type="button" disabled={pageNum <= 1} onclick={() => (pageNum -= 1)}>← Prev</button>
            <small>Page {pageNum} / {totalPages}</small>
            <button class="btn btn-sm" type="button" disabled={pageNum >= totalPages} onclick={() => (pageNum += 1)}>Next →</button>
          </div>
        </div>
      {:else}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Class Band</th><th>Tuition (₹)</th><th>Transport (₹)</th><th>Exam Fee (₹)</th><th>Lab Fee (₹)</th><th>Total Term Fee (₹)</th></tr></thead>
            <tbody>
              {#each structures as fs}
                <tr>
                  <td><strong>{fs.classGrade}</strong></td>
                  <td>{inr(fs.tuitionFee)}</td>
                  <td>{inr(fs.transportFee)}</td>
                  <td>{inr(fs.examFee)}</td>
                  <td>{inr(fs.labFee)}</td>
                  <td><strong>{inr(fs.totalFee)}</strong></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
        </div>
      {/key}
    </section>

    <Drawer open={invOpen} title={invForm._editing ? `Edit ${invForm._editing}` : 'New Fee Receipt'} onClose={() => (invOpen = false)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); try { const stu = students.find((s) => (s.linkedStudentId || s.username) === invForm.studentId); const body = { ...invForm, studentName: stu?.fullName || invForm.studentId, amount: Number(invForm.amount) }; if (invForm._editing) await apiFetch(`/api/billing/invoices/${encodeURIComponent(invForm._editing)}`, { method: 'PUT', body: JSON.stringify(body) }); else await apiFetch('/api/billing/invoices', { method: 'POST', body: JSON.stringify(body) }); invOpen = false; showToast('Receipt saved'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field" style="grid-column: 1 / -1;">Student<select bind:value={invForm.studentId}>{#each students as s}{@const sid = s.linkedStudentId || s.username}<option value={sid}>{s.fullName} ({sid})</option>{/each}</select></label>
        <label class="field" style="grid-column: 1 / -1;">Term<input required bind:value={invForm.term} /></label>
        <label class="field">Amount (₹)<input type="number" min={1} required bind:value={invForm.amount} /></label>
        <label class="field">Status<select bind:value={invForm.status}><option>Pending</option><option>Paid</option><option>Overdue</option></select></label>
        <label class="field">Mode<select bind:value={invForm.paymentMode}><option value="">—</option><option value="UPI">UPI</option><option value="Cash">Cash</option><option value="Bank Transfer">NEFT</option><option value="Cheque">Cheque</option></select></label>
        <label class="field">UTR Ref<input bind:value={invForm.paymentRef} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Receipt</button></div>
      </form>
    </Drawer>

    <Drawer open={Boolean(payInv)} title="Record Fee Payment" onClose={() => (payInv = null)}>
      {#if payInv}
        <div class="list-item" style="justify-content: center; gap: 14px;">
          <div style="color: var(--text-strong);">
            <QrSvg value={`upi://pay?pa=fees.enterprise@sbi&pn=SchoolOSEnterprise&am=${payInv.amount}&cu=INR&tr=${payInv.id}`} />
          </div>
          <div><strong>Pay {inr(payInv.amount)} via UPI</strong><small>fees.enterprise@sbi (Enterprise Accounts) · Receipt {payInv.id}</small></div>
        </div>
        <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch(`/api/billing/invoices/${encodeURIComponent(payInv.id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'Paid', paymentMode: payMode, paymentRef: payRef }) }); const paidId = payInv.id; payInv = null; showToast(`Receipt ${paidId} paid`); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>
          <label class="field" style="grid-column: 1 / -1;">Payment Mode<select bind:value={payMode}><option value="UPI">UPI / QR Code</option><option value="Bank Transfer">Bank Transfer</option><option value="Cash">Cash Counter</option><option value="Cheque">Cheque</option></select></label>
          <label class="field" style="grid-column: 1 / -1;">UTR / Ref #<input bind:value={payRef} /></label>
          <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Confirm Payment (₹)</button></div>
        </form>
      {/if}
    </Drawer>

    <Drawer open={bulkOpen} title="Bulk Class Fee Generator (₹)" onClose={() => (bulkOpen = false)}>
      <form
        class="form-grid"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            const targets = students
              .filter((s) => !bulkForm.gradeFilter || s.grade === bulkForm.gradeFilter)
              .map((s) => ({ studentId: s.linkedStudentId || s.username, studentName: s.fullName, grade: s.grade }));
            const res = await apiFetch('/api/billing/invoices/bulk-generate', {
              method: 'POST',
              body: JSON.stringify({
                term: bulkForm.term,
                students: targets,
                discountPct: Number(bulkForm.discountPct),
                lateFee: Number(bulkForm.lateFee),
                concessionNote: bulkForm.concessionNote
              })
            });
            bulkOpen = false;
            showToast(`Generated ${res.count} fee receipts`);
            loadAll();
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field" style="grid-column: 1 / -1;">Term Label<input required bind:value={bulkForm.term} /></label>
        <label class="field">Class Scope<select bind:value={bulkForm.gradeFilter}><option value="">All Students</option>{#each Array.from({ length: 10 }, (_, i) => `Class ${i + 1}`) as g}<option value={g}>{g}</option>{/each}</select></label>
        <label class="field">Sibling Discount %<input type="number" min={0} max={100} bind:value={bulkForm.discountPct} /></label>
        <label class="field">Late Fee (₹)<input type="number" min={0} bind:value={bulkForm.lateFee} /></label>
        <label class="field" style="grid-column: 1 / -1;">Concession Note<input bind:value={bulkForm.concessionNote} placeholder="e.g. RTE / Sibling Concession" /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Generate Class Receipts</button></div>
      </form>
    </Drawer>

    <Drawer open={fsOpen} title="Save Class Fee Structure (₹)" onClose={() => (fsOpen = false)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/billing/fee-structures', { method: 'POST', body: JSON.stringify(fsForm) }); fsOpen = false; showToast('Fee structure saved'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field" style="grid-column: 1 / -1;">Class Band<input required bind:value={fsForm.classGrade} placeholder="Class 6–8 (Middle)" /></label>
        <label class="field">Tuition (₹)<input type="number" required bind:value={fsForm.tuitionFee} /></label>
        <label class="field">Transport (₹)<input type="number" bind:value={fsForm.transportFee} /></label>
        <label class="field">Exam (₹)<input type="number" bind:value={fsForm.examFee} /></label>
        <label class="field">Lab (₹)<input type="number" bind:value={fsForm.labFee} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Structure</button></div>
      </form>
    </Drawer>
  {/snippet}
</SchoolShell>

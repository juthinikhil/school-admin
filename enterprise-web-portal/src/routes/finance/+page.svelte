<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import QrSvg from '#lib/components/QrSvg.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { downloadPdfDocument } from '#lib/pdf-export';
  import { IS_STATIC_DEMO, apiFetch, canAccess, getActiveTenantId, getChildIds, getToken, inr, showToast, type UserProfile } from '#lib/school.svelte';
  import { readTabParam, selectTab } from '#lib/tabs.svelte';

  const FIN_TABS = ['ledger', 'payments', 'struct', 'credit'] as const;

  let tab = $state<'ledger' | 'payments' | 'struct' | 'credit'>('ledger');
  let loading = $state(true);
  let loadError = $state('');
  let statusFilter = $state('');
  let invoices = $state<any[]>([]);
  let creditNotes = $state<any[]>([]);
  let orders = $state<any[]>([]);
  let gatewayConfig = $state<any>({
    provider: 'upi_direct',
    mode: 'sandbox',
    enabled: true,
    upiId: 'jananvarta.fees@sbi',
    merchantName: 'Jananvarta School',
    keyId: '',
    hasSecret: false,
    secretHint: '',
    hasWebhookSecret: false,
    webhookSecretHint: '',
    callbackUrl: '',
    webhookPath: '/api/billing/webhooks/payment',
    readyForCheckout: true
  });
  let summary = $state({ totalAmount: 0, paidAmount: 0, pendingAmount: 0 });
  let structures = $state<any[]>([]);
  let students = $state<UserProfile[]>([]);

  let cnTarget = $state<any>(null);
  let cnReason = $state('Fee concession / billing correction');

  $effect(() => {
    const t = readTabParam(FIN_TABS, 'ledger');
    if (t) tab = t;
  });

  let invOpen = $state(false);
  let invForm = $state<Record<string, any>>({ _editing: '', studentId: '', term: 'Term 3 Tuition', amount: 14500, status: 'Pending', paymentMode: '', paymentRef: '' });
  let payInv = $state<any>(null);
  let payMode = $state('UPI');
  let payRef = $state('');
  let activeOrder = $state<{ order: any; invoice: any; upiUri: string; upiId: string; merchantName: string; checkout?: any } | null>(null);
  let checkoutBusy = $state(false);
  let gwOpen = $state(false);
  let gwBusy = $state(false);
  let gwTestResult = $state<{ ok: boolean; message: string } | null>(null);
  let gwForm = $state({
    provider: 'upi_direct',
    mode: 'sandbox',
    enabled: true,
    upiId: 'jananvarta.fees@sbi',
    merchantName: 'Jananvarta School',
    keyId: '',
    keySecret: '',
    webhookSecret: '',
    callbackUrl: ''
  });
  let fsOpen = $state(false);
  let fsForm = $state({ classGrade: '', tuitionFee: 12500, transportFee: 2400, examFee: 800, labFee: 900 });
  let bulkOpen = $state(false);
  let bulkForm = $state({ term: 'Term 3 Tuition', gradeFilter: 'Class 9', discountPct: 0, lateFee: 0, concessionNote: '' });
  let webhookOpen = $state(false);
  let webhookForm = $state({ invoiceId: '', transactionRef: '', paymentMode: 'UPI Gateway', status: 'Paid' });
  let fsCsvOpen = $state(false);
  let fsCsvText = $state('classGrade,tuitionFee,transportFee,examFee,labFee\nClass 1-2 (Foundational),9500,2200,500,300\nClass 3-5 (Preparatory),11000,2400,700,500');
  let toolsOpen = $state(false);
  let pageNum = $state(1);
  const perPage = 15;

  function downloadReceiptPdf(inv: any) {
    downloadPdfDocument({
      filename: `Fee-Receipt-${inv.id}`,
      title: 'Official School Fee Receipt',
      subtitle: 'Accounts & Fee Collection Office • INR (Rs.)',
      metaPairs: [
        ['Receipt No', String(inv.id)],
        ['Student Name', inv.studentName || inv.studentId],
        ['Student ID', inv.studentId || '—'],
        ['Fee Term', inv.term || 'Tuition'],
        ['Status', inv.status || 'Pending'],
        ['Payment Mode', inv.paymentMode || 'Pending'],
        ['UTR / Reference', inv.paymentRef || '—'],
        ['Total Amount', `INR ${Number(inv.amount || 0).toLocaleString('en-IN')}`]
      ],
      columns: [
        { label: 'Receipt #', widthChars: 14 },
        { label: 'Fee Description', widthChars: 28 },
        { label: 'Mode / UTR', widthChars: 20 },
        { label: 'Amount', widthChars: 14 }
      ],
      rows: [
        [String(inv.id), String(inv.term || 'School Fee'), String(inv.paymentRef || inv.paymentMode || inv.status), `INR ${Number(inv.amount || 0).toLocaleString('en-IN')}`]
      ],
      footerNote: 'Jananvarta Finance • Electronically verified fee receipt'
    });
    showToast(`Downloaded Receipt ${inv.id} PDF`);
  }

  function downloadStatementPdf() {
    downloadPdfDocument({
      filename: 'School-Fee-Ledger-Statement',
      title: 'Institutional Fee Ledger Statement',
      subtitle: 'Classes 1-10 • Summary of Receipts & Pending Dues',
      metaPairs: [
        ['Total Billed', `INR ${summary.totalAmount.toLocaleString('en-IN')}`],
        ['Total Collected', `INR ${summary.paidAmount.toLocaleString('en-IN')}`],
        ['Pending Dues', `INR ${summary.pendingAmount.toLocaleString('en-IN')}`],
        ['Receipts Listed', String(invoices.length)]
      ],
      columns: [
        { label: 'Receipt', widthChars: 11 },
        { label: 'Student', widthChars: 20 },
        { label: 'Term', widthChars: 18 },
        { label: 'Amount', widthChars: 13 },
        { label: 'Status', widthChars: 10 }
      ],
      rows: invoices.slice(0, 24).map((inv) => [
        String(inv.id),
        String(inv.studentName || inv.studentId),
        String(inv.term || ''),
        `INR ${Number(inv.amount || 0).toLocaleString('en-IN')}`,
        String(inv.status || '')
      ])
    });
    showToast('Downloaded Fee Statement PDF');
  }

  async function importFeeStructuresCsv(e: Event) {
    e.preventDefault();
    const lines = fsCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = /^classGrade\s*,/i.test(lines[0] || '') ? lines.slice(1) : lines;
    let saved = 0;
    for (const line of dataLines) {
      const [classGrade, tuitionFee, transportFee = '0', examFee = '0', labFee = '0'] = line.split(',').map((c) => c.trim());
      if (!classGrade || !tuitionFee) continue;
      await apiFetch('/api/billing/fee-structures', {
        method: 'POST',
        body: JSON.stringify({
          classGrade,
          tuitionFee: Number(tuitionFee),
          transportFee: Number(transportFee),
          examFee: Number(examFee),
          labFee: Number(labFee)
        })
      });
      saved += 1;
    }
    fsCsvOpen = false;
    showToast(`Imported ${saved} fee structure bands`);
    await loadAll();
  }

  async function exportTallyCsv() {
    try {
      let csv = '';
      if (IS_STATIC_DEMO) {
        const header = 'VoucherDate,ReceiptNo,StudentID,StudentName,LedgerGroup,FeeTerm,PaymentMode,ReferenceUTR,AmountINR,Status';
        const esc = (v: any) => {
          const s = String(v ?? '');
          const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
          return `"${safe.replace(/"/g, '""')}"`;
        };
        const rows = invoices.map((i) => [
          (i.paidAt || i.createdAt || new Date().toISOString()).slice(0, 10),
          i.id,
          i.studentId,
          i.studentName,
          'School Tuition & Fees (Direct Income)',
          i.term,
          i.paymentMode || 'Receivable',
          i.paymentRef || '',
          i.amount,
          i.status
        ].map(esc).join(','));
        csv = [header, ...rows].join('\n');
      } else {
        const res = await fetch('/api/billing/exports/tally.csv', {
          headers: { Authorization: `Bearer ${getToken()}`, 'X-Tenant-Id': getActiveTenantId() }
        });
        if (!res.ok) throw new Error('Could not export Tally CSV');
        csv = await res.text();
      }
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'tally-school-fee-ledger.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Downloaded Tally Accounting CSV');
    } catch (err: any) {
      showToast(err.message, true);
    }
  }

  function openGatewayDrawer() {
    gwForm = {
      provider: gatewayConfig.provider || 'upi_direct',
      mode: gatewayConfig.mode || 'sandbox',
      enabled: gatewayConfig.enabled !== false,
      upiId: gatewayConfig.upiId || 'jananvarta.fees@sbi',
      merchantName: gatewayConfig.merchantName || 'Jananvarta School',
      keyId: gatewayConfig.keyId || '',
      keySecret: '',
      webhookSecret: '',
      callbackUrl: gatewayConfig.callbackUrl || ''
    };
    gwTestResult = null;
    gwOpen = true;
  }

  async function saveGatewayConfig(e: Event) {
    e.preventDefault();
    gwBusy = true;
    gwTestResult = null;
    try {
      const res = await apiFetch('/api/billing/gateway/config', {
        method: 'PUT',
        body: JSON.stringify(gwForm)
      });
      gatewayConfig = res.config || gatewayConfig;
      gwForm.keySecret = '';
      gwForm.webhookSecret = '';
      showToast('Payment gateway settings saved');
      gwOpen = false;
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Could not save gateway config', true);
    } finally {
      gwBusy = false;
    }
  }

  async function testGateway() {
    gwBusy = true;
    try {
      gwTestResult = await apiFetch('/api/billing/gateway/test', { method: 'POST' });
    } catch (err: any) {
      gwTestResult = { ok: false, message: err?.message || 'Gateway test failed' };
    } finally {
      gwBusy = false;
    }
  }

  async function openCheckout(inv: any) {
    payInv = inv;
    payMode = 'UPI';
    payRef = `UTR-${Date.now().toString().slice(-8)}`;
    activeOrder = null;
    checkoutBusy = true;
    try {
      activeOrder = await apiFetch('/api/billing/orders', {
        method: 'POST',
        body: JSON.stringify({ invoiceId: inv.id, paymentMethod: 'UPI' })
      });
    } catch (err: any) {
      showToast(err?.message || 'Could not initialize payment order', true);
    } finally {
      checkoutBusy = false;
    }
  }

  async function loadRazorpayScript(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if ((window as any).Razorpay) return true;
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  async function verifyCheckoutPayment(e?: Event) {
    e?.preventDefault();
    if (!payInv) return;
    checkoutBusy = true;
    try {
      if (activeOrder?.checkout?.keyId && activeOrder?.checkout?.orderId) {
        const loaded = await loadRazorpayScript();
        if (!loaded) throw new Error('Could not load Razorpay checkout SDK');
        await new Promise<void>((resolve, reject) => {
          const rzp = new (window as any).Razorpay({
            key: activeOrder!.checkout.keyId,
            amount: activeOrder!.checkout.amountPaise,
            currency: 'INR',
            name: activeOrder!.merchantName,
            description: `${payInv.term} (${payInv.id})`,
            order_id: activeOrder!.checkout.orderId,
            handler: async (resp: any) => {
              try {
                await apiFetch('/api/billing/orders/verify', {
                  method: 'POST',
                  body: JSON.stringify({
                    orderId: activeOrder!.order.id,
                    gatewayOrderId: resp.razorpay_order_id,
                    gatewayPaymentId: resp.razorpay_payment_id,
                    gatewaySignature: resp.razorpay_signature,
                    paymentMethod: payMode
                  })
                });
                resolve();
              } catch (verErr) {
                reject(verErr);
              }
            },
            modal: { ondismiss: () => reject(new Error('Checkout closed before completion')) }
          });
          rzp.open();
        });
      } else if (activeOrder?.order?.id && (payMode === 'UPI' || payMode === 'Card' || payMode === 'NetBanking')) {
        await apiFetch('/api/billing/orders/verify', {
          method: 'POST',
          body: JSON.stringify({
            orderId: activeOrder.order.id,
            paymentMethod: payMode,
            reference: payRef.trim()
          })
        });
      } else {
        await apiFetch(`/api/billing/invoices/${encodeURIComponent(payInv.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'Paid', paymentMode: payMode, paymentRef: payRef.trim() })
        });
      }
      const paidId = payInv.id;
      payInv = null;
      activeOrder = null;
      showToast(`Receipt ${paidId} verified & paid`);
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Payment verification failed', true);
    } finally {
      checkoutBusy = false;
    }
  }

  async function loadAll() {
    loading = true;
    loadError = '';
    try {
      const q = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const [res, sRes, fsRes, cnRes, gwRes, ordRes] = await Promise.all([
        apiFetch(`/api/billing/invoices${q}`),
        apiFetch('/api/auth/users?role=Student'),
        apiFetch('/api/billing/fee-structures'),
        apiFetch('/api/billing/credit-notes').catch(() => ({ creditNotes: [] })),
        apiFetch('/api/billing/gateway/config').catch(() => ({ config: null })),
        apiFetch('/api/billing/orders').catch(() => ({ orders: [] }))
      ]);
      invoices = res.invoices || [];
      summary = res.summary || { totalAmount: 0, paidAmount: 0, pendingAmount: 0 };
      students = sRes.users || [];
      structures = fsRes.structures || [];
      creditNotes = cnRes.creditNotes || [];
      if (gwRes?.config) gatewayConfig = gwRes.config;
      orders = ordRes.orders || [];
      if (!invForm.studentId) invForm.studentId = sRes.users?.[0]?.linkedStudentId || '';
      pageNum = 1;
    } catch (err: any) {
      loadError = err?.message || 'Could not load fee ledger';
      showToast(loadError, true);
    } finally {
      loading = false;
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
      <div><h2 style="margin: 0;">Jananvarta — Institutional Fee Statement</h2><small>Official Tuition &amp; Fee Receipt Statement · Term 2026–27</small></div>
      <div style="text-align: right;"><strong>Enterprise Finance &amp; Accounts Office</strong><br /><small>All amounts in Indian Rupees (₹)</small></div>
    </div>

    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadAll()} />
    {/if}

    <section class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Billed</div><div class="kpi-value">{inr(summary.totalAmount)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Collected (₹)</div><div class="kpi-value">{inr(summary.paidAmount)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Pending Dues (₹)</div><div class="kpi-value">{inr(summary.pendingAmount)}</div></div>
    </section>

    <section class="card">
      <div class="card-header">
        <div class="tabs">
          <button type="button" class={`tab-btn ${tab === 'ledger' ? 'active' : ''}`} onclick={() => selectTab('ledger', 'ledger')}>Fee Ledger</button>
          <button type="button" class={`tab-btn ${tab === 'payments' ? 'active' : ''}`} onclick={() => selectTab('payments', 'ledger')}>Payment Portal ({orders.length})</button>
          <button type="button" class={`tab-btn ${tab === 'struct' ? 'active' : ''}`} onclick={() => selectTab('struct', 'ledger')}>Fee Bands</button>
          <button type="button" class={`tab-btn ${tab === 'credit' ? 'active' : ''}`} onclick={() => selectTab('credit', 'ledger')}>Credit Notes ({creditNotes.length})</button>
        </div>
        <div class="chip-row no-print">
          {#if isFinanceAdmin}
            <button class="btn btn-soft btn-sm desktop-only-tools" onclick={openGatewayDrawer} type="button">⚙ Payment Gateway</button>
          {/if}
          <button class="btn btn-sm desktop-only-tools" onclick={downloadStatementPdf} type="button">Statement PDF ↓</button>
          {#if isFinanceAdmin}
            <button class="btn btn-sm desktop-only-tools" onclick={exportTallyCsv} type="button">Tally CSV ↓</button>
          {/if}
          <button class="btn btn-sm desktop-only-tools" onclick={() => window.print()} type="button">Print</button>
          {#if isFinanceAdmin}
            <button
              class="btn btn-soft btn-sm desktop-only-tools"
              type="button"
              onclick={() => {
                const pending = invoices.find((i) => i.status !== 'Paid') || invoices[0];
                webhookForm = {
                  invoiceId: pending ? String(pending.id) : '',
                  transactionRef: `UTR-${Date.now().toString().slice(-6)}`,
                  paymentMode: 'UPI Gateway',
                  status: 'Paid'
                };
                webhookOpen = true;
              }}
            >
              ✓ Verify Gateway Ref
            </button>
            <button class="btn btn-soft btn-sm desktop-only-tools" type="button" onclick={() => (bulkOpen = true)}>⚡ Bulk Generate Fees</button>
            <button class="btn btn-soft btn-sm desktop-only-tools" type="button" onclick={() => (fsCsvOpen = true)}>↑ CSV Structures</button>
            <button class="btn btn-soft btn-sm desktop-only-tools" type="button" onclick={() => (fsOpen = true)}>+ Fee Structure</button>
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
          {:else}
            <button class="btn btn-primary btn-sm mobile-tools-btn" onclick={downloadStatementPdf} type="button">Statement PDF ↓</button>
          {/if}
          <button class="btn btn-soft btn-sm mobile-tools-btn" type="button" onclick={() => (toolsOpen = true)}>⋯ Tools</button>
        </div>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'ledger'}
        <div class="chip-row chip-scroll" style="margin-bottom: 12px;">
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
        {#if invoices.length}
        <div class="table-wrap table-desktop">
          <table class="mob-cards">
            <thead><tr><th>Receipt #</th><th>Student</th><th>Fee Term &amp; Mode</th><th>Amount (₹)</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {#each pagedInvoices as inv}
                {@const modeTxt = inv.paymentMode ? `${inv.paymentMode}${inv.paymentRef ? ` · ${inv.paymentRef}` : ''}` : ''}
                <tr>
                  <td data-label="Receipt #"><code>{inv.id}</code></td>
                  <td data-label="Student"><strong>{inv.studentName}</strong><br /><small style="color: var(--muted);">{inv.studentId}</small></td>
                  <td data-label="Fee Term">{inv.term}{#if modeTxt}<br /><small style="color: var(--primary);">{modeTxt}</small>{/if}</td>
                  <td data-label="Amount"><strong>{inr(inv.amount)}</strong></td>
                  <td data-label="Status"><span class={`badge ${inv.status === 'Paid' ? 'good' : inv.status === 'Pending' ? 'warn' : 'bad'}`}>{inv.status}</span></td>
                  <td class="no-print" style="display: flex; gap: 5px; flex-wrap: wrap;">
                    {#if canPay && inv.status !== 'Paid'}
                      <button class="btn btn-soft btn-sm" type="button" onclick={() => openCheckout(inv)}>
                        {isFinanceAdmin ? 'Collect / Pay Online' : 'Pay Online'}
                      </button>
                    {/if}
                    <button class="btn btn-soft btn-sm" type="button" onclick={() => downloadReceiptPdf(inv)}>PDF ↓</button>
                    {#if isFinanceAdmin}
                      {#if inv.status === 'Paid'}
                        <button class="btn btn-sm" type="button" onclick={() => { cnTarget = inv; cnReason = 'Fee concession / billing correction'; }}>Credit Note</button>
                      {:else if inv.status !== 'Cancelled'}
                        <button class="btn btn-sm" type="button" onclick={() => { invForm = { ...inv, _editing: inv.id }; invOpen = true; }}>Edit</button>
                        <button class="btn btn-danger btn-sm" type="button" onclick={async () => { try { await apiFetch(`/api/billing/invoices/${encodeURIComponent(inv.id)}`, { method: 'DELETE' }); showToast('Deleted'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>Delete</button>
                      {/if}
                    {:else}
                      <button class="btn btn-sm" type="button" onclick={() => window.print()}>Print</button>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div class="record-cards" aria-label="Fee receipt cards">
          {#each pagedInvoices as inv}
            <article class="record-card">
              <div class="record-card-head">
                <div style="min-width: 0;">
                  <strong class="record-card-title">{inv.studentName}</strong>
                  <small class="record-card-sub"><code>{inv.id}</code> · {inv.studentId}</small>
                </div>
                <span class={`badge ${inv.status === 'Paid' ? 'good' : inv.status === 'Pending' ? 'warn' : 'bad'}`}>{inv.status}</span>
              </div>
              <div class="record-card-fields">
                <div>
                  <span class="record-label">Fee Term</span>
                  <span>{inv.term}</span>
                </div>
                <div>
                  <span class="record-label">Amount</span>
                  <strong class="tabular">{inr(inv.amount)}</strong>
                </div>
              </div>
              <div class="chip-row no-print">
                {#if canPay && inv.status !== 'Paid'}
                  <button class="btn btn-soft btn-sm" type="button" onclick={() => openCheckout(inv)}>
                    {isFinanceAdmin ? 'Collect / Pay Online' : 'Pay Online'}
                  </button>
                {/if}
                <button class="btn btn-soft btn-sm" type="button" onclick={() => downloadReceiptPdf(inv)}>PDF ↓</button>
                {#if isFinanceAdmin}
                  {#if inv.status === 'Paid'}
                    <button class="btn btn-sm" type="button" onclick={() => { cnTarget = inv; cnReason = 'Fee concession / billing correction'; }}>Credit Note</button>
                  {:else if inv.status !== 'Cancelled'}
                    <button class="btn btn-sm" type="button" onclick={() => { invForm = { ...inv, _editing: inv.id }; invOpen = true; }}>Edit</button>
                    <button class="btn btn-danger btn-sm" type="button" onclick={async () => { try { await apiFetch(`/api/billing/invoices/${encodeURIComponent(inv.id)}`, { method: 'DELETE' }); showToast('Deleted'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>Delete</button>
                  {/if}
                {:else}
                  <button class="btn btn-sm" type="button" onclick={() => window.print()}>Print</button>
                {/if}
              </div>
            </article>
          {/each}
        </div>
        <div class="card-header" style="margin-top: 12px; margin-bottom: 0;">
          <small>Showing {pagedInvoices.length} of {invoices.length} fee receipts</small>
          <div class="chip-row">
            <button class="btn btn-sm" type="button" disabled={pageNum <= 1} onclick={() => (pageNum -= 1)}>← Prev</button>
            <small>Page {pageNum} / {totalPages}</small>
            <button class="btn btn-sm" type="button" disabled={pageNum >= totalPages} onclick={() => (pageNum += 1)}>Next →</button>
          </div>
        </div>
        {:else if !loading}
          <EmptyState title="No fee receipts found" hint="Create a receipt or bulk-generate class fees to start the ledger. Try clearing the status filter." />
        {/if}
      {:else if tab === 'payments'}
        <div class="soft-panel" style="margin-bottom: 14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
          <div>
            <strong>Payment Gateway: <code style="text-transform:uppercase;">{gatewayConfig.provider}</code></strong>
            <small>
              Mode: <strong>{gatewayConfig.mode}</strong> · UPI: <code>{gatewayConfig.upiId}</code> ·
              {gatewayConfig.readyForCheckout ? 'Ready for online checkout' : 'Configure API keys to enable live checkout'}
            </small>
          </div>
          <div class="chip-row">
            <span class={`badge ${gatewayConfig.enabled && gatewayConfig.readyForCheckout ? 'good' : 'warn'}`}>
              {gatewayConfig.enabled ? (gatewayConfig.mode === 'live' ? 'Live' : 'Sandbox Ready') : 'Disabled'}
            </span>
            {#if isFinanceAdmin}
              <button class="btn btn-primary btn-sm" type="button" onclick={openGatewayDrawer}>Configure Gateway</button>
            {/if}
          </div>
        </div>
        {#if orders.length}
          <div class="list">
            {#each orders as ord (ord.id)}
              <div class="list-item">
                <div>
                  <strong>{ord.id} · Invoice #{ord.invoiceId}</strong>
                  <small>{ord.studentId} · {ord.provider} ({ord.mode}) · {ord.paymentMethod} {ord.gatewayPaymentId ? `· Ref ${ord.gatewayPaymentId}` : ''}</small>
                </div>
                <div class="chip-row">
                  <strong>{inr(ord.amount)}</strong>
                  <span class={`badge ${ord.status === 'paid' ? 'good' : ord.status === 'failed' ? 'bad' : 'warn'}`}>{ord.status}</span>
                </div>
              </div>
            {/each}
          </div>
        {:else if !loading}
          <EmptyState title="No online payment orders yet" hint="Tap 'Pay Online' on any pending fee receipt to launch UPI QR, card, or Razorpay checkout." />
        {/if}
      {:else if tab === 'struct'}
        {#if structures.length}
        <div class="table-wrap table-desktop">
          <table class="mob-cards">
            <thead><tr><th>Class Band</th><th>Tuition (₹)</th><th>Transport (₹)</th><th>Exam Fee (₹)</th><th>Lab Fee (₹)</th><th>Total Term Fee (₹)</th></tr></thead>
            <tbody>
              {#each structures as fs}
                <tr>
                  <td data-label="Class Band"><strong>{fs.classGrade}</strong></td>
                  <td data-label="Tuition">{inr(fs.tuitionFee)}</td>
                  <td data-label="Transport">{inr(fs.transportFee)}</td>
                  <td data-label="Exam Fee">{inr(fs.examFee)}</td>
                  <td data-label="Lab Fee">{inr(fs.labFee)}</td>
                  <td data-label="Total Term"><strong>{inr(fs.totalFee)}</strong></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div class="record-cards" aria-label="Fee structure cards">
          {#each structures as fs}
            <article class="record-card">
              <div class="record-card-head">
                <strong class="record-card-title">{fs.classGrade}</strong>
                <span class="badge info tabular">{inr(fs.totalFee)}</span>
              </div>
              <div class="record-card-fields">
                <div>
                  <span class="record-label">Tuition</span>
                  <span class="tabular">{inr(fs.tuitionFee)}</span>
                </div>
                <div>
                  <span class="record-label">Transport / Exam / Lab</span>
                  <span class="tabular">{inr(fs.transportFee)} · {inr(fs.examFee)} · {inr(fs.labFee)}</span>
                </div>
              </div>
            </article>
          {/each}
        </div>
        {:else if !loading}
          <EmptyState title="No fee structures set" hint="Add class fee bands or import them via CSV to bill students." />
        {/if}
      {:else}
        <div class="list">
          {#if creditNotes.length}
            {#each creditNotes as cn}
              <div class="list-item">
                <div>
                  <strong>{cn.id}</strong> (Reverses <code>{cn.invoiceId}</code>) — {cn.studentName}
                  <small>Reason: {cn.reason} · Issued by {cn.issuedBy}</small>
                </div>
                <span class="badge warn">{inr(cn.amount)} Reversed</span>
              </div>
            {/each}
          {:else if !loading}
            <EmptyState title="No credit notes issued" hint="Paid receipts are immutable for audit compliance—issue a Credit Note to record a reversal." />
          {/if}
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

    <Drawer open={Boolean(payInv)} title="Online Fee Checkout Portal" onClose={() => { payInv = null; activeOrder = null; }}>
      {#if payInv}
        <div class="soft-panel" style="margin-bottom: 12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div>
              <strong>{payInv.studentName || payInv.studentId}</strong>
              <small>{payInv.term} · Receipt {payInv.id}</small>
            </div>
            <strong style="font-size:1.15rem;">{inr(payInv.amount)}</strong>
          </div>
          {#if activeOrder?.order?.id}
            <small style="display:block;margin-top:6px;">Order: <code>{activeOrder.order.id}</code> · {activeOrder.order.provider} ({activeOrder.order.mode})</small>
          {/if}
        </div>

        <div class="chip-row" style="margin-bottom: 12px;">
          {#each (isFinanceAdmin ? ['UPI', 'Card', 'NetBanking', 'Cash', 'Cheque'] : ['UPI', 'Card', 'NetBanking']) as m}
            <button type="button" class={`chip ${payMode === m ? 'active' : ''}`} onclick={() => (payMode = m)}>{m}</button>
          {/each}
        </div>

        {#if payMode === 'UPI'}
          <div class="soft-panel" style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:center;margin-bottom:12px;">
            <QrSvg size={112} value={activeOrder?.upiUri || `upi://pay?pa=${encodeURIComponent(gatewayConfig.upiId || 'jananvarta.fees@sbi')}&pn=${encodeURIComponent(gatewayConfig.merchantName || 'Jananvarta')}&am=${Number(payInv.amount).toFixed(2)}&cu=INR&tr=${encodeURIComponent(payInv.id)}`} />
            <div style="min-width:140px;flex:1 1 140px;">
              <strong>Scan &amp; Pay {inr(payInv.amount)}</strong>
              <small style="display:block;margin:4px 0;">UPI ID: <code>{activeOrder?.upiId || gatewayConfig.upiId}</code></small>
              <a
                class="btn btn-soft btn-sm"
                href={activeOrder?.upiUri || `upi://pay?pa=${encodeURIComponent(gatewayConfig.upiId || 'jananvarta.fees@sbi')}&am=${Number(payInv.amount).toFixed(2)}&cu=INR&tr=${encodeURIComponent(payInv.id)}`}
              >
                Open UPI App ↗
              </a>
            </div>
          </div>
        {/if}

        <form class="form-grid" onsubmit={verifyCheckoutPayment}>
          {#if !(activeOrder?.checkout?.keyId && activeOrder?.checkout?.orderId)}
            <label class="field" style="grid-column: 1 / -1;">
              {payMode === 'Cash' ? 'Counter Receipt Note' : 'UTR / Transaction Reference #'}
              <input required={payMode !== 'Cash'} bind:value={payRef} placeholder="e.g. 426188302112" />
            </label>
          {/if}
          <div style="grid-column: 1 / -1;">
            <button class="btn btn-primary" type="submit" disabled={checkoutBusy} style="width: 100%; justify-content: center;">
              {#if checkoutBusy}
                Processing…
              {:else if activeOrder?.checkout?.keyId}
                Pay {inr(payInv.amount)} via Razorpay →
              {:else if payMode === 'Cash' || payMode === 'Cheque'}
                Record {payMode} Settlement
              {:else}
                Verify &amp; Complete {payMode} Payment ({inr(payInv.amount)})
              {/if}
            </button>
          </div>
        </form>
      {/if}
    </Drawer>

    <Drawer open={gwOpen} title="Configure Payment Gateway Portal" onClose={() => (gwOpen = false)}>
      <form class="list" onsubmit={saveGatewayConfig}>
        <small>Wire Razorpay, PhonePe, Cashfree, Stripe, or Direct UPI QR. Secrets are stored server-side and never returned in full.</small>
        <div class="form-row">
          <label class="field">
            Provider
            <select bind:value={gwForm.provider}>
              <option value="upi_direct">Direct UPI QR</option>
              <option value="razorpay">Razorpay</option>
              <option value="phonepe">PhonePe PG</option>
              <option value="cashfree">Cashfree</option>
              <option value="stripe">Stripe</option>
            </select>
          </label>
          <label class="field">
            Mode
            <select bind:value={gwForm.mode}>
              <option value="sandbox">Sandbox / Test</option>
              <option value="live">Live Production</option>
            </select>
          </label>
        </div>
        <label class="list-item" style="cursor:pointer;">
          <span><strong>Enable online fee checkout portal</strong><small>Allow parents &amp; students to pay online</small></span>
          <input type="checkbox" bind:checked={gwForm.enabled} />
        </label>
        <label class="field">School UPI ID<input required bind:value={gwForm.upiId} placeholder="yourschool.fees@sbi" /></label>
        <label class="field">Merchant Display Name<input required bind:value={gwForm.merchantName} placeholder="School Name" /></label>
        {#if gwForm.provider !== 'upi_direct'}
          <label class="field">API Key ID / Merchant ID<input bind:value={gwForm.keyId} placeholder="rzp_live_... or merchant id" /></label>
          <label class="field">
            API Key Secret {gatewayConfig.hasSecret ? `(saved ${gatewayConfig.secretHint})` : ''}
            <input type="password" bind:value={gwForm.keySecret} placeholder="Leave blank to keep existing secret" />
          </label>
          <label class="field">
            Webhook Secret {gatewayConfig.hasWebhookSecret ? `(saved ${gatewayConfig.webhookSecretHint})` : ''}
            <input type="password" bind:value={gwForm.webhookSecret} placeholder="Used to verify /api/billing/webhooks/payment" />
          </label>
          <label class="field">Callback URL (optional)<input bind:value={gwForm.callbackUrl} placeholder="https://school.edu/finance?tab=payments" /></label>
        {/if}
        <div class="soft-panel">
          <small>Webhook endpoint:</small>
          <code>/api/billing/webhooks/payment</code>
        </div>
        {#if gwTestResult}
          <div class="role-info-banner" style={gwTestResult.ok ? '' : 'border-color: var(--status-danger);'}>
            <strong>{gwTestResult.ok ? 'Connection Ready' : 'Check Required'}</strong>
            <small>{gwTestResult.message}</small>
          </div>
        {/if}
        <div class="chip-row">
          <button class="btn btn-primary" type="submit" disabled={gwBusy}>{gwBusy ? 'Saving…' : 'Save Gateway Config'}</button>
          <button class="btn btn-soft" type="button" disabled={gwBusy} onclick={testGateway}>Test Connection</button>
        </div>
      </form>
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

    <Drawer open={webhookOpen} title="Payment Gateway Webhook Reconciliation" onClose={() => (webhookOpen = false)}>
      <form
        class="form-grid"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            const res = await apiFetch('/api/billing/webhooks/payment', {
              method: 'POST',
              body: JSON.stringify(webhookForm)
            });
            webhookOpen = false;
            showToast(`Verified gateway ref for receipt #${res.invoice?.id || webhookForm.invoiceId}`);
            loadAll();
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field" style="grid-column: 1 / -1;">
          Target Fee Receipt
          <select required bind:value={webhookForm.invoiceId}>
            {#each invoices as inv}
              <option value={String(inv.id)}>#{inv.id} · {inv.studentName} · {inr(inv.amount)} ({inv.status})</option>
            {/each}
          </select>
        </label>
        <label class="field">Payment Mode<select bind:value={webhookForm.paymentMode}><option>UPI Gateway</option><option>Razorpay</option><option>NEFT / IMPS</option></select></label>
        <label class="field">Transaction Ref<input required bind:value={webhookForm.transactionRef} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Verify &amp; Settle via Webhook</button></div>
      </form>
    </Drawer>

    <Drawer open={fsCsvOpen} title="Import Fee Structures (CSV)" onClose={() => (fsCsvOpen = false)}>
      <form class="list" onsubmit={importFeeStructuresCsv}>
        <small>Columns: <code>classGrade,tuitionFee,transportFee,examFee,labFee</code></small>
        <label class="field">
          CSV Rows
          <textarea rows={6} bind:value={fsCsvText}></textarea>
        </label>
        <button class="btn btn-primary" type="submit">Import Fee Bands</button>
      </form>
    </Drawer>

    <Drawer open={Boolean(cnTarget)} title="Issue Audit Credit Note" onClose={() => (cnTarget = null)}>
      {#if cnTarget}
        <form
          class="list"
          onsubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await apiFetch(`/api/billing/invoices/${encodeURIComponent(cnTarget.id)}/credit-note`, {
                method: 'POST',
                body: JSON.stringify({ reason: cnReason })
              });
              cnTarget = null;
              showToast(`Issued Credit Note ${res.creditNote?.id || ''}`);
              await loadAll();
            } catch (err: any) {
              showToast(err.message, true);
            }
          }}
        >
          <div class="role-info-banner">
            <strong>Reversing Paid Receipt {cnTarget.id} ({inr(cnTarget.amount)})</strong>
            <small>Paid receipts cannot be deleted for CA/GST audit integrity. Issuing a Credit Note marks the receipt Cancelled cleanly.</small>
          </div>
          <label class="field">Audit Reason<input required bind:value={cnReason} /></label>
          <button class="btn btn-danger" type="submit">Issue Credit Note &amp; Cancel Receipt</button>
        </form>
      {/if}
    </Drawer>

    <Drawer open={toolsOpen} title="Finance Tools & Exports" onClose={() => (toolsOpen = false)}>
      <div class="list">
        <button class="btn" type="button" onclick={() => { toolsOpen = false; downloadStatementPdf(); }}>Statement PDF ↓</button>
        <button class="btn" type="button" onclick={() => { toolsOpen = false; window.print(); }}>Print Statements</button>
        {#if isFinanceAdmin}
          <button class="btn btn-soft" type="button" onclick={() => { toolsOpen = false; openGatewayDrawer(); }}>⚙ Configure Payment Gateway</button>
          <button class="btn" type="button" onclick={() => { toolsOpen = false; exportTallyCsv(); }}>Tally Accounting CSV ↓</button>
          <button
            class="btn btn-soft"
            type="button"
            onclick={() => {
              toolsOpen = false;
              const pending = invoices.find((i) => i.status !== 'Paid') || invoices[0];
              webhookForm = { invoiceId: pending ? String(pending.id) : '', transactionRef: `UTR-${Date.now().toString().slice(-6)}`, paymentMode: 'UPI Gateway', status: 'Paid' };
              webhookOpen = true;
            }}
          >
            ✓ Verify Gateway Payment Ref
          </button>
          <button class="btn btn-soft" type="button" onclick={() => { toolsOpen = false; bulkOpen = true; }}>⚡ Bulk Generate Class Fees</button>
          <button class="btn btn-soft" type="button" onclick={() => { toolsOpen = false; fsCsvOpen = true; }}>↑ Import Fee Structures (CSV)</button>
          <button class="btn btn-soft" type="button" onclick={() => { toolsOpen = false; fsOpen = true; }}>+ Add Fee Structure Band</button>
        {/if}
      </div>
    </Drawer>
  {/snippet}
</SchoolShell>

<style>
  .record-cards {
    display: none;
    flex-direction: column;
    gap: 0.625rem;
  }
  .record-card {
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface);
    padding: 0.75rem 0.875rem;
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  .record-card-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.625rem;
  }
  .record-card-title {
    display: block;
    color: var(--text-strong);
    font-size: 0.9rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .record-card-sub {
    color: var(--muted);
    font-size: 0.76rem;
  }
  .record-card-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--border);
    font-size: 0.82rem;
    color: var(--text);
  }
  .record-label {
    display: block;
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--muted);
  }
  @media (max-width: 768px) {
    .table-desktop {
      display: none;
    }
    .record-cards {
      display: flex;
    }
  }
</style>

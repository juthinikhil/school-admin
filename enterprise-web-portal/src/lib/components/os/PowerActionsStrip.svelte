<script lang="ts">
  import { Download, FileSpreadsheet, ShieldCheck, UserCheck } from '@lucide/svelte';
  import {
    IS_STATIC_DEMO,
    apiFetch,
    appHref,
    clearApiCache,
    getActiveTenantId,
    getToken,
    setSession,
    showToast,
    type UserProfile
  } from '#lib/school.svelte';

  interface DemoInvoice {
    id: string;
    studentId: string;
    studentName: string;
    term: string;
    amount: number;
    status: string;
    paymentMode?: string;
    paymentRef?: string;
    paidAt?: string;
    createdAt?: string;
  }

  let { user, compact = false }: { user: UserProfile; compact?: boolean } = $props();

  let exporting = $state(false);
  let switchingUser = $state<string | null>(null);

  let canExportTally = $derived(['Accountant', 'Principal', 'Admin'].includes(user.role));
  let canImpersonate = $derived(['Principal', 'Admin'].includes(user.role));
  let canAccessReports = $derived(
    ['Principal', 'Admin', 'Accountant', 'Teacher', 'Staff'].includes(user.role)
  );
  let canAccessAdmin = $derived(user.role === 'Admin');

  const previewPersonas = [
    { username: 'ramesh.sharma', label: 'Teacher' },
    { username: 'rajesh.kumar', label: 'Parent' },
    { username: 'aarav.kumar', label: 'Student' }
  ];

  function csvCell(v: unknown): string {
    const s = String(v ?? '');
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  async function downloadTallyCsv() {
    if (exporting) return;
    exporting = true;
    try {
      let blob: Blob;
      if (IS_STATIC_DEMO) {
        const res = await apiFetch<{ invoices?: DemoInvoice[] }>('/api/billing/invoices');
        const invoices = Array.isArray(res.invoices) ? res.invoices : [];
        const header =
          'VoucherDate,ReceiptNo,StudentID,StudentName,LedgerGroup,FeeTerm,PaymentMode,ReferenceUTR,AmountINR,Status';
        const rows = invoices.map((i) =>
          [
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
          ]
            .map(csvCell)
            .join(',')
        );
        blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
      } else {
        const headers: Record<string, string> = {};
        const tok = getToken();
        const tid = getActiveTenantId();
        if (tok) headers['Authorization'] = `Bearer ${tok}`;
        if (tid) headers['X-Tenant-Id'] = tid;

        const res = await fetch(appHref('/api/billing/exports/tally.csv'), { headers });
        if (!res.ok) throw new Error(`Export failed (${res.status})`);
        blob = await res.blob();
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'tally-school-fee-ledger.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Downloaded tally-school-fee-ledger.csv');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tally CSV export failed';
      showToast(msg, true);
    } finally {
      exporting = false;
    }
  }

  async function previewAs(username: string) {
    if (switchingUser) return;
    switchingUser = username;
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/impersonate', {
        method: 'POST',
        body: JSON.stringify({ username })
      });
      clearApiCache();
      setSession(res.token, res.profile);
      window.location.href = appHref('/overview');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Role preview unavailable';
      showToast(msg, true);
      switchingUser = null;
    }
  }
</script>

{#if canExportTally || canImpersonate || canAccessReports || canAccessAdmin}
  <div class="power-strip" class:is-compact={compact} aria-label="Power Actions">
    <div class="power-group">
      {#if canExportTally}
        <button
          type="button"
          class="power-btn"
          disabled={exporting}
          onclick={downloadTallyCsv}
        >
          <Download size={13} />
          {exporting ? 'Exporting…' : 'Tally CSV Export'}
        </button>
      {/if}

      {#if canExportTally && (canImpersonate || canAccessReports || canAccessAdmin)}
        <span class="power-sep" aria-hidden="true"></span>
      {/if}

      {#if canImpersonate}
        <div class="persona-group" role="group" aria-label="Preview workspace as role">
          <span class="power-kicker" aria-hidden="true">
            <UserCheck size={12} />
          </span>
          {#each previewPersonas as p (p.username)}
            <button
              type="button"
              class="persona-btn"
              disabled={switchingUser !== null}
              title={`Preview dashboard as ${p.label} (${p.username})`}
              onclick={() => previewAs(p.username)}
            >
              {switchingUser === p.username ? 'Switching…' : p.label}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    {#if canAccessReports || canAccessAdmin}
      <div class="power-group power-group-end">
        {#if canAccessReports}
          <a class="power-link" href={appHref('/reports')}>
            <FileSpreadsheet size={13} />
            Reports
          </a>
        {/if}

        {#if canAccessAdmin}
          <a class="power-link" href={appHref('/admin')}>
            <ShieldCheck size={13} />
            Admin Console
          </a>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .power-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.625rem;
    padding: 0.25rem 0;
  }

  .power-strip.is-compact {
    gap: 0.5rem;
    padding: 0.125rem 0;
  }

  .power-group {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .power-group-end {
    margin-left: auto;
  }

  .power-sep {
    width: 0.0625rem;
    height: 1.125rem;
    background-color: var(--border-strong);
    margin: 0 0.125rem;
  }

  .power-kicker {
    display: inline-flex;
    align-items: center;
    color: var(--ink-muted);
    padding: 0 0.125rem;
  }

  .persona-group {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .power-btn,
  .persona-btn,
  .power-link {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    height: 1.875rem;
    padding: 0 0.6875rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-strong);
    background-color: var(--bg-surface);
    color: var(--ink-primary);
    font-family: var(--font-sans);
    font-size: 0.78rem;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    box-shadow: var(--shadow-card);
    transition:
      border-color var(--dur-ui) var(--ease-os),
      background-color var(--dur-ui) var(--ease-os),
      color var(--dur-ui) var(--ease-os);
  }

  .persona-btn,
  .power-link {
    color: var(--ink-secondary);
    box-shadow: none;
  }

  .power-btn:hover,
  .persona-btn:hover,
  .power-link:hover {
    background-color: var(--bg-subtle);
    border-color: var(--ink-muted);
    color: var(--ink-primary);
  }

  .power-btn:disabled,
  .persona-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
</style>

<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import DonutChart from '#lib/components/DonutChart.svelte';
  import BarChart from '#lib/components/BarChart.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, canAccess, inr, showToast } from '#lib/school.svelte';

  let loadError = $state('');
  let grades = $state<any[]>([]);
  let attSummary = $state({ rate: 100, present: 0, total: 0 });
  let attRecords = $state<any[]>([]);
  let invoices = $state<any[]>([]);
  let billSummary = $state({ totalAmount: 0, paidAmount: 0, pendingAmount: 0 });
  let courses = $state<any[]>([]);

  function loadReports() {
    loadError = '';
    Promise.all([
      apiFetch('/api/academic/grades'),
      apiFetch('/api/attendance/attendance'),
      apiFetch('/api/billing/invoices'),
      apiFetch('/api/academic/courses')
    ])
      .then(([gRes, aRes, bRes, cRes]) => {
        grades = gRes.grades || [];
        attSummary = aRes.summary || { rate: 100, present: 0, total: 0 };
        attRecords = aRes.records || [];
        invoices = bRes.invoices || [];
        billSummary = bRes.summary || { totalAmount: 0, paidAmount: 0, pendingAmount: 0 };
        courses = cRes.courses || [];
      })
      .catch((err: any) => {
        loadError = err?.message || 'Failed to load reports';
        showToast(loadError, true);
      });
  }

  const avgScore = $derived(grades.length ? Math.round(grades.reduce((acc, g) => acc + Number(g.score || 0), 0) / grades.length) : 0);
  const passRate = $derived(grades.length ? Math.round((grades.filter((g) => Number(g.score || 0) >= 60).length / grades.length) * 100) : 100);
  const feePct = $derived(billSummary.totalAmount ? Math.round((billSummary.paidAmount / billSummary.totalAmount) * 100) : 100);
  const supportFlags = $derived(grades.filter((g) => Number(g.score || 0) < 75));

  function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
    const esc = (v: any) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replaceAll('"', '""')}"`;
    };
    const csv = [headers, ...rows].map((r) => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${filename}`);
  }
</script>

<SchoolShell
  title="Reports & Exports"
  eyebrow="Analytics · Compliance · CSV Downloads"
  allowedRoles={['Principal', 'Teacher', 'Accountant', 'Staff']}
  onUser={loadReports}
>
  {#snippet children(user)}
    {@const showAcad = canAccess(user, 'Principal', 'Teacher', 'Staff')}
    {@const showFin = canAccess(user, 'Principal', 'Accountant', 'Staff')}

    {#if loadError}
      <ErrorState message={loadError} onRetry={() => loadReports()} />
    {/if}

    <section class="kpi-grid">
      <div class="kpi-card" style="display: flex; align-items: center; gap: 14px;">
        <DonutChart pct={attSummary.rate} color="var(--success)" />
        <div><div class="kpi-label">Attendance Rate</div><div class="kpi-sub">{attSummary.present}/{attSummary.total} records present</div></div>
      </div>
      {#if showFin}
        <div class="kpi-card" style="display: flex; align-items: center; gap: 14px;">
          <DonutChart pct={feePct} color="var(--info)" />
          <div><div class="kpi-label">Fees Collected</div><div class="kpi-sub">{inr(billSummary.paidAmount)} of {inr(billSummary.totalAmount)}</div></div>
        </div>
      {/if}
      {#if showAcad}
        <div class="kpi-card" style="display: flex; align-items: center; gap: 14px;">
          <DonutChart pct={avgScore} color="var(--warning)" />
          <div><div class="kpi-label">Mean Marks</div><div class="kpi-sub">{grades.length} subject evaluations</div></div>
        </div>
        <div class="kpi-card" style="display: flex; align-items: center; gap: 14px;">
          <DonutChart pct={passRate} color="var(--primary)" />
          <div><div class="kpi-label">Pass Rate</div><div class="kpi-sub">{courses.length} active subjects</div></div>
        </div>
      {/if}
    </section>

    <section class="card">
      <div class="card-header"><h3>Performance Overview</h3></div>
      <BarChart
        items={[
          { label: 'Attendance Presence', value: attSummary.rate, color: 'var(--success)' },
          ...(showFin ? [{ label: 'Fee Collection Rate', value: feePct, color: 'var(--info)' }] : []),
          ...(showAcad
            ? [
                { label: 'Mean Academic Score', value: avgScore, color: 'var(--warning)' },
                { label: 'Pass Rate (>= 60%)', value: passRate, color: 'var(--primary)' }
              ]
            : [])
        ]}
      />
    </section>

    <section class="card">
      <div class="card-header">
        <div><h3>Download School Reports (Excel / CSV)</h3><small>Download student marks, attendance, and fee records for school reviews and PTM</small></div>
        <div class="chip-row">
          {#if showAcad}
            <button
              class="btn btn-primary btn-sm"
              type="button"
              onclick={() =>
                downloadCsv(
                  'school-grades.csv',
                  ['StudentID', 'StudentName', 'Course', 'Term', 'Score', 'Grade', 'Approved'],
                  grades.map((g) => [g.studentId, g.studentName, g.courseId, g.examTerm || 'SA-1', g.score, g.gradeLetter, g.reportLocked ? 'Yes' : 'No'])
                )}
            >
              ⬇ Export Grades CSV ({grades.length})
            </button>
          {/if}
          <button
            class="btn btn-soft btn-sm"
            type="button"
            onclick={() =>
              downloadCsv(
                'school-attendance.csv',
                ['Date', 'Class', 'StudentID', 'StudentName', 'Status'],
                attRecords.map((r) => [r.date, r.classId, r.studentId, r.studentName || '', r.status])
              )}
          >
            ⬇ Export Attendance CSV ({attRecords.length})
          </button>
          {#if showFin}
            <button
              class="btn btn-soft btn-sm"
              type="button"
              onclick={() =>
                downloadCsv(
                  'school-fees-inr.csv',
                  ['ReceiptID', 'StudentID', 'StudentName', 'Term', 'AmountINR', 'Status', 'PaymentMode', 'Ref'],
                  invoices.map((i) => [i.id, i.studentId, i.studentName || '', i.term, i.amount, i.status, i.paymentMode || '', i.paymentRef || ''])
                )}
            >
              ⬇ Export Fee Ledger CSV ({invoices.length})
            </button>
          {/if}
        </div>
      </div>
    </section>

    {#if showAcad}
      <section class="card">
        <div class="card-header">
          <h3>Academic Support Flags (&lt; 75% Score)</h3>
          <span class="badge warn">{supportFlags.length} flagged</span>
        </div>
        <div class="list">
          {#if supportFlags.length}
            {#each supportFlags as g}
              <div class="list-item">
                <div><strong>{g.studentName}</strong> · <code>{g.courseId}</code><small>Scored {g.score}% ({g.gradeLetter}) in {g.examTerm || 'SA-1'}</small></div>
                <a class="btn btn-soft btn-sm" href={appHref(`/student-profile?id=${encodeURIComponent(g.studentId)}`)}>360° Review →</a>
              </div>
            {/each}
          {:else}
            <EmptyState title="No support flags" hint="All students are scoring 75% or above." />
          {/if}
        </div>
      </section>
    {/if}
  {/snippet}
</SchoolShell>

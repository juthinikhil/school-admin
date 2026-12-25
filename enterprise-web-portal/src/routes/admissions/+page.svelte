<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import { readTabParam, selectTab } from '#lib/tabs.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, canAccess, showToast, type UserProfile } from '#lib/school.svelte';

  let enrollTarget = $state<any>(null);
  let enrollBusy = $state(false);

  const STAGES = ['Enquiry', 'Document Check', 'Assessment', 'Offered', 'Enrolled', 'Waitlisted'];

  let stageFilter = $state('');
  let q = $state('');
  let pageNum = $state(1);
  const perPage = 12;

  let loading = $state(true);
  let loadError = $state('');
  let enquiries = $state<any[]>([]);
  let assessments = $state<any[]>([]);
  let admAudit = $state<any[]>([]);
  let summary = $state({ total: 0, enquiry: 0, docCheck: 0, assessment: 0, offered: 0, enrolled: 0, waitlisted: 0 });
  let tab = $state<'pipeline' | 'assessments' | 'audit'>('pipeline');

  $effect(() => {
    const t = readTabParam(['pipeline', 'assessments', 'audit'] as const, 'pipeline');
    if (t) tab = t;
  });

  let newOpen = $state(false);
  let newForm = $state({
    studentName: '',
    targetGrade: 'Class 5',
    guardianName: '',
    guardianPhone: '+91-98800-00000',
    guardianEmail: '',
    previousSchool: '',
    concessionPct: 0,
    notes: ''
  });

  let assessOpen = $state(false);
  let assessForm = $state({ enquiryId: 0, testScore: 88, readinessRating: 'Highly Recommended', remarks: '' });

  let lastActor = $state<UserProfile | undefined>(undefined);

  async function loadAll(u?: UserProfile) {
    const actor = u || lastActor;
    if (u) lastActor = u;
    const isAdmin = actor ? canAccess(actor, 'Principal', 'Staff') : false;
    loading = true;
    loadError = '';
    try {
      const qs = new URLSearchParams();
      if (stageFilter) qs.set('stage', stageFilter);
      if (q.trim()) qs.set('q', q.trim());
      const [eRes, aRes, logRes] = await Promise.all([
        apiFetch(`/api/admissions/enquiries?${qs.toString()}`),
        apiFetch('/api/admissions/assessments').catch(() => ({ assessments: [] })),
        isAdmin ? apiFetch('/api/admissions/audit').catch(() => ({ logs: [] })) : Promise.resolve({ logs: [] })
      ]);
      enquiries = eRes.enquiries || [];
      summary = eRes.summary || summary;
      assessments = aRes.assessments || [];
      admAudit = logRes.logs || [];
      pageNum = 1;
    } catch (err: any) {
      loadError = err?.message || 'Could not load admissions data';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  const totalPages = $derived(Math.max(1, Math.ceil(enquiries.length / perPage)));
  const pagedEnquiries = $derived(enquiries.slice((pageNum - 1) * perPage, pageNum * perPage));

  function enrollApplicant(enq: any) {
    enrollTarget = enq;
  }

  async function confirmEnroll() {
    if (!enrollTarget) return;
    enrollBusy = true;
    const enq = enrollTarget;
    try {
      const res = await apiFetch(`/api/admissions/enquiries/${enq.id}/enroll`, { method: 'POST' });
      showToast(`Enrolled ${enq.studentName} as ${res.studentId}!`);
      enrollTarget = null;
      await loadAll();
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      enrollBusy = false;
    }
  }
</script>

<SchoolShell
  title="Admissions"
  eyebrow="New Enquiries · Entrance Test · 1-Click Joining"
  allowedRoles={['Principal', 'Staff', 'Teacher']}
  onUser={loadAll}
>
  {#snippet children(user)}
    {@const isAdmin = canAccess(user, 'Principal', 'Staff')}

    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadAll()} />
    {/if}

    <section class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Applications</div><div class="kpi-value">{summary.total}</div><div class="kpi-sub">{summary.enquiry} new enquiries</div></div>
      <div class="kpi-card"><div class="kpi-label">In Assessment</div><div class="kpi-value">{summary.assessment + summary.docCheck}</div><div class="kpi-sub">{summary.docCheck} doc check</div></div>
      <div class="kpi-card"><div class="kpi-label">Offers Extended</div><div class="kpi-value">{summary.offered}</div><div class="kpi-sub">{summary.waitlisted} waitlisted</div></div>
      <div class="kpi-card"><div class="kpi-label">Enrolled Students</div><div class="kpi-value">{summary.enrolled}</div><div class="kpi-sub">Synced to Auth &amp; Billing</div></div>
    </section>

    <section class="card">
      <div class="card-header">
        <div class="tabs">
          <button type="button" class={`tab-btn ${tab === 'pipeline' ? 'active' : ''}`} onclick={() => selectTab('pipeline', 'pipeline')}>Admissions Pipeline ({enquiries.length})</button>
          <button type="button" class={`tab-btn ${tab === 'assessments' ? 'active' : ''}`} onclick={() => selectTab('assessments', 'pipeline')}>Entrance Assessments ({assessments.length})</button>
          {#if isAdmin}
            <button type="button" class={`tab-btn ${tab === 'audit' ? 'active' : ''}`} onclick={() => selectTab('audit', 'pipeline')}>Activity Log ({admAudit.length})</button>
          {/if}
        </div>
        <div class="chip-row">
          <input type="search" placeholder="Search applicant..." value={q} oninput={(e) => { q = (e.target as HTMLInputElement).value; loadAll(); }} style="width: auto;" />
          {#if isAdmin}
            <button class="btn btn-primary btn-sm" type="button" onclick={() => (newOpen = true)}>+ New Enquiry</button>
          {/if}
        </div>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'pipeline'}
        <div class="chip-row chip-scroll" style="margin-bottom: 12px;">
          <button type="button" class={`chip ${!stageFilter ? 'active' : ''}`} onclick={() => { stageFilter = ''; loadAll(); }}>All Stages</button>
          {#each STAGES as st}
            <button type="button" class={`chip ${stageFilter === st ? 'active' : ''}`} onclick={() => { stageFilter = st; loadAll(); }}>{st}</button>
          {/each}
        </div>

        {#if enquiries.length}
        <div class="table-wrap">
          <table class="mob-cards">
            <thead><tr><th>Application #</th><th>Applicant</th><th>Guardian &amp; Prev School</th><th>Stage</th><th>Scholarship</th><th>Actions</th></tr></thead>
            <tbody>
              {#each pagedEnquiries as e}
                <tr>
                  <td data-label="App #"><code>{e.applicationNo}</code></td>
                  <td data-label="Applicant"><strong>{e.studentName}</strong><br /><small>{e.targetGrade} {e.assignedStudentId ? `· ID ${e.assignedStudentId}` : ''}</small></td>
                  <td data-label="Guardian"><small>{e.guardianName} ({e.guardianPhone})</small><br /><small>{e.previousSchool || '—'}</small></td>
                  <td data-label="Stage">
                    {#if isAdmin && e.stage !== 'Enrolled'}
                      <select
                        class="input-sm"
                        style="width: auto; padding: 4px 8px; font-size: 0.78rem;"
                        value={e.stage}
                        onchange={async (ev) => {
                          const stage = (ev.target as HTMLSelectElement).value;
                          try {
                            await apiFetch(`/api/admissions/enquiries/${e.id}`, { method: 'PATCH', body: JSON.stringify({ stage }) });
                            showToast(`${e.studentName} -> ${stage}`);
                            loadAll();
                          } catch (err: any) {
                            showToast(err.message, true);
                          }
                        }}
                      >
                        {#each STAGES as st}<option value={st}>{st}</option>{/each}
                      </select>
                    {:else}
                      <span class={`badge ${e.stage === 'Enrolled' ? 'good' : e.stage === 'Offered' ? 'info' : 'warn'}`}>{e.stage}</span>
                    {/if}
                  </td>
                  <td data-label="Scholarship">{e.concessionPct ? `${e.concessionPct}%` : '—'}</td>
                  <td>
                    <div class="chip-row">
                      <button class="btn btn-sm" type="button" onclick={() => { assessForm = { enquiryId: e.id, testScore: 88, readinessRating: 'Highly Recommended', remarks: '' }; assessOpen = true; }}>
                        Score Test
                      </button>
                      {#if isAdmin && e.stage !== 'Enrolled'}
                        <button class="btn btn-primary btn-sm" type="button" onclick={() => enrollApplicant(e)}>Admit &amp; Enroll →</button>
                      {/if}
                      {#if e.assignedStudentId}
                        <a class="btn btn-soft btn-sm" href={appHref(`/student-profile?id=${encodeURIComponent(e.assignedStudentId)}`)}>Profile</a>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        <div class="card-header" style="margin-top: 12px; margin-bottom: 0;">
          <small>Showing {pagedEnquiries.length} of {enquiries.length} applications</small>
          <div class="chip-row">
            <button class="btn btn-sm" type="button" disabled={pageNum <= 1} onclick={() => (pageNum -= 1)}>← Prev</button>
            <small>Page {pageNum} / {totalPages}</small>
            <button class="btn btn-sm" type="button" disabled={pageNum >= totalPages} onclick={() => (pageNum += 1)}>Next →</button>
          </div>
        </div>
        {:else if !loading}
          <EmptyState title="No applications found" hint="New admission enquiries will appear here. Try clearing the search or stage filter." />
        {/if}
      {:else if tab === 'assessments'}
        {#if assessments.length}
        <div class="list">
          {#each assessments as a}
            <div class="list-item">
              <div><strong>{a.studentName}</strong> (<code>{a.applicationNo}</code>)<small>Evaluator: {a.evaluator} · {a.remarks}</small></div>
              <div class="chip-row">
                <span class="badge good">{a.testScore}%</span>
                <span class="badge info">{a.readinessRating}</span>
              </div>
            </div>
          {/each}
        </div>
        {:else if !loading}
          <EmptyState title="No entrance assessments yet" hint="Score an applicant's entrance test from the admissions pipeline." />
        {/if}
      {:else}
        <div class="list">
          {#if admAudit.length}
            {#each admAudit.slice(0, 25) as log}
              <div class="list-item">
                <div><strong>{log.action}</strong> · <code>{log.actor}</code><small>{log.details || log.createdAt || ''}</small></div>
                <span class="badge info">{log.createdAt?.slice(0, 10) || 'Admissions'}</span>
              </div>
            {/each}
          {:else if !loading}
            <EmptyState title="No admissions activity yet" hint="Enquiry, assessment, and enrollment actions will be logged here." />
          {/if}
        </div>
      {/if}
        </div>
      {/key}
    </section>

    <Drawer open={newOpen} title="New Admission Enquiry" onClose={() => (newOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/admissions/enquiries', { method: 'POST', body: JSON.stringify(newForm) }); newOpen = false; newForm = { studentName: '', targetGrade: 'Class 5', guardianName: '', guardianPhone: '+91-98800-00000', guardianEmail: '', previousSchool: '', concessionPct: 0, notes: '' }; showToast('Enquiry created'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>
        <div class="form-row">
          <label class="field">Applicant Name<input required bind:value={newForm.studentName} /></label>
          <label class="field">Target Class<select bind:value={newForm.targetGrade}>{#each Array.from({ length: 10 }, (_, i) => `Class ${i + 1}`) as g}<option value={g}>{g}</option>{/each}</select></label>
        </div>
        <div class="form-row">
          <label class="field">Guardian Name<input required bind:value={newForm.guardianName} /></label>
          <label class="field">Phone<input required bind:value={newForm.guardianPhone} /></label>
        </div>
        <div class="form-row">
          <label class="field">Guardian Email<input type="email" bind:value={newForm.guardianEmail} placeholder="parent@example.com" /></label>
          <label class="field">Previous School<input bind:value={newForm.previousSchool} /></label>
        </div>
        <label class="field">Scholarship %<input type="number" min={0} max={100} bind:value={newForm.concessionPct} /></label>
        <label class="field">Notes<textarea rows={3} bind:value={newForm.notes}></textarea></label>
        <button class="btn btn-primary" type="submit">Submit Application</button>
      </form>
    </Drawer>

    <Drawer open={assessOpen} title="Record Entrance Assessment" onClose={() => (assessOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/admissions/assessments', { method: 'POST', body: JSON.stringify(assessForm) }); assessOpen = false; showToast('Assessment recorded'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>
        <div class="form-row">
          <label class="field">Test Score (%)<input type="number" min={0} max={100} required bind:value={assessForm.testScore} /></label>
          <label class="field">Recommendation<select bind:value={assessForm.readinessRating}><option>Highly Recommended</option><option>Recommended</option><option>Waitlist</option></select></label>
        </div>
        <label class="field">Evaluator Remarks<textarea rows={3} bind:value={assessForm.remarks}></textarea></label>
        <button class="btn btn-primary" type="submit">Save Assessment</button>
      </form>
    </Drawer>

    <ConfirmDialog
      open={Boolean(enrollTarget)}
      title="Confirm Student Enrollment"
      message={enrollTarget ? `Convert ${enrollTarget.studentName} (${enrollTarget.targetGrade}) to an enrolled student with portal login and Term 1 fee receipt?` : ''}
      confirmLabel="Enroll Student"
      busy={enrollBusy}
      onConfirm={confirmEnroll}
      onCancel={() => (enrollTarget = null)}
    />
  {/snippet}
</SchoolShell>

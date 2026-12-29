<script lang="ts">
  import { page } from '$app/state';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Avatar from '#lib/components/Avatar.svelte';
  import QrSvg from '#lib/components/QrSvg.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { downloadPdfDocument } from '#lib/pdf-export';
  import { apiFetch, appHref, canAccess, getChildIds, inr, showToast, type UserProfile } from '#lib/school.svelte';
  import { getActiveUrl, readTabParam, selectTab } from '#lib/tabs.svelte';

  const SP_TABS = ['overview', 'report', 'admit', 'attendance', 'conduct'] as const;

  let currentUser = $state<UserProfile | null>(null);
  let loadError = $state('');
  let tab = $state<'overview' | 'report' | 'admit' | 'attendance' | 'conduct'>('overview');
  let students = $state<UserProfile[]>([]);
  let studentId = $state('');

  let grades = $state<any[]>([]);
  let invoices = $state<any[]>([]);
  let attendance = $state<any[]>([]);
  let attSummary = $state({ rate: 100, present: 0, total: 0 });
  let submissions = $state<any[]>([]);
  let conduct = $state<any[]>([]);
  let coScholastic = $state<any[]>([]);
  let exams = $state<any[]>([]);
  let transcript = $state<{ subjects: any[]; overallPct: number; cgpa: number }>({ subjects: [], overallPct: 0, cgpa: 0 });

  let condForm = $state({ category: 'Merit', title: 'Positive Observation', notes: '', sharedWithParent: true });
  let coForm = $state({ examTerm: 'SA-1', artGrade: 'A', sportsGrade: 'A', disciplineGrade: 'A+', workEducation: 'A', remarks: 'Active participation' });

  $effect(() => {
    const qid = getActiveUrl().searchParams.get('id') || '';
    const qtab = readTabParam(SP_TABS, 'overview');
    if (qtab) tab = qtab;
    if (currentUser && qid && qid !== studentId) {
      studentId = qid;
      loadProfile(qid, currentUser);
    }
  });

  async function initStudentPage(u: UserProfile) {
    loadError = '';
    currentUser = u;
    const queryId = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('id') || '' : '';
    const children = getChildIds(u);
    try {
      const res = await apiFetch('/api/auth/users?role=Student');
      const list: UserProfile[] = res.users || [];
      students = list;
      const picked = queryId || children[0] || list[0]?.linkedStudentId || list[0]?.username || '';
      studentId = picked;
      if (picked) await loadProfile(picked, u);
    } catch (err: any) {
      loadError = err?.message || 'Failed to load student profile';
      showToast(loadError, true);
    }
  }

  async function loadProfile(sid: string, u = currentUser) {
    if (!sid || !u) return;
    loadError = '';
    const isStaffEducator = canAccess(u, 'Principal', 'Teacher');
    try {
      const [gRes, bRes, attRes, subRes, condRes, coRes, exRes, trRes] = await Promise.all([
        apiFetch(`/api/academic/grades?studentId=${encodeURIComponent(sid)}`),
        apiFetch(`/api/billing/invoices?studentId=${encodeURIComponent(sid)}`),
        apiFetch(`/api/attendance/attendance?studentId=${encodeURIComponent(sid)}`),
        apiFetch(`/api/academic/submissions?studentId=${encodeURIComponent(sid)}`),
        apiFetch(`/api/academic/conduct?studentId=${encodeURIComponent(sid)}&includePrivate=${isStaffEducator ? 'true' : 'false'}`),
        apiFetch(`/api/academic/co-scholastic?studentId=${encodeURIComponent(sid)}`).catch(() => ({ records: [] })),
        apiFetch('/api/academic/exams'),
        apiFetch(`/api/academic/transcript?studentId=${encodeURIComponent(sid)}`).catch(() => ({ subjects: [], overallPct: 0, cgpa: 0 }))
      ]);
      grades = gRes.grades || [];
      invoices = bRes.invoices || [];
      attendance = attRes.records || [];
      attSummary = attRes.summary || { rate: 100, present: 0, total: 0 };
      submissions = subRes.submissions || [];
      conduct = condRes.records || [];
      coScholastic = coRes.records || [];
      exams = exRes.exams || [];
      transcript = trRes;
    } catch (err: any) {
      loadError = err?.message || 'Failed to load student profile';
      showToast(loadError, true);
    }
  }

  const student = $derived(
    students.find((s) => s.linkedStudentId === studentId || s.username === studentId || String(s.id) === studentId)
  );
  const avgScore = $derived(grades.length ? Math.round(grades.reduce((acc, g) => acc + Number(g.score || 0), 0) / grades.length) : 0);
  const pendingFee = $derived(invoices.filter((i) => i.status !== 'Paid').reduce((acc, i) => acc + Number(i.amount || 0), 0));
</script>

<SchoolShell title="Student Progress & ID Card" eyebrow="Report Card · Attendance · ID Card · Hall Ticket" onUser={initStudentPage}>
  {#snippet children(user)}
    {@const isStaffEducator = canAccess(user, 'Principal', 'Teacher')}
    {@const isPrincipal = canAccess(user, 'Principal')}
    {@const isScoped = canAccess(user, 'Parent', 'Student')}
    {@const childChoices = isScoped ? students.filter((s) => getChildIds(user).includes(s.linkedStudentId || s.username)) : students}

    {#if loadError}
      <ErrorState message={loadError} onRetry={() => (studentId ? loadProfile(studentId, user) : initStudentPage(user))} />
    {/if}

    <section class="card no-print">
      <div class="card-header">
        <div style="display: flex; align-items: center; gap: 12px;">
          <Avatar name={student?.fullName || studentId || 'Student'} />
          <div>
            <h3 style="margin: 0;">{student?.fullName || studentId || 'Select Student'}</h3>
            <small>
              {student?.grade || 'Class —'} {student?.section ? `Sec ${student.section}` : ''} · Admission #
              <code>{student?.admissionNo || studentId || '—'}</code>
            </small>
          </div>
        </div>
        <div class="chip-row">
          {#if childChoices.length > 0}
            <select
              class="input-sm"
              style="width: auto;"
              value={studentId}
              onchange={(e) => {
                studentId = (e.target as HTMLSelectElement).value;
                loadProfile(studentId, user);
              }}
              aria-label="Switch Student"
            >
              {#each childChoices as s}
                {@const sid = s.linkedStudentId || s.username}
                <option value={sid}>{s.fullName} ({s.grade || sid})</option>
              {/each}
            </select>
          {/if}
          <button class="btn btn-sm" type="button" onclick={() => window.print()}>Print</button>
          <a class="btn btn-soft btn-sm" href={appHref('/finance')}>Fee Ledger →</a>
        </div>
      </div>
    </section>

    <section class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Academic Average</div><div class="kpi-value">{avgScore}%</div><div class="kpi-sub">{grades.length} graded subjects</div></div>
      <div class="kpi-card"><div class="kpi-label">Attendance</div><div class="kpi-value">{attSummary.rate}%</div><div class="kpi-sub">{attSummary.present}/{attSummary.total} days present</div></div>
      <div class="kpi-card"><div class="kpi-label">Pending Fees (₹)</div><div class="kpi-value">{inr(pendingFee)}</div><div class="kpi-sub">{pendingFee === 0 ? 'All dues cleared' : 'Outstanding balance'}</div></div>
      <div class="kpi-card"><div class="kpi-label">Homework &amp; Conduct</div><div class="kpi-value">{submissions.length} / {conduct.length}</div><div class="kpi-sub">Submissions · Conduct remarks</div></div>
    </section>

    <section class="card">
      <div class="tabs no-print">
        <button type="button" class={`tab-btn ${tab === 'overview' ? 'active' : ''}`} onclick={() => selectTab('overview', 'overview')}>360° &amp; ID Card</button>
        <button type="button" class={`tab-btn ${tab === 'report' ? 'active' : ''}`} onclick={() => selectTab('report', 'overview')}>Report Card &amp; Co-Scholastic</button>
        <button type="button" class={`tab-btn ${tab === 'admit' ? 'active' : ''}`} onclick={() => selectTab('admit', 'overview')}>SA-1 Admit Card</button>
        <button type="button" class={`tab-btn ${tab === 'attendance' ? 'active' : ''}`} onclick={() => selectTab('attendance', 'overview')}>Attendance Log ({attendance.length})</button>
        <button type="button" class={`tab-btn ${tab === 'conduct' ? 'active' : ''}`} onclick={() => selectTab('conduct', 'overview')}>Conduct &amp; PTM ({conduct.length})</button>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'overview'}
        <div class="two-col">
          <div class="card" style="margin: 0;">
            <div class="card-header">
              <div><h4 style="margin: 0;">Digital Student ID Card</h4><small>Jananvarta · Institutional Campus</small></div>
              <span class="badge info">{student?.grade || 'Class'}</span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 16px;">
              <div class="list" style="gap: 6px; font-size: 0.86rem;">
                <div><strong>Name:</strong> {student?.fullName || studentId}</div>
                <div><strong>Student ID:</strong> <code>{student?.admissionNo || studentId}</code></div>
                <div><strong>Class &amp; Sec:</strong> {student?.grade || '—'} {student?.section ? `· ${student.section}` : ''}</div>
                <div><strong>Blood Group:</strong> {student?.bloodGroup || 'O+'}</div>
                <div><strong>Emergency Phone:</strong> {student?.guardianPhone || '+91-9876543210'}</div>
                {#if student?.medicalNotes}<div><strong>Medical:</strong> {student.medicalNotes}</div>{/if}
              </div>
              <div style="text-align: center;">
                <QrSvg value={`ID:${student?.admissionNo || studentId}:${student?.grade || ''}`} />
                <div><small>Scan at Gate</small></div>
              </div>
            </div>
          </div>

          <div>
            <h4>Recent Homework Submissions</h4>
            <div class="list">
              {#if submissions.length}
                {#each submissions.slice(0, 5) as sub}
                  <div class="list-item">
                    <div><strong>{sub.assignmentId}</strong><small>{sub.content || 'Submitted'} · {sub.submittedAt?.slice(0, 10) || ''}</small></div>
                    <span class="badge good">{sub.status || 'Submitted'}</span>
                  </div>
                {/each}
              {:else}
                <EmptyState title="No homework submissions yet" />
              {/if}
            </div>
          </div>
        </div>
      {:else if tab === 'report'}
        <div>
            <div class="report-seal">
              <div><h2 style="margin: 0;">Jananvarta — Progress Report Card</h2><small>Institutional Campus · {student?.fullName || studentId} · {student?.grade || ''} {student?.section ? `Sec ${student.section}` : ''}</small></div>
              <div style="text-align: right; display: flex; gap: 8px; align-items: center; justify-content: flex-end; flex-wrap: wrap;">
                <button
                  class="btn btn-soft btn-sm no-print"
                  type="button"
                  onclick={() => {
                    downloadPdfDocument({
                      filename: `Report-Card-${studentId}`,
                      title: 'Cumulative Progress Report Card',
                      subtitle: 'Telangana CBSE / SSC Continuous Assessment • 2026-27',
                      metaPairs: [
                        ['Student Name', student?.fullName || studentId],
                        ['Admission #', student?.admissionNo || studentId],
                        ['Class & Sec', `${student?.grade || '—'} ${student?.section || ''}`.trim()],
                        ['Attendance Rate', `${attSummary.rate}%`],
                        ['Overall %', `${transcript.overallPct || 0}%`],
                        ['Cumulative CGPA', String(transcript.cgpa || 0)]
                      ],
                      columns: [
                        { label: 'Subject / Course', widthChars: 24 },
                        { label: 'Exam Term', widthChars: 14 },
                        { label: 'Score', widthChars: 12 },
                        { label: 'Grade', widthChars: 10 }
                      ],
                      rows: grades.map((g) => [
                        String(g.courseId),
                        String(g.examTerm || 'SA-1'),
                        `${g.score}%`,
                        String(g.gradeLetter || 'A')
                      ])
                    });
                    showToast('Downloaded Report Card PDF');
                  }}
                >
                  Report PDF ↓
                </button>
                {#if isPrincipal && grades.some((g) => !g.reportLocked)}
                  <button class="btn btn-primary btn-sm no-print" type="button" onclick={async () => { await apiFetch('/api/academic/grades/approve', { method: 'POST', body: JSON.stringify({ studentId, lock: true }) }); showToast('Report card approved and locked'); loadProfile(studentId, user); }}>
                    Approve &amp; Lock Report Card
                  </button>
                {/if}
                {#if grades.length > 0 && grades.every((g) => g.reportLocked)}
                  <span class="badge good">Principal Verified &amp; Locked</span>
                {/if}
              </div>
            </div>

          <div class="table-wrap" style="margin-bottom: 16px;">
            <table>
              <thead><tr><th>Subject</th><th>Term</th><th>Score</th><th>Grade</th><th>Status</th></tr></thead>
              <tbody>
                {#if grades.length}
                  {#each grades as g}
                    <tr>
                      <td><code>{g.courseId}</code></td>
                      <td>{g.examTerm || 'SA-1'}</td>
                      <td><strong>{g.score}%</strong></td>
                      <td><span class="badge info">{g.gradeLetter}</span></td>
                      <td>{#if g.reportLocked}<span class="badge good">Locked</span>{:else}<span class="badge warn">Draft</span>{/if}</td>
                    </tr>
                  {/each}
                {:else}
                  <tr><td colspan={5}><small>No marks recorded yet.</small></td></tr>
                {/if}
              </tbody>
            </table>
          </div>

          {#if transcript.subjects.length}
            <div class="card" style="margin-bottom: 16px; background: var(--surface-subtle);">
              <div class="card-header" style="margin-bottom: 8px;">
                <div><strong>Weighted CBSE Cumulative Transcript</strong><br /><small>FA-1 (20%) + SA-1 (30%) + SA-2 (50%)</small></div>
                <span class="badge good">Overall {transcript.overallPct}% · CGPA {transcript.cgpa}</span>
              </div>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Subject</th><th>FA-1</th><th>SA-1</th><th>SA-2</th><th>Weighted</th><th>Grade</th></tr></thead>
                  <tbody>
                    {#each transcript.subjects as sub}
                      <tr><td><code>{sub.courseId}</code></td><td>{sub.fa1}%</td><td>{sub.sa1}%</td><td>{sub.sa2}%</td><td><strong>{sub.weightedScore}%</strong></td><td><span class="badge info">{sub.gradeLetter}</span></td></tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            </div>
          {/if}

          <h4>Co-Scholastic Assessment (CBSE Holistic Card)</h4>
          <div class="list" style="margin-bottom: 12px;">
            {#if coScholastic.length}
              {#each coScholastic as c}
                <div class="list-item">
                  <div>
                    <strong>{c.examTerm || 'SA-1'} Holistic Grades</strong>
                    <small>Art: {c.artGrade} · Sports: {c.sportsGrade} · Discipline: {c.disciplineGrade} · Work Ed: {c.workEducation}{c.remarks ? ` · ${c.remarks}` : ''}</small>
                  </div>
                  <span class="badge good">{c.updatedBy || 'Faculty'}</span>
                </div>
              {/each}
            {:else}
              <p><small>No co-scholastic entries recorded yet.</small></p>
            {/if}
          </div>

          {#if isStaffEducator}
            <form
              class="form-row no-print"
              onsubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/academic/co-scholastic', {
                    method: 'POST',
                    body: JSON.stringify({ ...coForm, studentId, studentName: student?.fullName || studentId })
                  });
                  showToast('Co-Scholastic assessment saved');
                  loadProfile(studentId, user);
                } catch (err: any) {
                  showToast(err.message, true);
                }
              }}
            >
              <label class="field">Term<select bind:value={coForm.examTerm}><option>FA-1</option><option>SA-1</option><option>SA-2</option></select></label>
              <label class="field">Art<select bind:value={coForm.artGrade}><option>A+</option><option>A</option><option>B+</option></select></label>
              <label class="field">Sports<select bind:value={coForm.sportsGrade}><option>A+</option><option>A</option><option>B+</option></select></label>
              <label class="field">Discipline<select bind:value={coForm.disciplineGrade}><option>A+</option><option>A</option><option>B+</option></select></label>
              <label class="field">Remarks<input bind:value={coForm.remarks} /></label>
              <div class="field" style="align-self: end;"><button class="btn btn-soft" type="submit">+ Save Entry</button></div>
            </form>
          {/if}
        </div>
      {:else if tab === 'admit'}
        <div>
          <div class="report-seal" style="display: flex; justify-content: space-between; align-items: center;">
            <div>
              <h2 style="margin: 0;">SA-1 Examination Hall Ticket / Admit Card</h2>
              <small>Candidate: <strong>{student?.fullName || studentId}</strong> · Admission # <code>{student?.admissionNo || studentId}</code> · {student?.grade || ''}</small>
            </div>
            <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
              <button
                class="btn btn-soft btn-sm no-print"
                type="button"
                onclick={() => {
                  downloadPdfDocument({
                    filename: `Hall-Ticket-${studentId}`,
                    title: 'SA-1 Examination Hall Ticket',
                    subtitle: 'Admit Card • Verification & Seating Allotment',
                    metaPairs: [
                      ['Candidate', student?.fullName || studentId],
                      ['Admission #', student?.admissionNo || studentId],
                      ['Class & Sec', `${student?.grade || '—'} ${student?.section || ''}`.trim()],
                      ['Fee Clearance', pendingFee === 0 ? 'Cleared' : `Due INR ${pendingFee}`]
                    ],
                    columns: [
                      { label: 'Exam / Subject', widthChars: 24 },
                      { label: 'Course Code', widthChars: 14 },
                      { label: 'Date', widthChars: 16 },
                      { label: 'Room', widthChars: 14 }
                    ],
                    rows: exams.map((ex) => [
                      String(ex.examTitle || ''),
                      String(ex.courseId || ''),
                      String(ex.examDate || ''),
                      String(ex.room || 'Exam Hall A')
                    ])
                  });
                  showToast('Downloaded Hall Ticket PDF');
                }}
              >
                Hall Ticket PDF ↓
              </button>
              <span class={`badge ${pendingFee === 0 ? 'good' : 'warn'}`}>{pendingFee === 0 ? 'Fee Cleared' : `Fee Due: ${inr(pendingFee)}`}</span>
              <QrSvg value={`HALL:${student?.admissionNo || studentId}:${student?.grade || ''}`} />
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Exam / Subject</th><th>Course Code</th><th>Date &amp; Duration</th><th>Hall / Room</th></tr></thead>
              <tbody>
                {#if exams.length}
                  {#each exams as ex}
                    <tr>
                      <td><strong>{ex.examTitle}</strong></td>
                      <td><code>{ex.courseId}</code></td>
                      <td>{ex.examDate} {ex.duration ? `· ${ex.duration}` : ''}</td>
                      <td>{ex.room || 'Exam Hall A'}</td>
                    </tr>
                  {/each}
                {:else}
                  <tr><td colspan={4}><small>No upcoming examinations scheduled.</small></td></tr>
                {/if}
              </tbody>
            </table>
          </div>
        </div>
      {:else if tab === 'attendance'}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Class</th><th>Status</th><th>Marked By</th></tr></thead>
            <tbody>
              {#if attendance.length}
                {#each attendance as r}
                  <tr>
                    <td>{r.date}</td>
                    <td><code>{r.classId}</code></td>
                    <td><span class={`badge ${r.status === 'present' ? 'good' : r.status === 'absent' ? 'bad' : 'warn'}`}>{r.status}</span></td>
                    <td><small>{r.markedBy || '—'}</small></td>
                  </tr>
                {/each}
              {:else}
                <tr><td colspan={4}><small>No attendance records found.</small></td></tr>
              {/if}
            </tbody>
          </table>
        </div>
      {:else}
        <div>
          {#if isStaffEducator}
            <form
              class="form-row no-print"
              style="margin-bottom: 14px;"
              onsubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/academic/conduct', {
                    method: 'POST',
                    body: JSON.stringify({ ...condForm, studentId, studentName: student?.fullName || studentId })
                  });
                  condForm.notes = '';
                  showToast('Conduct log saved');
                  loadProfile(studentId, user);
                } catch (err: any) {
                  showToast(err.message, true);
                }
              }}
            >
              <label class="field">Category<select bind:value={condForm.category}><option value="Merit">Merit / Praise</option><option value="Conduct">Discipline</option><option value="Counselor">Counseling</option></select></label>
              <label class="field">Title<input required bind:value={condForm.title} /></label>
              <label class="field">Visibility<select value={condForm.sharedWithParent ? 'yes' : 'no'} onchange={(e) => (condForm.sharedWithParent = (e.target as HTMLSelectElement).value === 'yes')}><option value="yes">Parent Visible</option><option value="no">Staff Private Note</option></select></label>
              <label class="field" style="grid-column: 1 / -1;">Notes<input required bind:value={condForm.notes} placeholder="Add behavioral / PTM observation..." /></label>
              <div><button class="btn btn-primary" type="submit">Add Note</button></div>
            </form>
          {/if}
          <div class="list">
            {#if conduct.length}
              {#each conduct as c}
                <div class="list-item">
                  <div>
                    <strong>{c.category}: {c.title}</strong>
                    {#if !c.sharedWithParent}<span class="badge warn">Private</span>{/if}
                    <small>{c.notes}</small>
                  </div>
                  <small>{c.author || 'Faculty'}</small>
                </div>
              {/each}
            {:else}
              <p><small>No conduct or PTM notes logged yet.</small></p>
            {/if}
          </div>
        </div>
      {/if}
        </div>
      {/key}
    </section>
  {/snippet}
</SchoolShell>

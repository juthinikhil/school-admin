<script lang="ts">
  import { readTabParam, selectTab } from '#lib/tabs.svelte';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, canAccess, showToast, type UserProfile } from '#lib/school.svelte';

  let tab = $state<'courses' | 'asgn' | 'recaps' | 'subs' | 'grades' | 'quizzes' | 'syl' | 'cosch'>('courses');

  $effect(() => {
    const t = readTabParam(['courses', 'asgn', 'recaps', 'subs', 'grades', 'quizzes', 'syl', 'cosch'] as const, 'courses');
    if (t) tab = t;
  });
  let loading = $state(true);
  let loadError = $state('');
  let courses = $state<any[]>([]);
  let assignments = $state<any[]>([]);
  let submissions = $state<any[]>([]);
  let grades = $state<any[]>([]);
  let quizzes = $state<any[]>([]);
  let quizAttempts = $state<any[]>([]);
  let quizSelections = $state<Record<number, number>>({});
  let gradePage = $state(1);
  const gradePerPage = 15;
  let recaps = $state<any[]>([]);
  let syllabus = $state<any[]>([]);
  let coSch = $state<any[]>([]);
  let students = $state<UserProfile[]>([]);

  let drawer = $state<string | null>(null);
  let formState = $state<Record<string, any>>({});
  let bulkScores = $state<Record<string, number>>({});

  async function loadAll() {
    loading = true;
    loadError = '';
    try {
      const [cRes, aRes, sRes, gRes, rRes, stuRes, syRes, coRes, qzRes] = await Promise.all([
        apiFetch('/api/academic/courses'),
        apiFetch('/api/academic/assignments'),
        apiFetch('/api/academic/submissions'),
        apiFetch('/api/academic/grades'),
        apiFetch('/api/academic/recaps'),
        apiFetch('/api/auth/users?role=Student'),
        apiFetch('/api/academic/syllabus'),
        apiFetch('/api/academic/co-scholastic'),
        apiFetch('/api/academic/quizzes').catch(() => ({ quizzes: [], attempts: [] }))
      ]);
      courses = cRes.courses || [];
      assignments = aRes.assignments || [];
      submissions = sRes.submissions || [];
      grades = gRes.grades || [];
      quizzes = qzRes.quizzes || [];
      quizAttempts = qzRes.attempts || [];
      recaps = rRes.recaps || [];
      students = stuRes.users || [];
      syllabus = syRes.topics || [];
      coSch = coRes.records || [];
      const bMap: Record<string, number> = {};
      (stuRes.users || []).forEach((u: UserProfile) => {
        bMap[u.linkedStudentId || u.username] = 85;
      });
      bulkScores = bMap;
    } catch (err: any) {
      loadError = err?.message || 'Could not load academics data';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  const firstCid = $derived(courses[0]?.id || 'cls9-math');
  const firstSid = $derived(students[0]?.linkedStudentId || students[0]?.username || 'STU-901');
  const firstAid = $derived(assignments[0]?.id || 'hw-1');
  const gradeTotalPages = $derived(Math.max(1, Math.ceil(grades.length / gradePerPage)));
  const pagedGrades = $derived(grades.slice((gradePage - 1) * gradePerPage, gradePage * gradePerPage));
</script>

<SchoolShell title="Academics & Marks" eyebrow="Class 1–10 Curriculum" allowedRoles={['Principal', 'Teacher', 'Parent', 'Student']} onUser={loadAll}>
  {#snippet children(user)}
    {@const isTeacher = canAccess(user, 'Teacher')}
    {@const canRecap = canAccess(user, 'Teacher', 'Principal')}
    {@const canSubmit = canAccess(user, 'Student', 'Teacher')}

    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadAll()} />
    {/if}

    <section class="card">
      <div class="card-header">
        <div class="tabs">
          <button type="button" class={`tab-btn ${tab === 'courses' ? 'active' : ''}`} onclick={() => selectTab('courses', 'courses')}>Subjects</button>
          <button type="button" class={`tab-btn ${tab === 'asgn' ? 'active' : ''}`} onclick={() => selectTab('asgn', 'courses')}>Homework</button>
          <button type="button" class={`tab-btn ${tab === 'recaps' ? 'active' : ''}`} onclick={() => selectTab('recaps', 'courses')}>Daily Recaps</button>
          <button type="button" class={`tab-btn ${tab === 'subs' ? 'active' : ''}`} onclick={() => selectTab('subs', 'courses')}>Submissions</button>
          <button type="button" class={`tab-btn ${tab === 'grades' ? 'active' : ''}`} onclick={() => selectTab('grades', 'courses')}>Marks ({grades.length})</button>
          <button type="button" class={`tab-btn ${tab === 'quizzes' ? 'active' : ''}`} onclick={() => selectTab('quizzes', 'courses')}>Quizzes ({quizzes.length})</button>
          <button type="button" class={`tab-btn ${tab === 'syl' ? 'active' : ''}`} onclick={() => selectTab('syl', 'courses')}>Syllabus Tracker</button>
          <button type="button" class={`tab-btn ${tab === 'cosch' ? 'active' : ''}`} onclick={() => selectTab('cosch', 'courses')}>Co-Scholastic</button>
        </div>
        <div class="chip-row">
          {#if canRecap}
            <button class="btn btn-primary btn-sm" type="button" onclick={() => { formState = { courseId: firstCid, recapDate: new Date().toISOString().split('T')[0], topic: '', homework: '' }; drawer = 'recap'; }}>+ Daily Recap</button>
          {/if}
          {#if isTeacher}
            <button class="btn btn-soft btn-sm" type="button" onclick={() => { formState = { courseId: firstCid, dueDate: '2026-12-20', title: '', maxPoints: 25, description: '' }; drawer = 'asgn'; }}>+ Homework</button>
            <button class="btn btn-sm" type="button" onclick={() => { formState = { id: '', title: '', department: 'Science', schedule: 'Mon/Wed 10:30 AM', studentsCount: 32 }; drawer = 'course'; }}>+ Subject</button>
            <button class="btn btn-sm" type="button" onclick={() => { formState = { studentId: firstSid, courseId: firstCid, score: 90, remarks: '' }; drawer = 'grade'; }}>+ Marks</button>
            <button class="btn btn-soft btn-sm" type="button" onclick={() => { formState = { courseId: firstCid, examTerm: 'SA-1' }; drawer = 'bulk'; }}>Bulk Marks</button>
            <button class="btn btn-sm" type="button" onclick={() => { formState = { courseId: firstCid, title: '', questionText: '', opt0: '', opt1: '', opt2: '', opt3: '', correctIndex: 0 }; drawer = 'quiz'; }}>+ Quiz</button>
          {/if}
          {#if canRecap}
            <button class="btn btn-sm" type="button" onclick={() => { formState = { studentId: firstSid, examTerm: 'SA-1', artGrade: 'A', sportsGrade: 'A', disciplineGrade: 'A+', workEducation: 'A', remarks: '' }; drawer = 'cosch'; }}>+ Co-Scholastic</button>
            <button class="btn btn-sm" type="button" onclick={() => { formState = { courseId: firstCid, examTerm: 'SA-1', chapterTitle: '', status: 'In Progress', completionPct: 50 }; drawer = 'syl'; }}>+ Chapter</button>
          {/if}
          {#if canSubmit}
            <button class="btn btn-primary btn-sm" type="button" onclick={() => { formState = { assignmentId: firstAid, content: '' }; drawer = 'submit'; }}>Submit Work</button>
          {/if}
        </div>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'courses'}
        {#if courses.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Subject</th><th>Teacher</th><th>Schedule</th><th>Students</th><th>Actions</th></tr></thead>
            <tbody>
              {#each courses as c}
                <tr>
                  <td><strong>{c.title}</strong><br /><small style="color: var(--muted);"><code>{c.id}</code> · {c.department}</small></td>
                  <td>{c.teacher}</td>
                  <td>{c.schedule}</td>
                  <td>{c.studentsCount}</td>
                  <td style="display: flex; gap: 5px;">
                    {#if isTeacher}
                      <button class="btn btn-sm" type="button" onclick={() => { formState = { ...c, _editing: c.id }; drawer = 'course'; }}>Edit</button>
                      <button class="btn btn-danger btn-sm" type="button" onclick={async () => { try { await apiFetch(`/api/academic/courses/${encodeURIComponent(c.id)}`, { method: 'DELETE' }); showToast('Deleted'); loadAll(); } catch (err: any) { showToast(err?.message || 'Delete failed', true); } }}>Delete</button>
                    {:else}
                      <span class="badge info">Read-Only</span>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No subjects yet" hint="Add a subject to start planning lessons, homework, and marks." />
        {/if}
      {:else if tab === 'asgn'}
        {#if assignments.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Homework</th><th>Subject</th><th>Due Date</th><th>Max Marks</th><th>Actions</th></tr></thead>
            <tbody>
              {#each assignments as a}
                <tr>
                  <td><strong>{a.title}</strong><br /><small style="color: var(--muted);">{a.description}</small></td>
                  <td><span class="badge info">{a.courseId}</span></td>
                  <td>{a.dueDate}</td>
                  <td>{a.maxPoints}</td>
                  <td style="display: flex; gap: 5px;">
                    {#if isTeacher}
                      <button class="btn btn-sm" type="button" onclick={() => { formState = { ...a, _editing: a.id }; drawer = 'asgn'; }}>Edit</button>
                      <button class="btn btn-danger btn-sm" type="button" onclick={async () => { try { await apiFetch(`/api/academic/assignments/${encodeURIComponent(a.id)}`, { method: 'DELETE' }); showToast('Deleted'); loadAll(); } catch (err: any) { showToast(err?.message || 'Delete failed', true); } }}>Delete</button>
                    {:else if canSubmit}
                      <button class="btn btn-soft btn-sm" type="button" onclick={() => { formState = { assignmentId: a.id, content: '' }; drawer = 'submit'; }}>Submit</button>
                    {:else}
                      <span class="badge info">View</span>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No homework assigned" hint="Post homework for your classes to track submissions and grading." />
        {/if}
      {:else if tab === 'recaps'}
        {#if recaps.length}
        <div class="list-stack">
          {#each recaps as r}
            <div class="list-item" style="align-items: flex-start;">
              <div>
                <strong>{r.courseId} · {r.topic}</strong>
                <p style="font-size: 0.84rem; margin: 4px 0;">Homework: {r.homework || 'None'}</p>
                <small>{r.teacherName} · {r.recapDate}</small>
              </div>
              {#if canRecap}
                <button class="btn btn-danger btn-sm" type="button" onclick={async () => { try { await apiFetch(`/api/academic/recaps/${r.id}`, { method: 'DELETE' }); showToast('Deleted'); loadAll(); } catch (err: any) { showToast(err?.message || 'Delete failed', true); } }}>Delete</button>
              {:else}
                <span class="badge good">Logged</span>
              {/if}
            </div>
          {/each}
        </div>
        {:else if !loading}
          <EmptyState title="No daily recaps yet" hint="Publish a daily recap so parents can see what was taught in class." />
        {/if}
      {:else if tab === 'subs'}
        {#if submissions.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Student</th><th>Homework</th><th>Work &amp; Feedback</th><th>Score</th><th>Action</th></tr></thead>
            <tbody>
              {#each submissions as s}
                <tr>
                  <td><strong>{s.studentName}</strong></td>
                  <td><code>{s.assignmentId}</code></td>
                  <td>
                    {s.content}
                    {#if s.feedback}<br /><small style="color: var(--primary);">Feedback: {s.feedback}</small>{/if}
                  </td>
                  <td><span class={`badge ${s.status === 'Graded' ? 'good' : 'warn'}`}>{s.score ?? s.status}</span></td>
                  <td>
                    {#if isTeacher}
                      <button class="btn btn-soft btn-sm" type="button" onclick={() => { formState = { id: s.id, score: s.score ?? 20, feedback: s.feedback || '' }; drawer = 'gsub'; }}>Grade</button>
                    {:else}
                      <small style="color: var(--muted);">{s.status}</small>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No submissions yet" hint="Student homework submissions will appear here for grading." />
        {/if}
      {:else if tab === 'grades'}
        {#if grades.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Student</th><th>Subject</th><th>Marks</th><th>Grade</th><th>Actions</th></tr></thead>
            <tbody>
              {#each pagedGrades as g}
                <tr>
                  <td><strong>{g.studentName}</strong><br /><small style="color: var(--muted);">{g.remarks || g.studentId}</small></td>
                  <td><span class="badge info">{g.courseId}</span> <small style="color: var(--muted);">{g.examTerm || 'SA-1'}</small></td>
                  <td>{g.score}%</td>
                  <td>
                    <span class={`badge ${g.score >= 75 ? 'good' : 'bad'}`}>{g.gradeLetter}</span>
                    {#if g.reportLocked}<span class="badge info">Approved</span>{/if}
                  </td>
                  <td style="display: flex; gap: 5px;">
                    {#if isTeacher && !g.reportLocked}
                      <button class="btn btn-sm" type="button" onclick={() => { formState = { ...g, _editing: g.id }; drawer = 'grade'; }}>Edit</button>
                      <button class="btn btn-danger btn-sm" type="button" onclick={async () => { try { await apiFetch(`/api/academic/grades/${g.id}`, { method: 'DELETE' }); showToast('Deleted'); loadAll(); } catch (err: any) { showToast(err?.message || 'Delete failed', true); } }}>Delete</button>
                    {:else}
                      <span class="badge info">{g.reportLocked ? 'Locked' : 'Verified'}</span>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div class="card-header" style="margin-top: 12px; margin-bottom: 0;">
          <small>Showing {pagedGrades.length} of {grades.length} marks</small>
          <div class="chip-row">
            <button class="btn btn-sm" type="button" disabled={gradePage <= 1} onclick={() => (gradePage -= 1)}>← Prev</button>
            <small>Page {gradePage} / {gradeTotalPages}</small>
            <button class="btn btn-sm" type="button" disabled={gradePage >= gradeTotalPages} onclick={() => (gradePage += 1)}>Next →</button>
          </div>
        </div>
        {:else if !loading}
          <EmptyState title="No marks recorded" hint="Record FA / SA exam marks or use Bulk Marks to grade a whole class." />
        {/if}
      {:else if tab === 'quizzes'}
        <div class="list-stack">
          {#if quizzes.length}
          {#each quizzes as qz}
            <div class="card" style="padding: 14px;">
              <div class="card-header" style="margin-bottom: 8px;">
                <div><strong>{qz.title}</strong> · <code>{qz.courseId}</code></div>
                <span class="badge info">{qz.maxPoints} pts · By {qz.createdBy || 'Faculty'}</span>
              </div>
              <p style="margin: 0 0 10px; font-weight: 500;">{qz.questionText}</p>
              <div class="chip-row">
                {#each qz.options || [] as opt, idx}
                  <button
                    type="button"
                    class={`chip ${quizSelections[qz.id] === idx ? 'active' : ''}`}
                    onclick={() => (quizSelections = { ...quizSelections, [qz.id]: idx })}
                  >
                    {idx + 1}. {opt}
                  </button>
                {/each}
                {#if canSubmit}
                  <button
                    class="btn btn-primary btn-sm"
                    type="button"
                    onclick={async () => {
                      try {
                        const sel = quizSelections[qz.id] ?? 0;
                        const res = await apiFetch(`/api/academic/quizzes/${qz.id}/attempt`, {
                          method: 'POST',
                          body: JSON.stringify({ selectedIndex: sel })
                        });
                        showToast(res.isCorrect ? `Correct! +${res.score} pts` : 'Submitted — review concept!', false);
                        loadAll();
                      } catch (err: any) {
                        showToast(err.message, true);
                      }
                    }}
                  >
                    Submit Answer
                  </button>
                {/if}
              </div>
            </div>
          {/each}
          {:else if !loading}
            <EmptyState title="No quizzes published" hint="Create an MCQ quiz for students to practice online." />
          {/if}
          <h4 style="margin-top: 8px;">Recent Practice Attempts ({quizAttempts.length})</h4>
          {#each quizAttempts.slice(0, 8) as att}
            <div class="list-item">
              <div><strong>{att.studentName}</strong> · Quiz #{att.quizId}</div>
              <span class={`badge ${att.isCorrect ? 'good' : 'warn'}`}>{att.isCorrect ? `Correct (+${att.score})` : 'Try Again (0)'}</span>
            </div>
          {/each}
        </div>
      {:else if tab === 'syl'}
        {#if syllabus.length}
        <div class="list-stack">
          {#each syllabus as t}
            <div class="list-item" style="align-items: flex-start;">
              <div style="flex: 1; min-width: 220px;">
                <strong>{t.chapterTitle}</strong>
                <small><code>{t.courseId}</code> · {t.examTerm} · {t.completionPct}% ({t.updatedBy || 'Faculty'})</small>
                <div class="prog-track" style="margin-top: 6px;"><div class="prog-fill" style:width={`${t.completionPct}%`}></div></div>
              </div>
              <div class="chip-row">
                <span class={`badge ${t.status === 'Completed' ? 'good' : t.status === 'In Progress' ? 'warn' : 'info'}`}>{t.status}</span>
                {#if canRecap && t.status !== 'Completed'}
                  <button class="btn btn-soft btn-sm" type="button" onclick={async () => { await apiFetch(`/api/academic/syllabus/${t.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Completed', completionPct: 100 }) }); showToast('Marked Completed'); loadAll(); }}>Mark Complete</button>
                {/if}
                {#if canRecap}
                  <button class="btn btn-danger btn-sm" type="button" onclick={async () => { try { await apiFetch(`/api/academic/syllabus/${t.id}`, { method: 'DELETE' }); showToast('Removed'); loadAll(); } catch (err: any) { showToast(err?.message || 'Delete failed', true); } }}>✕</button>
                {/if}
              </div>
            </div>
          {/each}
        </div>
        {:else if !loading}
          <EmptyState title="No syllabus chapters tracked" hint="Add chapters to monitor syllabus completion across subjects." />
        {/if}
      {:else}
        {#if coSch.length}
        <div class="list-stack">
          {#each coSch as cs}
            <div class="list-item">
              <div>
                <strong>{cs.studentName} ({cs.examTerm})</strong>
                <small>Art: {cs.artGrade} · Sports: {cs.sportsGrade} · Discipline: {cs.disciplineGrade} · Work Ed: {cs.workEducation}</small>
              </div>
              <span class="badge good">{cs.updatedBy || 'Faculty'}</span>
            </div>
          {/each}
        </div>
        {:else if !loading}
          <EmptyState title="No co-scholastic records" hint="Record art, sports, discipline, and work education grades for the holistic card." />
        {/if}
      {/if}
        </div>
      {/key}
    </section>

    <Drawer open={drawer === 'recap'} title="Post Daily Class Recap" onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); await apiFetch('/api/academic/recaps', { method: 'POST', body: JSON.stringify(formState) }); drawer = null; showToast('Recap posted'); loadAll(); }}>
        <label class="field">Subject<select bind:value={formState.courseId}>{#each courses as c}<option value={c.id}>{c.title}</option>{/each}</select></label>
        <label class="field">Date<input type="date" bind:value={formState.recapDate} /></label>
        <label class="field" style="grid-column: 1 / -1;">Topic<input required bind:value={formState.topic} /></label>
        <label class="field" style="grid-column: 1 / -1;">Homework<textarea rows={3} bind:value={formState.homework}></textarea></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Publish Recap</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'course'} title={formState._editing ? 'Edit Subject' : 'Add Subject'} onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); if (formState._editing) await apiFetch(`/api/academic/courses/${encodeURIComponent(formState._editing)}`, { method: 'PUT', body: JSON.stringify(formState) }); else await apiFetch('/api/academic/courses', { method: 'POST', body: JSON.stringify(formState) }); drawer = null; showToast('Subject saved'); loadAll(); }}>
        <label class="field">Code<input disabled={Boolean(formState._editing)} bind:value={formState.id} /></label>
        <label class="field">Department<input bind:value={formState.department} /></label>
        <label class="field" style="grid-column: 1 / -1;">Title<input required bind:value={formState.title} /></label>
        <label class="field">Schedule<input bind:value={formState.schedule} /></label>
        <label class="field">Students<input type="number" bind:value={formState.studentsCount} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Subject</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'asgn'} title="Homework Assignment" onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); if (formState._editing) await apiFetch(`/api/academic/assignments/${encodeURIComponent(formState._editing)}`, { method: 'PUT', body: JSON.stringify(formState) }); else await apiFetch('/api/academic/assignments', { method: 'POST', body: JSON.stringify(formState) }); drawer = null; showToast('Homework saved'); loadAll(); }}>
        <label class="field">Subject<select bind:value={formState.courseId}>{#each courses as c}<option value={c.id}>{c.title}</option>{/each}</select></label>
        <label class="field">Due Date<input type="date" required bind:value={formState.dueDate} /></label>
        <label class="field" style="grid-column: 1 / -1;">Title<input required bind:value={formState.title} /></label>
        <label class="field">Max Marks<input type="number" bind:value={formState.maxPoints} /></label>
        <label class="field">Instructions<input bind:value={formState.description} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Homework</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'grade'} title="Record Marks" onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); try { const stu = students.find((s) => (s.linkedStudentId || s.username) === formState.studentId); const payload = { ...formState, studentName: stu?.fullName || formState.studentId }; if (formState._editing) await apiFetch(`/api/academic/grades/${formState._editing}`, { method: 'PUT', body: JSON.stringify(payload) }); else await apiFetch('/api/academic/grades', { method: 'POST', body: JSON.stringify(payload) }); drawer = null; showToast('Marks saved'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field">Student<select bind:value={formState.studentId}>{#each students as u}{@const sid = u.linkedStudentId || u.username}<option value={sid}>{u.fullName} ({u.grade})</option>{/each}</select></label>
        <label class="field">Subject<select bind:value={formState.courseId}>{#each courses as c}<option value={c.id}>{c.title}</option>{/each}</select></label>
        <label class="field">Marks (0-100)<input type="number" min={0} max={100} required bind:value={formState.score} /></label>
        <label class="field" style="grid-column: 1 / -1;">Remarks<input bind:value={formState.remarks} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Marks</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'bulk'} title="Bulk Marks Sheet" onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); const entries = students.map((u) => { const sid = u.linkedStudentId || u.username; return { studentId: sid, studentName: u.fullName, score: bulkScores[sid] ?? 85 }; }); const res = await apiFetch<{ count: number }>('/api/academic/grades/bulk', { method: 'POST', body: JSON.stringify({ courseId: formState.courseId, examTerm: formState.examTerm, entries }) }); drawer = null; showToast(`Saved ${res.count} student marks`); loadAll(); }}>
        <label class="field">Subject<select bind:value={formState.courseId}>{#each courses as c}<option value={c.id}>{c.title}</option>{/each}</select></label>
        <label class="field">Exam Term<select bind:value={formState.examTerm}><option>FA-1</option><option>SA-1</option><option>SA-2</option><option>Pre-Board</option></select></label>
        <div style="grid-column: 1 / -1;" class="list-stack">
          {#each students as u}
            {@const sid = u.linkedStudentId || u.username}
            <div class="list-item" style="padding: 8px 10px;">
              <div><strong>{u.fullName}</strong><small>{u.grade || sid}</small></div>
              <input class="input-sm" type="number" min={0} max={100} style="width: 80px;" bind:value={bulkScores[sid]} />
            </div>
          {/each}
        </div>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Class Marks</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'syl'} title="Add Syllabus Chapter" onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); await apiFetch('/api/academic/syllabus', { method: 'POST', body: JSON.stringify(formState) }); drawer = null; showToast('Syllabus saved'); loadAll(); }}>
        <label class="field">Subject<select bind:value={formState.courseId}>{#each courses as c}<option value={c.id}>{c.title}</option>{/each}</select></label>
        <label class="field">Term<select bind:value={formState.examTerm}><option>FA-1</option><option>SA-1</option><option>SA-2</option><option>Pre-Board</option></select></label>
        <label class="field" style="grid-column: 1 / -1;">Chapter<input required bind:value={formState.chapterTitle} /></label>
        <label class="field">Status<select bind:value={formState.status}><option>Planned</option><option>In Progress</option><option>Completed</option></select></label>
        <label class="field">%<input type="number" min={0} max={100} bind:value={formState.completionPct} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Chapter</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'cosch'} title="Co-Scholastic Rating" onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); const stu = students.find((s) => (s.linkedStudentId || s.username) === formState.studentId); await apiFetch('/api/academic/co-scholastic', { method: 'POST', body: JSON.stringify({ ...formState, studentName: stu?.fullName || formState.studentId }) }); drawer = null; showToast('Co-scholastic saved'); loadAll(); }}>
        <label class="field">Student<select bind:value={formState.studentId}>{#each students as u}{@const sid = u.linkedStudentId || u.username}<option value={sid}>{u.fullName}</option>{/each}</select></label>
        <label class="field">Term<select bind:value={formState.examTerm}><option>FA-1</option><option>SA-1</option><option>SA-2</option></select></label>
        <label class="field">Art<select bind:value={formState.artGrade}><option>A+</option><option>A</option><option>B+</option></select></label>
        <label class="field">Sports<select bind:value={formState.sportsGrade}><option>A+</option><option>A</option><option>B+</option></select></label>
        <label class="field">Discipline<select bind:value={formState.disciplineGrade}><option>A+</option><option>A</option><option>B+</option></select></label>
        <label class="field">Work Ed<select bind:value={formState.workEducation}><option>A+</option><option>A</option><option>B+</option></select></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Assessment</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'quiz'} title="Create Online MCQ Quiz" onClose={() => (drawer = null)}>
      <form
        class="form-grid"
        onsubmit={async (e) => {
          e.preventDefault();
          await apiFetch('/api/academic/quizzes', {
            method: 'POST',
            body: JSON.stringify({
              courseId: formState.courseId,
              title: formState.title,
              questionText: formState.questionText,
              options: [formState.opt0, formState.opt1, formState.opt2, formState.opt3].filter(Boolean),
              correctIndex: Number(formState.correctIndex)
            })
          });
          drawer = null;
          showToast('Quiz published');
          loadAll();
        }}
      >
        <label class="field">Subject<select bind:value={formState.courseId}>{#each courses as c}<option value={c.id}>{c.title}</option>{/each}</select></label>
        <label class="field">Correct Option (0-3)<input type="number" min={0} max={3} bind:value={formState.correctIndex} /></label>
        <label class="field" style="grid-column: 1 / -1;">Quiz Title<input required bind:value={formState.title} /></label>
        <label class="field" style="grid-column: 1 / -1;">Question<textarea required rows={2} bind:value={formState.questionText}></textarea></label>
        <label class="field">Option 1<input required bind:value={formState.opt0} /></label>
        <label class="field">Option 2<input required bind:value={formState.opt1} /></label>
        <label class="field">Option 3<input bind:value={formState.opt2} /></label>
        <label class="field">Option 4<input bind:value={formState.opt3} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Publish Quiz</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'submit'} title="Submit Homework" onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/academic/submissions', { method: 'POST', body: JSON.stringify(formState) }); drawer = null; showToast('Submitted!'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field" style="grid-column: 1 / -1;">Homework<select bind:value={formState.assignmentId}>{#each assignments as a}<option value={a.id}>{a.title}</option>{/each}</select></label>
        <label class="field" style="grid-column: 1 / -1;">Response<textarea rows={4} required bind:value={formState.content}></textarea></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Submit Work</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'gsub'} title="Grade Submission" onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); await apiFetch(`/api/academic/submissions/${formState.id}`, { method: 'PATCH', body: JSON.stringify({ score: Number(formState.score), feedback: formState.feedback }) }); drawer = null; showToast('Graded'); loadAll(); }}>
        <label class="field">Score<input type="number" required bind:value={formState.score} /></label>
        <label class="field" style="grid-column: 1 / -1;">Feedback<input bind:value={formState.feedback} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Grade</button></div>
      </form>
    </Drawer>
  {/snippet}
</SchoolShell>

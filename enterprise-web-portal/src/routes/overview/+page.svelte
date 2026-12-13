<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import BarChart from '#lib/components/BarChart.svelte';
  import DonutChart from '#lib/components/DonutChart.svelte';
  import SkeletonList from '#lib/components/SkeletonList.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, inr, showToast, type UserProfile } from '#lib/school.svelte';

  let tab = $state<'tasks' | 'notices' | 'alerts'>('tasks');
  let loading = $state(true);
  let loadError = $state('');
  let courses = $state<any[]>([]);
  let assignments = $state<any[]>([]);
  let exams = $state<any[]>([]);
  let notices = $state<any[]>([]);
  let attSummary = $state({ rate: 100, present: 0, total: 0 });
  let billSummary = $state({ totalAmount: 0, paidAmount: 0, pendingAmount: 0 });
  let risks = $state<{ title: string; detail: string; level: string }[]>([]);
  let activeUser = $state<UserProfile | null>(null);

  function loadOverview(u: UserProfile) {
    activeUser = u;
    loading = true;
    loadError = '';
    Promise.all([
      apiFetch('/api/academic/courses'),
      apiFetch('/api/academic/assignments'),
      apiFetch('/api/attendance/attendance'),
      apiFetch('/api/billing/invoices'),
      apiFetch('/api/comms/notices'),
      apiFetch('/api/academic/grades'),
      apiFetch('/api/academic/exams')
    ])
      .then(([cRes, aRes, attRes, bRes, nRes, gRes, exRes]) => {
        courses = cRes.courses || [];
        assignments = aRes.assignments || [];
        exams = exRes.exams || [];
        notices = (nRes.notices || []).slice(0, 5);
        attSummary = attRes.summary || { rate: 100, present: 0, total: 0 };
        billSummary = bRes.summary || { totalAmount: 0, paidAmount: 0, pendingAmount: 0 };

        const r: { title: string; detail: string; level: string }[] = [];
        (gRes.grades || [])
          .filter((g: any) => Number(g.score) < 75)
          .forEach((g: any) =>
            r.push({ title: `${g.studentName} (${g.courseId})`, detail: `Low score ${g.score}% (${g.gradeLetter})`, level: 'bad' })
          );
        (attRes.records || [])
          .filter((x: any) => x.status === 'absent')
          .forEach((x: any) =>
            r.push({ title: `${x.studentName || x.studentId} (${x.classId})`, detail: `Absent on ${x.date}`, level: 'warn' })
          );
        risks = r;
      })
      .catch((err: any) => {
        loadError = err?.message || 'Could not load school summary';
        showToast(loadError, true);
      })
      .finally(() => {
        loading = false;
      });
  }

  const pct = $derived(billSummary.totalAmount ? Math.round((billSummary.paidAmount / billSummary.totalAmount) * 100) : 100);
  const teacherToday = $derived.by(() => {
    const last = (activeUser?.fullName || '').split(' ').pop()?.toLowerCase() || '';
    const mine = courses.filter((c) => (c.teacher || '').toLowerCase().includes(last));
    return mine.length ? mine : courses.slice(0, 2);
  });

  function getRoleTasks(u: UserProfile) {
    if (u.role === 'Principal') {
      return [
        { tag: 'Daily Check', title: 'Morning Attendance & Risk Alerts', sub: 'Verify roll-call submission & uninformed absences', href: '/principal-ops' },
        { tag: 'Academics', title: 'Approve & Lock Progress Cards', sub: 'Review SA-1 marks & release verified PDF cards', href: '/student-profile?tab=report' },
        { tag: 'Finance (₹)', title: 'Fee Collection & Tally CSV', sub: `${inr(billSummary.pendingAmount)} pending dues across classes`, href: '/finance?tab=ledger' },
        { tag: 'School Setup', title: 'Onboarding & School Branding', sub: 'Configure UDISE+, academic year & campus branches', href: '/settings?tab=setup' }
      ];
    }
    if (u.role === 'Teacher') {
      return [
        { tag: 'Roll-Call', title: 'Mark Today’s Attendance', sub: `${attSummary.rate}% campus attendance · fast bulk toggle`, href: '/attendance' },
        { tag: 'Parent Update', title: 'Post Class Recap & Manage PTM', sub: 'Share today’s taught topics with parents', href: '/parent-portal' },
        { tag: 'Exams', title: 'Enter FA / SA Exam Marks', sub: `${courses.length} active subjects & homework grading`, href: '/academics?tab=grades' },
        { tag: 'Timetable', title: 'Weekly Schedule & Quizzes', sub: `${exams.length} scheduled exams & CBT quizzes`, href: '/timetable' }
      ];
    }
    if (u.role === 'Parent') {
      return [
        { tag: 'Fees (₹)', title: 'Pay Pending Fees via UPI', sub: `${inr(billSummary.pendingAmount)} due · download PDF receipts`, href: '/finance?tab=ledger' },
        { tag: 'Daily Recap', title: 'Today’s Class Recap & PTM', sub: 'See what was taught today & book teacher slot', href: '/parent-portal' },
        { tag: 'Report Card', title: 'Download Report Card & Admit Card', sub: 'CBSE cumulative CGPA & verified PDFs', href: '/student-profile?tab=report' },
        { tag: 'Leaves & Bus', title: 'Apply Leave / Check School Bus', sub: `${attSummary.rate}% attendance · morning bus status`, href: '/attendance?tab=leaves' }
      ];
    }
    if (u.role === 'Student') {
      return [
        { tag: 'My Academics', title: 'Report Card & SA-1 Hall Ticket', sub: 'View cumulative transcript & download admit PDF', href: '/student-profile?tab=admit' },
        { tag: 'Homework', title: 'Submit Homework & Take Quizzes', sub: `${assignments.length} assignments pending`, href: '/academics?tab=asgn' },
        { tag: 'Schedule', title: 'Weekly Class Timetable', sub: `${exams.length} upcoming exams`, href: '/timetable' },
        { tag: 'AI Tutor', title: 'Ask Study Helper', sub: 'Step-by-step explanations aligned to your syllabus', href: '/ai' }
      ];
    }
    if (u.role === 'Accountant') {
      return [
        { tag: 'Collections', title: 'Record UPI / Counter Fee Payment', sub: `${inr(billSummary.pendingAmount)} pending · verify UTR ref`, href: '/finance?tab=ledger' },
        { tag: 'CA / Tally', title: 'Export Tally CSV & Credit Notes', sub: 'Audit-compliant immutable receipts & reversals', href: '/finance?tab=ledger' },
        { tag: 'Fee Bands', title: 'Class Fee Structures & Bulk CSV', sub: 'Manage Classes 1–10 tuition, bus & lab fees', href: '/finance?tab=struct' },
        { tag: 'Payroll', title: 'Monthly Staff Salaries & Expenses', sub: 'Generate INR payslips & track campus expenses', href: '/payroll' }
      ];
    }
    return [
      { tag: 'Front Office', title: 'Issue Bonafide / TC Certificate PDF', sub: 'Generate stamped PDF certificates in one click', href: '/schoolinfo?tab=certs' },
      { tag: 'Admissions', title: 'New Admission Enquiries & Enroll', sub: 'Convert offered students into active logins + bills', href: '/admissions' },
      { tag: 'Documents', title: 'Upload Admission & Campus Docs', sub: 'Store student files & homework PDFs securely', href: '/schoolinfo?tab=docs' },
      { tag: 'Transport & Bus', title: 'Update Bus Routes & Holidays', sub: 'Keep parents informed on morning bus delays', href: '/schoolinfo?tab=transport' }
    ];
  }
</script>

<SchoolShell title="School Summary" eyebrow="Classes 1–10 · Daily Overview" onUser={loadOverview}>
  {#snippet children(user)}
    {#if loading}
      <section class="card"><SkeletonList rows={5} /></section>
    {/if}
    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => activeUser && loadOverview(activeUser)} />
    {/if}
    <section class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Subjects &amp; Classes</div>
        <div class="kpi-value">{courses.length}</div>
        <div class="kpi-sub">{assignments.length} homeworks · {exams.length} exams</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Attendance Rate</div>
        <div class="kpi-value">{attSummary.rate}%</div>
        <div class="kpi-sub">{attSummary.present}/{attSummary.total} present</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Fees Collected</div>
        <div class="kpi-value">{pct}%</div>
        <div class="kpi-sub">{inr(billSummary.paidAmount)} collected · {inr(billSummary.pendingAmount)} due</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Student Support Alerts</div>
        <div class="kpi-value">{risks.length}</div>
        <div class="kpi-sub">{risks.length ? 'Needs review' : 'All students on track'}</div>
      </div>
    </section>

    <section class="card overview-desktop-only" style="display: flex; align-items: center; gap: 16px;">
      <DonutChart pct={attSummary.rate} color="var(--success)" />
      <div style="flex: 1;">
        <h3 style="margin: 0 0 8px;">Campus Pulse</h3>
        <BarChart
          items={[
            { label: 'Attendance Presence', value: attSummary.rate, color: 'var(--success)', hint: `${attSummary.rate}%` },
            { label: 'Fee Collection (INR)', value: pct, color: 'var(--primary)', hint: `${pct}%` }
          ]}
        />
      </div>
    </section>

    <section class="card overview-tasks-card">
      <div class="card-header">
        <div>
          <h3>Start Here · Today’s Tasks</h3>
          <small>Direct shortcuts tailored for {user.role}</small>
        </div>
        <span class="badge info">{user.role}</span>
      </div>
      <div class="task-grid">
        {#each getRoleTasks(user) as task}
          <a class="task-card" href={appHref(task.href)}>
            <span class="badge info" style="width: fit-content;">{task.tag}</span>
            <strong style="margin-top: 2px;">{task.title} →</strong>
            <small>{task.sub}</small>
          </a>
        {/each}
      </div>
    </section>

    {#if user.role === 'Teacher'}
      <section class="card">
        <div class="card-header">
          <h3>My Classes Today</h3>
          <div class="chip-row">
            <a class="btn btn-primary btn-sm" href={appHref('/attendance')}>Mark Attendance →</a>
            <a class="btn btn-soft btn-sm" href={appHref('/academics')}>Post Daily Recap →</a>
          </div>
        </div>
        <div class="list-stack">
          {#each teacherToday as c}
            <div class="list-item">
              <div>
                <strong>{c.title}</strong>
                <small>{c.schedule} · {c.studentsCount} students</small>
              </div>
              <a class="btn btn-soft btn-sm" href={appHref('/attendance')}>Open Roll-Call</a>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    <section class="card">
      <div class="tabs">
        <button type="button" class={`tab-btn ${tab === 'tasks' ? 'active' : ''}`} onclick={() => (tab = 'tasks')}>
          Homework &amp; Exams
        </button>
        <button type="button" class={`tab-btn ${tab === 'notices' ? 'active' : ''}`} onclick={() => (tab = 'notices')}>
          School Notices
        </button>
        <button type="button" class={`tab-btn ${tab === 'alerts' ? 'active' : ''}`} onclick={() => (tab = 'alerts')}>
          Student Alerts
        </button>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'tasks'}
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Title</th><th>Class / Subject</th><th>Date</th><th>Type</th></tr>
            </thead>
            <tbody>
              {#each assignments as a}
                <tr>
                  <td><strong>{a.title}</strong></td>
                  <td><span class="badge info">{a.courseId}</span></td>
                  <td>{a.dueDate}</td>
                  <td><small style="color: var(--muted);">Homework · {a.maxPoints} marks</small></td>
                </tr>
              {/each}
              {#each exams as e}
                <tr>
                  <td><strong>{e.examTitle}</strong></td>
                  <td><span class="badge info">{e.courseId}</span></td>
                  <td>{e.examDate}</td>
                  <td><small style="color: var(--muted);">Exam · {e.room}</small></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else if tab === 'notices'}
        <div class="list-stack">
          {#each notices as n}
            <div class="list-item">
              <div><strong>{n.title}</strong><small>{n.message}</small></div>
              <span class="badge info">{n.target}</span>
            </div>
          {/each}
        </div>
      {:else}
        <div class="list-stack">
          {#if risks.length}
            {#each risks as r}
              <div class="list-item">
                <div><strong>{r.title}</strong><small>{r.detail}</small></div>
                <span class={`badge ${r.level}`}>Attention</span>
              </div>
            {/each}
          {:else}
            <div class="list-item">
              <div><strong>All clear</strong><small>Attendance and marks are healthy.</small></div>
              <span class="badge good">Clear</span>
            </div>
          {/if}
        </div>
      {/if}
        </div>
      {/key}
    </section>
  {/snippet}
</SchoolShell>

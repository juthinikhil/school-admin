<script lang="ts">
  import SchoolShell from '$lib/components/SchoolShell.svelte';
  import BarChart from '$lib/components/BarChart.svelte';
  import DonutChart from '$lib/components/DonutChart.svelte';
  import SkeletonList from '$lib/components/SkeletonList.svelte';
  import { apiFetch, appHref, inr, showToast, type UserProfile } from '$lib/school.svelte';

  let tab = $state<'tasks' | 'notices' | 'alerts'>('tasks');
  let loading = $state(true);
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
      .catch((err: any) => showToast(err?.message || 'Could not load school summary', true))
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
</script>

<SchoolShell title="School Summary" eyebrow="Classes 1–10 · Daily Overview" onUser={loadOverview}>
  {#snippet children(user)}
    {#if loading}
      <section class="card"><SkeletonList rows={5} /></section>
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

    <section class="grid-2">
      <div class="card" style="display: flex; align-items: center; gap: 16px;">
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
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Quick Navigation</h3>
          <span class="badge info">{user.role}</span>
        </div>
        <div class="chip-row">
          <a class="btn btn-primary btn-sm" href={appHref('/academics')}>Academics &amp; Marks</a>
          <a class="btn btn-soft btn-sm" href={appHref('/attendance')}>Attendance Register</a>
          <a class="btn btn-sm" href={appHref('/timetable')}>Weekly Timetable</a>
          <a class="btn btn-sm" href={appHref('/schoolinfo')}>Campus Desk &amp; Library</a>
          <a class="btn btn-sm" href={appHref('/communication')}>Notice Board</a>
        </div>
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

<script lang="ts">
  import {
    AlertTriangle,
    ArrowRight,
    BookOpen,
    CheckCircle2,
    CheckSquare,
    GraduationCap,
    Share2,
    Sparkles,
    TrendingUp,
    Users
  } from '@lucide/svelte';
  import DonutChart from '#lib/components/DonutChart.svelte';
  import SkeletonList from '#lib/components/SkeletonList.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, showToast, tr, whatsappShareUrl, type UserProfile } from '#lib/school.svelte';

  let { user }: { user: UserProfile } = $props();

  let loading = $state(true);
  let loadError = $state('');
  let courses = $state<any[]>([]);
  let students = $state<UserProfile[]>([]);
  let attSummary = $state({ rate: 100, present: 0, total: 0 });
  let rollClassId = $state('');
  let rollStatuses = $state<Record<string, 'present' | 'absent' | 'late'>>({});
  let rollBusy = $state(false);

  let diaryForm = $state({ courseId: '', topic: '', homework: '' });
  let diaryBusy = $state(false);

  async function load() {
    loading = true;
    loadError = '';
    try {
      const [cRes, uRes, aRes] = await Promise.all([
        apiFetch('/api/academic/courses'),
        apiFetch('/api/auth/users?role=Student'),
        apiFetch('/api/attendance/attendance')
      ]);
      courses = cRes.courses || [];
      students = uRes.users || [];
      attSummary = aRes.summary || { rate: 100, present: 0, total: 0 };
      const firstId = courses[0]?.id || '';
      if (!rollClassId) rollClassId = firstId;
      if (!diaryForm.courseId) diaryForm.courseId = firstId;
      const init: Record<string, 'present' | 'absent' | 'late'> = {};
      for (const s of students) init[s.linkedStudentId || s.username] = 'present';
      rollStatuses = init;
    } catch (err: any) {
      loadError = err?.message || 'Could not load classroom daybook';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    load();
  });

  const myClasses = $derived.by(() => {
    const name = (user.fullName || '').trim().toLowerCase();
    const homeroom = (user.homeroomClass || '').trim().toLowerCase();
    const mine = courses.filter((c) => {
      const teacher = String(c.teacher || '').trim().toLowerCase();
      const cid = String(c.id || '').trim().toLowerCase();
      return (name !== '' && teacher === name) || (homeroom !== '' && cid === homeroom);
    });
    return mine.length ? mine : courses.slice(0, 5);
  });

  const classGradeMatch = $derived.by(() => {
    const m = String(rollClassId || '').match(/\d+/);
    return m ? m[0] : '';
  });

  const rollRoster = $derived.by(() => {
    if (!classGradeMatch) return students;
    return students.filter((s) => String(s.grade || '').includes(classGradeMatch));
  });

  function cycleStatus(id: string) {
    const cur = rollStatuses[id] || 'present';
    const next = cur === 'present' ? 'absent' : cur === 'absent' ? 'late' : 'present';
    rollStatuses = { ...rollStatuses, [id]: next };
  }

  const counts = $derived.by(() => {
    let p = 0, a = 0, l = 0;
    for (const s of rollRoster) {
      const st = rollStatuses[s.linkedStudentId || s.username] || 'present';
      if (st === 'present') p++;
      else if (st === 'absent') a++;
      else l++;
    }
    return { p, a, l };
  });

  const rollPct = $derived(rollRoster.length ? Math.round((counts.p / rollRoster.length) * 100) : 100);
  const absentPct = $derived(rollRoster.length ? Math.round((counts.a / rollRoster.length) * 100) : 0);

  const insights = $derived.by(() => {
    const out: string[] = [];
    if (attSummary.rate < 90) {
      out.push(`Campus attendance dipped to ${attSummary.rate}% today (${attSummary.present}/${attSummary.total} present). Follow up with absent families.`);
    } else {
      out.push(`Campus attendance is healthy at ${attSummary.rate}% (${attSummary.present}/${attSummary.total} checked in).`);
    }
    if (rollRoster.length) {
      out.push(`Current roll-call draft for ${rollClassId}: ${counts.p} present, ${counts.a} absent, ${counts.l} late — tap any card to cycle status.`);
    } else {
      out.push('No student roster returned for this class. Open Full Attendance to verify enrollment.');
    }
    out.push(`${myClasses.length} assigned class(es) queued today out of ${courses.length} active course(s).`);
    out.push('Post today’s Class Diary topic and homework to notify parents and students immediately.');
    return out.slice(0, 4);
  });

  async function submitRoll() {
    if (!rollClassId || !rollRoster.length) return;
    rollBusy = true;
    try {
      const today = new Date().toISOString().split('T')[0];
      const entries = rollRoster.map((s) => {
        const sid = s.linkedStudentId || s.username;
        return { studentId: sid, studentName: s.fullName, status: rollStatuses[sid] || 'present' };
      });
      await apiFetch('/api/attendance/attendance/bulk', {
        method: 'POST',
        body: JSON.stringify({ classId: rollClassId, date: today, entries })
      });
      showToast(`Saved roll-call for ${entries.length} students (${counts.a} absent).`);
    } catch (err: any) {
      showToast(err.message || 'Could not save roll-call', true);
    } finally {
      rollBusy = false;
    }
  }

  async function postDiary(e: Event) {
    e.preventDefault();
    if (!diaryForm.topic.trim()) return;
    diaryBusy = true;
    try {
      await apiFetch('/api/academic/recaps', {
        method: 'POST',
        body: JSON.stringify(diaryForm)
      });
      showToast('Class diary posted to parents & students.');
      diaryForm.topic = '';
      diaryForm.homework = '';
    } catch (err: any) {
      showToast(err.message || 'Could not post diary', true);
    } finally {
      diaryBusy = false;
    }
  }
</script>

<div class="section-title" style="margin-bottom:14px;">
  <div>
    <div class="mono" style="font-size:0.68rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--accent);font-weight:600;">
      Classroom Dashboard · {user.homeroomClass || user.grade || 'Faculty'}
    </div>
    <h2 style="font-size:clamp(1.3rem,2.2vw,1.65rem);margin-top:2px;">{tr('Namaste', 'నమస్తే')}, {user.fullName}</h2>
    <small>Campus attendance is {attSummary.rate}% today. Tap any student below to cycle Present → Absent → Late.</small>
  </div>
  <div class="chip-row">
    <a class="btn btn-soft" href={appHref('/attendance?tab=bulk')}>Full Roll-Call <ArrowRight size={14} /></a>
    <a class="btn" href={appHref('/academics?tab=grades')}>Enter FA/SA Marks</a>
  </div>
</div>

{#if loading}
  <div class="card"><SkeletonList rows={4} /></div>
{:else if loadError}
  <ErrorState message={loadError} onRetry={load} />
{:else}
  <div class="insight-card" style="margin-bottom:16px;">
    <div class="insight-head">
      <span class="insight-ico"><Sparkles size={16} /></span>
      <h3>{tr('Today’s classroom briefing', 'నేటి తరగతి సారాంశం')}</h3>
      <span class="ai-tag">AI Summary</span>
    </div>
    <ul class="insight-list">
      {#each insights as line, i}
        <li>
          {#if i === 0}<TrendingUp size={14} />{:else if i === 1}<CheckSquare size={14} />{:else if i === 2}<GraduationCap size={14} />{:else}<BookOpen size={14} />{/if}
          <span>{line}</span>
        </li>
      {/each}
    </ul>
    <div class="insight-actions">
      <a class="btn btn-soft btn-sm" href={appHref('/attendance?tab=bulk')}>Open Roll-Call</a>
      <a class="btn btn-sm" href={appHref('/academics?tab=grades')}>Open Grades</a>
    </div>
  </div>

  <div class="dash-grid" style="margin-bottom:16px;">
    <div class="stat-tile dash-3">
      <div class="stat-label"><Users size={13} /> Campus Attendance</div>
      <div class="stat-value">{attSummary.rate}%</div>
      <div class="meter"><i style={`width:${attSummary.rate}%`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{attSummary.present}/{attSummary.total} checked in</small>
        <span class={`delta ${attSummary.rate >= 90 ? 'up' : 'down'}`}>{attSummary.rate >= 90 ? 'Healthy' : 'Low'}</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><CheckCircle2 size={13} /> Roll Draft Present</div>
      <div class="stat-value">{counts.p}/{rollRoster.length}</div>
      <div class="meter"><i style={`width:${rollPct}%`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">Selected class</small>
        <span class={`delta ${rollPct >= 90 ? 'up' : 'flat'}`}>{rollPct}%</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><AlertTriangle size={13} /> Absent / Late</div>
      <div class="stat-value">{counts.a}</div>
      <div class="meter"><i style={`width:${absentPct}%;background:linear-gradient(90deg,var(--warning),var(--danger));`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{counts.l} marked late</small>
        <span class={`delta ${counts.a > 0 ? 'down' : 'up'}`}>{counts.a > 0 ? `${absentPct}%` : 'Clear'}</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><BookOpen size={13} /> My Classes</div>
      <div class="stat-value">{myClasses.length}</div>
      <div class="meter"><i style={`width:${courses.length ? Math.round((myClasses.length / courses.length) * 100) : 0}%`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">of {courses.length} active courses</small>
        <span class="delta flat">Today</span>
      </div>
    </div>
  </div>

  <div class="dash-grid">
    <div class="dash-8" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <CheckSquare size={16} style="color:var(--primary);" />
            <div>
              <h3>Quick Roll-Call</h3>
              <small>Present: {counts.p} · Absent: {counts.a} · Late: {counts.l}</small>
            </div>
          </div>
          <div class="chip-row">
            <select class="input-sm" style="width:auto;" bind:value={rollClassId} aria-label="Class">
              {#each courses as c}<option value={c.id}>{c.title}</option>{/each}
            </select>
            <button type="button" class="btn btn-primary btn-sm" disabled={rollBusy || !rollClassId || !rollRoster.length} onclick={submitRoll}>
              {rollBusy ? 'Saving…' : 'Save Roll'}
            </button>
          </div>
        </div>
        {#if rollRoster.length}
          <div class="roll-grid">
            {#each rollRoster as s}
              {@const sid = s.linkedStudentId || s.username}
              {@const st = rollStatuses[sid] || 'present'}
              <button type="button" class={`roll-cell ${st}`} onclick={() => cycleStatus(sid)}>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <span class={`badge ${st === 'present' ? 'good' : st === 'late' ? 'warn' : 'bad'}`}>{st}</span>
                  <small>{sid}</small>
                </div>
                <strong>{s.fullName}</strong>
              </button>
            {/each}
          </div>
        {:else}
          <p style="margin:0;color:var(--muted);">
            No students enrolled in {rollClassId || 'the selected class'}{classGradeMatch ? ` (Class ${classGradeMatch})` : ''}.
            Saving roll-call is disabled until a roster exists — verify enrollment in
            <a href={appHref('/attendance?tab=bulk')} style="text-decoration:underline;color:var(--primary);">Full Attendance</a>.
          </p>
        {/if}
      </section>

      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <BookOpen size={16} style="color:var(--accent);" />
            <div>
              <h3>My Classes Today</h3>
              <small>Jump directly to roll-call or marks entry</small>
            </div>
          </div>
          <span class="badge info">{myClasses.length} classes</span>
        </div>
        <div class="list-stack">
          {#each myClasses as c}
            <div class="list-item">
              <div>
                <strong>{c.title}</strong>
                <small>{c.schedule || 'Scheduled'} · {c.studentsCount || 0} students</small>
              </div>
              <div class="chip-row">
                <a class="btn btn-soft btn-sm" href={appHref(`/attendance?classId=${encodeURIComponent(c.id)}`)}>Roll-Call</a>
                <a class="btn btn-sm" href={appHref('/academics?tab=grades')}>Marks</a>
              </div>
            </div>
          {/each}
        </div>
      </section>
    </div>

    <div class="dash-4" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      {#if rollRoster.length}
        <div class="chart-card">
          <div class="chart-head">
            <div><h3>Roll-Call Snapshot</h3><small>Draft breakdown for selected class</small></div>
          </div>
          <div style="display:flex;align-items:center;gap:18px;">
            <DonutChart pct={rollPct} color="var(--viz-1)" />
            <div style="display:flex;flex-direction:column;gap:6px;font-size:0.8rem;">
              <div class="legend-dot"><i style="background:var(--viz-1);"></i> Present: <strong style="color:var(--text-strong);">{counts.p}</strong></div>
              <div class="legend-dot"><i style="background:var(--viz-4);"></i> Absent: <strong style="color:var(--text-strong);">{counts.a}</strong></div>
              <div class="legend-dot"><i style="background:var(--viz-3);"></i> Late: <strong style="color:var(--text-strong);">{counts.l}</strong></div>
            </div>
          </div>
        </div>
      {/if}

      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <BookOpen size={16} style="color:var(--primary);" />
            <div>
              <h3>Class Diary &amp; Homework</h3>
              <small>Published instantly to parent &amp; student feeds</small>
            </div>
          </div>
        </div>
        <form class="list-stack" onsubmit={postDiary}>
          <label class="field">
            Class / Subject
            <select bind:value={diaryForm.courseId}>
              {#each courses as c}<option value={c.id}>{c.title}</option>{/each}
            </select>
          </label>
          <label class="field">
            Topic Covered Today
            <input required bind:value={diaryForm.topic} placeholder="e.g. Quadratic Equations · Ex 4.2" />
          </label>
          <label class="field">
            Homework Tonight
            <textarea bind:value={diaryForm.homework} placeholder="e.g. Solve Q1–Q8 in fair notebook"></textarea>
          </label>
          <div class="chip-row">
            <button type="submit" class="btn btn-soft btn-sm" disabled={diaryBusy}>
              {diaryBusy ? 'Posting…' : 'Publish Diary'}
            </button>
            <a
              class="btn btn-sm"
              target="_blank"
              rel="noopener"
              href={whatsappShareUrl(`*Class Diary (${diaryForm.courseId})*\nTopic: ${diaryForm.topic || 'Completed today'}\nHomework: ${diaryForm.homework || 'Revise class notes'}\n— ${user.fullName}`)}
            >
              <Share2 size={13} /> WhatsApp
            </a>
          </div>
        </form>
      </section>
    </div>
  </div>
{/if}

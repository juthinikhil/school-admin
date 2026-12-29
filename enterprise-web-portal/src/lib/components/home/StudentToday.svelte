<script lang="ts">
  import {
    ArrowRight,
    BookOpen,
    Calendar,
    CheckCircle2,
    Sparkles,
    TrendingUp,
    Utensils,
    Wallet
  } from '@lucide/svelte';
  import DonutChart from '#lib/components/DonutChart.svelte';
  import SkeletonList from '#lib/components/SkeletonList.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, getSiteSettings, inr, showToast, tenantState, tr, type UserProfile } from '#lib/school.svelte';

  let { user }: { user: UserProfile } = $props();

  let loading = $state(true);
  let loadError = $state('');
  let assignments = $state<any[]>([]);
  let exams = $state<any[]>([]);
  let quizzes = $state<any[]>([]);
  let messMenu = $state<any[]>([]);
  let wallet = $state<any>(null);
  let doneIds = $state<Record<string, boolean>>({});
  let selectedOpt = $state<number | null>(null);
  let quizResult = $state<{ isCorrect: boolean; score: number } | null>(null);
  let quizBusy = $state(false);

  const site = $derived(getSiteSettings(tenantState.value));
  const todayDay = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  const todayMenu = $derived(messMenu.find((m) => m.dayOfWeek === todayDay) || messMenu[0] || null);
  const doneCount = $derived(assignments.filter((a) => doneIds[String(a.id)]).length);
  const pendingCount = $derived(Math.max(0, assignments.length - doneCount));
  const hwPct = $derived(assignments.length ? Math.round((doneCount / assignments.length) * 100) : 100);

  const insights = $derived.by(() => {
    const out: string[] = [];
    if (!assignments.length) {
      out.push('No homework assignments are pending right now — great time to revise or try a practice quiz.');
    } else if (pendingCount === 0) {
      out.push(`All ${assignments.length} homework item(s) are checked off today.`);
    } else {
      out.push(`${doneCount} of ${assignments.length} homework item(s) done (${hwPct}%). ${pendingCount} remaining.`);
    }
    if (exams.length) {
      out.push(`Next exam: ${exams[0].examTitle} (${exams[0].courseId}) on ${exams[0].examDate}.`);
    } else {
      out.push('No upcoming exams scheduled right now.');
    }
    if (quizzes.length) {
      out.push(`${quizzes.length} practice quiz(zes) ready to sharpen exam recall.`);
    }
    if (site.enableHostel) {
      out.push(`Canteen wallet balance stands at ${inr(wallet?.balance || 0)}.`);
    }
    return out.slice(0, 4);
  });

  async function load() {
    loading = true;
    loadError = '';
    if (typeof window !== 'undefined') {
      try {
        doneIds = JSON.parse(localStorage.getItem(`schoolos_hw_done_${user.username}`) || '{}');
      } catch {}
    }
    try {
      const [aRes, exRes, qRes, mmRes, cwRes] = await Promise.all([
        apiFetch('/api/academic/assignments'),
        apiFetch('/api/academic/exams').catch(() => ({ exams: [] })),
        apiFetch('/api/academic/quizzes').catch(() => ({ quizzes: [] })),
        apiFetch('/api/hostel/mess/menu').catch(() => ({ menu: [] })),
        apiFetch('/api/hostel/canteen/wallets').catch(() => ({ wallets: [] }))
      ]);
      assignments = aRes.assignments || [];
      exams = (exRes.exams || []).slice(0, 5);
      quizzes = qRes.quizzes || [];
      messMenu = mmRes.menu || [];
      const list = cwRes.wallets || [];
      wallet = user.linkedStudentId ? list.find((w: any) => w.studentId === user.linkedStudentId) || null : null;
    } catch (err: any) {
      loadError = err?.message || 'Could not load study daybook';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    load();
  });

  function toggleHw(id: string) {
    doneIds = { ...doneIds, [id]: !doneIds[id] };
    if (typeof window !== 'undefined') {
      localStorage.setItem(`schoolos_hw_done_${user.username}`, JSON.stringify(doneIds));
    }
  }

  async function checkQuiz(quizId: any) {
    if (selectedOpt === null) return;
    quizBusy = true;
    try {
      const res = await apiFetch<{ isCorrect: boolean; score: number }>(`/api/academic/quizzes/${encodeURIComponent(quizId)}/attempt`, {
        method: 'POST',
        body: JSON.stringify({ selectedIndex: selectedOpt })
      });
      quizResult = res;
      showToast(res.isCorrect ? `Correct! +${res.score} pts` : 'Review the lesson and try again.');
    } catch (err: any) {
      showToast(err.message || 'Could not submit answer', true);
    } finally {
      quizBusy = false;
    }
  }
</script>

<div class="section-title" style="margin-bottom:14px;">
  <div>
    <div class="mono" style="font-size:0.68rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--accent);font-weight:600;">
      Study Dashboard · {user.grade || 'Student'}
    </div>
    <h2 style="font-size:clamp(1.3rem,2.2vw,1.65rem);margin-top:2px;">{tr('Namaste', 'నమస్తే')}, {user.fullName}</h2>
    <small>{doneCount} of {assignments.length} homework items checked off today.</small>
  </div>
  <div class="chip-row">
    <a class="btn btn-primary" href={appHref('/ai')}><Sparkles size={14} /> Ask AI Study Helper</a>
    <a class="btn" href={appHref('/student-profile?tab=admit')}>Hall Ticket &amp; ID</a>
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
      <h3>{tr('Today’s study briefing', 'నేటి చదువు సారాంశం')}</h3>
      <span class="ai-tag">AI Summary</span>
    </div>
    <ul class="insight-list">
      {#each insights as line, i}
        <li>
          {#if i === 0}<TrendingUp size={14} />{:else if i === 1}<Calendar size={14} />{:else if i === 2}<BookOpen size={14} />{:else}<Wallet size={14} />{/if}
          <span>{line}</span>
        </li>
      {/each}
    </ul>
    <div class="insight-actions">
      <a class="btn btn-soft btn-sm" href={appHref('/academics')}>Open Subjects</a>
      <a class="btn btn-sm" href={appHref('/timetable')}>View Timetable</a>
    </div>
  </div>

  <div class="dash-grid" style="margin-bottom:16px;">
    <div class="stat-tile dash-3">
      <div class="stat-label"><CheckCircle2 size={13} /> Homework Progress</div>
      <div class="stat-value">{hwPct}%</div>
      <div class="meter"><i style={`width:${hwPct}%`}></i></div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{doneCount}/{assignments.length} completed</small>
        <span class={`delta ${hwPct === 100 ? 'up' : 'flat'}`}>{hwPct === 100 ? 'All done' : 'In progress'}</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><BookOpen size={13} /> Remaining Tasks</div>
      <div class="stat-value">{pendingCount}</div>
      <div class="stat-foot">
        <small style="color:var(--muted);">to check off today</small>
        <span class={`delta ${pendingCount === 0 ? 'up' : 'down'}`}>{pendingCount === 0 ? 'Clear' : 'Pending'}</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      <div class="stat-label"><Calendar size={13} /> Upcoming Exams</div>
      <div class="stat-value">{exams.length}</div>
      <div class="stat-foot">
        <small style="color:var(--muted);">{exams[0]?.examDate || 'None scheduled'}</small>
        <span class="delta flat">Schedule</span>
      </div>
    </div>
    <div class="stat-tile dash-3">
      {#if site.enableHostel}
        <div class="stat-label"><Wallet size={13} /> Canteen Wallet</div>
        <div class="stat-value">{inr(wallet?.balance || 0)}</div>
        <div class="stat-foot">
          <small style="color:var(--muted);">{todayMenu ? `${todayMenu.dayOfWeek} menu` : 'Hostel'}</small>
          <span class="delta up">Hostel</span>
        </div>
      {:else}
        <div class="stat-label"><Sparkles size={13} /> Practice Quizzes</div>
        <div class="stat-value">{quizzes.length}</div>
        <div class="stat-foot">
          <small style="color:var(--muted);">Ready to attempt</small>
          <span class="delta flat">Practice</span>
        </div>
      {/if}
    </div>
  </div>

  <div class="dash-grid">
    <div class="dash-8" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <BookOpen size={16} style="color:var(--primary);" />
            <div>
              <h3>Homework Checklist</h3>
              <small>{doneCount}/{assignments.length} completed</small>
            </div>
          </div>
          <a class="btn btn-sm" href={appHref('/academics')}>All Subjects</a>
        </div>
        <div class="meter" style="margin-bottom:12px;">
          <i style={`width:${hwPct}%`}></i>
        </div>
        {#if assignments.length}
          <div class="list-stack">
            {#each assignments.slice(0, 6) as a}
              {@const checked = Boolean(doneIds[String(a.id)])}
              <label class="list-item" style="cursor:pointer;">
                <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:0;">
                  <input type="checkbox" checked={checked} onchange={() => toggleHw(String(a.id))} />
                  <div style={checked ? 'opacity:0.55;text-decoration:line-through;' : ''}>
                    <strong>{a.title}</strong>
                    <small>{a.courseId} · Due {a.dueDate} · {a.maxPoints} marks</small>
                  </div>
                </div>
                <span class={`badge ${checked ? 'good' : 'info'}`}>{checked ? 'Done' : 'To Do'}</span>
              </label>
            {/each}
          </div>
        {:else}
          <div style="color:var(--muted);font-size:0.84rem;">No homework assignments loaded yet.</div>
        {/if}
      </section>

      {#if quizzes.length}
        {@const q = quizzes[0]}
        <section class="card">
          <div class="card-header">
            <div>
              <h3>Quick Practice Quiz</h3>
              <small>{q.courseId} · {q.title}</small>
            </div>
            <a class="btn btn-sm" href={appHref('/academics?tab=quizzes')}>More <ArrowRight size={12} /></a>
          </div>
          <div class="list-stack">
            <p style="margin:0;font-weight:600;color:var(--text-strong);">{q.questionText}</p>
            <div class="chip-row">
              {#each q.options || [] as opt, idx}
                <button type="button" class={`chip ${selectedOpt === idx ? 'active' : ''}`} onclick={() => { selectedOpt = idx; quizResult = null; }}>
                  {String.fromCharCode(65 + idx)}. {opt}
                </button>
              {/each}
            </div>
            <div class="chip-row">
              <button type="button" class="btn btn-soft btn-sm" disabled={selectedOpt === null || quizBusy} onclick={() => checkQuiz(q.id)}>
                {quizBusy ? 'Checking…' : 'Check Answer'}
              </button>
              {#if quizResult}
                <span class={`badge ${quizResult.isCorrect ? 'good' : 'warn'}`}>
                  {quizResult.isCorrect ? `Correct · +${quizResult.score} pts` : 'Try again'}
                </span>
              {/if}
            </div>
          </div>
        </section>
      {/if}
    </div>

    <div class="dash-4" style="display:flex;flex-direction:column;gap:16px;min-width:0;">
      {#if assignments.length}
        <div class="chart-card">
          <div class="chart-head">
            <div><h3>Homework Completion</h3><small>Checklist progress today</small></div>
          </div>
          <div style="display:flex;align-items:center;gap:18px;">
            <DonutChart pct={hwPct} color="var(--viz-1)" />
            <div style="display:flex;flex-direction:column;gap:6px;">
              <div><div style="font-size:0.72rem;color:var(--muted);">Done</div><strong class="money-pos">{doneCount} task(s)</strong></div>
              <div><div style="font-size:0.72rem;color:var(--muted);">Remaining</div><strong style="color:var(--text-strong);">{pendingCount} task(s)</strong></div>
            </div>
          </div>
        </div>
      {/if}

      <section class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:9px;">
            <Calendar size={16} style="color:var(--accent);" />
            <div><h3>Upcoming Exams</h3><small>Next scheduled papers</small></div>
          </div>
          <a class="btn btn-sm" href={appHref('/timetable')}>Timetable</a>
        </div>
        {#if exams.length}
          <div class="list-stack">
            {#each exams as ex}
              <div class="list-item">
                <div>
                  <strong>{ex.examTitle}</strong>
                  <small>{ex.courseId} · Room {ex.room || 'TBA'}</small>
                </div>
                <span class="mono" style="font-size:0.74rem;color:var(--accent);">{ex.examDate}</span>
              </div>
            {/each}
          </div>
        {:else}
          <div style="color:var(--muted);font-size:0.84rem;">No upcoming exams posted yet.</div>
        {/if}
      </section>

      {#if site.enableHostel && todayMenu}
        <section class="card">
          <div class="card-header">
            <div style="display:flex;align-items:center;gap:9px;">
              <Utensils size={16} style="color:var(--primary);" />
              <div>
                <h3>Mess Menu ({todayMenu.dayOfWeek})</h3>
                <small>Canteen wallet balance</small>
              </div>
            </div>
            <span class="badge good">{inr(wallet?.balance || 0)}</span>
          </div>
          <div class="list-stack" style="font-size:0.82rem;gap:6px;">
            <div class="soft-panel"><strong>Breakfast:</strong> {todayMenu.breakfast}</div>
            <div class="soft-panel"><strong>Lunch:</strong> {todayMenu.lunch}</div>
            <div class="soft-panel"><strong>Dinner:</strong> {todayMenu.dinner}</div>
          </div>
        </section>
      {/if}
    </div>
  </div>
{/if}

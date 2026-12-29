<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, canAccess, showToast } from '#lib/school.svelte';
  import { readTabParam, selectTab } from '#lib/tabs.svelte';

  const TT_TABS = ['week', 'exams'] as const;

  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

  let loadError = $state('');
  let tab = $state<'week' | 'exams'>('week');

  $effect(() => {
    const t = readTabParam(TT_TABS, 'week');
    if (t) tab = t;
  });
  let dayFilter = $state('');
  let slots = $state<any[]>([]);
  let exams = $state<any[]>([]);
  let subs = $state<any[]>([]);
  let courses = $state<any[]>([]);

  let slotOpen = $state(false);
  let slotForm = $state({ dayOfWeek: 'Monday', periodTime: '10:00 AM', courseId: '', room: 'Room 201' });

  let examOpen = $state(false);
  let examForm = $state({ courseId: '', examDate: '2026-12-24', examTitle: '', room: 'Main Assembly Hall', duration: '3 Hours' });

  async function loadAll() {
    loadError = '';
    try {
      const [ttRes, exRes, subRes, cRes] = await Promise.all([
        apiFetch('/api/academic/timetables'),
        apiFetch('/api/academic/exams'),
        apiFetch('/api/attendance/substitutes'),
        apiFetch('/api/academic/courses')
      ]);
      slots = ttRes.timetables || [];
      exams = exRes.exams || [];
      subs = subRes.substitutes || [];
      courses = cRes.courses || [];
      const first = cRes.courses?.[0]?.id || 'cls9-math';
      if (!slotForm.courseId) slotForm.courseId = first;
      if (!examForm.courseId) examForm.courseId = first;
    } catch (err: any) {
      loadError = err?.message || 'Failed to load timetable';
      showToast(loadError, true);
    }
  }

  const subMap = $derived(new Map(subs.map((s) => [s.classId, s])));
  const visibleDays = $derived(dayFilter ? [dayFilter] : DAYS);
</script>

<SchoolShell title="Timetable & Exams" eyebrow="Weekly Periods & Exam Dates" onUser={loadAll}>
  {#snippet children(user)}
    {@const canEdit = canAccess(user, 'Principal', 'Teacher')}

    {#if !canEdit}
      <div class="soft-panel" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-left:3px solid var(--primary);font-size:0.82rem;">
        <span><strong>{user.role} Schedule:</strong> Weekly periods and exam dates are view-only.</span>
        <span class="badge info">Read-Only</span>
      </div>
    {/if}

    {#if loadError}
      <ErrorState message={loadError} onRetry={() => loadAll()} />
    {/if}

    <section class="card">
      <div class="card-header">
        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
          <span class="badge info">{subs.length} Substitute Active</span>
          <div class="chip-row">
            <button type="button" class={`chip ${dayFilter === '' ? 'active' : ''}`} onclick={() => (dayFilter = '')}>All Days</button>
            {#each DAYS as d}
              <button type="button" class={`chip ${dayFilter === d ? 'active' : ''}`} onclick={() => (dayFilter = d)}>{d.slice(0, 3)}</button>
            {/each}
          </div>
        </div>
        {#if canEdit}
          <div class="chip-row">
            <button class="btn btn-soft btn-sm" type="button" onclick={() => (examOpen = true)}>+ Schedule Exam</button>
            <button class="btn btn-primary btn-sm" type="button" onclick={() => (slotOpen = true)}>+ Add Period</button>
          </div>
        {/if}
      </div>

      <div class="tabs">
        <button type="button" class={`tab-btn ${tab === 'week' ? 'active' : ''}`} onclick={() => selectTab('week', 'week')}>Weekly Timetable</button>
        <button type="button" class={`tab-btn ${tab === 'exams' ? 'active' : ''}`} onclick={() => selectTab('exams', 'week')}>Upcoming Exams</button>
      </div>

      {#if tab === 'week'}
        <div class="timetable-grid" style={dayFilter ? 'grid-template-columns: 1fr;' : ''}>
          {#each visibleDays as day}
            {@const daySlots = slots.filter((t) => t.dayOfWeek === day)}
            <div class="tt-day-col">
              <div class="tt-day-title">{day}</div>
              {#if daySlots.length}
                {#each daySlots as s}
                  {@const sub = subMap.get(s.courseId)}
                  <div class="tt-slot">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <span class="badge info">{s.periodTime}</span>
                      {#if canEdit}
                        <button
                          class="btn btn-danger btn-sm"
                          type="button"
                          style="padding: 1px 6px; min-height: 24px;"
                          onclick={async () => {
                            try {
                              await apiFetch(`/api/academic/timetables/${s.id}`, { method: 'DELETE' });
                              showToast('Removed');
                              loadAll();
                            } catch (err: any) {
                              showToast(err?.message || 'Delete failed', true);
                            }
                          }}
                        >
                          ✕
                        </button>
                      {/if}
                    </div>
                    <strong>{s.courseTitle}</strong>
                    <small>{s.room} · {s.teacher}</small>
                    {#if sub}<span class="badge warn">Sub: {sub.substituteTeacher}</span>{/if}
                    {#if canEdit}
                      <div style="display: flex; gap: 6px; margin-top: 4px;">
                        <a class="btn btn-soft btn-sm" style="padding: 2px 7px; min-height: 24px;" href={appHref('/attendance')}>Roll-Call</a>
                        <a class="btn btn-sm" style="padding: 2px 7px; min-height: 24px;" href={appHref('/academics')}>Recap</a>
                      </div>
                    {/if}
                  </div>
                {/each}
              {:else}
                <small style="color: var(--muted);">No classes scheduled</small>
              {/if}
            </div>
          {/each}
        </div>
      {:else}
        <div class="list-stack">
          {#if exams.length}
            {#each exams as ex}
              {@const daysLeft = Math.ceil((new Date(ex.examDate).getTime() - Date.now()) / 86400000)}
              <div class="list-item">
                <div><strong>{ex.examTitle}</strong><small>{ex.examDate} · {ex.room} · {ex.duration}</small></div>
                <div class="chip-row">
                  <span class={`badge ${daysLeft >= 0 ? 'warn' : 'good'}`}>{daysLeft >= 0 ? `In ${daysLeft} days` : 'Completed'}</span>
                  {#if canEdit}
                    <button class="btn btn-danger btn-sm" type="button" onclick={async () => { try { await apiFetch(`/api/academic/exams/${ex.id}`, { method: 'DELETE' }); showToast('Removed'); loadAll(); } catch (err: any) { showToast(err?.message || 'Delete failed', true); } }}>Delete</button>
                  {/if}
                </div>
              </div>
            {/each}
          {:else}
            <EmptyState title="No upcoming exams" hint="Schedule an exam using the button above." />
          {/if}
        </div>
      {/if}
    </section>

    <Drawer open={slotOpen} title="Add Weekly Class Period" onClose={() => (slotOpen = false)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); const c = courses.find((x) => x.id === slotForm.courseId); await apiFetch('/api/academic/timetables', { method: 'POST', body: JSON.stringify({ ...slotForm, courseTitle: c?.title || slotForm.courseId, teacher: c?.teacher || 'Faculty' }) }); slotOpen = false; showToast('Period added'); loadAll(); }}>
        <label class="field">Day<select bind:value={slotForm.dayOfWeek}>{#each DAYS as d}<option value={d}>{d}</option>{/each}</select></label>
        <label class="field">Time<input bind:value={slotForm.periodTime} required /></label>
        <label class="field" style="grid-column: 1 / -1;">Subject<select bind:value={slotForm.courseId}>{#each courses as c}<option value={c.id}>{c.title}</option>{/each}</select></label>
        <label class="field" style="grid-column: 1 / -1;">Room<input bind:value={slotForm.room} required /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Period</button></div>
      </form>
    </Drawer>

    <Drawer open={examOpen} title="Schedule Exam" onClose={() => (examOpen = false)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); await apiFetch('/api/academic/exams', { method: 'POST', body: JSON.stringify(examForm) }); examOpen = false; examForm.examTitle = ''; showToast('Exam scheduled'); loadAll(); }}>
        <label class="field">Subject<select bind:value={examForm.courseId}>{#each courses as c}<option value={c.id}>{c.title}</option>{/each}</select></label>
        <label class="field">Date<input type="date" bind:value={examForm.examDate} required /></label>
        <label class="field" style="grid-column: 1 / -1;">Exam Title<input required bind:value={examForm.examTitle} placeholder="SA-1 Final Exam" /></label>
        <label class="field">Hall / Room<input bind:value={examForm.room} /></label>
        <label class="field">Duration<input bind:value={examForm.duration} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Exam</button></div>
      </form>
    </Drawer>
  {/snippet}
</SchoolShell>

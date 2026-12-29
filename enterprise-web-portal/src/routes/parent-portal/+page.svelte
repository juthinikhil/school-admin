<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, canAccess, getChildIds, inr, showToast, tr, type UserProfile } from '#lib/school.svelte';
  import { readTabParam, selectTab } from '#lib/tabs.svelte';

  const PP_TABS = ['recaps', 'ptm', 'teachers', 'bus', 'esc'] as const;

  let students = $state<UserProfile[]>([]);
  let sid = $state('');
  let tab = $state<'recaps' | 'ptm' | 'teachers' | 'bus' | 'esc'>('recaps');

  $effect(() => {
    const t = readTabParam(PP_TABS, 'recaps');
    if (t) tab = t;
  });
  let loading = $state(true);
  let loadError = $state('');
  let activeUser = $state<UserProfile | null>(null);

  let recaps = $state<any[]>([]);
  let teachers = $state<any[]>([]);
  let escs = $state<any[]>([]);
  let ptmSlots = $state<any[]>([]);
  let routes = $state<any[]>([]);
  let holidays = $state<any[]>([]);
  let attRate = $state('—');
  let marksAvg = $state('—');
  let feeDue = $state('—');
  let nextExam = $state('—');

  let escOpen = $state(false);
  let cat = $state('Academics');
  let subj = $state('');
  let desc = $state('');

  let ptmOpen = $state(false);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowISO = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  let ptmDate = $state(tomorrowISO);
  let ptmTime = $state('11:30 AM');
  let ptmNotes = $state('10-min Parent Review');

  async function loadPortal(targetSid: string) {
    if (!targetSid) return;
    loading = true;
    loadError = '';
    try {
      const [recapRes, tRes, escRes, ptmRes, busRes, holRes, attRes, gRes, bRes, exRes] = await Promise.all([
        apiFetch('/api/academic/recaps'),
        apiFetch('/api/auth/users?role=Teacher'),
        apiFetch(`/api/comms/escalations?studentId=${encodeURIComponent(targetSid)}`),
        apiFetch('/api/attendance/ptm-slots'),
        apiFetch('/api/attendance/transport'),
        apiFetch('/api/attendance/holidays'),
        apiFetch(`/api/attendance/attendance?studentId=${encodeURIComponent(targetSid)}`),
        apiFetch(`/api/academic/grades?studentId=${encodeURIComponent(targetSid)}`),
        apiFetch(`/api/billing/invoices?studentId=${encodeURIComponent(targetSid)}`),
        apiFetch('/api/academic/exams')
      ]);
      recaps = recapRes.recaps || [];
      teachers = tRes.users || [];
      escs = escRes.escalations || [];
      ptmSlots = ptmRes.slots || [];
      routes = busRes.routes || [];
      holidays = holRes.holidays || [];
      attRate = `${attRes.summary.rate}%`;
      const scores = (gRes.grades || []).map((g: any) => Number(g.score));
      marksAvg = scores.length ? `${Math.round(scores.reduce((a: number, b: number) => a + b, 0) / scores.length)}%` : '—';
      feeDue = inr(bRes.summary.pendingAmount);
      nextExam = exRes.exams?.[0]?.examDate || 'None';
    } catch (err: any) {
      loadError = err?.message || 'Could not load parent desk data';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  async function initPortal(u: UserProfile) {
    activeUser = u;
    loading = true;
    loadError = '';
    try {
      const res = await apiFetch<{ users: UserProfile[] }>('/api/auth/users?role=Student');
      const childIds = getChildIds(u);
      const visible =
        u.role === 'Parent' && childIds.length
          ? (res.users || []).filter((s) => childIds.includes(s.linkedStudentId || s.username))
          : res.users || [];
      students = visible;
      const firstId = u.linkedStudentId || visible[0]?.linkedStudentId || visible[0]?.username || '';
      sid = firstId;
      if (firstId) await loadPortal(firstId);
    } catch (err: any) {
      loadError = err?.message || 'Could not load parent desk';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  const activeChild = $derived(students.find((s) => (s.linkedStudentId || s.username) === sid));
</script>

<SchoolShell title={tr('Class Desk', 'క్లాస్ డెస్క్')} eyebrow={tr('Daily Class Diary · PTM Booking · Principal Tickets', 'రోజువారీ క్లాస్ డైరీ · PTM బుకింగ్ · అభ్యర్థనలు')} allowedRoles={['Principal', 'Teacher', 'Parent']} onUser={initPortal}>
  {#snippet children(user)}
    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => activeUser && initPortal(activeUser)} />
    {/if}

    <section class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Child Attendance</div>
        <div class="kpi-value">{attRate}</div>
        <div class="kpi-sub">Term check-in rate</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Marks Average</div>
        <div class="kpi-value">{marksAvg}</div>
        <div class="kpi-sub">SA-1 / FA-1 average</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Child Fee Balance (₹)</div>
        <div class="kpi-value">{feeDue}</div>
        <div class="kpi-sub"><a href={appHref('/finance')}>{students.length > 1 ? 'Selected child · All children in Ledger →' : 'Open Fee Ledger →'}</a></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Next Exam</div>
        <div class="kpi-value" style="font-size: 1.1rem;">{nextExam}</div>
        <div class="kpi-sub"><a href={appHref('/timetable')}>View Timetable →</a></div>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
          <select
            class="input-sm"
            style="width: auto;"
            value={sid}
            disabled={user.role === 'Parent' && students.length <= 1}
            onchange={(e) => {
              sid = (e.target as HTMLSelectElement).value;
              loadPortal(sid);
            }}
          >
            {#each students as u}
              {@const id = u.linkedStudentId || u.username}
              <option value={id}>{u.fullName} ({u.grade || id})</option>
            {/each}
          </select>
          <a class="btn btn-soft btn-sm" href={appHref(`/student-profile?id=${encodeURIComponent(sid)}`)}>Child 360° Record →</a>
        </div>
        <div class="chip-row">
          {#if canAccess(user, 'Principal', 'Teacher')}
            <button class="btn btn-soft btn-sm" type="button" onclick={() => (ptmOpen = true)}>+ Add PTM Slot</button>
          {/if}
          {#if canAccess(user, 'Parent')}
            <button class="btn btn-primary btn-sm" type="button" onclick={() => (escOpen = true)}>+ Raise Principal Ticket</button>
          {/if}
        </div>
      </div>

      <div class="tabs">
        <button type="button" class={`tab-btn ${tab === 'recaps' ? 'active' : ''}`} onclick={() => selectTab('recaps', 'recaps')}>What Happened Today</button>
        <button type="button" class={`tab-btn ${tab === 'ptm' ? 'active' : ''}`} onclick={() => selectTab('ptm', 'recaps')}>Book PTM Slot</button>
        <button type="button" class={`tab-btn ${tab === 'teachers' ? 'active' : ''}`} onclick={() => selectTab('teachers', 'recaps')}>Subject Teachers</button>
        <button type="button" class={`tab-btn ${tab === 'bus' ? 'active' : ''}`} onclick={() => selectTab('bus', 'recaps')}>Bus &amp; Holidays</button>
        <button type="button" class={`tab-btn ${tab === 'esc' ? 'active' : ''}`} onclick={() => selectTab('esc', 'recaps')}>Principal Escalations</button>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'recaps'}
        {#if recaps.length}
        <div class="list-stack">
          {#each recaps as r}
            <div class="list-item" style="align-items: flex-start;">
              <div>
                <strong>{r.courseId} · {r.topic}</strong>
                <p style="font-size: 0.84rem; margin: 4px 0;">Homework: {r.homework || 'None'}</p>
                <small>Teacher: {r.teacherName} · {r.recapDate}</small>
              </div>
              <span class="badge good">Logged</span>
            </div>
          {/each}
        </div>
        {:else if !loading}
          <EmptyState title="No class recaps yet" hint="Daily recaps published by teachers will appear here." />
        {/if}
      {:else if tab === 'ptm'}
        {#if ptmSlots.length}
        <div class="list-stack">
          {#each ptmSlots as s}
            <div class="list-item">
              <div>
                <strong>{s.teacherName} · {s.slotDate} at {s.slotTime}</strong>
                <small>{s.status === 'Available' ? s.notes : `Booked for ${s.studentName || s.studentId}`}</small>
              </div>
              <div class="chip-row">
                <span class={`badge ${s.status === 'Available' ? 'good' : 'info'}`}>{s.status}</span>
                {#if s.status === 'Available'}
                  <button
                    class="btn btn-primary btn-sm"
                    type="button"
                    onclick={async () => {
                      try {
                        await apiFetch(`/api/attendance/ptm-slots/${s.id}/book`, {
                          method: 'PATCH',
                          body: JSON.stringify({ studentId: sid, studentName: activeChild?.fullName || sid, status: 'Booked' })
                        });
                        showToast('PTM slot booked');
                        loadPortal(sid);
                      } catch (err: any) {
                        showToast(err.message, true);
                      }
                    }}
                  >
                    Book Slot
                  </button>
                {/if}
              </div>
            </div>
          {/each}
        </div>
        {:else if !loading}
          <EmptyState title="No PTM slots open" hint="Published parent-teacher meeting slots will appear here for booking." />
        {/if}
      {:else if tab === 'teachers'}
        {#if teachers.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Teacher</th><th>Subject</th><th>Qualification</th><th>Office Hours</th><th>Action</th></tr></thead>
            <tbody>
              {#each teachers as t}
                <tr>
                  <td><strong>{t.fullName}</strong><br /><small style="color: var(--muted);">{t.email}</small></td>
                  <td><span class="badge info">{t.grade || 'Faculty'}</span></td>
                  <td>{t.qualification || 'B.Ed.'}</td>
                  <td>{t.officeHours || 'By appointment'}</td>
                  <td><a class="btn btn-soft btn-sm" href={appHref('/communication')}>Message</a></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No teachers listed" hint="Subject teachers will appear here once staff accounts are set up." />
        {/if}
      {:else if tab === 'bus'}
        <div class="grid-2">
          <div>
            <h3 style="font-size: 0.92rem; margin-bottom: 8px;">School Bus Routes</h3>
            {#if routes.length}
            <div class="list-stack">
              {#each routes as r}
                <div class="list-item">
                  <div><strong>{r.routeName}</strong><small>{r.driverName} ({r.driverPhone})</small></div>
                  <span class="badge good">{r.morningStatus}</span>
                </div>
              {/each}
            </div>
            {:else if !loading}
              <EmptyState title="No bus routes" hint="School bus routes and morning status will appear here." />
            {/if}
          </div>
          <div>
            <h3 style="font-size: 0.92rem; margin-bottom: 8px;">Upcoming School Holidays</h3>
            {#if holidays.length}
            <div class="list-stack">
              {#each holidays as h}
                <div class="list-item">
                  <div><strong>{h.title}</strong><small>{h.holidayDate}</small></div>
                  <span class="badge info">{h.category}</span>
                </div>
              {/each}
            </div>
            {:else if !loading}
              <EmptyState title="No holidays scheduled" hint="Upcoming school holidays will appear here." />
            {/if}
          </div>
        </div>
      {:else}
        {#if escs.length}
        <div class="list-stack">
          {#each escs as e}
            <div class="list-item" style="align-items: flex-start;">
              <div>
                <strong>#{e.id} · {e.subject}</strong>
                <p style="font-size: 0.84rem; margin: 4px 0;">{e.description}</p>
                <small>Category: {e.category} · {e.parentName}</small>
                {#if e.principalReply}
                  <div style="margin-top: 6px; padding: 8px 10px; border-radius: 6px; background: var(--surface-subtle); border: 1px solid var(--border); font-size: 0.8rem;">
                    <strong>Principal:</strong> {e.principalReply}
                  </div>
                {/if}
              </div>
              <span class={`badge ${e.status === 'Resolved' ? 'good' : e.status === 'Under Review' ? 'warn' : 'bad'}`}>{e.status}</span>
            </div>
          {/each}
        </div>
        {:else if !loading}
          <EmptyState title="No principal tickets" hint="Tickets you raise to the principal will appear here with replies." />
        {/if}
      {/if}
        </div>
      {/key}
    </section>

    <Drawer open={escOpen} title="Raise Ticket to Principal" onClose={() => (escOpen = false)}>
      <form
        class="form-grid"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            await apiFetch('/api/comms/escalations', {
              method: 'POST',
              body: JSON.stringify({ studentId: sid, category: cat, subject: subj, description: desc })
            });
            escOpen = false;
            subj = '';
            desc = '';
            showToast('Ticket submitted to Principal');
            loadPortal(sid);
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field" style="grid-column: 1 / -1;">
          Category
          <select bind:value={cat}>
            <option value="Academics">Academics</option>
            <option value="Conduct">Conduct</option>
            <option value="Fees">Fees (₹)</option>
            <option value="Transport">School Bus</option>
            <option value="Safety">Safety</option>
          </select>
        </label>
        <label class="field" style="grid-column: 1 / -1;">Subject<input bind:value={subj} required /></label>
        <label class="field" style="grid-column: 1 / -1;">Description<textarea rows={4} bind:value={desc} required></textarea></label>
        <div style="grid-column: 1 / -1;">
          <button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Submit Ticket</button>
        </div>
      </form>
    </Drawer>

    <Drawer open={ptmOpen} title="Open New PTM Time Slot" onClose={() => (ptmOpen = false)}>
      <form
        class="form-grid"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            await apiFetch('/api/attendance/ptm-slots', {
              method: 'POST',
              body: JSON.stringify({ slotDate: ptmDate, slotTime: ptmTime, notes: ptmNotes })
            });
            ptmOpen = false;
            showToast('PTM slot published');
            loadPortal(sid);
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field">Date<input type="date" bind:value={ptmDate} required /></label>
        <label class="field">Time Slot<input bind:value={ptmTime} required /></label>
        <label class="field" style="grid-column: 1 / -1;">Notes<input bind:value={ptmNotes} /></label>
        <div style="grid-column: 1 / -1;">
          <button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Create Slot</button>
        </div>
      </form>
    </Drawer>
  {/snippet}
</SchoolShell>

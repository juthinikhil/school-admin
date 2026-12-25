<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Avatar from '#lib/components/Avatar.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, canAccess, showToast, type UserProfile } from '#lib/school.svelte';
  import { validateEmailOptional, validateFullName, validatePassword, validateUsername } from '#lib/validation';

  let deleteTarget = $state<UserProfile | null>(null);
  let deleteBusy = $state(false);

  let teachers = $state<UserProfile[]>([]);
  let loadError = $state('');
  let courses = $state<any[]>([]);
  let oversight = $state<any[]>([]);
  let leaves = $state<any[]>([]);
  let q = $state('');

  let drawerOpen = $state(false);
  let editingId = $state<number | null>(null);
  let form = $state({
    username: '',
    password: 'password123',
    fullName: '',
    email: '',
    qualification: 'M.Sc, B.Ed',
    homeroomClass: 'Class 8',
    weeklyHours: 24,
    officeHours: 'Mon/Thu 3:15 PM'
  });

  let leaveOpen = $state(false);
  let leaveForm = $state({
    leaveDate: new Date().toISOString().slice(0, 10),
    classId: 'cls9-math',
    reason: ''
  });

  async function loadAll() {
    loadError = '';
    try {
      const qs = new URLSearchParams({ role: 'Teacher' });
      if (q.trim()) qs.set('q', q.trim());
      const [tRes, cRes, ovRes, lvRes] = await Promise.all([
        apiFetch(`/api/auth/users?${qs.toString()}`),
        apiFetch('/api/academic/courses'),
        apiFetch('/api/academic/teacher-oversight').catch(() => ({ observations: [] })),
        apiFetch('/api/attendance/teacher-leaves').catch(() => ({ leaves: [] }))
      ]);
      teachers = tRes.users || [];
      courses = cRes.courses || [];
      oversight = ovRes.observations || [];
      leaves = lvRes.leaves || [];
    } catch (err: any) {
      loadError = err?.message || 'Failed to load teachers';
      showToast(loadError, true);
    }
  }

  function openNew() {
    editingId = null;
    form = { username: '', password: 'password123', fullName: '', email: '', qualification: 'M.Sc, B.Ed', homeroomClass: 'Class 8', weeklyHours: 24, officeHours: 'Mon/Thu 3:15 PM' };
    drawerOpen = true;
  }

  function openEdit(t: UserProfile) {
    editingId = t.id;
    form = { username: t.username, password: '', fullName: t.fullName || '', email: t.email || '', qualification: t.qualification || '', homeroomClass: t.homeroomClass || '', weeklyHours: Number(t.weeklyHours || 24), officeHours: t.officeHours || '' };
    drawerOpen = true;
  }

  async function saveTeacher(e: Event) {
    e.preventDefault();
    const err =
      (!editingId ? validateUsername(form.username) || validatePassword(form.password) : '') ||
      validateFullName(form.fullName) ||
      validateEmailOptional(form.email);
    if (err) {
      showToast(err, true);
      return;
    }
    try {
      if (editingId) {
        await apiFetch(`/api/auth/users/${encodeURIComponent(editingId)}`, {
          method: 'PUT',
          body: JSON.stringify({ fullName: form.fullName, email: form.email, qualification: form.qualification, homeroomClass: form.homeroomClass, weeklyHours: Number(form.weeklyHours), officeHours: form.officeHours })
        });
        showToast('Faculty profile updated');
      } else {
        await apiFetch('/api/auth/register', { method: 'POST', body: JSON.stringify({ ...form, role: 'Teacher' }) });
        showToast('Teacher added');
      }
      drawerOpen = false;
      await loadAll();
    } catch (err: any) {
      showToast(err.message, true);
    }
  }
</script>

<SchoolShell title="Teachers & Faculty" eyebrow="Class 1–10 · Faculty & Substitution" allowedRoles={['Principal', 'Teacher', 'Parent', 'Staff', 'Accountant']} onUser={loadAll}>
  {#snippet children(user)}
    {@const isPrincipal = canAccess(user, 'Principal')}
    {@const canLeave = canAccess(user, 'Principal', 'Teacher')}

    {#if loadError}
      <ErrorState message={loadError} onRetry={() => loadAll()} />
    {/if}

    <section class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Faculty Members</div><div class="kpi-value">{teachers.length}</div><div class="kpi-sub">Active Class 1–10 educators</div></div>
      <div class="kpi-card"><div class="kpi-label">Assigned Subjects</div><div class="kpi-value">{courses.length}</div><div class="kpi-sub">Across primary &amp; secondary</div></div>
      <div class="kpi-card"><div class="kpi-label">Leave Substitutions</div><div class="kpi-value">{leaves.length}</div><div class="kpi-sub">Active &amp; scheduled cover</div></div>
    </section>

    <section class="card">
      <div class="card-header">
        <div><h3>Faculty Directory &amp; Workload</h3><small>Homeroom teachers, qualifications, office hours, and subject assignments</small></div>
        <div class="chip-row">
          <input type="search" placeholder="Search teachers..." value={q} oninput={(e) => { q = (e.target as HTMLInputElement).value; loadAll(); }} style="width: auto;" />
          {#if canLeave}<button class="btn btn-soft btn-sm" type="button" onclick={() => (leaveOpen = true)}>+ Log Leave Cover</button>{/if}
          {#if isPrincipal}<button class="btn btn-primary btn-sm" type="button" onclick={openNew}>+ Add Teacher</button>{/if}
        </div>
      </div>

      <div class="table-wrap">
        <table class="mob-cards">
          <thead><tr><th>Educator</th><th>Qualification &amp; Homeroom</th><th>Assigned Courses</th><th>Workload / Office Hours</th>{#if isPrincipal}<th>Actions</th>{/if}</tr></thead>
          <tbody>
            {#if teachers.length}
            {#each teachers as t}
              {@const last = (t.fullName || '').split(' ').pop()?.toLowerCase() || ''}
              {@const mine = courses.filter((c) => c.teacher?.toLowerCase().includes(last))}
              <tr>
                <td data-label="Educator">
                  <div style="display: flex; align-items: center; gap: 10px;">
                    <Avatar name={t.fullName || t.username} />
                    <div><strong>{t.fullName}</strong><br /><small>{t.email || t.username}</small></div>
                  </div>
                </td>
                <td data-label="Qualification"><strong>{t.qualification || 'B.Ed'}</strong><br /><small>{t.homeroomClass ? `Homeroom: ${t.homeroomClass}` : 'Subject Specialist'}</small></td>
                <td data-label="Courses">
                  {#if mine.length}
                    <div class="chip-row">{#each mine as c}<span class="badge info">{c.id}</span>{/each}</div>
                  {:else}
                    <small>—</small>
                  {/if}
                </td>
                <td data-label="Workload"><strong>{t.weeklyHours || 24} hrs/wk</strong><br /><small>{t.officeHours || 'Mon–Fri 3:00 PM'}</small></td>
                {#if isPrincipal}
                  <td>
                    <div class="chip-row">
                      <button class="btn btn-sm" type="button" onclick={() => openEdit(t)}>Edit</button>
                      <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteTarget = t)}>Remove</button>
                    </div>
                  </td>
                {/if}
              </tr>
            {/each}
            {:else}
              <tr><td colspan={isPrincipal ? 5 : 4}><EmptyState title="No faculty found" hint="Try clearing your search or add a new teacher." /></td></tr>
            {/if}
          </tbody>
        </table>
      </div>
    </section>

    <div class="two-col">
      <section class="card">
        <div class="card-header"><h3>Substitution &amp; Leave Roster</h3></div>
        <div class="list">
          {#if leaves.length}
            {#each leaves as l}
              <div class="list-item">
                <div><strong>{l.teacherName}</strong> · {l.leaveDate}<small>Class {l.classId} · Cover: {l.substituteTeacher || 'TBD'} · {l.reason}</small></div>
                <span class="badge warn">{l.status || 'Covered'}</span>
              </div>
            {/each}
          {:else}
            <EmptyState title="No teacher leaves logged" />
          {/if}
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h3>Principal Academic Oversight</h3></div>
        <div class="list">
          {#if oversight.length}
            {#each oversight as o}
              <div class="list-item">
                <div><strong>@{o.teacherUsername}</strong> · {o.lessonPlanStatus}<small>{o.notes} · Rating {o.rating}/5</small></div>
                <span class="badge info">{o.observer || 'Principal'}</span>
              </div>
            {/each}
          {:else}
            <EmptyState title="All syllabi & lesson plans are up to date" />
          {/if}
        </div>
      </section>
    </div>

    <Drawer open={drawerOpen} title={editingId ? 'Edit Teacher' : 'Add Teacher'} onClose={() => (drawerOpen = false)}>
      <form onsubmit={saveTeacher} class="list">
        {#if !editingId}
          <div class="form-row">
            <label class="field">Username<input required bind:value={form.username} /></label>
            <label class="field">Initial Password<input required type="password" bind:value={form.password} /></label>
          </div>
        {/if}
        <div class="form-row">
          <label class="field">Full Name<input required bind:value={form.fullName} /></label>
          <label class="field">Email<input type="email" bind:value={form.email} /></label>
        </div>
        <div class="form-row">
          <label class="field">Qualification<input bind:value={form.qualification} /></label>
          <label class="field">Homeroom Class<input bind:value={form.homeroomClass} /></label>
        </div>
        <div class="form-row">
          <label class="field">Weekly Hours<input type="number" bind:value={form.weeklyHours} /></label>
          <label class="field">Office Hours<input bind:value={form.officeHours} /></label>
        </div>
        <button class="btn btn-primary" type="submit">{editingId ? 'Save Changes' : 'Add Teacher'}</button>
      </form>
    </Drawer>

    <Drawer open={leaveOpen} title="Log Teacher Leave Request" onClose={() => (leaveOpen = false)}>
      <form
        class="list"
        onsubmit={async (e) => {
          e.preventDefault();
          await apiFetch('/api/attendance/teacher-leaves', { method: 'POST', body: JSON.stringify(leaveForm) });
          showToast('Leave request logged');
          leaveOpen = false;
          loadAll();
        }}
      >
        <div class="form-row">
          <label class="field">Date<input required type="date" bind:value={leaveForm.leaveDate} /></label>
          <label class="field">Class Affected<input required bind:value={leaveForm.classId} /></label>
        </div>
        <label class="field">Reason<input required bind:value={leaveForm.reason} /></label>
        <button class="btn btn-primary" type="submit">Submit Leave Request</button>
      </form>
    </Drawer>

    <ConfirmDialog
      open={Boolean(deleteTarget)}
      title="Remove Teacher Account"
      message={deleteTarget ? `Remove faculty account for ${deleteTarget.fullName}?` : ''}
      confirmLabel="Remove"
      danger
      busy={deleteBusy}
      onConfirm={async () => {
        if (!deleteTarget) return;
        deleteBusy = true;
        try {
          await apiFetch(`/api/auth/users/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
          showToast('Teacher removed');
          deleteTarget = null;
          await loadAll();
        } catch (err: any) {
          showToast(err.message, true);
        } finally {
          deleteBusy = false;
        }
      }}
      onCancel={() => (deleteTarget = null)}
    />
  {/snippet}
</SchoolShell>

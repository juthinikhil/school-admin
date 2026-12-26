<script lang="ts">
  import { page } from '$app/state';
  import { getActiveUrl, readTabParam, selectTab } from '#lib/tabs.svelte';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import SeatingMap from '#lib/components/charts/SeatingMap.svelte';
  import { apiFetch, canAccess, getChildIds, showToast, type UserProfile } from '#lib/school.svelte';

  let currentUser = $state<UserProfile | null>(null);
  let tab = $state<'bulk' | 'roll' | 'leaves'>('roll');

  let defaultTab = $state<'bulk' | 'roll'>('roll');

  $effect(() => {
    const t = readTabParam(['bulk', 'roll', 'leaves'] as const, defaultTab);
    if (t) tab = t;
  });
  let loading = $state(true);
  let loadError = $state('');
  let classes = $state<any[]>([]);
  let classId = $state('');
  let students = $state<UserProfile[]>([]);
  let bulkSel = $state<Record<string, string>>({});
  let records = $state<any[]>([]);
  let cached = $state(false);
  let summary = $state({ rate: 100, total: 0 });
  let leaves = $state<any[]>([]);

  const seatingStudents = $derived.by(() => {
    const byId = new Map<string, string>();
    for (const r of records) byId.set(String(r.studentId), String(r.status || '').toLowerCase());
    return students.map((u) => {
      const sid = String(u.linkedStudentId || u.username);
      const raw = byId.get(sid) || 'unmarked';
      const status = raw === 'present' || raw === 'absent' || raw === 'late' ? raw : raw === 'excused' ? 'late' : 'unmarked';
      return { id: sid, name: u.fullName, status: status as 'present' | 'absent' | 'late' | 'unmarked' };
    });
  });

  let drawer = $state<'mark' | 'leave' | 'qr' | null>(null);
  let markForm = $state<Record<string, any>>({ id: '', classId: '', studentId: '', status: 'present', date: new Date().toISOString().split('T')[0] });
  let leaveForm = $state<Record<string, any>>({ studentId: '', classId: '', leaveDate: new Date().toISOString().split('T')[0], reason: '' });
  let qrForm = $state<Record<string, any>>({ studentId: '', classId: '' });

  async function loadBase(u = currentUser) {
    if (!u) return;
    currentUser = u;
    const isChildScoped = canAccess(u, 'Parent', 'Student');
    defaultTab = canAccess(u, 'Principal', 'Teacher') ? 'bulk' : 'roll';
    loading = true;
    loadError = '';
    try {
      const [sumRes, lvRes, stuRes, clsRes] = await Promise.all([
        apiFetch('/api/attendance/attendance'),
        apiFetch('/api/attendance/leaves'),
        apiFetch('/api/auth/users?role=Student'),
        apiFetch('/api/attendance/classes')
      ]);
      const clsList = clsRes.classes || [];
      const stuList: UserProfile[] = stuRes.users || [];
      classes = clsList;
      students = stuList;
      summary = sumRes.summary || { rate: 100, total: 0 };
      leaves = lvRes.leaves || [];

      const initSel: Record<string, string> = {};
      stuList.forEach((s) => {
        initSel[s.linkedStudentId || s.username] = 'present';
      });
      bulkSel = { ...initSel, ...bulkSel };

      const qClass = getActiveUrl().searchParams.get('classId') || '';
      const activeCid = classId || qClass || clsList[0]?.classId || 'cls9-math';
      if (!classId && activeCid) classId = activeCid;

      const childIds = getChildIds(u);
      const scopedStu = isChildScoped && childIds.length ? stuList.filter((s) => childIds.includes(s.linkedStudentId || s.username)) : stuList;
      const defStuId = scopedStu[0]?.linkedStudentId || scopedStu[0]?.username || '';
      leaveForm = { ...leaveForm, studentId: leaveForm.studentId || defStuId, classId: leaveForm.classId || activeCid };
      markForm = { ...markForm, studentId: markForm.studentId || stuList[0]?.linkedStudentId || '', classId: markForm.classId || activeCid };
      qrForm = { ...qrForm, studentId: qrForm.studentId || stuList[0]?.linkedStudentId || '', classId: qrForm.classId || activeCid };

      if (isChildScoped) {
        records = sumRes.records || [];
        cached = false;
      } else {
        const cAtt = await apiFetch(`/api/attendance/attendance/${encodeURIComponent(activeCid)}`);
        records = cAtt.records || [];
        cached = Boolean(cAtt.cached);
      }
    } catch (err: any) {
      loadError = err?.message || 'Could not load attendance data';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }
</script>

<SchoolShell title="Attendance" eyebrow="Daily Attendance & Leaves" onUser={loadBase}>
  {#snippet children(user)}
    {@const canWrite = canAccess(user, 'Principal', 'Teacher')}
    {@const canQr = canAccess(user, 'Principal', 'Teacher', 'Staff')}
    {@const isChildScoped = canAccess(user, 'Parent', 'Student')}
    {@const childIds = getChildIds(user)}
    {@const leaveStudents = isChildScoped && childIds.length ? students.filter((u) => childIds.includes(u.linkedStudentId || u.username)) : students}

    {#if isChildScoped}
      <div class="role-scope-banner">
        <span><strong>{user.role} View:</strong> Showing attendance &amp; leaves for student ID <code>{childIds.join(', ') || user.username}</code>.</span>
        <span class="badge info">Read-Only Register</span>
      </div>
    {/if}

    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadBase(user)} />
    {/if}

    <section class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Attendance Rate</div><div class="kpi-value">{summary.rate}%</div></div>
      <div class="kpi-card"><div class="kpi-label">Logged Check-Ins</div><div class="kpi-value">{summary.total}</div></div>
      <div class="kpi-card"><div class="kpi-label">Pending Leaves</div><div class="kpi-value">{leaves.filter((l) => l.status === 'Pending').length}</div></div>
    </section>

    <section class="card">
      <div class="card-header">
        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
          {#if !isChildScoped}
            <select
              class="input-sm"
              style="width: auto;"
              value={classId}
              onchange={(e) => {
                classId = (e.target as HTMLSelectElement).value;
                loadBase(user);
              }}
            >
              {#each classes as c}<option value={c.classId}>{c.title}</option>{/each}
            </select>
          {/if}
          <span class="badge info">{cached ? 'Fast Cache' : 'Live Register'}</span>
        </div>
        <div class="chip-row">
          {#if canQr}<button class="btn btn-soft btn-sm" type="button" onclick={() => (drawer = 'qr')}>QR Check-In</button>{/if}
          {#if canAccess(user, 'Principal', 'Teacher', 'Parent', 'Student')}
            <button class="btn btn-soft btn-sm" type="button" onclick={() => (drawer = 'leave')}>+ Request Leave</button>
          {/if}
          {#if canWrite}
            <button
              class="btn btn-primary btn-sm"
              type="button"
              onclick={() => {
                markForm = { id: '', classId, studentId: students[0]?.linkedStudentId || '', status: 'present', date: new Date().toISOString().split('T')[0] };
                drawer = 'mark';
              }}
            >
              + Mark Single Student
            </button>
          {/if}
        </div>
      </div>

      <div class="tabs">
        {#if canWrite}
          <button type="button" class={`tab-btn ${tab === 'bulk' ? 'active' : ''}`} onclick={() => selectTab('bulk', defaultTab)}>1-Click Class Roll-Call</button>
        {/if}
        <button type="button" class={`tab-btn ${tab === 'roll' ? 'active' : ''}`} onclick={() => selectTab('roll', defaultTab)}>Attendance Register</button>
        <button type="button" class={`tab-btn ${tab === 'leaves' ? 'active' : ''}`} onclick={() => selectTab('leaves', defaultTab)}>Leave Requests</button>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'bulk' && canWrite}
        <div class="list-stack">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
            <small style="color: var(--muted);">Select status for each student and submit the class attendance register.</small>
            <div class="chip-row">
              <button
                class="btn btn-sm"
                type="button"
                onclick={() => {
                  const n: Record<string, string> = {};
                  students.forEach((u) => (n[u.linkedStudentId || u.username] = 'present'));
                  bulkSel = n;
                }}
              >
                Mark All Present
              </button>
              <button
                class="btn btn-primary btn-sm"
                type="button"
                onclick={async () => {
                  try {
                    const entries = students.map((u) => {
                      const sid = u.linkedStudentId || u.username;
                      return { studentId: sid, studentName: u.fullName, status: bulkSel[sid] || 'present' };
                    });
                    const res = await apiFetch<{ count: number }>('/api/attendance/attendance/bulk', {
                      method: 'POST',
                      body: JSON.stringify({ classId, entries })
                    });
                    showToast(`Recorded ${res.count} students for ${classId}`);
                    loadBase(user);
                  } catch (err: any) {
                    showToast(err.message, true);
                  }
                }}
              >
                Submit Class Register
              </button>
            </div>
          </div>
          {#if students.length}
          <div class="table-wrap">
            <table>
              <thead><tr><th>Student</th><th>ID</th><th>Class</th><th>Status</th></tr></thead>
              <tbody>
                {#each students as u}
                  {@const sid = u.linkedStudentId || u.username}
                  {@const cur = bulkSel[sid] || 'present'}
                  <tr>
                    <td><strong>{u.fullName}</strong></td>
                    <td><code>{sid}</code></td>
                    <td>{u.grade}</td>
                    <td>
                      <div class="chip-row">
                        {#each ['present', 'absent', 'late', 'excused'] as st}
                          <button type="button" class={`chip ${cur === st ? 'active' : ''}`} onclick={() => (bulkSel = { ...bulkSel, [sid]: st })}>{st}</button>
                        {/each}
                      </div>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
          {:else if !loading}
            <EmptyState title="No students in this class" hint="Enroll students to start marking class attendance." />
          {/if}
        </div>
      {:else if tab === 'roll'}
        {#if seatingStudents.length}
          <div class="chart-card" style="margin-bottom:14px;">
            <div class="chart-head"><div><h3>Class Seating Map</h3><small>Live attendance at a glance — tap a seat to inspect</small></div></div>
            <SeatingMap students={seatingStudents} columns={8} />
          </div>
        {/if}
        {#if records.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Student</th><th>Status</th><th>Date</th><th>Marked By</th>{#if canWrite}<th>Actions</th>{/if}</tr></thead>
            <tbody>
              {#each records as r}
                <tr>
                  <td><strong>{r.studentName || r.studentId}</strong><br /><small style="color: var(--muted);"><code>{r.classId}</code></small></td>
                  <td><span class={`badge ${r.status === 'present' ? 'good' : r.status === 'absent' ? 'bad' : 'warn'}`}>{r.status}</span></td>
                  <td>{r.date}</td>
                  <td>{r.markedBy || 'staff'}</td>
                  {#if canWrite}
                    <td style="display: flex; gap: 5px;">
                      <button class="btn btn-sm" type="button" onclick={() => { markForm = { id: r.id, classId: r.classId, studentId: r.studentId, status: r.status, date: r.date }; drawer = 'mark'; }}>Edit</button>
                      <button class="btn btn-danger btn-sm" type="button" onclick={async () => { try { await apiFetch(`/api/attendance/attendance/${r.id}`, { method: 'DELETE' }); showToast('Deleted'); loadBase(user); } catch (err: any) { showToast(err?.message || 'Delete failed', true); } }}>Delete</button>
                    </td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No attendance recorded" hint="Marked check-ins for this class will appear in the register." />
        {/if}
      {:else}
        {#if leaves.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Student</th><th>Class</th><th>Date</th><th>Reason</th><th>Status</th><th>Review</th></tr></thead>
            <tbody>
              {#each leaves as l}
                <tr>
                  <td><strong>{l.studentName}</strong></td>
                  <td><code>{l.classId}</code></td>
                  <td>{l.leaveDate}</td>
                  <td>{l.reason}</td>
                  <td><span class={`badge ${l.status === 'Approved' ? 'good' : l.status === 'Rejected' ? 'bad' : 'warn'}`}>{l.status}</span></td>
                  <td style="display: flex; gap: 5px;">
                    {#if canWrite && l.status === 'Pending'}
                      <button class="btn btn-soft btn-sm" type="button" onclick={async () => { await apiFetch(`/api/attendance/leaves/${l.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Approved' }) }); showToast('Approved'); loadBase(user); }}>Approve</button>
                      <button class="btn btn-danger btn-sm" type="button" onclick={async () => { await apiFetch(`/api/attendance/leaves/${l.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Rejected' }) }); showToast('Rejected'); loadBase(user); }}>Reject</button>
                    {:else}
                      <small style="color: var(--muted);">{l.status === 'Pending' ? 'Awaiting review' : `By ${l.reviewedBy || 'Staff'}`}</small>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No leave requests" hint="Submitted leave applications will appear here for review." />
        {/if}
      {/if}
        </div>
      {/key}
    </section>

    <Drawer open={drawer === 'mark'} title={markForm.id ? `Edit Log #${markForm.id}` : 'Mark Single Student'} onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); try { const stu = students.find((s) => (s.linkedStudentId || s.username) === markForm.studentId); if (markForm.id) await apiFetch(`/api/attendance/attendance/${markForm.id}`, { method: 'PUT', body: JSON.stringify({ status: markForm.status, date: markForm.date }) }); else await apiFetch('/api/attendance/attendance/mark', { method: 'POST', body: JSON.stringify({ ...markForm, studentName: stu?.fullName || markForm.studentId }) }); drawer = null; showToast('Attendance saved'); loadBase(user); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field">Class<select bind:value={markForm.classId}>{#each classes as c}<option value={c.classId}>{c.title}</option>{/each}</select></label>
        <label class="field">Student<select bind:value={markForm.studentId}>{#each students as u}{@const sid = u.linkedStudentId || u.username}<option value={sid}>{u.fullName}</option>{/each}</select></label>
        <label class="field">Status<select bind:value={markForm.status}><option value="present">present</option><option value="absent">absent</option><option value="late">late</option><option value="excused">excused</option></select></label>
        <label class="field">Date<input type="date" bind:value={markForm.date} /></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Attendance</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'leave'} title="Submit Leave Request" onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); try { const stu = students.find((s) => (s.linkedStudentId || s.username) === leaveForm.studentId); await apiFetch('/api/attendance/leaves', { method: 'POST', body: JSON.stringify({ ...leaveForm, studentName: stu?.fullName || leaveForm.studentId }) }); drawer = null; leaveForm = { ...leaveForm, reason: '' }; showToast('Leave submitted'); loadBase(user); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field">Student<select bind:value={leaveForm.studentId}>{#each leaveStudents as u}{@const sid = u.linkedStudentId || u.username}<option value={sid}>{u.fullName}</option>{/each}</select></label>
        <label class="field">Date<input type="date" bind:value={leaveForm.leaveDate} required /></label>
        <label class="field" style="grid-column: 1 / -1;">Reason<textarea rows={3} required bind:value={leaveForm.reason}></textarea></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Submit Leave</button></div>
      </form>
    </Drawer>

    <Drawer open={drawer === 'qr'} title="Gate QR Check-In" onClose={() => (drawer = null)}>
      <form class="form-grid" onsubmit={async (e) => { e.preventDefault(); try { const stu = students.find((s) => (s.linkedStudentId || s.username) === qrForm.studentId); await apiFetch('/api/attendance/attendance/qr-checkin', { method: 'POST', body: JSON.stringify({ ...qrForm, studentName: stu?.fullName || qrForm.studentId }) }); drawer = null; showToast('QR check-in recorded'); loadBase(user); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field">Student<select bind:value={qrForm.studentId}>{#each students as u}{@const sid = u.linkedStudentId || u.username}<option value={sid}>{u.fullName}</option>{/each}</select></label>
        <label class="field">Class<select bind:value={qrForm.classId}>{#each classes as c}<option value={c.classId}>{c.title}</option>{/each}</select></label>
        <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Record Gate Scan</button></div>
      </form>
    </Drawer>
  {/snippet}
</SchoolShell>

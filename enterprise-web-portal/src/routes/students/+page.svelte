<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Avatar from '#lib/components/Avatar.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, canAccess, showToast, type UserProfile } from '#lib/school.svelte';
  import { validateEmailOptional, validateFullName, validatePassword, validatePhoneDigits, validateUsername } from '#lib/validation';

  let deleteTarget = $state<UserProfile | null>(null);
  let deleteBusy = $state(false);
  let csvOpen = $state(false);
  let csvText = $state('fullName,username,grade,section,admissionNo,guardianPhone,bloodGroup\nAnanya Rao,ananya8a,Class 8,A,ADM-8801,+91-9848011223,B+');
  let csvBusy = $state(false);
  let toolsOpen = $state(false);

  function parseStudentCsv(raw: string) {
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return [];
    const hasHeader = /^fullName\s*,/i.test(lines[0]);
    const dataLines = hasHeader ? lines.slice(1) : lines;
    return dataLines
      .map((line) => line.split(',').map((cell) => cell.trim()))
      .filter((cols) => cols[0] && cols[1])
      .map(([fullName, username, grade = 'Class 8', section = 'A', admissionNo = '', guardianPhone = '+91-9876543210', bloodGroup = 'O+']) => ({
        fullName,
        username,
        grade,
        section,
        admissionNo,
        guardianPhone,
        bloodGroup
      }));
  }

  function downloadSampleStudentCsv() {
    const sample = 'fullName,username,grade,section,admissionNo,guardianPhone,bloodGroup\nAnanya Rao,ananya8a,Class 8,A,ADM-8801,+91-9848011223,B+\nKarthik Verma,karthik9b,Class 9,B,ADM-9902,+91-9848099887,O+\n';
    const blob = new Blob([sample], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'students-import-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportUdiseCsv() {
    const esc = (v: any) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const header = 'AdmissionNo,FullName,Username,ClassGrade,Section,BloodGroup,GuardianPhone,CampusID,MedicalNotes';
    const rows = filtered.map((s) => [
      s.admissionNo || s.linkedStudentId || s.username,
      s.fullName,
      s.username,
      s.grade || '',
      s.section || 'A',
      s.bloodGroup || '',
      s.guardianPhone || '',
      s.campusId || 'main-campus',
      s.medicalNotes || ''
    ].map(esc).join(','));
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'udise-student-registry.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${filtered.length} student records (UDISE+ CSV)`);
  }

  async function importStudentCsv(e: Event) {
    e.preventDefault();
    const rows = parseStudentCsv(csvText);
    if (!rows.length) {
      showToast('Paste valid CSV rows (fullName,username,...)', true);
      return;
    }
    csvBusy = true;
    let ok = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            ...row,
            password: 'password123',
            role: 'Student',
            linkedStudentId: row.username
          })
        });
        ok += 1;
      } catch {
        failed += 1;
      }
    }
    csvBusy = false;
    csvOpen = false;
    showToast(`CSV Import: ${ok} enrolled${failed ? `, ${failed} skipped/duplicate` : ''}`, ok === 0);
    await loadStudents();
  }

  const GRADES = ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];

  let students = $state<UserProfile[]>([]);
  let loadError = $state('');
  let q = $state('');
  let gradeFilter = $state('');
  let pageNum = $state(1);
  const perPage = 15;

  let drawerOpen = $state(false);
  let editingId = $state<number | null>(null);
  let form = $state({
    username: '',
    password: 'password123',
    fullName: '',
    email: '',
    grade: 'Class 8',
    section: 'A',
    admissionNo: '',
    linkedStudentId: '',
    bloodGroup: 'O+',
    guardianPhone: '',
    medicalNotes: ''
  });

  let promoteOpen = $state(false);
  let fromGrade = $state('Class 7');
  let toGrade = $state('Class 8');

  async function loadStudents() {
    loadError = '';
    try {
      const qs = new URLSearchParams({ role: 'Student' });
      if (q.trim()) qs.set('q', q.trim());
      const res = await apiFetch(`/api/auth/users?${qs.toString()}`);
      students = res.users || [];
    } catch (err: any) {
      loadError = err?.message || 'Failed to load students';
      showToast(loadError, true);
    }
  }

  const filtered = $derived(students.filter((s) => !gradeFilter || s.grade === gradeFilter));
  const totalPages = $derived(Math.max(1, Math.ceil(filtered.length / perPage)));
  const pagedStudents = $derived(filtered.slice((pageNum - 1) * perPage, pageNum * perPage));
  const distinctClasses = $derived(Array.from(new Set(students.map((s) => s.grade).filter(Boolean))).length);

  function openNew() {
    editingId = null;
    form = {
      username: '',
      password: 'password123',
      fullName: '',
      email: '',
      grade: gradeFilter || 'Class 8',
      section: 'A',
      admissionNo: '',
      linkedStudentId: '',
      bloodGroup: 'O+',
      guardianPhone: '+91-9876543210',
      medicalNotes: ''
    };
    drawerOpen = true;
  }

  function openEdit(s: UserProfile) {
    editingId = s.id;
    form = {
      username: s.username,
      password: '',
      fullName: s.fullName || '',
      email: s.email || '',
      grade: s.grade || 'Class 8',
      section: s.section || 'A',
      admissionNo: s.admissionNo || '',
      linkedStudentId: s.linkedStudentId || s.username,
      bloodGroup: s.bloodGroup || 'O+',
      guardianPhone: s.guardianPhone || '',
      medicalNotes: s.medicalNotes || ''
    };
    drawerOpen = true;
  }

  async function saveStudent(e: Event) {
    e.preventDefault();
    const err =
      (!editingId ? validateUsername(form.username) || validatePassword(form.password) : '') ||
      validateFullName(form.fullName) ||
      validateEmailOptional(form.email) ||
      validatePhoneDigits(form.guardianPhone, false);
    if (err) {
      showToast(err, true);
      return;
    }
    try {
      if (editingId) {
        await apiFetch(`/api/auth/users/${encodeURIComponent(editingId)}`, {
          method: 'PUT',
          body: JSON.stringify({
            fullName: form.fullName,
            email: form.email,
            grade: form.grade,
            section: form.section,
            admissionNo: form.admissionNo,
            linkedStudentId: form.linkedStudentId || form.username,
            bloodGroup: form.bloodGroup,
            guardianPhone: form.guardianPhone,
            medicalNotes: form.medicalNotes
          })
        });
        showToast('Student record updated');
      } else {
        await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            role: 'Student',
            linkedStudentId: form.linkedStudentId || form.username
          })
        });
        showToast('Student enrolled successfully');
      }
      drawerOpen = false;
      await loadStudents();
    } catch (err: any) {
      showToast(err.message, true);
    }
  }
</script>

<SchoolShell title="Students" eyebrow="Class 1–10 · Student Directory" allowedRoles={['Principal', 'Teacher', 'Staff']} onUser={loadStudents}>
  {#snippet children(user)}
    {@const isPrincipal = canAccess(user, 'Principal')}
    {@const canEdit = canAccess(user, 'Principal', 'Staff')}

    {#if loadError}
      <ErrorState message={loadError} onRetry={() => loadStudents()} />
    {/if}

    <section class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Enrolled</div><div class="kpi-value">{students.length}</div><div class="kpi-sub">Active Class 1–10 students</div></div>
      <div class="kpi-card"><div class="kpi-label">Filtered View</div><div class="kpi-value">{filtered.length}</div><div class="kpi-sub">{gradeFilter || 'All classes'}</div></div>
      <div class="kpi-card"><div class="kpi-label">Active Grades</div><div class="kpi-value">{distinctClasses}</div><div class="kpi-sub">CBSE academic batches</div></div>
    </section>

    <section class="card">
      <div class="card-header">
        <div>
          <h3>Student Directory</h3>
          <small>Search by name, admission number, class, or open 360° student profile</small>
        </div>
        <div class="chip-row">
          <input
            type="search"
            placeholder="Search students..."
            value={q}
            oninput={(e) => {
              q = (e.target as HTMLInputElement).value;
              pageNum = 1;
              loadStudents();
            }}
            style="min-width: 200px; width: auto;"
          />
          {#if isPrincipal}
            <button class="btn btn-sm desktop-only-tools" type="button" onclick={exportUdiseCsv}>UDISE+ CSV ↓</button>
            <button class="btn btn-soft btn-sm desktop-only-tools" type="button" onclick={() => (csvOpen = true)}>↑ CSV Import</button>
            <button class="btn btn-soft btn-sm desktop-only-tools" type="button" onclick={() => (promoteOpen = true)}>↑ Promote Batch</button>
            <button class="btn btn-soft btn-sm mobile-tools-btn" type="button" onclick={() => (toolsOpen = true)}>⋯ Tools</button>
          {/if}
          {#if canEdit}
            <button class="btn btn-primary btn-sm" type="button" onclick={openNew}>+ Enroll Student</button>
          {/if}
        </div>
      </div>

      <div class="chip-row chip-scroll" style="margin-bottom: 12px;">
        <button type="button" class={`chip ${!gradeFilter ? 'active' : ''}`} onclick={() => { gradeFilter = ''; pageNum = 1; }}>
          All ({students.length})
        </button>
        {#each GRADES as g}
          <button type="button" class={`chip ${gradeFilter === g ? 'active' : ''}`} onclick={() => { gradeFilter = g; pageNum = 1; }}>{g}</button>
        {/each}
      </div>

      <div class="table-wrap table-desktop">
        <table class="mob-cards">
          <thead><tr><th>Student</th><th>Admission #</th><th>Class &amp; Sec</th><th>Guardian &amp; Health</th><th>Actions</th></tr></thead>
          <tbody>
            {#if pagedStudents.length}
              {#each pagedStudents as s}
                {@const sid = s.linkedStudentId || s.username}
                <tr>
                  <td data-label="Student">
                    <div style="display: flex; align-items: center; gap: 10px;">
                      <Avatar name={s.fullName || s.username} />
                      <div><strong>{s.fullName}</strong><br /><small>{s.username} {s.email ? `· ${s.email}` : ''}</small></div>
                    </div>
                  </td>
                  <td data-label="Admission #"><code>{s.admissionNo || sid}</code></td>
                  <td data-label="Class"><span class="badge info">{s.grade || '—'}</span> {#if s.section}<span class="badge">Sec {s.section}</span>{/if}</td>
                  <td data-label="Guardian">
                    <small>{s.guardianPhone || '—'}</small><br />
                    <small>{s.bloodGroup ? `Blood: ${s.bloodGroup}` : ''} {s.medicalNotes ? `· ${s.medicalNotes}` : ''}</small>
                  </td>
                  <td>
                    <div class="chip-row">
                      <a class="btn btn-primary btn-sm" href={appHref(`/student-profile?id=${encodeURIComponent(sid)}`)}>360° Profile</a>
                      {#if isPrincipal}
                        <button class="btn btn-sm" type="button" onclick={() => openEdit(s)}>Edit</button>
                        <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteTarget = s)}>Remove</button>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            {:else}
              <tr><td colspan={5}><EmptyState title="No students found" hint="Adjust the class filter or enroll a new student." /></td></tr>
            {/if}
          </tbody>
        </table>
      </div>

      <div class="record-cards" aria-label="Student cards">
        {#if pagedStudents.length}
          {#each pagedStudents as s}
            {@const sid = s.linkedStudentId || s.username}
            <article class="record-card">
              <div class="record-card-head">
                <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
                  <Avatar name={s.fullName || s.username} />
                  <div style="min-width: 0;">
                    <strong class="record-card-title">{s.fullName}</strong>
                    <small class="record-card-sub"><code>{s.admissionNo || sid}</code></small>
                  </div>
                </div>
                <span class="badge info">{s.grade || '—'}</span>
              </div>
              <div class="record-card-fields">
                <div>
                  <span class="record-label">Section</span>
                  <span>{s.section || '—'}</span>
                </div>
                <div>
                  <span class="record-label">Guardian</span>
                  <span>{s.guardianPhone || '—'}</span>
                </div>
              </div>
              <div class="chip-row">
                <a class="btn btn-primary btn-sm" href={appHref(`/student-profile?id=${encodeURIComponent(sid)}`)}>360° Profile</a>
                {#if isPrincipal}
                  <button class="btn btn-sm" type="button" onclick={() => openEdit(s)}>Edit</button>
                  <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteTarget = s)}>Remove</button>
                {/if}
              </div>
            </article>
          {/each}
        {:else}
          <EmptyState title="No students found" hint="Adjust the class filter or enroll a new student." />
        {/if}
      </div>

      <div class="card-header" style="margin-top: 12px; margin-bottom: 0;">
        <small>Showing {pagedStudents.length} of {filtered.length} students</small>
        <div class="chip-row">
          <button class="btn btn-sm" type="button" disabled={pageNum <= 1} onclick={() => (pageNum -= 1)}>← Prev</button>
          <small>Page {pageNum} / {totalPages}</small>
          <button class="btn btn-sm" type="button" disabled={pageNum >= totalPages} onclick={() => (pageNum += 1)}>Next →</button>
        </div>
      </div>
    </section>

    <Drawer open={drawerOpen} title={editingId ? 'Edit Student' : 'Enroll Student'} onClose={() => (drawerOpen = false)}>
      <form onsubmit={saveStudent} class="list">
        {#if !editingId}
          <div class="form-row">
            <label class="field">Username<input required bind:value={form.username} /></label>
            <label class="field">Password<input required type="password" bind:value={form.password} /></label>
          </div>
        {/if}
        <div class="form-row">
          <label class="field">Full Name<input required bind:value={form.fullName} /></label>
          <label class="field">Email<input type="email" bind:value={form.email} /></label>
        </div>
        <div class="form-row">
          <label class="field">Class<select bind:value={form.grade}>{#each GRADES as g}<option value={g}>{g}</option>{/each}</select></label>
          <label class="field">Section<input bind:value={form.section} /></label>
        </div>
        <div class="form-row">
          <label class="field">Admission #<input bind:value={form.admissionNo} /></label>
          <label class="field">Student Key<input bind:value={form.linkedStudentId} placeholder="Defaults to username" /></label>
        </div>
        <div class="form-row">
          <label class="field">Blood Group<input bind:value={form.bloodGroup} /></label>
          <label class="field">Guardian Phone<input bind:value={form.guardianPhone} /></label>
        </div>
        <label class="field">Medical Notes<input bind:value={form.medicalNotes} /></label>
        <button class="btn btn-primary" type="submit">{editingId ? 'Save Changes' : 'Enroll Student'}</button>
      </form>
    </Drawer>

    <Drawer open={promoteOpen} title="Batch Class Promotion" onClose={() => (promoteOpen = false)}>
      <form
        class="list"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            const res = await apiFetch('/api/auth/users/promote', { method: 'POST', body: JSON.stringify({ fromGrade, toGrade }) });
            showToast(`Promoted ${res.updatedCount ?? 0} students from ${fromGrade} to ${toGrade}`);
            promoteOpen = false;
            loadStudents();
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <p><small>Promote all active students from one grade level to the next.</small></p>
        <div class="form-row">
          <label class="field">From Class<select bind:value={fromGrade}>{#each GRADES as g}<option value={g}>{g}</option>{/each}</select></label>
          <label class="field">To Class<select bind:value={toGrade}>{#each GRADES as g}<option value={g}>{g}</option>{/each}</select></label>
        </div>
        <button class="btn btn-primary" type="submit">Confirm Promotion</button>
      </form>
    </Drawer>

    <Drawer open={csvOpen} title="Bulk CSV Student Import" onClose={() => (csvOpen = false)}>
      <form onsubmit={importStudentCsv} class="list">
        <div class="chip-row" style="justify-content: space-between; align-items: center;">
          <small>Columns: <code>fullName,username,grade,section,admissionNo,guardianPhone,bloodGroup</code></small>
          <button class="btn btn-sm" type="button" onclick={downloadSampleStudentCsv}>Sample CSV ↓</button>
        </div>
        <label class="field">
          Upload .csv File
          <input
            type="file"
            accept=".csv,text/csv"
            onchange={async (e) => {
              const file = (e.target as HTMLInputElement).files?.[0];
              if (file) csvText = await file.text();
            }}
          />
        </label>
        <label class="field">
          CSV Data ({parseStudentCsv(csvText).length} valid rows detected)
          <textarea rows={7} bind:value={csvText}></textarea>
        </label>
        <small>Default portal password for imported accounts is <code>password123</code>.</small>
        <button class="btn btn-primary" type="submit" disabled={csvBusy}>
          {csvBusy ? 'Importing Students...' : `Import ${parseStudentCsv(csvText).length} Students`}
        </button>
      </form>
    </Drawer>

    <ConfirmDialog
      open={Boolean(deleteTarget)}
      title="Remove Student Account"
      message={deleteTarget ? `Remove ${deleteTarget.fullName} (${deleteTarget.grade || 'Student'}) from the directory?` : ''}
      confirmLabel="Remove Student"
      danger
      busy={deleteBusy}
      onConfirm={async () => {
        if (!deleteTarget) return;
        deleteBusy = true;
        try {
          await apiFetch(`/api/auth/users/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
          showToast('Student removed');
          deleteTarget = null;
          await loadStudents();
        } catch (err: any) {
          showToast(err.message, true);
        } finally {
          deleteBusy = false;
        }
      }}
      onCancel={() => (deleteTarget = null)}
    />

    <Drawer open={toolsOpen} title="Directory Tools & Bulk Actions" onClose={() => (toolsOpen = false)}>
      <div class="list">
        <button class="btn" type="button" onclick={() => { toolsOpen = false; exportUdiseCsv(); }}>Export UDISE+ Student CSV ↓</button>
        <button class="btn btn-soft" type="button" onclick={() => { toolsOpen = false; csvOpen = true; }}>↑ Bulk CSV Import Students</button>
        <button class="btn btn-soft" type="button" onclick={() => { toolsOpen = false; promoteOpen = true; }}>↑ Promote Class Batch</button>
      </div>
    </Drawer>
  {/snippet}
</SchoolShell>

<style>
  .record-cards {
    display: none;
    flex-direction: column;
    gap: 0.625rem;
  }
  .record-card {
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface);
    padding: 0.75rem 0.875rem;
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  .record-card-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.625rem;
  }
  .record-card-title {
    display: block;
    color: var(--text-strong);
    font-size: 0.9rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .record-card-sub {
    color: var(--muted);
    font-size: 0.76rem;
  }
  .record-card-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--border);
    font-size: 0.82rem;
    color: var(--text);
  }
  .record-label {
    display: block;
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--muted);
  }
  @media (max-width: 767px) {
    .table-desktop {
      display: none;
    }
    .record-cards {
      display: flex;
    }
  }
</style>

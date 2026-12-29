<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Avatar from '#lib/components/Avatar.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, canAccess, getChildIds, showToast, type UserProfile } from '#lib/school.svelte';
  import { validateEmailOptional, validateFullName, validatePassword, validatePhoneDigits, validateUsername } from '#lib/validation';

  let deleteTarget = $state<UserProfile | null>(null);
  let deleteBusy = $state(false);

  let loading = $state(true);
  let loadError = $state('');
  let parents = $state<UserProfile[]>([]);
  let students = $state<UserProfile[]>([]);
  let q = $state('');
  let pageNum = $state(1);
  const perPage = 15;

  let drawerOpen = $state(false);
  let editingId = $state<number | null>(null);
  let form = $state({
    username: '',
    password: 'password123',
    fullName: '',
    email: '',
    guardianPhone: '',
    linkedStudentIdsText: ''
  });

  async function loadAll() {
    loading = true;
    loadError = '';
    try {
      const qs = new URLSearchParams({ role: 'Parent' });
      if (q.trim()) qs.set('q', q.trim());
      const [pRes, sRes] = await Promise.all([apiFetch(`/api/auth/users?${qs.toString()}`), apiFetch('/api/auth/users?role=Student')]);
      parents = pRes.users || [];
      students = sRes.users || [];
      pageNum = 1;
    } catch (err: any) {
      loadError = err?.message || 'Could not load parent accounts';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  const totalPages = $derived(Math.max(1, Math.ceil(parents.length / perPage)));
  const pagedParents = $derived(parents.slice((pageNum - 1) * perPage, pageNum * perPage));
  const studentById = $derived(new Map(students.flatMap((s) => [[s.linkedStudentId, s], [s.username, s]])));

  function openNew() {
    editingId = null;
    form = { username: '', password: 'password123', fullName: '', email: '', guardianPhone: '+91-98490-50000', linkedStudentIdsText: students[0]?.linkedStudentId || '' };
    drawerOpen = true;
  }

  function openEdit(p: UserProfile) {
    editingId = p.id;
    form = { username: p.username, password: '', fullName: p.fullName || '', email: p.email || '', guardianPhone: p.guardianPhone || '', linkedStudentIdsText: getChildIds(p).join(', ') };
    drawerOpen = true;
  }

  async function saveParent(e: Event) {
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
    const ids = form.linkedStudentIdsText.split(',').map((s) => s.trim()).filter(Boolean);
    try {
      if (editingId) {
        await apiFetch(`/api/auth/users/${encodeURIComponent(editingId)}`, {
          method: 'PUT',
          body: JSON.stringify({ fullName: form.fullName, email: form.email, guardianPhone: form.guardianPhone, linkedStudentId: ids[0] || '', linkedStudentIds: ids })
        });
        showToast('Parent updated');
      } else {
        await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ username: form.username, password: form.password, fullName: form.fullName, email: form.email, role: 'Parent', guardianPhone: form.guardianPhone, linkedStudentId: ids[0] || '', linkedStudentIds: ids })
        });
        showToast('Parent account created');
      }
      drawerOpen = false;
      await loadAll();
    } catch (err: any) {
      showToast(err.message, true);
    }
  }
</script>

<SchoolShell title="Parents & Guardians" eyebrow="Family Accounts · Student Linking" allowedRoles={['Principal', 'Teacher', 'Staff']} onUser={loadAll}>
  {#snippet children(user)}
    {@const isPrincipal = canAccess(user, 'Principal')}

    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadAll()} />
    {/if}

    <section class="card">
      <div class="card-header">
        <div><h3>Parents &amp; Linked Children ({parents.length})</h3><small>Supports multi-child family linking (siblings share one parent login)</small></div>
        <div class="chip-row">
          <input type="search" placeholder="Search parents..." value={q} oninput={(e) => { q = (e.target as HTMLInputElement).value; loadAll(); }} style="width: auto;" />
          {#if isPrincipal}<button class="btn btn-primary btn-sm" type="button" onclick={openNew}>+ Add Parent</button>{/if}
        </div>
      </div>

      {#if pagedParents.length}
      <div class="table-wrap table-desktop">
        <table>
          <thead><tr><th>Parent / Guardian</th><th>Contact</th><th>Linked Children</th>{#if isPrincipal}<th>Actions</th>{/if}</tr></thead>
          <tbody>
            {#each pagedParents as p}
              {@const ids = getChildIds(p)}
              <tr>
                <td>
                  <div style="display: flex; align-items: center; gap: 10px;">
                    <Avatar name={p.fullName || p.username} />
                    <div><strong>{p.fullName}</strong><br /><small>{p.username}</small></div>
                  </div>
                </td>
                <td><small>{p.email || '—'}</small><br /><small>{p.guardianPhone || '—'}</small></td>
                <td>
                  <div class="chip-row">
                    {#if ids.length}
                      {#each ids as cid}
                        {@const st = studentById.get(cid)}
                        <a class="badge info" href={appHref(`/student-profile?id=${encodeURIComponent(cid)}`)}>
                          {st ? `${st.fullName} (${st.grade})` : cid}
                        </a>
                      {/each}
                    {:else}
                      <small>No children linked</small>
                    {/if}
                  </div>
                </td>
                {#if isPrincipal}
                  <td>
                    <div class="chip-row">
                      <button class="btn btn-sm" type="button" onclick={() => openEdit(p)}>Edit</button>
                      <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteTarget = p)}>Remove</button>
                    </div>
                  </td>
                {/if}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <div class="record-cards" aria-label="Parent cards">
        {#each pagedParents as p}
          {@const ids = getChildIds(p)}
          <article class="record-card">
            <div class="record-card-head">
              <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
                <Avatar name={p.fullName || p.username} />
                <div style="min-width: 0;">
                  <strong class="record-card-title">{p.fullName}</strong>
                  <small class="record-card-sub">{p.username}</small>
                </div>
              </div>
              <span class={`badge ${ids.length ? 'good' : 'warn'}`}>{ids.length ? `${ids.length} linked` : 'Unlinked'}</span>
            </div>
            <div class="record-card-fields">
              <div>
                <span class="record-label">Phone</span>
                <span>{p.guardianPhone || '—'}</span>
              </div>
              <div>
                <span class="record-label">Email</span>
                <span style="word-break: break-all;">{p.email || '—'}</span>
              </div>
            </div>
            {#if ids.length}
              <div class="chip-row">
                {#each ids as cid}
                  {@const st = studentById.get(cid)}
                  <a class="badge info" href={appHref(`/student-profile?id=${encodeURIComponent(cid)}`)}>
                    {st ? `${st.fullName} (${st.grade})` : cid}
                  </a>
                {/each}
              </div>
            {/if}
            {#if isPrincipal}
              <div class="chip-row">
                <button class="btn btn-sm" type="button" onclick={() => openEdit(p)}>Edit</button>
                <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteTarget = p)}>Remove</button>
              </div>
            {/if}
          </article>
        {/each}
      </div>
      {:else if !loading}
        <EmptyState title="No parents found" hint="Add a parent account or clear the search to see family accounts." />
      {/if}

      {#if totalPages > 1}
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 12px; gap: 8px; flex-wrap: wrap;">
          <small>Page {pageNum} of {totalPages} ({parents.length} parents)</small>
          <div class="chip-row">
            <button class="btn btn-sm" type="button" disabled={pageNum <= 1} onclick={() => (pageNum = Math.max(1, pageNum - 1))}>Prev</button>
            <button class="btn btn-sm" type="button" disabled={pageNum >= totalPages} onclick={() => (pageNum = Math.min(totalPages, pageNum + 1))}>Next</button>
          </div>
        </div>
      {/if}
    </section>

    <Drawer open={drawerOpen} title={editingId ? 'Edit Parent Account' : 'Create Parent Account'} onClose={() => (drawerOpen = false)}>
      <form onsubmit={saveParent} class="list">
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
        <label class="field">Phone<input bind:value={form.guardianPhone} /></label>
        <label class="field">Linked Student IDs (comma separated)<input bind:value={form.linkedStudentIdsText} placeholder="e.g. STU-901, STU-602" /></label>
        <button class="btn btn-primary" type="submit">{editingId ? 'Save Parent' : 'Create Parent'}</button>
      </form>
    </Drawer>

    <ConfirmDialog
      open={Boolean(deleteTarget)}
      title="Remove Parent Account"
      message={deleteTarget ? `Remove parent account for ${deleteTarget.fullName}?` : ''}
      confirmLabel="Remove"
      danger
      busy={deleteBusy}
      onConfirm={async () => {
        if (!deleteTarget) return;
        deleteBusy = true;
        try {
          await apiFetch(`/api/auth/users/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
          showToast('Parent removed');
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

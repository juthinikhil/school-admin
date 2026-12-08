<script lang="ts">
  import { goto } from '$app/navigation';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Avatar from '#lib/components/Avatar.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import { ALL_ROLES, apiFetch, appHref, getLandingPage, getToken, setSession, showToast, type Role, type UserProfile } from '#lib/school.svelte';

  let deleteTarget = $state<UserProfile | null>(null);
  let deleteBusy = $state(false);

  let roleFilter = $state('');
  let users = $state<UserProfile[]>([]);
  let audit = $state<any[]>([]);
  let drawerOpen = $state(false);
  let editingId = $state<number | null>(null);
  let form = $state({
    username: '',
    password: 'password123',
    fullName: '',
    email: '',
    role: 'Teacher' as Role,
    grade: '',
    linkedStudentId: ''
  });

  async function loadAll() {
    try {
      const qs = roleFilter ? `?role=${encodeURIComponent(roleFilter)}` : '';
      const [uRes, aRes] = await Promise.all([apiFetch(`/api/auth/users${qs}`), apiFetch('/api/auth/audit').catch(() => ({ logs: [] }))]);
      users = uRes.users || [];
      audit = aRes.logs || [];
    } catch (err: any) {
      showToast(err.message, true);
    }
  }

  function openNew() {
    editingId = null;
    form = { username: '', password: 'password123', fullName: '', email: '', role: (roleFilter as Role) || 'Teacher', grade: '', linkedStudentId: '' };
    drawerOpen = true;
  }

  function openEdit(u: UserProfile) {
    editingId = u.id;
    form = { username: u.username, password: '', fullName: u.fullName || '', email: u.email || '', role: u.role, grade: u.grade || '', linkedStudentId: u.linkedStudentId || '' };
    drawerOpen = true;
  }

  async function saveUser(e: Event) {
    e.preventDefault();
    try {
      if (editingId) {
        await apiFetch(`/api/auth/users/${encodeURIComponent(editingId)}`, {
          method: 'PUT',
          body: JSON.stringify({ fullName: form.fullName, email: form.email, role: form.role, grade: form.grade, linkedStudentId: form.linkedStudentId })
        });
        showToast('Account updated');
      } else {
        await apiFetch('/api/auth/register', { method: 'POST', body: JSON.stringify(form) });
        showToast('Account created');
      }
      drawerOpen = false;
      await loadAll();
    } catch (err: any) {
      showToast(err.message, true);
    }
  }

  async function impersonate(u: UserProfile) {
    try {
      const res = await apiFetch('/api/auth/impersonate', { method: 'POST', body: JSON.stringify({ username: u.username }) });
      const profile = res.profile || res.user;
      setSession(res.token, profile);
      showToast(`Switched view to ${profile.role}: ${profile.fullName}`);
      goto(appHref(getLandingPage(profile)));
    } catch (err: any) {
      showToast(err.message, true);
    }
  }

  const jwtClaims = $derived.by(() => {
    const token = getToken();
    try {
      if (token && token.includes('.')) return JSON.stringify(JSON.parse(atob(token.split('.')[1])), null, 2);
    } catch {}
    return '';
  });
</script>

<SchoolShell title="School Logins & Passwords" eyebrow="Principal Access · Manage School Accounts" allowedRoles={['Principal']} onUser={loadAll}>
  {#snippet children(user)}
    <section class="card">
      <div class="card-header">
        <div><h3>School Accounts ({users.length})</h3><small>All 6 school roles · Principal can create, edit, remove, or preview any login</small></div>
        <button class="btn btn-primary btn-sm" type="button" onclick={openNew}>+ Create Login Account</button>
      </div>

      <div class="chip-row" style="margin-bottom: 12px;">
        <button type="button" class={`chip ${!roleFilter ? 'active' : ''}`} onclick={() => { roleFilter = ''; loadAll(); }}>All Roles</button>
        {#each ALL_ROLES as r}
          <button type="button" class={`chip ${roleFilter === r ? 'active' : ''}`} onclick={() => { roleFilter = r; loadAll(); }}>{r}</button>
        {/each}
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>User</th><th>Role</th><th>Class / Scope</th><th>Actions</th></tr></thead>
          <tbody>
            {#each users as u}
              <tr>
                <td>
                  <div style="display: flex; align-items: center; gap: 10px;">
                    <Avatar name={u.fullName || u.username} />
                    <div><strong>{u.fullName}</strong><br /><small><code>{u.username}</code> {u.email ? `· ${u.email}` : ''}</small></div>
                  </div>
                </td>
                <td><span class="badge info">{u.role}</span></td>
                <td><small>{u.grade || u.homeroomClass || u.linkedStudentId || 'Campus'}</small></td>
                <td>
                  <div class="chip-row">
                    <button class="btn btn-soft btn-sm" type="button" onclick={() => impersonate(u)}>View As</button>
                    <button class="btn btn-sm" type="button" onclick={() => openEdit(u)}>Edit</button>
                    {#if u.username !== user.username}
                      <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteTarget = u)}>Delete</button>
                    {/if}
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>

    <div class="two-col">
      <section class="card">
        <div class="card-header"><h3>Login Activity Log</h3></div>
        <div class="list">
          {#if audit.length}
            {#each audit.slice(0, 12) as a}
              <div class="list-item">
                <div><strong>{a.action}</strong> · <code>{a.username || a.actor}</code><small>{a.details || a.createdAt || ''}</small></div>
                <span class="badge">{a.role || 'auth'}</span>
              </div>
            {/each}
          {:else}
            <p><small>No recent auth events.</small></p>
          {/if}
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h3>Current Login Session Details</h3></div>
        <pre style="margin: 0; overflow-x: auto; font-size: 12px;">{jwtClaims || 'No decoded JWT payload'}</pre>
      </section>
    </div>

    <Drawer open={drawerOpen} title={editingId ? 'Edit Account' : 'Create Account'} onClose={() => (drawerOpen = false)}>
      <form onsubmit={saveUser} class="list">
        {#if !editingId}
          <div class="form-row">
            <label class="field">Username<input required bind:value={form.username} /></label>
            <label class="field">Password<input required type="password" bind:value={form.password} /></label>
          </div>
        {/if}
        <div class="form-row">
          <label class="field">Full Name<input required bind:value={form.fullName} /></label>
          <label class="field">Role<select bind:value={form.role}>{#each ALL_ROLES as r}<option value={r}>{r}</option>{/each}</select></label>
        </div>
        <div class="form-row">
          <label class="field">Email<input type="email" bind:value={form.email} /></label>
          <label class="field">Class / Grade<input bind:value={form.grade} placeholder="Class 8" /></label>
        </div>
        <label class="field">Linked Student ID (optional)<input bind:value={form.linkedStudentId} /></label>
        <button class="btn btn-primary" type="submit">{editingId ? 'Save Changes' : 'Create Account'}</button>
      </form>
    </Drawer>

    <ConfirmDialog
      open={Boolean(deleteTarget)}
      title="Delete Account"
      message={deleteTarget ? `Permanently delete account ${deleteTarget.username} (${deleteTarget.role})?` : ''}
      confirmLabel="Delete Account"
      danger
      busy={deleteBusy}
      onConfirm={async () => {
        if (!deleteTarget) return;
        deleteBusy = true;
        try {
          await apiFetch(`/api/auth/users/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
          showToast('Account removed');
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

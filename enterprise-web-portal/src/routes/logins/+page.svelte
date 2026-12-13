<script lang="ts">
  import { goto } from '$app/navigation';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Avatar from '#lib/components/Avatar.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { ALL_ROLES, ROLE_META, apiFetch, appHref, getLandingPage, getToken, setSession, showToast, type Role, type UserProfile } from '#lib/school.svelte';
  import {
    getRoleFieldPolicy,
    validateEmailOptional,
    validateFullName,
    validatePassword,
    validateStudentIdOptional,
    validateUsername
  } from '#lib/validation';

  let deleteTarget = $state<UserProfile | null>(null);
  let deleteBusy = $state(false);

  let loading = $state(true);
  let loadError = $state('');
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
    loading = true;
    loadError = '';
    try {
      const qs = roleFilter ? `?role=${encodeURIComponent(roleFilter)}` : '';
      const [uRes, aRes] = await Promise.all([apiFetch(`/api/auth/users${qs}`), apiFetch('/api/auth/audit').catch(() => ({ logs: [] }))]);
      users = uRes.users || [];
      audit = aRes.logs || [];
    } catch (err: any) {
      loadError = err?.message || 'Could not load school accounts';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  const formPolicy = $derived(getRoleFieldPolicy(form.role));

  function handleFormRoleChange(nextRole: Role) {
    const pol = getRoleFieldPolicy(nextRole);
    form = {
      ...form,
      role: nextRole,
      grade: pol.gradeDisabled
        ? (pol.gradeFixedValue ?? '')
        : (nextRole === 'Student' && ['Administration', 'Accounts & Fees', 'School Office & Library', ''].includes(form.grade)
            ? 'Class 8'
            : (['Administration', 'Accounts & Fees', 'School Office & Library'].includes(form.grade) ? '' : form.grade)),
      linkedStudentId: pol.studentIdDisabled ? '' : form.linkedStudentId
    };
  }

  function openNew() {
    editingId = null;
    const initRole = (roleFilter as Role) || 'Teacher';
    const pol = getRoleFieldPolicy(initRole);
    form = {
      username: '',
      password: 'password123',
      fullName: '',
      email: '',
      role: initRole,
      grade: pol.gradeDisabled ? (pol.gradeFixedValue ?? '') : (initRole === 'Student' ? 'Class 8' : ''),
      linkedStudentId: ''
    };
    drawerOpen = true;
  }

  function openEdit(u: UserProfile) {
    editingId = u.id;
    const pol = getRoleFieldPolicy(u.role);
    form = {
      username: u.username,
      password: '',
      fullName: u.fullName || '',
      email: u.email || '',
      role: u.role,
      grade: pol.gradeDisabled ? (pol.gradeFixedValue ?? '') : (u.grade || ''),
      linkedStudentId: pol.studentIdDisabled ? '' : (u.linkedStudentId || '')
    };
    drawerOpen = true;
  }

  async function saveUser(e: Event) {
    e.preventDefault();
    const nameErr = validateFullName(form.fullName);
    const userErr = editingId ? '' : validateUsername(form.username);
    const passErr = editingId ? '' : validatePassword(form.password, { minLength: 6 });
    const emailErr = validateEmailOptional(form.email);
    const sidErr = formPolicy.studentIdDisabled ? '' : validateStudentIdOptional(form.linkedStudentId, formPolicy.studentIdRequired);
    if (nameErr || userErr || passErr || emailErr || sidErr) {
      showToast(nameErr || userErr || passErr || emailErr || sidErr, true);
      return;
    }
    if (!formPolicy.gradeDisabled && formPolicy.gradeRequired && !form.grade.trim()) {
      showToast(`${formPolicy.gradeLabel} is required for ${form.role}.`, true);
      return;
    }
    const payload = {
      ...form,
      username: form.username.trim().toLowerCase(),
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      grade: formPolicy.gradeDisabled ? (formPolicy.gradeFixedValue ?? '') : form.grade.trim(),
      linkedStudentId: formPolicy.studentIdDisabled ? '' : form.linkedStudentId.trim()
    };
    try {
      if (editingId) {
        await apiFetch(`/api/auth/users/${encodeURIComponent(editingId)}`, {
          method: 'PUT',
          body: JSON.stringify({ fullName: payload.fullName, email: payload.email, role: payload.role, grade: payload.grade, linkedStudentId: payload.linkedStudentId })
        });
        showToast('Account updated');
      } else {
        await apiFetch('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) });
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
    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadAll()} />
    {/if}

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

      {#if users.length}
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
      {:else if !loading}
        <EmptyState title="No accounts found" hint="Create a login account or clear the role filter to see school accounts." />
      {/if}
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
          {:else if !loading}
            <EmptyState title="No recent auth events" hint="Logins and account changes will be recorded here." />
          {/if}
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h3>Current Login Session Details</h3></div>
        <pre style="margin: 0; overflow-x: auto; font-size: 12px;">{jwtClaims || 'No decoded JWT payload'}</pre>
      </section>
    </div>

    <Drawer open={drawerOpen} title={editingId ? 'Edit Account' : 'Create Account'} onClose={() => (drawerOpen = false)}>
      <form onsubmit={saveUser} novalidate class="list">
        {#if !editingId}
          <div class="form-row">
            <label class="field">
              Username
              <input required bind:value={form.username} placeholder="e.g. kavya.teacher" />
              <span class="field-hint">a–z, 0–9, ., _, - only</span>
            </label>
            <label class="field">
              Password
              <input required type="password" minlength={6} bind:value={form.password} />
              <span class="field-hint">Minimum 6 characters</span>
            </label>
          </div>
        {/if}
        <div class="form-row">
          <label class="field">Full Name<input required bind:value={form.fullName} placeholder="e.g. Smt. Kavya Rao" /></label>
          <label class="field">
            Role
            <select value={form.role} onchange={(e) => handleFormRoleChange((e.target as HTMLSelectElement).value as Role)}>
              {#each ALL_ROLES as r}<option value={r}>{ROLE_META[r].label}</option>{/each}
            </select>
          </label>
        </div>
        <div class="form-row">
          <label class="field">Email<input type="email" bind:value={form.email} placeholder="name@school.edu" /></label>
          <label class="field">
            {formPolicy.gradeLabel}
            <input
              bind:value={form.grade}
              disabled={formPolicy.gradeDisabled}
              required={!formPolicy.gradeDisabled && formPolicy.gradeRequired}
              placeholder={formPolicy.gradePlaceholder}
            />
            <span class="field-hint">{formPolicy.gradeHint}</span>
          </label>
        </div>
        <label class="field">
          {formPolicy.studentIdLabel}
          <input
            bind:value={form.linkedStudentId}
            disabled={formPolicy.studentIdDisabled}
            required={!formPolicy.studentIdDisabled && formPolicy.studentIdRequired}
            placeholder={formPolicy.studentIdPlaceholder}
          />
          <span class="field-hint">{formPolicy.studentIdHint}</span>
        </label>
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

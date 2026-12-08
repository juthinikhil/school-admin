<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Avatar from '#lib/components/Avatar.svelte';
  import { apiFetch, appHref, applyTheme, canAccess, getChildIds, getTheme, showToast } from '#lib/school.svelte';

  let theme = $state<'light' | 'dark'>(getTheme());
  let currentPassword = $state('');
  let newPassword = $state('');
  let saving = $state(false);

  function toggleTheme(next: 'light' | 'dark') {
    theme = next;
    applyTheme(next);
    showToast(`Switched to ${next} theme`);
  }

  async function changePassword(e: Event) {
    e.preventDefault();
    saving = true;
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      currentPassword = '';
      newPassword = '';
      showToast('Password updated successfully');
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      saving = false;
    }
  }
</script>

<SchoolShell title="Profile & Settings" eyebrow="Security · Theme · Linked Students">
  {#snippet children(user)}
    {@const isPrincipal = canAccess(user, 'Principal')}
    {@const childIds = getChildIds(user)}

    <div class="two-col">
      <section class="card">
        <div class="card-header">
          <h3>Active Session Profile</h3>
          <span class="badge info">{user.role}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 14px; margin-bottom: 16px;">
          <Avatar name={user.fullName || user.username} />
          <div>
            <strong style="font-size: 16px;">{user.fullName}</strong><br />
            <small>Username: <code>{user.username}</code> {user.email ? `· ${user.email}` : ''}</small>
          </div>
        </div>

        <div class="list" style="margin-bottom: 16px;">
          <div class="list-item"><span>Campus Branch</span><span class="badge info">{user.campusId || 'CAMPUS-MAIN'}</span></div>
          {#if user.grade}<div class="list-item"><span>Class</span><strong>{user.grade} {user.section || ''}</strong></div>{/if}
          {#if user.homeroomClass}<div class="list-item"><span>Homeroom</span><strong>{user.homeroomClass}</strong></div>{/if}
          {#if childIds.length > 0}
            <div class="list-item">
              <span>Linked Children</span>
              <div class="chip-row">
                {#each childIds as cid}
                  <a class="badge info" href={appHref(`/student-profile?id=${encodeURIComponent(cid)}`)}>{cid}</a>
                {/each}
              </div>
            </div>
          {/if}
        </div>

        <div class="card-header">
          <h4>Appearance</h4>
          <div class="chip-row">
            <button type="button" class={`chip ${theme === 'light' ? 'active' : ''}`} onclick={() => toggleTheme('light')}>☀ Light Paper</button>
            <button type="button" class={`chip ${theme === 'dark' ? 'active' : ''}`} onclick={() => toggleTheme('dark')}>☾ Dark Ink</button>
          </div>
        </div>

        {#if isPrincipal}
          <div style="margin-top: 14px;">
            <h4>Principal Platform Tools</h4>
            <div class="chip-row">
              <a class="btn btn-primary btn-sm" href={appHref('/logins')}>Open Logins &amp; RBAC</a>
              <a class="btn btn-soft btn-sm" href={typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:8282` : 'http://localhost:8282'} target="_blank" rel="noreferrer">Workflow Studio (:8282) ↗</a>
              <a class="btn btn-soft btn-sm" href={typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:8181` : 'http://localhost:8181'} target="_blank" rel="noreferrer">Swagger API Hub (:8181) ↗</a>
            </div>
          </div>
        {/if}
      </section>

      <section class="card">
        <div class="card-header"><h3>Change Password</h3></div>
        <form onsubmit={changePassword} class="list">
          <label class="field">Current Password<input required type="password" bind:value={currentPassword} /></label>
          <label class="field">New Password (min 6 chars)<input required minlength={6} type="password" bind:value={newPassword} /></label>
          <button class="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Updating...' : 'Update Password'}</button>
        </form>
      </section>
    </div>
  {/snippet}
</SchoolShell>

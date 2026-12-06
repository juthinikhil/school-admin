<script lang="ts">
  import SchoolShell from '$lib/components/SchoolShell.svelte';
  import Drawer from '$lib/components/Drawer.svelte';
  import { apiFetch, canAccess, showToast, type UserProfile } from '$lib/school.svelte';

  let tab = $state<'notices' | 'messages'>('notices');
  let notices = $state<any[]>([]);
  let messages = $state<any[]>([]);
  let users = $state<UserProfile[]>([]);

  let noticeOpen = $state(false);
  let noticeForm = $state({ title: '', target: 'All', message: '' });

  let msgOpen = $state(false);
  let msgForm = $state({ recipientUsername: '', recipientRole: 'Teacher', subject: '', body: '' });

  async function loadAll(u?: UserProfile) {
    try {
      const [nRes, mRes, uRes] = await Promise.all([
        apiFetch('/api/comms/notices'),
        apiFetch('/api/comms/messages'),
        apiFetch('/api/auth/users').catch(() => ({ users: [] }))
      ]);
      notices = nRes.notices || [];
      messages = mRes.messages || [];
      const uList = (uRes.users || []).filter((x: UserProfile) => x.username !== u?.username);
      users = uList;
      if (!msgForm.recipientUsername && uList[0]) {
        msgForm.recipientUsername = uList[0].username;
        msgForm.recipientRole = uList[0].role;
      }
    } catch (err: any) {
      showToast(err.message, true);
    }
  }
</script>

<SchoolShell title="Notices & Messages" eyebrow="School Announcements · Direct Inbox" onUser={loadAll}>
  {#snippet children(user)}
    {@const canPostNotice = canAccess(user, 'Principal', 'Teacher', 'Staff')}
    {@const canDeleteNotice = canAccess(user, 'Principal', 'Teacher')}

    <section class="card">
      <div class="card-header">
        <div class="tabs" style="margin-bottom: 0; border-bottom: none; width: auto;">
          <button type="button" class={`tab-btn ${tab === 'notices' ? 'active' : ''}`} onclick={() => (tab = 'notices')}>Notice Board ({notices.length})</button>
          <button type="button" class={`tab-btn ${tab === 'messages' ? 'active' : ''}`} onclick={() => (tab = 'messages')}>Direct Messages ({messages.length})</button>
        </div>
        <div class="chip-row">
          {#if canPostNotice}<button class="btn btn-soft btn-sm" type="button" onclick={() => (noticeOpen = true)}>+ Post Notice</button>{/if}
          <button class="btn btn-primary btn-sm" type="button" onclick={() => (msgOpen = true)}>+ Send Message</button>
        </div>
      </div>

      {#if tab === 'notices'}
        <div class="list">
          {#if notices.length}
            {#each notices as n}
              <div class="list-item" style="align-items: flex-start;">
                <div>
                  <strong>{n.title}</strong> <span class="badge info">{n.target || 'All'}</span>
                  <div style="margin-top: 4px;">{n.message}</div>
                  <small>Posted by {n.author || 'Admin'} · {n.date || ''}</small>
                </div>
                {#if canDeleteNotice}
                  <button class="btn btn-danger btn-sm" type="button" onclick={async () => { await apiFetch(`/api/comms/notices/${encodeURIComponent(n.id)}`, { method: 'DELETE' }); showToast('Notice deleted'); loadAll(user); }}>
                    Delete
                  </button>
                {/if}
              </div>
            {/each}
          {:else}
            <p><small>No notices posted yet.</small></p>
          {/if}
        </div>
      {:else}
        <div class="list">
          {#if messages.length}
            {#each messages as m}
              <div class="list-item" style="align-items: flex-start;">
                <div>
                  <strong>{m.subject}</strong>
                  <div style="margin-top: 4px;">{m.body}</div>
                  <small>From <code>{m.senderUsername}</code> ({m.senderRole}) → To <code>{m.recipientUsername}</code> ({m.recipientRole})</small>
                </div>
                <span class="badge info">{m.senderUsername === user.username ? 'Sent' : 'Inbox'}</span>
              </div>
            {/each}
          {:else}
            <p><small>No direct messages in your inbox.</small></p>
          {/if}
        </div>
      {/if}
    </section>

    <Drawer open={noticeOpen} title="Publish School Notice" onClose={() => (noticeOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); await apiFetch('/api/comms/notices', { method: 'POST', body: JSON.stringify(noticeForm) }); noticeOpen = false; noticeForm = { title: '', target: 'All', message: '' }; showToast('Notice published'); loadAll(user); }}>
        <label class="field">Headline<input required bind:value={noticeForm.title} /></label>
        <label class="field">
          Target Audience
          <select bind:value={noticeForm.target}>
            <option value="All">All Campus</option>
            <option value="Parents">Parents</option>
            <option value="Teachers">Teachers</option>
            <option value="Students">Students</option>
          </select>
        </label>
        <label class="field">Announcement Details<textarea required rows={4} bind:value={noticeForm.message}></textarea></label>
        <button class="btn btn-primary" type="submit">Publish Notice</button>
      </form>
    </Drawer>

    <Drawer open={msgOpen} title="Compose Direct Message" onClose={() => (msgOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); await apiFetch('/api/comms/messages', { method: 'POST', body: JSON.stringify(msgForm) }); msgOpen = false; msgForm = { ...msgForm, subject: '', body: '' }; showToast('Message sent'); loadAll(user); }}>
        <label class="field">
          Recipient
          {#if users.length}
            <select
              value={msgForm.recipientUsername}
              onchange={(e) => {
                const un = (e.target as HTMLSelectElement).value;
                const found = users.find((x) => x.username === un);
                msgForm.recipientUsername = un;
                if (found) msgForm.recipientRole = found.role;
              }}
            >
              {#each users as u}<option value={u.username}>{u.fullName} ({u.role})</option>{/each}
            </select>
          {:else}
            <input required bind:value={msgForm.recipientUsername} placeholder="Recipient username" />
          {/if}
        </label>
        <label class="field">Subject<input required bind:value={msgForm.subject} /></label>
        <label class="field">Message<textarea required rows={4} bind:value={msgForm.body}></textarea></label>
        <button class="btn btn-primary" type="submit">Send Message</button>
      </form>
    </Drawer>
  {/snippet}
</SchoolShell>

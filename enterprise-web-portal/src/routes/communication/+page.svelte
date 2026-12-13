<script lang="ts">
  import { page } from '$app/state';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, canAccess, showToast, type UserProfile } from '#lib/school.svelte';

  let tab = $state<'notices' | 'messages' | 'alerts'>('notices');
  let loading = $state(true);
  let loadError = $state('');
  let notices = $state<any[]>([]);
  let messages = $state<any[]>([]);
  let users = $state<UserProfile[]>([]);
  let deliveries = $state<any[]>([]);
  let deliverySum = $state({ sent: 0, sandbox: 0, failed: 0, skipped: 0 });
  let channels = $state<Record<string, any>>({});
  let rules = $state<any[]>([]);
  let runningRule = $state('');

  $effect(() => {
    const t = page.url.searchParams.get('tab');
    if (t === 'notices' || t === 'messages' || t === 'alerts') tab = t;
  });

  let noticeOpen = $state(false);
  let noticeForm = $state({ title: '', target: 'All', message: '' });

  let msgOpen = $state(false);
  let msgForm = $state({ recipientUsername: '', recipientRole: 'Teacher', subject: '', body: '' });

  let alertOpen = $state(false);
  let alertForm = $state({
    title: '',
    message: '',
    targetRole: 'Parent',
    studentId: '',
    chInApp: true,
    chEmail: true,
    chWhatsapp: true,
    chSms: true
  });

  let cfgOpen = $state(false);
  let cfgChannel = $state<'email' | 'whatsapp' | 'sms'>('email');
  let cfgEnabled = $state(true);
  let cfgProvider = $state('smtp');
  let cfgFields = $state<Record<string, any>>({});
  let testRecipient = $state('');
  let testing = $state(false);

  async function loadAll(u?: UserProfile) {
    loading = true;
    loadError = '';
    try {
      const canAlerts = u ? canAccess(u, 'Principal', 'Teacher', 'Staff', 'Accountant') : false;
      const [nRes, mRes, uRes, dRes, cRes, rRes] = await Promise.all([
        apiFetch('/api/comms/notices'),
        apiFetch('/api/comms/messages'),
        apiFetch('/api/auth/users').catch(() => ({ users: [] })),
        canAlerts ? apiFetch('/api/notify/deliveries').catch(() => ({ deliveries: [], summary: {} })) : Promise.resolve({ deliveries: [], summary: {} }),
        canAlerts ? apiFetch('/api/notify/channels/config').catch(() => ({ channels: {} })) : Promise.resolve({ channels: {} }),
        canAlerts ? apiFetch('/api/notify/automation/rules').catch(() => ({ rules: [] })) : Promise.resolve({ rules: [] })
      ]);
      notices = nRes.notices || [];
      messages = mRes.messages || [];
      deliveries = dRes.deliveries || [];
      deliverySum = dRes.summary || { sent: 0, sandbox: 0, failed: 0, skipped: 0 };
      channels = cRes.channels || {};
      rules = rRes.rules || [];
      const uList = (uRes.users || []).filter((x: UserProfile) => x.username !== u?.username);
      users = uList;
      if (!msgForm.recipientUsername && uList[0]) {
        msgForm.recipientUsername = uList[0].username;
        msgForm.recipientRole = uList[0].role;
      }
    } catch (err: any) {
      loadError = err?.message || 'Could not load notices and messages';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  function openChannelConfig(ch: 'email' | 'whatsapp' | 'sms') {
    cfgChannel = ch;
    const item = channels[ch] || {};
    cfgEnabled = item.enabled ?? true;
    cfgProvider = item.provider || (ch === 'email' ? 'smtp' : ch === 'whatsapp' ? 'meta-cloud-api' : 'msg91');
    const c = item.config || {};
    if (ch === 'email') {
      cfgFields = { host: c.host || '', port: c.port || 587, secure: Boolean(c.secure), user: c.user || '', pass: '', from: c.from || '' };
      testRecipient = 'rajesh.kumar@gmail.com';
    } else if (ch === 'whatsapp') {
      cfgFields = { phoneNumberId: c.phoneNumberId || '', accessToken: '', templateName: c.templateName || '', templateLang: c.templateLang || 'en', webhookUrl: c.webhookUrl || '' };
      testRecipient = '+919849020001';
    } else {
      cfgFields = { senderId: c.senderId || 'SCHLOS', dltTeId: c.dltTeId || '', flowId: c.flowId || '', apiKey: '', webhookUrl: c.webhookUrl || '' };
      testRecipient = '+919849020001';
    }
    cfgOpen = true;
  }

  async function saveChannelConfig(e: Event, user: UserProfile) {
    e.preventDefault();
    try {
      await apiFetch('/api/notify/channels/config', {
        method: 'PUT',
        body: JSON.stringify({ channel: cfgChannel, enabled: cfgEnabled, provider: cfgProvider, config: cfgFields })
      });
      cfgOpen = false;
      showToast(`${cfgChannel.toUpperCase()} settings saved`);
      await loadAll(user);
    } catch (err: any) {
      showToast(err.message, true);
    }
  }

  async function sendTestAlert(user: UserProfile) {
    if (!testRecipient.trim()) return;
    testing = true;
    try {
      const res = await apiFetch<{ delivery: any }>('/api/notify/channels/test', {
        method: 'POST',
        body: JSON.stringify({ channel: cfgChannel, recipient: testRecipient.trim() })
      });
      const st = res.delivery?.status || 'ok';
      showToast(`Test ${cfgChannel} -> ${st} (${res.delivery?.providerRef || res.delivery?.errorMessage || 'logged'})`);
      await loadAll(user);
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      testing = false;
    }
  }
</script>

<SchoolShell title="Notices & Messages" eyebrow="School Announcements · Direct Inbox · WhatsApp / SMS / Email" onUser={loadAll}>
  {#snippet children(user)}
    {@const canPostNotice = canAccess(user, 'Principal', 'Teacher', 'Staff')}
    {@const canDeleteNotice = canAccess(user, 'Principal', 'Teacher')}
    {@const canAlerts = canAccess(user, 'Principal', 'Teacher', 'Staff', 'Accountant')}
    {@const isPrincipal = canAccess(user, 'Principal')}

    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadAll(user)} />
    {/if}

    <section class="card">
      <div class="card-header">
        <div class="tabs" style="margin-bottom: 0; border-bottom: none; width: auto;">
          <button type="button" class={`tab-btn ${tab === 'notices' ? 'active' : ''}`} onclick={() => (tab = 'notices')}>Notice Board ({notices.length})</button>
          <button type="button" class={`tab-btn ${tab === 'messages' ? 'active' : ''}`} onclick={() => (tab = 'messages')}>Direct Messages ({messages.length})</button>
          {#if canAlerts}
            <button type="button" class={`tab-btn ${tab === 'alerts' ? 'active' : ''}`} onclick={() => (tab = 'alerts')}>Alert Channels &amp; Logs ({deliveries.length})</button>
          {/if}
        </div>
        <div class="chip-row">
          {#if canAlerts}<button class="btn btn-soft btn-sm" type="button" onclick={() => (alertOpen = true)}>📣 Multi-Channel Alert</button>{/if}
          {#if canPostNotice}<button class="btn btn-soft btn-sm" type="button" onclick={() => (noticeOpen = true)}>+ Post Notice</button>{/if}
          <button class="btn btn-primary btn-sm" type="button" onclick={() => (msgOpen = true)}>+ Send Message</button>
        </div>
      </div>

      {#key tab}
        <div class="tab-stage">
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
      {:else if tab === 'messages'}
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
      {:else if canAlerts}
        <div class="kpi-grid" style="margin-bottom: 14px;">
          {#each ['email', 'whatsapp', 'sms'] as ch}
            {@const c = channels[ch] || {}}
            <div class="kpi-card">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <strong style="text-transform: uppercase;">{ch}</strong>
                <span class={`badge ${c.configured ? 'good' : 'warn'}`}>{c.configured ? 'Live' : 'Sandbox'}</span>
              </div>
              <div class="kpi-sub" style="margin: 6px 0;">
                Provider: <code>{c.provider || 'default'}</code> · {c.enabled ? 'Enabled' : 'Disabled'}
              </div>
              {#if isPrincipal}
                <button class="btn btn-soft btn-sm" type="button" onclick={() => openChannelConfig(ch as 'email' | 'whatsapp' | 'sms')}>
                  Configure / Test
                </button>
              {/if}
            </div>
          {/each}
          <div class="kpi-card">
            <div class="kpi-label">Delivery Audit</div>
            <div class="kpi-value" style="font-size: 20px;">{deliverySum.sent} sent · {deliverySum.sandbox} sandbox</div>
            <div class="kpi-sub">{deliverySum.failed} failed · {deliverySum.skipped} skipped</div>
          </div>
        </div>

        {#if rules.length}
          <div style="margin-bottom: 16px;">
            <div class="card-header" style="margin-bottom: 8px;">
              <div>
                <strong>Automated Daily Alert Rules</strong><br />
                <small>Scheduled digests for absences, fee reminders, and PTM notifications</small>
              </div>
              <span class="badge info">{rules.filter((r) => r.enabled).length} Active</span>
            </div>
            <div class="list">
              {#each rules as rule}
                <div class="list-item">
                  <div>
                    <strong>{rule.label}</strong> · <code>{rule.scheduleTime}</code>
                    <small>{rule.description} · Channels: {Array.isArray(rule.channels) ? rule.channels.join(', ') : 'in_app'}{rule.lastRunAt ? ` · Last run: ${String(rule.lastRunAt).slice(0, 16).replace('T', ' ')}` : ''}</small>
                  </div>
                  <div class="chip-row">
                    {#if isPrincipal}
                      <button
                        class={`chip ${rule.enabled ? 'active' : ''}`}
                        type="button"
                        onclick={async () => {
                          try {
                            await apiFetch(`/api/notify/automation/rules/${encodeURIComponent(rule.ruleKey)}`, {
                              method: 'PUT',
                              body: JSON.stringify({ enabled: !rule.enabled })
                            });
                            showToast(`${rule.label} ${!rule.enabled ? 'enabled' : 'paused'}`);
                            loadAll(user);
                          } catch (err: any) {
                            showToast(err.message, true);
                          }
                        }}
                      >
                        {rule.enabled ? 'Enabled' : 'Paused'}
                      </button>
                      <button
                        class="btn btn-soft btn-sm"
                        type="button"
                        disabled={runningRule === rule.ruleKey}
                        onclick={async () => {
                          runningRule = rule.ruleKey;
                          try {
                            await apiFetch(`/api/notify/automation/rules/${encodeURIComponent(rule.ruleKey)}/run`, { method: 'POST' });
                            showToast(`Triggered ${rule.label}`);
                            await loadAll(user);
                          } catch (err: any) {
                            showToast(err.message, true);
                          } finally {
                            runningRule = '';
                          }
                        }}
                      >
                        {runningRule === rule.ruleKey ? 'Running...' : 'Run Now'}
                      </button>
                    {:else}
                      <span class={`badge ${rule.enabled ? 'good' : 'warn'}`}>{rule.enabled ? 'Active' : 'Paused'}</span>
                    {/if}
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/if}

        <div class="table-wrap">
          <table>
            <thead><tr><th>Channel</th><th>Recipient</th><th>Status</th><th>Provider / Ref</th><th>Preview</th></tr></thead>
            <tbody>
              {#if deliveries.length}
                {#each deliveries as d}
                  <tr>
                    <td><span class="badge info" style="text-transform: uppercase;">{d.channel}</span></td>
                    <td><strong>{d.recipientName || 'Recipient'}</strong><br /><small><code>{d.recipient}</code></small></td>
                    <td><span class={`badge ${d.status === 'sent' ? 'good' : d.status === 'sandbox' ? 'warn' : d.status === 'failed' ? 'bad' : 'info'}`}>{d.status}</span></td>
                    <td><small>{d.provider}{d.providerRef ? ` · ${d.providerRef}` : ''}{d.errorMessage ? ` (${d.errorMessage})` : ''}</small></td>
                    <td><small>{d.payloadPreview}</small></td>
                  </tr>
                {/each}
              {:else}
                <tr><td colspan="5"><small>No multi-channel alerts dispatched yet. Send one or record a fee/absence to see delivery logs.</small></td></tr>
              {/if}
            </tbody>
          </table>
        </div>
      {/if}
        </div>
      {/key}
    </section>

    <Drawer open={noticeOpen} title="Publish School Notice" onClose={() => (noticeOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/comms/notices', { method: 'POST', body: JSON.stringify(noticeForm) }); noticeOpen = false; noticeForm = { title: '', target: 'All', message: '' }; showToast('Notice published'); loadAll(user); } catch (err: any) { showToast(err.message, true); } }}>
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
      <form class="list" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/comms/messages', { method: 'POST', body: JSON.stringify(msgForm) }); msgOpen = false; msgForm = { ...msgForm, subject: '', body: '' }; showToast('Message sent'); loadAll(user); } catch (err: any) { showToast(err.message, true); } }}>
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

    <Drawer open={alertOpen} title="Send Multi-Channel Alert" onClose={() => (alertOpen = false)}>
      <form
        class="list"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            const chs = [
              alertForm.chInApp ? 'in_app' : '',
              alertForm.chEmail ? 'email' : '',
              alertForm.chWhatsapp ? 'whatsapp' : '',
              alertForm.chSms ? 'sms' : ''
            ].filter(Boolean);
            const res = await apiFetch<{ deliveries?: any[] }>('/api/notify/notifications/publish', {
              method: 'POST',
              body: JSON.stringify({
                title: alertForm.title,
                message: alertForm.message,
                category: 'Broadcast',
                severity: 'info',
                targetRole: alertForm.targetRole,
                studentId: alertForm.studentId,
                channels: chs,
                linkHref: '/communication'
              })
            });
            alertOpen = false;
            alertForm = { ...alertForm, title: '', message: '', studentId: '' };
            showToast(`Alert dispatched (${res.deliveries?.length || 0} external deliveries)`);
            tab = 'alerts';
            await loadAll(user);
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field">Alert Title<input required bind:value={alertForm.title} placeholder="e.g. Fee Due Reminder / Holiday Notice" /></label>
        <label class="field">
          Target Role
          <select bind:value={alertForm.targetRole}>
            <option value="Parent">Parents</option>
            <option value="Teacher">Teachers</option>
            <option value="Student">Students</option>
            <option value="All">All Roles</option>
          </select>
        </label>
        <label class="field">Specific Student ID (optional)<input bind:value={alertForm.studentId} placeholder="e.g. STU-901" /></label>
        <label class="field">Alert Message<textarea required rows={4} bind:value={alertForm.message}></textarea></label>
        <div class="chip-row">
          <label><input type="checkbox" bind:checked={alertForm.chInApp} /> In-App SSE</label>
          <label><input type="checkbox" bind:checked={alertForm.chEmail} /> Email</label>
          <label><input type="checkbox" bind:checked={alertForm.chWhatsapp} /> WhatsApp</label>
          <label><input type="checkbox" bind:checked={alertForm.chSms} /> SMS</label>
        </div>
        <button class="btn btn-primary" type="submit">Dispatch Alert</button>
      </form>
    </Drawer>

    <Drawer open={cfgOpen} title={`Configure ${cfgChannel.toUpperCase()} Channel`} onClose={() => (cfgOpen = false)}>
      <form class="list" onsubmit={(e) => saveChannelConfig(e, user)}>
        <label><input type="checkbox" bind:checked={cfgEnabled} /> Channel Enabled</label>
        {#if cfgChannel === 'email'}
          <label class="field">SMTP Host<input bind:value={cfgFields.host} placeholder="smtp.gmail.com or smtp-relay.brevo.com" /></label>
          <label class="field">SMTP Port<input type="number" bind:value={cfgFields.port} /></label>
          <label><input type="checkbox" bind:checked={cfgFields.secure} /> Use TLS (port 465)</label>
          <label class="field">SMTP Username<input bind:value={cfgFields.user} /></label>
          <label class="field">SMTP Password / App Key (blank keeps existing)<input type="password" bind:value={cfgFields.pass} /></label>
          <label class="field">From Header<input bind:value={cfgFields.from} /></label>
        {:else if cfgChannel === 'whatsapp'}
          <label class="field">
            Provider
            <select bind:value={cfgProvider}>
              <option value="meta-cloud-api">Meta WhatsApp Cloud API</option>
              <option value="webhook">Custom Webhook / Baileys Bridge</option>
            </select>
          </label>
          {#if cfgProvider === 'meta-cloud-api'}
            <label class="field">Phone Number ID<input bind:value={cfgFields.phoneNumberId} /></label>
            <label class="field">Access Token (blank keeps existing)<input type="password" bind:value={cfgFields.accessToken} /></label>
            <label class="field">Approved Template Name (optional)<input bind:value={cfgFields.templateName} /></label>
          {:else}
            <label class="field">Webhook POST URL<input bind:value={cfgFields.webhookUrl} placeholder="http://172.17.0.1:3010/send" /></label>
          {/if}
        {:else}
          <label class="field">
            SMS Provider
            <select bind:value={cfgProvider}>
              <option value="msg91">MSG91 (DLT Flow v5)</option>
              <option value="fast2sms">Fast2SMS</option>
              <option value="webhook">Custom SMS Webhook</option>
            </select>
          </label>
          <label class="field">Sender ID<input bind:value={cfgFields.senderId} /></label>
          <label class="field">DLT Template ID<input bind:value={cfgFields.dltTeId} /></label>
          {#if cfgProvider === 'msg91'}
            <label class="field">MSG91 Flow ID<input bind:value={cfgFields.flowId} /></label>
          {/if}
          {#if cfgProvider === 'webhook'}
            <label class="field">Webhook POST URL<input bind:value={cfgFields.webhookUrl} /></label>
          {:else}
            <label class="field">API Key (blank keeps existing)<input type="password" bind:value={cfgFields.apiKey} /></label>
          {/if}
        {/if}
        <button class="btn btn-primary" type="submit">Save Channel Settings</button>
      </form>
      <hr style="margin: 16px 0; border-color: var(--border);" />
      <div class="list">
        <label class="field">Test Recipient ({cfgChannel === 'email' ? 'Email' : 'Phone +91...'})<input bind:value={testRecipient} /></label>
        <button class="btn btn-soft" type="button" disabled={testing} onclick={() => sendTestAlert(user)}>
          {testing ? 'Sending Test...' : `Send Test ${cfgChannel.toUpperCase()} Alert`}
        </button>
      </div>
    </Drawer>
  {/snippet}
</SchoolShell>

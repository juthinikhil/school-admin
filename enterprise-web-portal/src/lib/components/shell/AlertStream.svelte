<script lang="ts">
  import { Bell, X } from '@lucide/svelte';
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { IS_STATIC_DEMO, apiFetch, appHref, getToken, showToast } from '#lib/school.svelte';

  let {
    onEmergency
  }: {
    onEmergency?: (alert: { id?: number; title: string; sub: string; href: string } | null) => void;
  } = $props();

  let open = $state(false);
  let connected = $state(false);
  let wrapEl = $state<HTMLDivElement | null>(null);
  let notifs = $state<{ id?: number; title: string; sub: string; href: string; isRead?: boolean }[]>([]);
  let unreadCount = $state(0);

  function handleWindowKey(e: KeyboardEvent) {
    if (open && e.key === 'Escape') open = false;
  }

  function handleWindowClick(e: MouseEvent) {
    if (open && wrapEl && !wrapEl.contains(e.target as Node)) open = false;
  }

  async function loadAlerts() {
    const list: { id?: number; title: string; sub: string; href: string; isRead?: boolean }[] = [];
    try {
      const [evRes, nRes] = await Promise.all([
        apiFetch<{ notifications: any[]; unreadCount: number }>('/api/notify/notifications').catch(() => ({ notifications: [], unreadCount: 0 })),
        apiFetch<{ notices: any[] }>('/api/comms/notices').catch(() => ({ notices: [] }))
      ]);
      for (const ev of (evRes.notifications || []).slice(0, 6)) {
        list.push({ id: ev.id, title: ev.title, sub: `${ev.category} · ${ev.message}`, href: ev.linkHref || '/overview', isRead: ev.isRead });
      }
      for (const n of (nRes.notices || []).slice(0, 3)) {
        list.push({ title: n.title, sub: `Notice · ${n.target}`, href: '/communication', isRead: true });
      }
      notifs = list;
      unreadCount = evRes.unreadCount ?? list.filter((i) => !i.isRead).length;
    } catch {}
  }

  $effect(() => {
    const emergency = notifs.find((n) => !n.isRead && /rain|holiday|emergency|delay|closed/i.test(`${n.title} ${n.sub}`)) || null;
    onEmergency?.(emergency);
  });

  $effect(() => {
    if (typeof window === 'undefined') return;
    const tok = getToken();
    if (!tok) return;
    loadAlerts();
    if (IS_STATIC_DEMO) {
      connected = true;
      return;
    }
    let es: EventSource | null = null;
    try {
      es = new EventSource(appHref(`/api/notify/events/stream?token=${encodeURIComponent(tok)}`));
      es.addEventListener('connected', () => (connected = true));
      es.addEventListener('school_alert', (ev) => {
        try {
          const d = JSON.parse((ev as MessageEvent).data);
          if (d.id && notifs.some((n) => n.id === d.id)) return;
          notifs = [{ id: d.id, title: d.title, sub: d.message, href: d.linkHref || '/overview', isRead: false }, ...notifs];
          unreadCount += 1;
          showToast(d.title);
        } catch {}
      });
      es.onerror = () => (connected = false);
    } catch {}
    return () => es?.close();
  });

  export function markRead(it: any) {
    open = false;
    if (it?.id && !it.isRead) {
      notifs = notifs.map((n) => (n.id === it.id ? { ...n, isRead: true } : n));
      unreadCount = Math.max(0, unreadCount - 1);
      apiFetch(`/api/notify/notifications/${it.id}/read`, { method: 'PATCH' }).catch(() => {});
    }
  }

  async function markAllRead() {
    try {
      await apiFetch('/api/notify/notifications/read-all', { method: 'PATCH' });
      notifs = notifs.map((n) => ({ ...n, isRead: true }));
      unreadCount = 0;
    } catch {}
  }
</script>

<svelte:window onkeydown={handleWindowKey} onclick={handleWindowClick} />

<div class="notif-wrap" bind:this={wrapEl}>
  <button
    type="button"
    class="icon-btn"
    style="position:relative;"
    onclick={() => (open = !open)}
    aria-label={`Alerts${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
    aria-expanded={open}
  >
    <Bell size={15} />
    {#if unreadCount > 0}
      <span class="notif-badge">{unreadCount}</span>
    {/if}
  </button>

  {#if open}
    <div class="notif-backdrop" role="presentation" transition:fade={{ duration: 140 }} onclick={() => (open = false)}></div>
    <div class="notif-popover" role="dialog" aria-label="Campus alerts" transition:fly={{ y: -6, duration: 160, easing: cubicOut }}>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-bottom:6px;border-bottom:1px solid var(--border);">
        <div style="display:flex;align-items:center;gap:6px;">
          <strong style="font-size:0.84rem;color:var(--text-strong);">Campus Alerts</strong>
          <span class={`badge ${connected ? 'good' : 'warn'}`}>{connected ? 'Live' : 'Ready'}</span>
        </div>
        <div class="chip-row">
          <button type="button" class="btn btn-sm" onclick={markAllRead}>Mark read</button>
          <button type="button" class="icon-btn" style="width:28px;height:28px;" onclick={() => (open = false)} aria-label="Close alerts">
            <X size={13} />
          </button>
        </div>
      </div>
      {#if notifs.length}
        <div class="list-stack">
          {#each notifs as it}
            <a
              class="list-item"
              href={appHref(it.href)}
              onclick={() => markRead(it)}
              style={it.isRead ? '' : 'border-left:3px solid var(--accent);background:var(--surface-subtle);'}
            >
              <div>
                <strong>{it.title}</strong>
                <small>{it.sub}</small>
              </div>
            </a>
          {/each}
        </div>
      {:else}
        <small style="color:var(--muted);padding:12px 0;text-align:center;">All caught up.</small>
      {/if}
    </div>
  {/if}
</div>

<script lang="ts">
  import { Bell, X } from '@lucide/svelte';
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { apiFetch, appHref, getToken, showToast } from '#lib/school.svelte';
  import { sseState, subscribeSchoolEvents } from '#lib/events.svelte';

  let {
    onEmergency
  }: {
    onEmergency?: (alert: { id?: number; title: string; sub: string; href: string } | null) => void;
  } = $props();

  let open = $state(false);
  let connected = $derived(sseState.status !== 'ready');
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
    return subscribeSchoolEvents(tok, {
      onAlert: (d) => {
        if (d.id && notifs.some((n) => n.id === d.id)) return;
        notifs = [
          { id: d.id, title: d.title, sub: d.message, href: d.linkHref || '/overview', isRead: false },
          ...notifs
        ];
        unreadCount += 1;
        showToast(d.title);
      }
    });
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
    class="icon-btn notif-trigger"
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
    <div
      class="notif-backdrop"
      role="presentation"
      transition:fade={{ duration: 140 }}
      onclick={() => (open = false)}
    ></div>
    <div
      class="notif-popover df-alerts"
      role="dialog"
      aria-label="Campus alerts"
      transition:fly={{ y: -6, duration: 160, easing: cubicOut }}
    >
      <div class="df-alerts-head">
        <div class="df-alerts-title-row">
          <strong class="df-alerts-title">Campus Alerts</strong>
          <span class={`badge ${connected ? 'good' : 'warn'}`}>{connected ? 'Live' : 'Ready'}</span>
        </div>
        <div class="df-alerts-actions">
          <button type="button" class="btn btn-sm" onclick={markAllRead}>Mark read</button>
          <button
            type="button"
            class="icon-btn df-alerts-close"
            onclick={() => (open = false)}
            aria-label="Close alerts"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {#if notifs.length}
        <div class="df-alerts-list">
          {#each notifs as it}
            <a
              class="df-alert-item"
              class:is-unread={!it.isRead}
              href={appHref(it.href)}
              onclick={() => markRead(it)}
            >
              {#if !it.isRead}
                <span class="df-unread-sq" aria-hidden="true"></span>
              {/if}
              <div class="df-alert-copy">
                <strong>{it.title}</strong>
                <small>{it.sub}</small>
              </div>
            </a>
          {/each}
        </div>
      {:else}
        <div class="df-alerts-empty">All caught up.</div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .notif-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  .notif-trigger {
    position: relative;
  }

  .notif-badge {
    position: absolute;
    top: 0.0625rem;
    right: 0.0625rem;
    min-width: 0.9375rem;
    height: 0.9375rem;
    padding: 0 0.1875rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-tag);
    background-color: var(--accent-signal);
    color: var(--ink-on-accent);
    font-family: var(--font-mono);
    font-size: 0.6rem;
    font-weight: 600;
  }

  .notif-popover {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    z-index: 80;
    width: min(23.75rem, calc(100vw - 1.5rem));
    max-height: 28.75rem;
    overflow-y: auto;
  }

  @media (max-width: 768px) {
    .notif-popover {
      position: fixed;
      top: calc(var(--masthead-height) + 0.375rem);
      left: 0.75rem;
      right: 0.75rem;
      width: auto;
      max-height: calc(100dvh - var(--masthead-height) - var(--dock-height) - 1.5rem);
    }
  }

  .notif-backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: transparent;
  }

  .df-alerts {
    padding: 0;
    overflow: hidden;
    background-color: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-overlay);
    box-shadow: var(--shadow-popover);
  }

  .df-alerts-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 0.875rem;
    background-color: var(--bg-surface);
    border-bottom: 1px solid var(--border-subtle);
  }

  .df-alerts-title-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .df-alerts-title {
    font-family: var(--font-display);
    font-size: 0.98rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--ink-primary);
  }

  .df-alerts-actions {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }

  .df-alerts-close {
    width: 1.75rem;
    height: 1.75rem;
  }

  .df-alerts-list {
    display: flex;
    flex-direction: column;
    gap: 0.1875rem;
    padding: 0.375rem;
    max-height: 22.5rem;
    overflow-y: auto;
  }

  .df-alert-item {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 0.625rem;
    padding: 0.625rem 0.75rem;
    border: 1px solid transparent;
    border-radius: var(--radius-control);
    background-color: transparent;
    color: var(--ink-secondary);
    text-decoration: none;
    transition:
      background-color var(--dur-ui) var(--ease-ui),
      border-color var(--dur-ui) var(--ease-ui),
      box-shadow var(--dur-ui) var(--ease-ui),
      color var(--dur-ui) var(--ease-ui);
  }

  .df-alert-item:hover {
    background-color: var(--bg-subtle);
    color: var(--ink-primary);
    text-decoration: none;
  }

  .df-alert-item:active {
    box-shadow: var(--shadow-inset-sm);
  }

  .df-alert-item.is-unread {
    background-color: var(--accent-wash);
    border-color: var(--border-subtle);
    box-shadow: var(--shadow-raised-xs);
    color: var(--ink-primary);
  }

  .df-alert-item.is-unread:hover {
    background-color: var(--accent-wash);
  }

  .df-alert-item.is-unread:active {
    box-shadow: var(--shadow-inset-sm);
  }

  .df-unread-sq {
    width: 0.4375rem;
    height: 0.4375rem;
    margin-top: 0.4rem;
    flex-shrink: 0;
    border-radius: var(--radius-tag);
    background-color: var(--accent-signal);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent-signal) 16%, transparent);
  }

  .df-alert-copy {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
  }

  .df-alert-copy strong {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--ink-primary);
    line-height: 1.35;
  }

  .df-alert-copy small {
    font-size: 0.75rem;
    color: var(--ink-muted);
    line-height: 1.4;
  }

  .df-alerts-empty {
    padding: 1.375rem 0.875rem;
    text-align: center;
    font-family: var(--font-mono);
    font-size: 0.78rem;
    color: var(--ink-muted);
  }
</style>

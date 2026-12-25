<script lang="ts">
  import { Search, X, ArrowRight } from '@lucide/svelte';
  import { goto } from '$app/navigation';
  import {
    NAV_GROUPS,
    getNavForUser,
    getNavLabel,
    getNavTeLabel
  } from '#lib/nav';
  import {
    INTENT_ACTIONS,
    apiFetch,
    appHref,
    getSiteSettings,
    tenantState,
    tr,
    type UserProfile
  } from '#lib/school.svelte';

  let {
    user,
    open = $bindable(false)
  }: {
    user: UserProfile;
    open: boolean;
  } = $props();

  let query = $state('');
  let inputEl = $state<HTMLInputElement | null>(null);
  let prevFocus = $state<HTMLElement | null>(null);
  let activeIdx = $state(0);
  let items = $state<{ title: string; subtitle: string; href: string; keywords: string }[]>([]);
  let loadedForUser = $state('');
  let loading = $state(false);

  async function ensureIndex() {
    if (loadedForUser === user.username || loading) return;
    loading = true;
    const nav = getNavForUser(user, getSiteSettings(tenantState.value));
    const groupMap = new Map(NAV_GROUPS.map((g) => [g.id, tr(g.label, g.teLabel)]));
    const base = [
      ...INTENT_ACTIONS.filter((a) => user.role === 'Admin' || a.roles.includes(user.role)).map((a) => ({
        title: a.title,
        subtitle: a.subtitle,
        href: a.href,
        keywords: a.keywords
      })),
      ...nav.allVisible.map((entry) => ({
        title: tr(getNavLabel(entry, user.role), getNavTeLabel(entry, user.role)),
        subtitle: `${groupMap.get(entry.group) || entry.group} · Page`,
        href: entry.href,
        keywords: [
          getNavLabel(entry, user.role),
          getNavTeLabel(entry, user.role),
          ...(entry.aliases || [])
        ]
          .join(' ')
          .toLowerCase()
      }))
    ];
    items = base;
    try {
      const cRes = await apiFetch<{ courses: any[] }>('/api/academic/courses').catch(() => ({ courses: [] }));
      for (const c of cRes.courses || []) {
        base.push({ title: c.title, subtitle: c.teacher || 'Class', href: '/academics', keywords: `${c.id} ${c.title}` });
      }
      if (['Principal', 'Teacher', 'Staff'].includes(user.role)) {
        const uRes = await apiFetch<{ users: UserProfile[] }>('/api/auth/users?role=Student').catch(() => ({ users: [] }));
        for (const u of uRes.users || []) {
          const sid = u.linkedStudentId || u.username;
          base.push({
            title: `${u.fullName} (${sid})`,
            subtitle: u.grade || 'Student Record',
            href: `/student-profile?id=${encodeURIComponent(sid)}`,
            keywords: `${u.fullName} ${sid} ${u.admissionNo || ''}`
          });
        }
      }
      items = [...base];
      loadedForUser = user.username;
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    if (open) {
      if (typeof document !== 'undefined') prevFocus = document.activeElement as HTMLElement | null;
      activeIdx = 0;
      ensureIndex();
      setTimeout(() => inputEl?.focus(), 20);
    } else {
      query = '';
      if (prevFocus && typeof prevFocus.focus === 'function') {
        const target = prevFocus;
        prevFocus = null;
        setTimeout(() => target.focus(), 10);
      }
    }
  });

  const filtered = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 8);
    return items
      .filter((i) => `${i.title} ${i.subtitle} ${i.keywords}`.toLowerCase().includes(q))
      .slice(0, 12);
  });

  function pick(href: string) {
    open = false;
    query = '';
    goto(appHref(href));
  }

  function handleKey(e: KeyboardEvent) {
    if (!filtered.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % filtered.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(filtered[Math.min(activeIdx, filtered.length - 1)].href);
    }
  }
</script>

{#if open}
  <div
    class="cmd-backdrop"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) open = false;
    }}
  >
    <div class="cmd-dialog" role="dialog" aria-modal="true" aria-label="Jump to task, student, or page">
      <div class="cmd-input-row">
        <div class="cmd-input-well">
          <span class="cmd-search-ico" aria-hidden="true">
            <Search size={16} />
          </span>
          <input
            bind:this={inputEl}
            bind:value={query}
            oninput={() => (activeIdx = 0)}
            onkeydown={handleKey}
            placeholder="Search student, class, UPI receipt, TC, hostel..."
            aria-label="Command search"
          />
        </div>
        <button
          type="button"
          class="icon-btn cmd-close"
          onclick={() => (open = false)}
          aria-label="Close command bar"
        >
          <X size={14} />
        </button>
      </div>

      <div class="cmd-list">
        <div class="cmd-head">
          {#if loading}Indexing campus records…{:else if query.trim()}Matches ({filtered.length}){:else}Quick Actions{/if}
        </div>

        {#if filtered.length}
          {#each filtered as it, idx}
            <button
              type="button"
              class="cmd-item"
              class:is-active={idx === activeIdx}
              onmouseenter={() => (activeIdx = idx)}
              onclick={() => pick(it.href)}
            >
              <div class="cmd-item-copy">
                <strong>{it.title}</strong>
                <small>{it.subtitle}</small>
              </div>
              <span class="cmd-item-arrow" aria-hidden="true">
                <ArrowRight size={14} />
              </span>
            </button>
          {/each}
        {:else}
          <div class="cmd-empty">No matching tasks or records.</div>
        {/if}
      </div>

      <div class="cmd-foot" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
        <span><kbd>↵</kbd> Open</span>
        <span><kbd>Esc</kbd> Close</span>
      </div>
    </div>
  </div>
{/if}

<style>
  .cmd-backdrop {
    position: fixed;
    inset: 0;
    z-index: 110;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: min(12vh, 5.5rem) 1rem 1.5rem;
    background-color: var(--bg-scrim);
  }

  .cmd-dialog {
    width: min(37.5rem, 100%);
    background-color: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-overlay);
    box-shadow: var(--shadow-overlay);
    overflow: hidden;
  }

  .cmd-input-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem;
    background-color: var(--bg-surface);
    border-bottom: 1px solid var(--border-subtle);
  }

  .cmd-input-well {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.625rem;
    height: 2.75rem;
    padding: 0 0.875rem;
    background-color: var(--bg-subtle);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-control);
    box-shadow: var(--shadow-inset-sm);
    transition:
      border-color var(--dur-ui) var(--ease-ui),
      box-shadow var(--dur-ui) var(--ease-ui);
  }

  .cmd-input-well:focus-within {
    border-color: var(--accent-primary);
    box-shadow: var(--shadow-inset-sm), var(--focus-ring);
  }

  .cmd-search-ico {
    display: inline-flex;
    color: var(--ink-muted);
    flex-shrink: 0;
  }

  .cmd-input-well input {
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0 !important;
    background: transparent !important;
    box-shadow: none !important;
    outline: none !important;
    font-family: var(--font-sans);
    font-size: 0.95rem;
    color: var(--ink-primary);
  }

  .cmd-close {
    width: 2.125rem;
    height: 2.125rem;
    flex-shrink: 0;
  }

  .cmd-list {
    max-height: min(56vh, 23.75rem);
    overflow-y: auto;
    padding: 0.3125rem 0;
  }

  .cmd-head {
    padding: 0.5rem 1rem;
    background-color: var(--bg-surface);
    border-bottom: 1px solid var(--border-subtle);
    font-family: var(--font-kicker);
    font-size: var(--text-kicker);
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .cmd-item {
    width: calc(100% - 0.75rem);
    margin: 0.125rem 0.375rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.625rem 0.75rem;
    text-align: left;
    border: 1px solid transparent;
    border-radius: var(--radius-control);
    background-color: transparent;
    box-shadow: none;
    color: var(--ink-primary);
    cursor: pointer;
    transition:
      background-color var(--dur-ui) var(--ease-ui),
      border-color var(--dur-ui) var(--ease-ui),
      box-shadow var(--dur-ui) var(--ease-ui);
  }

  .cmd-item:hover {
    background-color: color-mix(in srgb, var(--bg-subtle) 62%, transparent);
  }

  .cmd-item:active {
    box-shadow: var(--shadow-inset-sm);
  }

  .cmd-item.is-active {
    background-color: var(--accent-wash);
    border-color: var(--border-subtle);
    box-shadow: var(--shadow-raised-xs);
  }

  .cmd-item-copy {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
  }

  .cmd-item-copy strong {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--ink-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .cmd-item-copy small {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .cmd-item-arrow {
    color: var(--ink-muted);
    flex-shrink: 0;
  }

  .cmd-item.is-active .cmd-item-arrow {
    color: var(--accent-primary);
  }

  .cmd-empty {
    padding: 1.5rem 1rem;
    text-align: center;
    font-family: var(--font-mono);
    font-size: 0.8rem;
    color: var(--ink-muted);
  }

  .cmd-foot {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.5rem 0.875rem;
    background-color: var(--bg-surface);
    border-top: 1px solid var(--border-subtle);
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--ink-muted);
  }

  .cmd-foot kbd {
    padding: 0.125rem 0.3125rem;
    margin-right: 0.1875rem;
    background-color: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-tag);
    box-shadow: var(--shadow-raised-xs);
    font-size: 0.68rem;
    color: var(--ink-secondary);
  }
</style>

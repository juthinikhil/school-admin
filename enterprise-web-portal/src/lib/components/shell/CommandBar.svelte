<script lang="ts">
  import { Search, X, ArrowRight } from '@lucide/svelte';
  import { goto } from '$app/navigation';
  import {
    INTENT_ACTIONS,
    MODULES,
    NAV_GROUP_LABELS,
    apiFetch,
    appHref,
    moduleLabel,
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
    const base = [
      ...INTENT_ACTIONS.filter((a) => a.roles.includes(user.role)).map((a) => ({
        title: a.title,
        subtitle: a.subtitle,
        href: a.href,
        keywords: a.keywords
      })),
      ...MODULES.filter((m) => m.roles.includes(user.role)).map((m) => ({
        title: moduleLabel(m, user.role),
        subtitle: `${NAV_GROUP_LABELS[m.group]} · Module`,
        href: m.href,
        keywords: moduleLabel(m, user.role).toLowerCase()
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
        <Search size={16} />
        <input
          bind:this={inputEl}
          bind:value={query}
          oninput={() => (activeIdx = 0)}
          onkeydown={handleKey}
          placeholder="Search student, class, UPI receipt, TC, hostel..."
          aria-label="Command search"
        />
        <button type="button" class="icon-btn" style="width:32px;height:32px;flex-shrink:0;" onclick={() => (open = false)} aria-label="Close command bar">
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
              style={`width:100%;text-align:left;border-left:0;border-right:0;border-top:0;background:${idx === activeIdx ? 'var(--primary-soft)' : 'transparent'};`}
              onmouseenter={() => (activeIdx = idx)}
              onclick={() => pick(it.href)}
            >
              <div>
                <strong>{it.title}</strong>
                <small>{it.subtitle}</small>
              </div>
              <ArrowRight size={14} />
            </button>
          {/each}
        {:else}
          <div style="padding:18px;text-align:center;color:var(--muted);font-size:0.84rem;">No matching tasks or records.</div>
        {/if}
      </div>
    </div>
  </div>
{/if}

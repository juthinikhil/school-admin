<script lang="ts">
  import { afterNavigate, goto } from '$app/navigation';
  import { ArrowRight, Clock, Search, Sparkles, X } from '@lucide/svelte';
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

  const uid = $props.id();
  const listId = `${uid}-listbox`;
  const optionId = (idx: number) => `${uid}-opt-${idx}`;

  type ItemGroup = 'actions' | 'assistant' | 'recent' | 'results';
  interface CmdItem {
    key: string;
    title: string;
    subtitle: string;
    href: string;
    keywords: string;
    group: ItemGroup;
    remote?: boolean;
  }
  interface RecentPage {
    href: string;
    title: string;
  }

  const GROUP_LABEL: Record<ItemGroup, string> = {
    actions: 'Quick actions',
    assistant: 'School Assistant',
    recent: 'Recently visited',
    results: 'Matches'
  };
  const RECENT_MAX = 5;
  const ASSISTANT_ROLES = ['Principal', 'Teacher', 'Parent', 'Student'];
  const STUDENT_SEARCH_ROLES = ['Principal', 'Teacher', 'Staff'];
  const ASSISTANT_SHORTCUTS = [
    { intent: 'parent_circular', title: 'Draft parent circular', keywords: 'circular notice announcement parents letter' },
    { intent: 'fee_reminder', title: 'Draft fee reminder', keywords: 'fee reminder due pending dues payment' },
    { intent: 'lesson_plan', title: 'Lesson plan outline', keywords: 'lesson plan period teaching class' },
    { intent: 'question_paper', title: 'SA-1 question paper blueprint', keywords: 'sa-1 sa1 question paper blueprint exam' },
    { intent: 'revision_checklist', title: 'Revision checklist', keywords: 'revision checklist study days' },
    { intent: 'attendance_help', title: 'Attendance policy guidance', keywords: 'attendance policy absent roll call' }
  ];

  let query = $state('');
  let activeIdx = $state(0);
  let inputEl = $state<HTMLInputElement | null>(null);
  let recentItems = $state<CmdItem[]>([]);
  let searchItems = $state<CmdItem[]>([]);
  let remoteLoading = $state(false);

  let prevFocus: HTMLElement | null = null;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let requestSeq = 0;
  let coursesPromise: Promise<CmdItem[]> | null = null;

  const trimmed = $derived(query.trim().toLowerCase());
  const terms = $derived(trimmed.split(/\s+/).filter(Boolean));

  const navEntries = $derived.by(() => {
    const nav = getNavForUser(user, getSiteSettings(tenantState.value));
    const groupMap = new Map(NAV_GROUPS.map((g) => [g.id, tr(g.label, g.teLabel)]));
    return nav.allVisible.map((entry) => ({
      title: tr(getNavLabel(entry, user.role), getNavTeLabel(entry, user.role)),
      subtitle: `${groupMap.get(entry.group) || entry.group} · Page`,
      href: entry.href,
      keywords: [getNavLabel(entry, user.role), getNavTeLabel(entry, user.role), ...(entry.aliases || [])]
        .join(' ')
        .toLowerCase()
    }));
  });

  const actionItems = $derived<CmdItem[]>(
    INTENT_ACTIONS.filter((a) => user.role === 'Admin' || a.roles.includes(user.role)).map((a, i) => ({
      key: `a:${i}`,
      title: a.title,
      subtitle: a.subtitle,
      href: a.href,
      keywords: a.keywords,
      group: 'actions'
    }))
  );

  const assistantItems = $derived<CmdItem[]>(
    user.role === 'Admin' || ASSISTANT_ROLES.includes(user.role)
      ? ASSISTANT_SHORTCUTS.map((s) => ({
          key: `s:${s.intent}`,
          title: s.title,
          subtitle: 'Instant · English / తెలుగు',
          href: `/ai?intent=${s.intent}`,
          keywords: s.keywords,
          group: 'assistant' as ItemGroup
        }))
      : []
  );

  const pageItems = $derived<CmdItem[]>(
    navEntries.map((n) => ({
      key: `p:${n.href}`,
      title: n.title,
      subtitle: n.subtitle,
      href: n.href,
      keywords: n.keywords,
      group: 'results'
    }))
  );

  const catalog = $derived([...actionItems, ...assistantItems, ...pageItems]);

  function scoreItem(it: CmdItem, q: string, words: string[]): number {
    const title = it.title.toLowerCase();
    const subtitle = it.subtitle.toLowerCase();
    const keywords = it.keywords.toLowerCase();
    const floor = it.remote ? 15 : 0;
    const hay = `${title} ${subtitle} ${keywords}`;
    if (!words.every((w) => hay.includes(w))) return floor;
    if (title.startsWith(q)) return 100;
    if (title.split(/[\s()·\-/]+/).some((w) => w.startsWith(q))) return 80;
    if (title.includes(q)) return 70;
    if (keywords.includes(q)) return 45;
    if (subtitle.includes(q)) return 25;
    return Math.max(floor, 30);
  }

  const visible = $derived.by<CmdItem[]>(() => {
    if (!trimmed) {
      return [...actionItems.slice(0, 4), ...assistantItems.slice(0, 4), ...recentItems];
    }
    const scored: { it: CmdItem; s: number }[] = [];
    for (const it of [...catalog, ...searchItems]) {
      const s = scoreItem(it, trimmed, terms);
      if (s > 0) scored.push({ it, s });
    }
    scored.sort((a, b) => b.s - a.s);
    return scored.slice(0, 12).map((x) => x.it);
  });

  const current = $derived(visible.length ? Math.min(activeIdx, visible.length - 1) : -1);

  function readRecents(): RecentPage[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = JSON.parse(localStorage.getItem(`jananvarta_recent_pages:${user.username}`) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw
        .filter((r) => typeof r?.href === 'string' && typeof r?.title === 'string')
        .slice(0, RECENT_MAX);
    } catch {
      return [];
    }
  }

  function rememberPage(entry: RecentPage) {
    if (typeof localStorage === 'undefined') return;
    const next = [entry, ...readRecents().filter((r) => r.href !== entry.href)].slice(0, RECENT_MAX);
    localStorage.setItem(`jananvarta_recent_pages:${user.username}`, JSON.stringify(next));
  }

  afterNavigate(({ to }) => {
    const path = to?.url.pathname;
    if (!path) return;
    const hit = navEntries.find((n) => appHref(n.href.split('?')[0]) === path);
    if (hit) rememberPage({ href: hit.href, title: hit.title });
  });

  function loadCourses(): Promise<CmdItem[]> {
    coursesPromise ??= apiFetch<{ courses: any[] }>('/api/academic/courses')
      .then((res) =>
        (res.courses || []).map((c: any, i: number) => ({
          key: `c:${c.id ?? i}`,
          title: c.title,
          subtitle: c.teacher || 'Class',
          href: '/academics',
          keywords: `${c.id ?? ''} ${c.title}`,
          group: 'results' as ItemGroup
        }))
      )
      .catch(() => {
        coursesPromise = null;
        return [];
      });
    return coursesPromise;
  }

  async function runSearch(term: string) {
    const seq = ++requestSeq;
    remoteLoading = true;
    const canSearchStudents = STUDENT_SEARCH_ROLES.includes(user.role);
    const [courses, students] = await Promise.all([
      loadCourses(),
      canSearchStudents
        ? apiFetch<{ users: UserProfile[] }>(`/api/auth/users?role=Student&q=${encodeURIComponent(term)}`)
            .then((r) => (r.users || []).slice(0, 8))
            .catch(() => [] as UserProfile[])
        : Promise.resolve([] as UserProfile[])
    ]);
    if (seq !== requestSeq) return;
    searchItems = [
      ...courses,
      ...students.map((u) => {
        const sid = u.linkedStudentId || u.username;
        return {
          key: `st:${sid}`,
          title: `${u.fullName} (${sid})`,
          subtitle: u.grade || 'Student Record',
          href: `/student-profile?id=${encodeURIComponent(sid)}`,
          keywords: `${u.fullName} ${sid} ${u.admissionNo || ''}`,
          group: 'results' as ItemGroup,
          remote: true
        };
      })
    ];
    remoteLoading = false;
  }

  $effect(() => {
    const term = trimmed;
    const isOpen = open;
    clearTimeout(searchTimer);
    if (!isOpen || term.length < 2) {
      searchItems = [];
      remoteLoading = false;
      return;
    }
    searchTimer = setTimeout(() => void runSearch(term), 220);
    return () => clearTimeout(searchTimer);
  });

  $effect(() => {
    if (open) {
      prevFocus = document.activeElement as HTMLElement | null;
      activeIdx = 0;
      coursesPromise = null;
      recentItems = readRecents().map((r) => ({
        key: `r:${r.href}`,
        title: r.title,
        subtitle: 'Recently visited',
        href: r.href,
        keywords: r.title.toLowerCase(),
        group: 'recent' as ItemGroup
      }));
      const focusTimer = setTimeout(() => inputEl?.focus(), 20);
      return () => clearTimeout(focusTimer);
    }
    query = '';
    searchItems = [];
    const target = prevFocus;
    prevFocus = null;
    if (target && typeof target.focus === 'function') {
      setTimeout(() => target.focus(), 10);
    }
  });

  function pick(href: string) {
    open = false;
    query = '';
    goto(appHref(href));
  }

  function scrollActive(idx: number) {
    if (typeof document === 'undefined') return;
    document.getElementById(optionId(idx))?.scrollIntoView({ block: 'nearest' });
  }

  function handleKey(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      open = false;
      return;
    }
    if (!visible.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = (current + 1) % visible.length;
      scrollActive(activeIdx);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = (current - 1 + visible.length) % visible.length;
      scrollActive(activeIdx);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (current >= 0) pick(visible[current].href);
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
            type="text"
            role="combobox"
            autocomplete="off"
            spellcheck="false"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={current >= 0 ? optionId(current) : undefined}
            aria-label="Search pages, tasks and students"
            placeholder="Search student, class, fee receipt, hostel, or ask the Assistant..."
            oninput={() => (activeIdx = 0)}
            onkeydown={handleKey}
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

      <div class="cmd-head" role="status" aria-live="polite">
        {#if remoteLoading}Searching records…{:else if trimmed}Matches ({visible.length}){:else}Suggested{/if}
      </div>

      <div class="cmd-list" id={listId} role="listbox" aria-label="Results">
        {#each visible as it, idx (it.key)}
          {#if !trimmed && (idx === 0 || visible[idx - 1].group !== it.group)}
            <div class="cmd-group" role="presentation">{GROUP_LABEL[it.group]}</div>
          {/if}
          <div
            id={optionId(idx)}
            role="option"
            tabindex="-1"
            aria-selected={idx === current}
            class="cmd-item"
            class:is-active={idx === current}
            onmouseenter={() => (activeIdx = idx)}
            onclick={() => pick(it.href)}
          >
            <div class="cmd-item-copy">
              <strong>{it.title}</strong>
              <small>{it.subtitle}</small>
            </div>
            <span class="cmd-item-arrow" aria-hidden="true">
              {#if it.group === 'recent'}
                <Clock size={14} />
              {:else if it.group === 'assistant'}
                <Sparkles size={14} />
              {:else}
                <ArrowRight size={14} />
              {/if}
            </span>
          </div>
        {/each}
      </div>

      {#if !visible.length}
        <div class="cmd-empty">
          {#if trimmed.length === 1}
            Type at least 2 letters to search student records.
          {:else if trimmed}
            No matching tasks, pages or records.
          {:else}
            No recent pages yet. Start typing to search.
          {/if}
        </div>
      {/if}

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

  .cmd-list {
    max-height: min(56vh, 23.75rem);
    overflow-y: auto;
    padding: 0.3125rem 0;
    overscroll-behavior: contain;
  }

  .cmd-group {
    padding: 0.5rem 1rem 0.125rem;
    font-family: var(--font-kicker);
    font-size: 0.66rem;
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
    border: 1px solid transparent;
    border-radius: var(--radius-control);
    background-color: transparent;
    box-shadow: none;
    color: var(--ink-primary);
    cursor: pointer;
    user-select: none;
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
    display: inline-flex;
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

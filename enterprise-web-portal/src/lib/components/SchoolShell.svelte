<script lang="ts">
  import type { Snippet } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import {
    Bell,
    BookOpen,
    Building2,
    Calendar,
    CheckSquare,
    Download,
    GraduationCap,
    IndianRupee,
    LayoutGrid,
    LogOut,
    Menu,
    Moon,
    Search,
    ShieldCheck,
    Sparkles,
    Sun,
    UserPlus,
    Users,
    Wallet
  } from '@lucide/svelte';
  import {
    ALL_ROLES,
    INTENT_ACTIONS,
    IS_STATIC_DEMO,
    MODULES,
    NAV_GROUP_LABELS,
    SUBMENUS,
    apiFetch,
    appHref,
    applyTheme,
    clearSession,
    getLandingPage,
    getTheme,
    getToken,
    inferModuleKey,
    inr,
    moduleLabel,
    moduleShortLabel,
    pwaState,
    refreshTenantBranding,
    setSession,
    showToast,
    tenantState,
    triggerPwaInstall,
    type NavGroup,
    type Role,
    type UserProfile
  } from '#lib/school.svelte';

  const GROUP_ORDER: NavGroup[] = ['daily', 'campus', 'office'];

  let {
    title,
    eyebrow,
    allowedRoles,
    onUser,
    children
  }: {
    title: string;
    eyebrow: string;
    allowedRoles?: Role[];
    onUser?: (user: UserProfile) => void;
    children: Snippet<[UserProfile]>;
  } = $props();

  let user = $state<UserProfile | null>(null);
  let dirUsers = $state<UserProfile[]>([]);
  let theme = $state<'light' | 'dark'>('light');
  let mobileMenu = $state(false);
  let mobileSearchOpen = $state(false);
  let searchQ = $state('');
  let searchOpen = $state(false);
  let searchItems = $state<{ title: string; subtitle: string; href: string; keywords?: string }[]>([]);
  let notifs = $state<{ id?: number; title: string; sub: string; href: string; isRead?: boolean }[]>([]);
  let unreadCount = $state(0);
  let sseConnected = $state(false);
  let notifOpen = $state(false);
  let searchInputEl = $state<HTMLInputElement | null>(null);
  let mobSearchInputEl = $state<HTMLInputElement | null>(null);

  const pathname = $derived(page.url.pathname);

  $effect(() => {
    const _path = pathname;
    theme = getTheme();
    applyTheme(theme);

    const tok = getToken();
    if (!tok) {
      goto(appHref('/login'), { replaceState: true });
      return;
    }

    let cancelled = false;
    const ac = new AbortController();
    apiFetch<{ profile: UserProfile }>('/api/auth/me', { signal: ac.signal })
      .then((me) => {
        if (cancelled) return;
        setSession(tok, me.profile);
        if (allowedRoles && !allowedRoles.includes(me.profile.role)) {
          showToast(`Access restricted for ${me.profile.role}`, true);
          goto(appHref(getLandingPage(me.profile)), { replaceState: true });
          return;
        }
        user = me.profile;
        onUser?.(me.profile);
        refreshTenantBranding();
        if (me.profile.role === 'Principal') {
          apiFetch<{ users: UserProfile[] }>('/api/auth/users', { signal: ac.signal })
            .then((r) => {
              if (!cancelled) dirUsers = r.users || [];
            })
            .catch(() => {});
        }
        loadSpotlightAndAlerts(me.profile);
      })
      .catch((err: any) => {
        if (cancelled || err?.name === 'AbortError') return;
        if (err?.status === 401 || err?.status === 403 || err?.status === 404) {
          clearSession();
          goto(appHref('/login'), { replaceState: true });
        }
      });

    let es: EventSource | null = null;
    if (IS_STATIC_DEMO) {
      sseConnected = true;
    } else {
      try {
        es = new EventSource(appHref(`/api/notify/events/stream?token=${encodeURIComponent(tok)}`));
        es.addEventListener('connected', () => {
          sseConnected = true;
        });
        es.addEventListener('school_alert', (ev) => {
          try {
            const d = JSON.parse((ev as MessageEvent).data);
            notifs = [{ id: d.id, title: d.title, sub: d.message, href: d.linkHref || '/overview', isRead: false }, ...notifs];
            unreadCount += 1;
            showToast(`🔔 ${d.title}`);
          } catch {}
        });
        es.onerror = () => {
          sseConnected = false;
        };
      } catch {}
    }

    return () => {
      cancelled = true;
      ac.abort();
      es?.close();
    };
  });

  async function loadSpotlightAndAlerts(profile: UserProfile) {
    const intents = INTENT_ACTIONS.filter((a) => a.roles.includes(profile.role)).map((a) => ({
      title: a.title,
      subtitle: a.subtitle,
      href: a.href,
      keywords: a.keywords
    }));
    const mods = MODULES.filter((m) => m.roles.includes(profile.role)).map((m) => ({
      title: moduleLabel(m, profile.role),
      subtitle: `${NAV_GROUP_LABELS[m.group]} Module`,
      href: m.href,
      keywords: moduleLabel(m, profile.role).toLowerCase()
    }));
    const itemsList = [...intents, ...mods];
    try {
      const cRes = await apiFetch<{ courses: any[] }>('/api/academic/courses');
      (cRes.courses || []).forEach((c) => itemsList.push({ title: c.title, subtitle: c.teacher, href: '/academics', keywords: `${c.id} ${c.title}` }));
      if (['Principal', 'Teacher', 'Staff'].includes(profile.role)) {
        const uRes = await apiFetch<{ users: UserProfile[] }>('/api/auth/users?role=Student');
        (uRes.users || []).forEach((u) => {
          const sid = u.linkedStudentId || u.username;
          itemsList.push({
            title: `${u.fullName} (${sid})`,
            subtitle: u.grade || 'Student Profile',
            href: `/student-profile?id=${encodeURIComponent(sid)}`,
            keywords: `${u.fullName} ${sid} ${u.admissionNo || ''}`
          });
        });
      }
    } catch {}
    searchItems = itemsList;

    const items: { id?: number; title: string; sub: string; href: string; isRead?: boolean }[] = [];
    try {
      const [evRes, nRes] = await Promise.all([
        apiFetch<{ notifications: any[]; unreadCount: number }>('/api/notify/notifications').catch(() => ({ notifications: [], unreadCount: 0 })),
        apiFetch<{ notices: any[] }>('/api/comms/notices').catch(() => ({ notices: [] }))
      ]);
      (evRes.notifications || []).slice(0, 6).forEach((ev) =>
        items.push({ id: ev.id, title: ev.title, sub: `${ev.category} · ${ev.message}`, href: ev.linkHref || '/overview', isRead: ev.isRead })
      );
      (nRes.notices || []).slice(0, 2).forEach((n) =>
        items.push({ title: n.title, sub: `Notice · ${n.target}`, href: '/communication', isRead: true })
      );
      unreadCount = evRes.unreadCount ?? items.filter((i) => !i.isRead).length;
    } catch {}
    notifs = items;
  }

  async function markNotifRead(it: any) {
    notifOpen = false;
    if (it?.id && !it.isRead) {
      it.isRead = true;
      notifs = [...notifs];
      unreadCount = Math.max(0, unreadCount - 1);
      apiFetch(`/api/notify/notifications/${it.id}/read`, { method: 'PATCH' }).catch(() => {});
    }
  }

  async function markAllAlertsRead() {
    try {
      await apiFetch('/api/notify/notifications/read-all', { method: 'PATCH' });
      notifs = notifs.map((n) => ({ ...n, isRead: true }));
      unreadCount = 0;
    } catch {}
  }

  function handleLogout() {
    clearSession();
    goto(appHref('/login'));
  }

  async function handleDemoSwitch(username: string) {
    try {
      const loginFallback = () =>
        apiFetch<{ token: string; profile: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password: 'password123' })
        });
      const data = await (user?.role === 'Principal'
        ? apiFetch<{ token: string; profile: UserProfile }>('/api/auth/impersonate', {
            method: 'POST',
            body: JSON.stringify({ username })
          }).catch(loginFallback)
        : loginFallback());
      setSession(data.token, data.profile);
      showToast(`Signed in as ${data.profile.fullName} (${data.profile.role})`);
      window.location.href = appHref(getLandingPage(data.profile));
    } catch (err: any) {
      showToast(err.message, true);
    }
  }

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    theme = next;
    applyTheme(next);
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (typeof window !== 'undefined' && window.innerWidth <= 640) {
        mobileSearchOpen = true;
        setTimeout(() => mobSearchInputEl?.focus(), 30);
      } else {
        searchOpen = true;
        searchInputEl?.focus();
      }
    } else if (e.key === 'Escape') {
      searchOpen = false;
      mobileSearchOpen = false;
      notifOpen = false;
      mobileMenu = false;
    }
  }

  function openMobileSearch() {
    mobileSearchOpen = !mobileSearchOpen;
    notifOpen = false;
    if (mobileSearchOpen) {
      setTimeout(() => mobSearchInputEl?.focus(), 30);
    }
  }

  const modKey = $derived(inferModuleKey(pathname, user?.role));
  const allowedModules = $derived(user ? MODULES.filter((m) => m.roles.includes(user!.role)) : []);
  const subLinks = $derived(user ? (SUBMENUS[modKey] || SUBMENUS.home).filter((l) => l.roles.includes(user!.role)) : []);
  const quickItems = $derived(
    user
      ? [
          { href: '/parent-portal', label: 'Parent Desk', roles: ['Principal', 'Teacher', 'Parent'] as Role[] },
          { href: '/principal-ops', label: 'Principal Compliance', roles: ['Principal'] as Role[] },
          { href: '/logins', label: 'Manage Logins', roles: ['Principal'] as Role[] },
          { href: '/finance', label: 'Fees Ledger (₹)', roles: ['Principal', 'Accountant', 'Parent'] as Role[] },
          { href: '/settings', label: 'Account Settings', roles: ALL_ROLES }
        ].filter((q) => q.roles.includes(user!.role))
      : []
  );

  function resolveHref(href: string) {
    const raw =
      href === '/student-profile' && user?.linkedStudentId
        ? `/student-profile?id=${encodeURIComponent(user.linkedStudentId)}`
        : href;
    return appHref(raw);
  }

  const matches = $derived(
    searchQ.trim()
      ? searchItems
          .filter((i) => {
            const q = searchQ.toLowerCase();
            return (
              i.title.toLowerCase().includes(q) ||
              i.subtitle.toLowerCase().includes(q) ||
              (i.keywords || '').toLowerCase().includes(q)
            );
          })
          .slice(0, 8)
      : []
  );

  const demoRoleAccounts = $derived(
    ALL_ROLES.map((r) => dirUsers.find((u) => u.role === r)).filter((u): u is UserProfile => Boolean(u))
  );
</script>

<svelte:head>
  <title>{title} · School OS Enterprise</title>
</svelte:head>

<svelte:window onkeydown={handleWindowKeydown} />

{#if !user}
  <div class="main-content" style="max-width: 960px; margin: 40px auto;">
    <div class="card">
      <div class="skeleton" style="width: 40%; margin-bottom: 12px;"></div>
      <div class="skeleton" style="width: 75%;"></div>
    </div>
  </div>
{:else}
  <div class="app-frame">
    <header class="bar-top">
      <div class="bar-top-inner">
        <div class="bar-top-left">
          <button type="button" class="mobile-menu-btn" onclick={() => (mobileMenu = true)} aria-label="Open menu">
            <Menu size={18} />
          </button>
          <a class="school-brand" href={appHref(getLandingPage(user))}>
            <img src={appHref('/school-icon.svg')} alt="School OS Enterprise Crest" width="34" height="34" style="border-radius: 9px; flex-shrink: 0;" />
            <div>
              <strong>{tenantState.value.schoolName || 'School OS Enterprise'}</strong>
              <small>{tenantState.value.city || 'Hanamkonda'} · {tenantState.value.board || 'Classes 1–10'} · {tenantState.value.academicYear || '2026-27'}</small>
            </div>
          </a>
        </div>

        <div class="search-box">
          <span class="search-ico"><Search size={14} /></span>
          <input
            bind:this={searchInputEl}
            value={searchQ}
            oninput={(e) => {
              searchQ = (e.target as HTMLInputElement).value;
              searchOpen = true;
            }}
            onfocus={() => (searchOpen = true)}
            onblur={() => setTimeout(() => (searchOpen = false), 180)}
            placeholder="What do you want to do? e.g. 'bonafide', 'UPI', 'absent'..."
          />
          <span class="search-kbd mono">⌘K</span>
          {#if searchOpen && searchQ.trim()}
            <div class="spotlight-results" transition:fly={{ y: -6, duration: 150, easing: cubicOut }}>
              {#if matches.length}
                {#each matches as m}
                  <a
                    class="spotlight-item"
                    href={appHref(m.href)}
                    onmousedown={(e) => {
                      e.preventDefault();
                      searchOpen = false;
                      goto(appHref(m.href));
                    }}
                  >
                    <strong>{m.title}</strong>
                    <small style="color: var(--muted);">{m.subtitle}</small>
                  </a>
                {/each}
              {:else}
                <div class="spotlight-item"><span>No match found</span></div>
              {/if}
            </div>
          {/if}
        </div>

        <div class="top-controls">
          <button
            type="button"
            class="btn btn-sm mobile-search-btn"
            onclick={openMobileSearch}
            aria-label="Search campus"
          >
            <Search size={15} />
          </button>

          <div class="notif-wrap">
            <button type="button" class="btn btn-sm notif-btn" onclick={() => (notifOpen = !notifOpen)} aria-label="Notifications">
              <Bell size={15} />
              {#if unreadCount > 0}
                <span class="notif-badge">{unreadCount}</span>
              {/if}
            </button>
            {#if notifOpen}
              <div class="notif-backdrop" role="presentation" transition:fade={{ duration: 150 }} onclick={() => (notifOpen = false)}></div>
              <div class="notif-popover" role="dialog" aria-label="Live Alerts" transition:fly={{ y: -8, duration: 180, easing: cubicOut }}>
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                  <strong style="font-size: 0.84rem; color: var(--text-strong);">
                    Live Alerts
                    <span class={`badge ${sseConnected ? 'good' : 'warn'}`} style="margin-left: 4px; padding: 1px 6px; font-size: 0.65rem;">
                      {sseConnected ? 'Live' : 'Ready'}
                    </span>
                  </strong>
                  <div class="chip-row">
                    <button class="btn btn-sm" type="button" style="padding: 2px 8px; min-height: 26px;" onclick={markAllAlertsRead}>
                      Mark read
                    </button>
                    <button class="btn btn-sm" type="button" style="padding: 2px 8px; min-height: 26px;" onclick={() => (notifOpen = false)} aria-label="Close alerts">
                      ✕
                    </button>
                  </div>
                </div>
                {#if notifs.length}
                  {#each notifs as it}
                    <a
                      class="spotlight-item"
                      href={appHref(it.href)}
                      onclick={() => markNotifRead(it)}
                      style={`border: 1px solid var(--border); background: ${it.isRead ? 'var(--surface)' : 'var(--surface-subtle)'};`}
                    >
                      <div>
                        <strong>{it.title}</strong><br />
                        <small style="color: var(--muted);">{it.sub}</small>
                      </div>
                      <span>→</span>
                    </a>
                  {/each}
                {:else}
                  <small style="color: var(--muted);">All caught up!</small>
                {/if}
              </div>
            {/if}
          </div>

          <div class="user-pill desktop-only-ctrl">
            <span class="user-pill-name">{user.fullName}</span>
            <span class="badge info">{user.role}</span>
          </div>

          {#if user.role === 'Principal' && demoRoleAccounts.length > 0}
            <select
              class="role-select desktop-only-ctrl"
              value={user.username}
              onchange={(e) => handleDemoSwitch((e.target as HTMLSelectElement).value)}
              aria-label="Switch demo role"
            >
              {#each demoRoleAccounts as u}
                <option value={u.username}>View as {u.role}</option>
              {/each}
            </select>
          {/if}

          {#if pwaState.prompt && !pwaState.installed}
            <button type="button" class="btn btn-primary btn-sm" onclick={() => triggerPwaInstall()} title="Add to Home Screen">
              <Download size={14} /> <span class="desktop-only-ctrl">Install</span>
            </button>
          {/if}

          <button type="button" class="btn btn-sm desktop-only-ctrl" onclick={toggleTheme}>
            {#if theme === 'dark'}
              <Sun size={14} /> Light
            {:else}
              <Moon size={14} /> Dark
            {/if}
          </button>
          <button type="button" class="btn btn-soft btn-sm desktop-only-ctrl" onclick={handleLogout}>Sign Out</button>
        </div>
      </div>

      {#if mobileSearchOpen}
        <div class="mobile-search-sheet" transition:fly={{ y: -8, duration: 180, easing: cubicOut }}>
          <div style="display: flex; align-items: center; gap: 8px;">
            <div style="position: relative; flex: 1;">
              <span class="search-ico"><Search size={14} /></span>
              <input
                bind:this={mobSearchInputEl}
                class="input-sm"
                style="padding-left: 32px;"
                value={searchQ}
                oninput={(e) => (searchQ = (e.target as HTMLInputElement).value)}
                placeholder="Search students, classes, modules..."
              />
            </div>
            <button type="button" class="btn btn-sm" onclick={() => (mobileSearchOpen = false)} aria-label="Close search">✕</button>
          </div>
          {#if searchQ.trim()}
            <div style="margin-top: 8px; max-height: 55vh; overflow-y: auto;">
              {#if matches.length}
                {#each matches as m}
                  <a
                    class="spotlight-item"
                    href={appHref(m.href)}
                    onclick={() => (mobileSearchOpen = false)}
                  >
                    <strong>{m.title}</strong>
                    <small style="color: var(--muted);">{m.subtitle}</small>
                  </a>
                {/each}
              {:else}
                <div class="spotlight-item"><span>No match found</span></div>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
    </header>

    <nav class="bar-modules">
      <div class="bar-modules-inner">
        {#each allowedModules as m}
          <a href={resolveHref(m.href)} class={`mod-link ${m.id === modKey ? 'active' : ''}`}>
            {moduleLabel(m, user.role)}
          </a>
        {/each}
      </div>
    </nav>

    {#if mobileMenu}
      <div class="submenu-backdrop open" role="presentation" transition:fade={{ duration: 180 }} onclick={() => (mobileMenu = false)}></div>
    {/if}

    <div class="app-body">
      <aside class={`bar-submenu ${mobileMenu ? 'open' : ''}`}>
        <div class="submenu-mobile-head">
          <div style="display: flex; align-items: center; gap: 8px;">
            <img src={appHref('/school-icon.svg')} alt="School Crest" width="24" height="24" style="border-radius: 6px;" />
            <strong>Campus Menu</strong>
          </div>
          <button type="button" class="btn btn-sm" onclick={() => (mobileMenu = false)}>✕</button>
        </div>

        <div class="mobile-only-section">
          {#each GROUP_ORDER as grp}
            {@const grpItems = allowedModules.filter((m) => m.group === grp)}
            {#if grpItems.length}
              <div class="sub-group-title" style="margin-top: 8px;">{NAV_GROUP_LABELS[grp]}</div>
              <nav class="sub-nav">
                {#each grpItems as m}
                  <a
                    href={resolveHref(m.href)}
                    class={`sub-link ${m.id === modKey ? 'active' : ''}`}
                    onclick={() => (mobileMenu = false)}
                  >
                    {moduleLabel(m, user.role)}
                  </a>
                {/each}
              </nav>
            {/if}
          {/each}
        </div>

        {#each GROUP_ORDER as grp}
          {@const grpItems = allowedModules.filter((m) => m.group === grp)}
          {#if grpItems.length}
            <div class="desktop-only-ctrl">
              <div class="sub-group-title">{NAV_GROUP_LABELS[grp]}</div>
              <nav class="sub-nav">
                {#each grpItems as m}
                  <a
                    href={resolveHref(m.href)}
                    class={`sub-link ${m.id === modKey ? 'active' : ''}`}
                    onclick={() => (mobileMenu = false)}
                  >
                    {moduleLabel(m, user.role)}
                  </a>
                {/each}
              </nav>
            </div>
          {/if}
        {/each}

        <div>
          <div class="sub-group-title">Inside {eyebrow}</div>
          <nav class="sub-nav">
            {#each subLinks as l}
              <a
                href={resolveHref(l.href)}
                class={`sub-link ${pathname === appHref(l.href) ? 'active' : ''}`}
                onclick={() => (mobileMenu = false)}
              >
                {l.label}
              </a>
            {/each}
          </nav>
        </div>

        <div>
          <div class="sub-group-title">Quick Access</div>
          <div class="sub-nav">
            {#each quickItems as q}
              <a href={appHref(q.href)} class="sub-link" onclick={() => (mobileMenu = false)}>
                {q.label}
              </a>
            {/each}
          </div>
        </div>

        <div class="user-summary-box">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
            <strong>{user.fullName}</strong>
            <span class="badge info">{user.role}</span>
          </div>
          <small>{user.grade || 'Hanamkonda Campus'}</small>
          {#if user.role === 'Principal' && demoRoleAccounts.length > 0}
            <select
              class="role-select mobile-only-section"
              style="width: 100%; max-width: none; margin-top: 6px;"
              value={user.username}
              onchange={(e) => handleDemoSwitch((e.target as HTMLSelectElement).value)}
              aria-label="Switch demo role"
            >
              {#each demoRoleAccounts as u}
                <option value={u.username}>View as {u.role}</option>
              {/each}
            </select>
          {/if}
          <div class="mobile-only-grid">
            <button type="button" class="btn btn-sm" style="justify-content: center;" onclick={toggleTheme}>
              {#if theme === 'dark'}<Sun size={14} /> Light{:else}<Moon size={14} /> Dark{/if}
            </button>
            <button type="button" class="btn btn-soft btn-sm" style="justify-content: center;" onclick={handleLogout}>
              <LogOut size={14} /> Sign Out
            </button>
          </div>
          <button
            type="button"
            class="btn btn-sm desktop-only-ctrl"
            style="margin-top: 6px; justify-content: center;"
            onclick={handleLogout}
          >
            Switch Role / Account
          </button>
        </div>
      </aside>

      <main class="main-content">
        {#key pathname}
          <div class="route-stage" in:fly={{ y: 8, duration: 220, easing: cubicOut }}>
            <div class="page-header">
              <div>
                <h1>{title}</h1>
                <p>{eyebrow}</p>
              </div>
            </div>
            {@render children(user)}
          </div>
        {/key}
      </main>
    </div>

    <nav class="mobile-bottom-nav" aria-label="Bottom Navigation">
      {#each allowedModules.slice(0, 5) as m}
        <a href={resolveHref(m.href)} class={`mob-tab ${m.id === modKey ? 'active' : ''}`}>
          {#if m.id === 'home'}<LayoutGrid size={16} />
          {:else if m.id === 'principal'}<ShieldCheck size={16} />
          {:else if m.id === 'parent'}<Users size={16} />
          {:else if m.id === 'students'}<GraduationCap size={16} />
          {:else if m.id === 'dossier'}<GraduationCap size={16} />
          {:else if m.id === 'teachers'}<Users size={16} />
          {:else if m.id === 'academics'}<BookOpen size={16} />
          {:else if m.id === 'attendance'}<CheckSquare size={16} />
          {:else if m.id === 'timetable'}<Calendar size={16} />
          {:else if m.id === 'finance'}<IndianRupee size={16} />
          {:else if m.id === 'payroll'}<Wallet size={16} />
          {:else if m.id === 'admissions'}<UserPlus size={16} />
          {:else if m.id === 'campus'}<Building2 size={16} />
          {:else if m.id === 'comms'}<Bell size={16} />
          {:else}<Sparkles size={16} />
          {/if}
          <span>{moduleShortLabel(m, user.role)}</span>
        </a>
      {/each}
    </nav>
  </div>
{/if}

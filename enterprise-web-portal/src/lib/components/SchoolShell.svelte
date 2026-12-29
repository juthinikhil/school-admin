<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import {
    ArrowLeft,
    BarChart3,
    BookOpen,
    Building2,
    Bus,
    Calendar,
    CalendarCheck2,
    ChevronDown,
    ChevronRight,
    ClipboardCheck,
    Globe,
    GraduationCap,
    IndianRupee,
    KeyRound,
    LayoutDashboard,
    LogOut,
    MapPin,
    MessageSquare,
    Moon,
    MoreHorizontal,
    PanelLeftClose,
    PanelLeftOpen,
    Plus,
    QrCode,
    Search,
    Settings,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    Star,
    Sun,
    User,
    UserPlus,
    Users,
    Wallet,
    X
  } from '@lucide/svelte';
  import CommandBar from './shell/CommandBar.svelte';
  import AlertStream from './shell/AlertStream.svelte';
  import LiveTelemetryPill from './os/LiveTelemetryPill.svelte';
  import QrCheckinDrawer from './os/QrCheckinDrawer.svelte';
  import {
    DEFAULT_PINS_BY_ROLE,
    NAV_GROUPS,
    getNavEntryByPath,
    getNavForUser,
    getNavLabel,
    getNavTeLabel,
    getSiblingTabs,
    isNavEntryActive,
    isNavEntryVisible,
    searchNavEntries,
    type NavEntry,
    type NavGroupId
  } from '#lib/nav';
  import {
    apiFetch,
    appHref,
    applyTheme,
    canAccess,
    clearSession,
    getLandingPage,
    getSiteSettings,
    getStoredUser,
    getTheme,
    getToken,
    initLang,
    langState,
    refreshTenantBranding,
    setLang,
    setSession,
    showToast,
    tenantState,
    tr,
    type Role,
    type UserProfile
  } from '#lib/school.svelte';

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

  const RAIL_STORAGE_KEY = 'jananvarta_rail_collapsed_v1';
  const MAX_PINS = 5;

  let user = $state<UserProfile | null>(null);
  let verifiedToken = '';
  let viewportWidth = $state(1440);
  let theme = $state<'light' | 'dark'>('light');
  let cmdOpen = $state(false);
  let qrOpen = $state(false);
  let mobileMenu = $state(false);
  let quickOpen = $state(false);
  let profileOpen = $state(false);
  let railCollapsed = $state(false);
  let sheetQuery = $state('');
  let sheetSearchEl = $state<HTMLInputElement | null>(null);
  let pinnedIds = $state<string[]>([]);
  let collapsedGroups = $state<Record<string, boolean>>({});
  let dockHidden = $state(false);
  let lastScrollY = 0;

  let emergencyAlert = $state<{ id?: number; title: string; sub: string; href: string } | null>(null);
  let alertRef = $state<{ markRead: (a: { id?: number; title: string; sub: string; href: string } | null) => void } | null>(null);

  // Sliding active indicator elements
  let railNavEl = $state<HTMLElement | null>(null);
  let railPillStyle = $state('opacity: 0;');
  let siblingNavEl = $state<HTMLElement | null>(null);
  let siblingPillStyle = $state('opacity: 0;');

  const pathname = $derived(page.url.pathname);
  const cleanPathname = $derived(pathname.replace(/\/$/, '') || '/');
  const isOverview = $derived(cleanPathname === appHref('/overview').replace(/\/$/, ''));
  const backFallback = $derived(
    cleanPathname.startsWith(appHref('/student-profile').replace(/\/$/, '')) && canAccess(user, 'Principal', 'Teacher', 'Staff')
      ? '/students'
      : '/overview'
  );
  const site = $derived(getSiteSettings(tenantState.value));
  const schoolHomepageHref = $derived(
    tenantState.value.slug
      ? appHref(`/school?slug=${encodeURIComponent(tenantState.value.slug)}`)
      : appHref('/')
  );

  const canQrCheckin = $derived(canAccess(user, 'Principal', 'Teacher', 'Staff'));
  const navModel = $derived(getNavForUser(user, site));
  const activeNavEntry = $derived(navModel.allVisible.find((item) => isNavEntryActive(item, pathname, appHref)) || null);
  const siblingTabs = $derived(getSiblingTabs(activeNavEntry, user, site));

  const groupedVisible = $derived(
    NAV_GROUPS.map((group) => ({
      group,
      items: navModel.allVisible.filter((item) => item.group === group.id)
    })).filter((g) => g.items.length > 0)
  );

  const pinnedEntries = $derived.by(() => {
    const byId = new Map(navModel.allVisible.map((e) => [e.id, e]));
    return pinnedIds
      .map((id) => byId.get(id))
      .filter((x): x is NavEntry => Boolean(x))
      .slice(0, MAX_PINS);
  });

  const dockPrimary = $derived.by(() => {
    const pool = pinnedEntries.length ? pinnedEntries : navModel.mobileDock;
    const out: NavEntry[] = [];
    for (const item of pool) {
      if (out.length >= 3) break;
      if (!out.some((d) => d.id === item.id)) out.push(item);
    }
    for (const item of navModel.allVisible) {
      if (out.length >= 3) break;
      if (!out.some((d) => d.id === item.id)) out.push(item);
    }
    return out;
  });

  const sheetFiltered = $derived(
    sheetQuery.trim()
      ? searchNavEntries(sheetQuery, navModel.allVisible, user?.role)
      : []
  );

  const groupLabel = (id: string) => {
    const g = NAV_GROUPS.find((x) => x.id === id);
    return g ? tr(g.label, g.teLabel) : id;
  };
  const labelFor = (item: NavEntry) => tr(getNavLabel(item, user?.role), getNavTeLabel(item, user?.role));
  const dockLabelFor = (item: NavEntry) =>
    tr(item.mobileLabel || getNavLabel(item, user?.role), item.mobileTeLabel || getNavTeLabel(item, user?.role));

  const userInitials = $derived(
    user?.fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'JV'
  );

  function pinStorageKey(u: UserProfile) {
    return `jananvarta_pins_${u.username}_v1`;
  }

  function loadPins(u: UserProfile) {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(pinStorageKey(u));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          pinnedIds = parsed.filter((x) => typeof x === 'string').slice(0, MAX_PINS);
          return;
        }
      }
    } catch {}
    pinnedIds = (DEFAULT_PINS_BY_ROLE[u.role] || ['home']).slice(0, MAX_PINS);
  }

  function togglePin(id: string) {
    if (!user) return;
    let next: string[];
    if (pinnedIds.includes(id)) {
      next = pinnedIds.filter((x) => x !== id);
      showToast(tr('Removed from pinned favorites', 'పిన్ నుండి తీసివేయబడింది'));
    } else {
      if (pinnedIds.length >= MAX_PINS) {
        showToast(tr(`Up to ${MAX_PINS} pinned shortcuts`, `గరిష్టంగా ${MAX_PINS} పిన్‌లు మాత్రమే`), true);
        return;
      }
      next = [...pinnedIds, id];
      showToast(tr('Pinned to quick favorites', 'త్వరిత ఇష్టాలకు పిన్ చేయబడింది'));
    }
    pinnedIds = next;
    try {
      window.localStorage.setItem(pinStorageKey(user), JSON.stringify(next));
    } catch {}
  }

  function toggleGroup(groupId: NavGroupId) {
    collapsedGroups = { ...collapsedGroups, [groupId]: !collapsedGroups[groupId] };
  }

  function toggleRail() {
    railCollapsed = !railCollapsed;
    try {
      window.localStorage.setItem(RAIL_STORAGE_KEY, railCollapsed ? '1' : '0');
    } catch {}
    setTimeout(measureIndicators, 240);
  }

  function resolveHref(href: string) {
    if (href === '/student-profile' && user?.linkedStudentId && !href.includes('?')) {
      return appHref(`/student-profile?id=${encodeURIComponent(user.linkedStudentId)}`);
    }
    return appHref(href);
  }

  function handleBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      const sameOriginRef = document.referrer && document.referrer.startsWith(window.location.origin);
      if (sameOriginRef) {
        window.history.back();
        return;
      }
    }
    goto(appHref(backFallback));
  }

  function jumpToGroup(groupId: NavGroupId) {
    const first = navModel.allVisible.find((i) => i.group === groupId);
    if (first) goto(resolveHref(first.href));
  }

  function measureIndicators() {
    if (typeof window === 'undefined') return;
    if (railNavEl) {
      const active = railNavEl.querySelector<HTMLElement>('.rail-group-list .rail-link.active');
      if (active && active.offsetParent) {
        const navRect = railNavEl.getBoundingClientRect();
        const actRect = active.getBoundingClientRect();
        const top = actRect.top - navRect.top + railNavEl.scrollTop;
        railPillStyle = `transform: translate3d(0, ${top}px, 0); height: ${actRect.height}px; opacity: 1;`;
      } else {
        railPillStyle = 'opacity: 0;';
      }
    }
    if (siblingNavEl) {
      const active = siblingNavEl.querySelector<HTMLElement>('.sibling-tab.active');
      if (active) {
        siblingPillStyle = `transform: translate3d(${active.offsetLeft}px, 0, 0); width: ${active.offsetWidth}px; opacity: 1;`;
        active.scrollIntoView({ behavior: 'auto', inline: 'nearest', block: 'nearest' });
      } else {
        siblingPillStyle = 'opacity: 0;';
      }
    }
  }

  $effect(() => {
    const _p = pathname;
    const _rc = railCollapsed;
    const _cg = collapsedGroups;
    const _st = siblingTabs.length;
    const _lang = langState.value;
    if (typeof window === 'undefined') return;
    const raf = requestAnimationFrame(() => requestAnimationFrame(measureIndicators));
    return () => cancelAnimationFrame(raf);
  });

  // Expand the group holding the active page automatically so users always see where they are.
  $effect(() => {
    const g = activeNavEntry?.group;
    if (g && collapsedGroups[g]) {
      collapsedGroups = { ...collapsedGroups, [g]: false };
    }
  });

  $effect(() => {
    const _p = pathname;
    profileOpen = false;
    mobileMenu = false;
    quickOpen = false;
    dockHidden = false;
    sheetQuery = '';
  });

  $effect(() => {
    if (!(mobileMenu || quickOpen) || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (mobileMenu) {
      setTimeout(() => sheetSearchEl?.focus(), 80);
    }
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  });

  // Hide mobile floating pill dock when scrolling down, peek it right back on scroll up.
  $effect(() => {
    if (typeof window === 'undefined') return;
    lastScrollY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (mobileMenu || quickOpen || y < 60) {
        dockHidden = false;
      } else if (y > lastScrollY + 12) {
        dockHidden = true;
      } else if (y < lastScrollY - 8) {
        dockHidden = false;
      }
      lastScrollY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  });

  // Mobile sheet drag-to-dismiss + edge swipe-right back
  let sheetDragY = $state(0);
  let sheetTouchStartY = 0;
  let edgeSwipeStartX = -1;
  let edgeSwipeStartY = 0;

  function onSheetTouchStart(e: TouchEvent) {
    sheetTouchStartY = e.touches[0]?.clientY ?? 0;
  }
  function onSheetTouchMove(e: TouchEvent) {
    const dy = (e.touches[0]?.clientY ?? 0) - sheetTouchStartY;
    if (dy > 0) sheetDragY = Math.min(dy, 180);
  }
  function onSheetTouchEnd() {
    if (sheetDragY > 72) {
      mobileMenu = false;
      quickOpen = false;
    }
    sheetDragY = 0;
  }

  function onShellTouchStart(e: TouchEvent) {
    const t = e.touches[0];
    if (!t || viewportWidth >= 1024 || isOverview || mobileMenu || quickOpen) {
      edgeSwipeStartX = -1;
      return;
    }
    edgeSwipeStartX = t.clientX <= 22 ? t.clientX : -1;
    edgeSwipeStartY = t.clientY;
  }
  function onShellTouchEnd(e: TouchEvent) {
    if (edgeSwipeStartX < 0) return;
    const t = e.changedTouches[0];
    if (t && t.clientX - edgeSwipeStartX > 72 && Math.abs(t.clientY - edgeSwipeStartY) < 48) {
      handleBack();
    }
    edgeSwipeStartX = -1;
  }

  function onDockClick(e: MouseEvent, item: NavEntry) {
    if (isNavEntryActive(item, pathname, appHref) && typeof window !== 'undefined') {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function enforceRoleAndNotify(profile: UserProfile): boolean {
    if (profile.role !== 'Admin') {
      if (allowedRoles && !allowedRoles.includes(profile.role)) {
        showToast(`Access restricted for ${profile.role}`, true);
        goto(appHref(getLandingPage(profile)), { replaceState: true });
        return false;
      }
      const routeEntry = getNavEntryByPath(pathname, appHref);
      if (routeEntry && routeEntry.id !== 'home' && routeEntry.id !== 'settings' && !isNavEntryVisible(routeEntry, profile, site)) {
        showToast(`${routeEntry.label} is not enabled for ${profile.role}`, true);
        goto(appHref('/overview'), { replaceState: true });
        return false;
      }
    }
    user = profile;
    loadPins(profile);
    onUser?.(profile);
    return true;
  }

  $effect(() => {
    const _path = pathname;
    if (typeof window === 'undefined') return;
    const savedTheme = getTheme();
    theme = savedTheme;
    try {
      railCollapsed = window.localStorage.getItem(RAIL_STORAGE_KEY) === '1';
    } catch {}
    initLang();
    untrack(() => applyTheme(savedTheme));

    const tok = getToken();
    if (!tok) {
      verifiedToken = '';
      goto(appHref('/login'), { replaceState: true });
      return;
    }

    const cached = getStoredUser();
    if (verifiedToken === tok && cached) {
      untrack(() => enforceRoleAndNotify(cached));
      return;
    }

    let cancelled = false;
    const ac = new AbortController();
    apiFetch<{ profile: UserProfile }>('/api/auth/me', { signal: ac.signal })
      .then((me) => {
        if (cancelled) return;
        verifiedToken = tok;
        setSession(tok, me.profile);
        if (!untrack(() => enforceRoleAndNotify(me.profile))) return;
        refreshTenantBranding();
      })
      .catch((err: unknown) => {
        const e = err as { name?: string; status?: number };
        if (cancelled || e?.name === 'AbortError') return;
        if (e?.status === 401 || e?.status === 403 || e?.status === 404) {
          verifiedToken = '';
          clearSession();
          goto(appHref('/login'), { replaceState: true });
        }
      });

    return () => {
      cancelled = true;
      ac.abort();
    };
  });

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
  }

  function toggleLang() {
    setLang(langState.value === 'en' ? 'te' : 'en');
  }

  async function handleLogout() {
    if (getToken()) {
      await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    qrOpen = false;
    cmdOpen = false;
    mobileMenu = false;
    quickOpen = false;
    profileOpen = false;
    verifiedToken = '';
    user = null;
    clearSession();
    goto(appHref('/login'), { replaceState: true });
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement | null)?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement | null)?.isContentEditable;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      cmdOpen = true;
    } else if (e.key === '[' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && viewportWidth >= 1024) {
      e.preventDefault();
      toggleRail();
    } else if (e.key === 'Escape') {
      cmdOpen = false;
      qrOpen = false;
      mobileMenu = false;
      quickOpen = false;
      profileOpen = false;
    }
  }
</script>

<svelte:head>
  <title>{title} · Jananvarta</title>
</svelte:head>

<svelte:window onkeydown={handleWindowKeydown} bind:innerWidth={viewportWidth} onresize={measureIndicators} />

{#snippet navIcon(href: string)}
  {#if href === '/overview'}<LayoutDashboard size={17} />
  {:else if href === '/principal-ops'}<ShieldCheck size={17} />
  {:else if href === '/parent-portal'}<ClipboardCheck size={17} />
  {:else if href === '/students'}<Users size={17} />
  {:else if href === '/student-profile'}<User size={17} />
  {:else if href === '/parents'}<Users size={17} />
  {:else if href === '/teachers'}<GraduationCap size={17} />
  {:else if href === '/admissions'}<UserPlus size={17} />
  {:else if href === '/logins'}<KeyRound size={17} />
  {:else if href === '/attendance'}<CalendarCheck2 size={17} />
  {:else if href === '/academics'}<BookOpen size={17} />
  {:else if href === '/timetable'}<Calendar size={17} />
  {:else if href === '/ai'}<Sparkles size={17} />
  {:else if href === '/finance'}<Wallet size={17} />
  {:else if href === '/payroll'}<IndianRupee size={17} />
  {:else if href === '/reports'}<BarChart3 size={17} />
  {:else if href === '/hostel'}<Building2 size={17} />
  {:else if href === '/telangana'}<MapPin size={17} />
  {:else if href === '/schoolinfo'}<Bus size={17} />
  {:else if href === '/communication'}<MessageSquare size={17} />
  {:else if href === '/settings'}<Settings size={17} />
  {:else if href === '/admin'}<ShieldAlert size={17} />
  {:else}<LayoutDashboard size={17} />
  {/if}
{/snippet}

{#if !user}
  <div class="shell-loading">
    <div class="loading-card">
      <div class="skeleton" style="width:38%;height:18px;margin-bottom:14px;"></div>
      <div class="skeleton" style="width:76%;height:13px;margin-bottom:9px;"></div>
      <div class="skeleton" style="width:58%;height:13px;"></div>
    </div>
  </div>
{:else}
  <a class="skip-link" href="#main-content">{tr('Skip to content', 'కంటెంట్‌కు వెళ్లండి')}</a>
  <div
    class="app-shell has-rail"
    class:rail-is-collapsed={railCollapsed}
    ontouchstart={onShellTouchStart}
    ontouchend={onShellTouchEnd}
  >
    <!-- ── DESKTOP COLLAPSIBLE WORKSPACE SIDEBAR RAIL ── -->
    <aside class="sidebar-rail" aria-label="Workspace navigation">
      <div class="rail-head">
        <a
          href={appHref('/overview')}
          class="rail-brand"
          aria-label={tenantState.value.schoolName || 'Jananvarta'}
        >
          <img src={appHref('/school-icon.svg')} alt="" class="brand-mark" />
          <div class="rail-brand-text">
            <strong>{tenantState.value.schoolName || 'Jananvarta'}</strong>
            <small>{tenantState.value.city || 'Campus'} · {tenantState.value.academicYear || '2026-27'}</small>
          </div>
        </a>
        <button
          type="button"
          class="rail-collapse-btn"
          onclick={toggleRail}
          title={railCollapsed ? tr('Expand sidebar ([)', 'సైడ్‌బార్ విస్తరించండి ([)') : tr('Collapse sidebar ([)', 'సైడ్‌బార్ కుదించండి ([)')}
          aria-label={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {#if railCollapsed}<PanelLeftOpen size={16} />{:else}<PanelLeftClose size={16} />{/if}
        </button>
      </div>

      <button
        type="button"
        class="rail-search-btn"
        onclick={() => (cmdOpen = true)}
        aria-label="Search or ask assistant"
        title="Search (⌘K)"
      >
        <Search size={15} />
        <span class="rail-label">{tr('Jump or ask…', 'వెతకండి…')}</span>
        <kbd class="rail-label">⌘K</kbd>
      </button>

      <nav
        class="rail-nav"
        bind:this={railNavEl}
        onscroll={measureIndicators}
        aria-label="Sidebar links"
      >
        <span class="rail-active-pill" aria-hidden="true" style={railPillStyle}></span>

        {#if pinnedEntries.length > 0}
          <section class="rail-section rail-pins" aria-label="Pinned favorites">
            {#if !railCollapsed}
              <div class="rail-section-title">
                <Star size={11} />
                <span>{tr('Pinned', 'పిన్ చేసినవి')}</span>
              </div>
            {/if}
            <div class="rail-pins-list">
              {#each pinnedEntries as item (item.id)}
                {@const active = isNavEntryActive(item, pathname, appHref)}
                <div class="rail-link-row">
                  <a
                    href={resolveHref(item.href)}
                    class="rail-link"
                    class:active
                    aria-current={active ? 'page' : undefined}
                    title={railCollapsed ? labelFor(item) : undefined}
                  >
                    <span class="rail-ico">{@render navIcon(item.href)}</span>
                    <span class="rail-label">{labelFor(item)}</span>
                  </a>
                  {#if !railCollapsed}
                    <button
                      type="button"
                      class="rail-pin-btn is-pinned"
                      onclick={() => togglePin(item.id)}
                      aria-label={`Unpin ${labelFor(item)}`}
                      title="Unpin"
                    >
                      <Star size={12} fill="currentColor" />
                    </button>
                  {/if}
                </div>
              {/each}
            </div>
          </section>
        {/if}

        <div class="rail-groups">
          {#each groupedVisible as section (section.group.id)}
            {@const isOpen = railCollapsed ? true : !collapsedGroups[section.group.id]}
            <section class="rail-section" aria-label={groupLabel(section.group.id)}>
              {#if !railCollapsed}
                <button
                  type="button"
                  class="rail-section-toggle"
                  aria-expanded={isOpen}
                  onclick={() => toggleGroup(section.group.id)}
                >
                  <span>{groupLabel(section.group.id)}</span>
                  <ChevronDown size={13} class={isOpen ? 'rot-open' : 'rot-closed'} />
                </button>
              {:else}
                <div class="rail-divider" aria-hidden="true"></div>
              {/if}

              <div class="rail-accordion" class:open={isOpen}>
                <div class="rail-accordion-inner rail-group-list">
                  {#each section.items as item (item.href)}
                    {@const active = isNavEntryActive(item, pathname, appHref)}
                    {@const isPinned = pinnedIds.includes(item.id)}
                    <div class="rail-link-row">
                      <a
                        href={resolveHref(item.href)}
                        class="rail-link"
                        class:active
                        aria-current={active ? 'page' : undefined}
                        title={railCollapsed ? labelFor(item) : undefined}
                      >
                        <span class="rail-ico">{@render navIcon(item.href)}</span>
                        <span class="rail-label">{labelFor(item)}</span>
                      </a>
                      {#if !railCollapsed}
                        <button
                          type="button"
                          class="rail-pin-btn"
                          class:is-pinned={isPinned}
                          onclick={() => togglePin(item.id)}
                          aria-label={isPinned ? `Unpin ${labelFor(item)}` : `Pin ${labelFor(item)}`}
                          title={isPinned ? 'Unpin' : 'Pin to favorites'}
                        >
                          <Star size={12} fill={isPinned ? 'currentColor' : 'none'} />
                        </button>
                      {/if}
                    </div>
                  {/each}
                </div>
              </div>
            </section>
          {/each}
        </div>
      </nav>

      <div class="rail-foot">
        <a
          href={appHref('/ai')}
          class="rail-assistant-pill"
          class:active={cleanPathname === appHref('/ai').replace(/\/$/, '')}
          title={tr('School Assistant', 'స్కూల్ అసిస్టెంట్')}
        >
          <Sparkles size={15} />
          <span class="rail-label">{tr('School Assistant', 'స్కూల్ అసిస్టెంట్')}</span>
        </a>
        {#if !railCollapsed}
          <span class="rail-hint"><kbd>[</kbd> {tr('toggle rail', 'సైడ్‌బార్')}</span>
        {/if}
      </div>
    </aside>

    <!-- ── MAIN COLUMN WITH SLIM SINGLE-ROW TOPBAR ── -->
    <div class="shell-main">
      <header class="slim-topbar">
        <div class="slim-topbar-left">
          <!-- Mobile brand -->
          <a href={appHref('/overview')} class="mobile-brand" aria-label="Jananvarta">
            <svg class="brand-mark-sm" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="28" height="28" fill="none" aria-hidden="true">
              <rect width="64" height="64" rx="12" fill="#1F2D3A"/>
              <circle cx="32" cy="23.5" r="8.5" fill="#D4B27A"/>
              <path d="M32 9.5v3.2M21.2 14.2l2.2 2.2M42.8 14.2l-2.2 2.2M15 23.5h3M46 23.5h3" stroke="#D4B27A" stroke-width="2.2" stroke-linecap="round"/>
              <path d="M32 28.5c-5.8-3-12.3-3.4-18.5-1.5V47c6.2-1.9 12.7-1.5 18.5 1.5V28.5z" fill="#F4F8FA"/>
              <path d="M32 28.5c5.8-3 12.3-3.4 18.5-1.5V47c-6.2-1.9-12.7-1.5-18.5 1.5V28.5z" fill="#DCE5EB"/>
              <path d="M32 28.7v19.8" stroke="#1F2A35" stroke-width="2.2" stroke-linecap="round"/>
            </svg>
            <span>Jananvarta</span>
          </a>

          <!-- Desktop unified clickable breadcrumb -->
          <nav class="slim-crumb" aria-label="Breadcrumb">
            {#if !isOverview}
              <button type="button" class="crumb-back" onclick={handleBack} aria-label="Go back">
                <ArrowLeft size={14} />
              </button>
            {/if}
            <a href={appHref('/overview')} class="crumb-link">{tr('Today', 'ఈరోజు')}</a>
            {#if activeNavEntry && activeNavEntry.id !== 'home'}
              <ChevronRight size={13} class="crumb-chev" />
              <button type="button" class="crumb-link crumb-group-btn" onclick={() => jumpToGroup(activeNavEntry.group)}>
                {groupLabel(activeNavEntry.group)}
              </button>
              <ChevronRight size={13} class="crumb-chev" />
              <span class="crumb-current">{title}</span>
            {/if}
          </nav>
        </div>

        <button
          type="button"
          class="slim-search-pill"
          onclick={() => (cmdOpen = true)}
          aria-label="Search students, pages, or ask assistant"
        >
          <Search size={14} />
          <span>{tr('Search students, fees, or ask assistant…', 'వెతకండి లేదా అసిస్టెంట్‌ను అడగండి…')}</span>
          <kbd>⌘K</kbd>
        </button>

        <div class="slim-topbar-right">
          <div class="desktop-only-pill"><LiveTelemetryPill {user} /></div>

          {#if canQrCheckin}
            <button
              type="button"
              class="icon-btn qr-trigger-btn"
              onclick={() => (qrOpen = true)}
              aria-label="Quick QR check-in"
              title="Quick QR Check-In"
            >
              <QrCode size={16} />
            </button>
          {/if}

          <AlertStream bind:this={alertRef} onEmergency={(a) => (emergencyAlert = a)} />

          <div class="nav-profile">
            <button
              type="button"
              class="profile-btn"
              aria-haspopup="menu"
              aria-expanded={profileOpen}
              aria-label={user.fullName}
              onclick={() => (profileOpen = !profileOpen)}
            >
              <span class="profile-avatar">{userInitials}</span>
              <span class="profile-name">{user.fullName.split(' ')[0]}</span>
              <ChevronDown size={13} class="profile-caret" />
            </button>

            {#if profileOpen}
              <div class="profile-menu popover-spring" role="menu">
                <div class="profile-menu-head">
                  <strong>{user.fullName}</strong>
                  <span>{user.role}</span>
                </div>

                <div class="popover-quick-row">
                  {#if site.enableMultilingual}
                    <button type="button" class="popover-chip" onclick={toggleLang}>
                      <Globe size={13} />
                      <span>{langState.value === 'te' ? 'English' : 'తెలుగు'}</span>
                    </button>
                  {/if}
                  <button type="button" class="popover-chip" onclick={toggleTheme}>
                    {#if theme === 'dark'}<Sun size={13} /><span>{tr('Light Mist', 'లైట్')}</span>{:else}<Moon size={13} /><span>{tr('Dark Dusk', 'డార్క్')}</span>{/if}
                  </button>
                </div>

                <a
                  class="profile-menu-link"
                  role="menuitem"
                  href={appHref(user.role === 'Admin' ? '/admin?tab=access' : user.role === 'Principal' ? '/settings' : '/overview')}
                  onclick={() => (profileOpen = false)}
                >
                  <Settings size={15} />
                  <span>
                    {user.role === 'Admin'
                      ? tr('Admin Control & Access', 'అడ్మిన్ నియంత్రణ')
                      : user.role === 'Principal'
                      ? tr('School settings', 'పాఠశాల సెట్టింగులు')
                      : tr('My workspace', 'నా పని ప్రదేశం')}
                  </span>
                </a>
                {#if user.role === 'Principal' || user.role === 'Admin'}
                  <a
                    class="profile-menu-link"
                    role="menuitem"
                    href={schoolHomepageHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onclick={() => (profileOpen = false)}
                  >
                    <Globe size={15} />
                    <span>{tr('School Homepage ↗', 'పాఠశాల హోమ్‌పేజీ ↗')}</span>
                  </a>
                {/if}
                {#if user.role === 'Admin'}
                  <a class="profile-menu-link" role="menuitem" href={appHref('/admin?tab=homepage')} onclick={() => (profileOpen = false)}>
                    <Building2 size={15} />
                    <span>{tr('Webpage Editor', 'వెబ్‌పేజీ ఎడిటర్')}</span>
                  </a>
                  <a class="profile-menu-link" role="menuitem" href={appHref('/admin?tab=system')} onclick={() => (profileOpen = false)}>
                    <ShieldCheck size={15} />
                    <span>{tr('System & Server Health', 'సిస్టమ్ & సర్వర్ స్థితి')}</span>
                  </a>
                  <a class="profile-menu-link" role="menuitem" href={appHref('/admin?tab=enquiry')} onclick={() => (profileOpen = false)}>
                    <MessageSquare size={15} />
                    <span>{tr('WhatsApp & Enquiries', 'వాట్సాప్ & విచారణలు')}</span>
                  </a>
                {/if}
                <button type="button" class="profile-menu-btn danger" role="menuitem" onclick={handleLogout}>
                  <LogOut size={15} />
                  <span>{tr('Sign out', 'లాగ్ అవుట్')}</span>
                </button>
              </div>
            {/if}
          </div>
        </div>
      </header>

      {#if profileOpen}
        <button
          type="button"
          class="nav-dismiss"
          aria-label="Close menu"
          tabindex="-1"
          onclick={() => (profileOpen = false)}
        ></button>
      {/if}

      <div class="main-col">
        <div class="page-masthead">
          <div class="page-masthead-copy">
            {#if eyebrow}<p class="page-eyebrow">{eyebrow}</p>{/if}
            <h1 class="page-title">{title}</h1>
          </div>

          {#if siblingTabs.length > 1}
            <nav class="sibling-nav" bind:this={siblingNavEl} aria-label="Section views">
              <span class="sibling-thumb" aria-hidden="true" style={siblingPillStyle}></span>
              {#each siblingTabs as sib (sib.id)}
                {@const active = isNavEntryActive(sib, pathname, appHref)}
                <a
                  href={resolveHref(sib.href)}
                  class="sibling-tab"
                  class:active
                  aria-current={active ? 'page' : undefined}
                >
                  {@render navIcon(sib.href)}
                  <span>{labelFor(sib)}</span>
                </a>
              {/each}
            </nav>
          {/if}
        </div>

        <main class="content" id="main-content">
          {#if emergencyAlert}
            <div class="emergency-banner" role="status">
              <div><strong>{emergencyAlert.title}:</strong> {emergencyAlert.sub}</div>
              <button class="btn btn-sm" type="button" onclick={() => alertRef?.markRead(emergencyAlert)}>Acknowledge</button>
            </div>
          {/if}

          {#key pathname}
            <div class="tab-stage" in:fly={{ y: 10, duration: 220, easing: cubicOut }}>
              {@render children(user)}
            </div>
          {/key}
        </main>
      </div>
    </div>

    <!-- ── MOBILE FLOATING AUTO-HIDING PILL DOCK ── -->
    <nav class="floating-dock" class:dock-hidden={dockHidden} aria-label="Mobile navigation">
      {#each dockPrimary.slice(0, 2) as item (item.href)}
        <a
          href={resolveHref(item.href)}
          class="fdock-item"
          class:active={isNavEntryActive(item, pathname, appHref)}
          aria-current={isNavEntryActive(item, pathname, appHref) ? 'page' : undefined}
          onclick={(e) => onDockClick(e, item)}
        >
          {@render navIcon(item.href)}
          <span>{dockLabelFor(item)}</span>
        </a>
      {/each}

      <button
        type="button"
        class="fdock-fab"
        onclick={() => (quickOpen = true)}
        aria-label={tr('Quick actions', 'త్వరిత పనులు')}
      >
        <Plus size={22} strokeWidth={2.5} />
      </button>

      {#if dockPrimary[2]}
        {@const item = dockPrimary[2]}
        <a
          href={resolveHref(item.href)}
          class="fdock-item"
          class:active={isNavEntryActive(item, pathname, appHref)}
          aria-current={isNavEntryActive(item, pathname, appHref) ? 'page' : undefined}
          onclick={(e) => onDockClick(e, item)}
        >
          {@render navIcon(item.href)}
          <span>{dockLabelFor(item)}</span>
        </a>
      {/if}

      <button
        type="button"
        class="fdock-item"
        class:active={mobileMenu}
        onclick={() => (mobileMenu = true)}
        aria-label="Open full navigation"
        aria-expanded={mobileMenu}
      >
        <MoreHorizontal size={19} />
        <span>{tr('Menu', 'మెనూ')}</span>
      </button>
    </nav>

    <!-- ── MOBILE QUICK ACTIONS SHEET ── -->
    {#if quickOpen}
      <div class="nav-sheet-backdrop" role="presentation" transition:fade={{ duration: 150 }} onclick={() => (quickOpen = false)}></div>
      <aside
        class="nav-sheet quick-sheet"
        aria-label="Quick actions"
        style={sheetDragY > 0 ? `transform: translateY(${sheetDragY}px)` : undefined}
        transition:fly={{ y: 48, duration: 220, easing: cubicOut }}
      >
        <div class="nav-sheet-head" ontouchstart={onSheetTouchStart} ontouchmove={onSheetTouchMove} ontouchend={onSheetTouchEnd}>
          <span class="nav-sheet-grab" aria-hidden="true"></span>
          <div class="nav-sheet-head-row">
            <strong>{tr('Quick Actions', 'త్వరిత పనులు')}</strong>
            <button type="button" class="icon-btn" onclick={() => (quickOpen = false)} aria-label="Close"><X size={18} /></button>
          </div>
        </div>
        <div class="quick-grid">
          <button type="button" class="quick-tile" onclick={() => { quickOpen = false; cmdOpen = true; }}>
            <Search size={20} />
            <strong>{tr('Jump / Search', 'వెతకండి')}</strong>
            <small>{tr('Find student or page', 'విద్యార్థి లేదా పేజీ')}</small>
          </button>
          <a href={appHref('/ai')} class="quick-tile" onclick={() => (quickOpen = false)}>
            <Sparkles size={20} />
            <strong>{tr('School Assistant', 'అసిస్టెంట్')}</strong>
            <small>{tr('Instant EN/తె drafts', 'తక్షణ టెంప్లేట్లు')}</small>
          </a>
          {#if canQrCheckin}
            <button type="button" class="quick-tile" onclick={() => { quickOpen = false; qrOpen = true; }}>
              <QrCode size={20} />
              <strong>{tr('QR Check-in', 'QR హాజరు')}</strong>
              <small>{tr('Scan gate / class ID', 'స్కాన్ చేయండి')}</small>
            </button>
          {/if}
          {#if canAccess(user, 'Principal', 'Teacher', 'Staff')}
            <a href={appHref('/attendance')} class="quick-tile" onclick={() => (quickOpen = false)}>
              <CalendarCheck2 size={20} />
              <strong>{tr('Attendance', 'హాజరు')}</strong>
              <small>{tr('Roll-call & leave', 'రోల్-కాల్ & లీవ్')}</small>
            </a>
          {/if}
          <a href={appHref('/communication')} class="quick-tile" onclick={() => (quickOpen = false)}>
            <MessageSquare size={20} />
            <strong>{tr('Messages', 'సందేశాలు')}</strong>
            <small>{tr('Circulars & alerts', 'సర్క్యులర్లు')}</small>
          </a>
          <button type="button" class="quick-tile" onclick={() => { toggleTheme(); quickOpen = false; }}>
            {#if theme === 'dark'}<Sun size={20} />{:else}<Moon size={20} />{/if}
            <strong>{theme === 'dark' ? tr('Light Mist', 'లైట్ థీమ్') : tr('Dark Dusk', 'డార్క్ థీమ్')}</strong>
            <small>{tr('Switch appearance', 'రూపాన్ని మార్చండి')}</small>
          </button>
        </div>
      </aside>
    {/if}

    <!-- ── MOBILE SEARCHABLE MENU SHEET WITH PINNING ── -->
    {#if mobileMenu}
      <div
        class="nav-sheet-backdrop"
        role="presentation"
        transition:fade={{ duration: 150 }}
        onclick={() => (mobileMenu = false)}
      ></div>
      <aside
        class="nav-sheet"
        aria-label="All navigation"
        style={sheetDragY > 0 ? `transform: translateY(${sheetDragY}px)` : undefined}
        transition:fly={{ y: 48, duration: 220, easing: cubicOut }}
      >
        <div
          class="nav-sheet-head"
          ontouchstart={onSheetTouchStart}
          ontouchmove={onSheetTouchMove}
          ontouchend={onSheetTouchEnd}
        >
          <span class="nav-sheet-grab" aria-hidden="true"></span>
          <div class="nav-sheet-head-row">
            <strong>{tr('All Workspaces', 'అన్ని వర్క్‌స్పేస్‌లు')}</strong>
            <button type="button" class="icon-btn" onclick={() => (mobileMenu = false)} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>
          <div class="sheet-search-well">
            <Search size={15} />
            <input
              bind:this={sheetSearchEl}
              bind:value={sheetQuery}
              type="search"
              placeholder={tr('Filter pages… (fees, bus, tc, quiz)', 'పేజీలను వెతకండి…')}
              aria-label="Filter navigation"
            />
            {#if sheetQuery}
              <button type="button" class="sheet-clear" onclick={() => (sheetQuery = '')} aria-label="Clear">
                <X size={13} />
              </button>
            {/if}
          </div>
        </div>

        <div class="nav-sheet-body">
          {#if sheetQuery.trim()}
            <div class="nav-sheet-group">
              <div class="nav-sheet-group-title">{tr('Matches', 'ఫలితాలు')} ({sheetFiltered.length})</div>
              {#if sheetFiltered.length}
                <div class="nav-sheet-grid">
                  {#each sheetFiltered as item (item.id)}
                    <div class="sheet-tile-wrap">
                      <a
                        class="nav-sheet-link"
                        class:active={isNavEntryActive(item, pathname, appHref)}
                        href={resolveHref(item.href)}
                        onclick={() => (mobileMenu = false)}
                      >
                        {@render navIcon(item.href)}
                        <span>{labelFor(item)}</span>
                      </a>
                      <button
                        type="button"
                        class="sheet-pin-btn"
                        class:is-pinned={pinnedIds.includes(item.id)}
                        onclick={() => togglePin(item.id)}
                        aria-label={pinnedIds.includes(item.id) ? 'Unpin' : 'Pin'}
                      >
                        <Star size={12} fill={pinnedIds.includes(item.id) ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  {/each}
                </div>
              {:else}
                <p class="sheet-empty">{tr('No workspace matches your filter.', 'సరిపోయే వర్క్‌స్పేస్ లేదు.')}</p>
              {/if}
            </div>
          {:else}
            {#if pinnedEntries.length > 0}
              <div class="nav-sheet-group">
                <div class="nav-sheet-group-title">{tr('Pinned Favorites', 'పిన్ చేసిన ఇష్టాలు')} ({pinnedEntries.length}/{MAX_PINS})</div>
                <div class="nav-sheet-grid">
                  {#each pinnedEntries as item (item.id)}
                    <div class="sheet-tile-wrap">
                      <a
                        class="nav-sheet-link"
                        class:active={isNavEntryActive(item, pathname, appHref)}
                        href={resolveHref(item.href)}
                        onclick={() => (mobileMenu = false)}
                      >
                        {@render navIcon(item.href)}
                        <span>{labelFor(item)}</span>
                      </a>
                      <button
                        type="button"
                        class="sheet-pin-btn is-pinned"
                        onclick={() => togglePin(item.id)}
                        aria-label="Unpin"
                      >
                        <Star size={12} fill="currentColor" />
                      </button>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}

            {#each groupedVisible as section (section.group.id)}
              <div class="nav-sheet-group">
                <div class="nav-sheet-group-title">{groupLabel(section.group.id)}</div>
                <div class="nav-sheet-grid">
                  {#each section.items as item (item.id)}
                    {@const isPinned = pinnedIds.includes(item.id)}
                    <div class="sheet-tile-wrap">
                      <a
                        class="nav-sheet-link"
                        class:active={isNavEntryActive(item, pathname, appHref)}
                        href={resolveHref(item.href)}
                        onclick={() => (mobileMenu = false)}
                      >
                        {@render navIcon(item.href)}
                        <span>{labelFor(item)}</span>
                      </a>
                      <button
                        type="button"
                        class="sheet-pin-btn"
                        class:is-pinned={isPinned}
                        onclick={() => togglePin(item.id)}
                        aria-label={isPinned ? 'Unpin' : 'Pin'}
                      >
                        <Star size={12} fill={isPinned ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  {/each}
                </div>
              </div>
            {/each}
          {/if}
        </div>

        <div class="nav-sheet-foot">
          <div class="nav-sheet-user">
            <span class="profile-avatar">{userInitials}</span>
            <div class="nav-sheet-user-meta">
              <strong>{user.fullName}</strong>
              <small>{user.role}</small>
            </div>
          </div>
          <div class="nav-sheet-tools">
            {#if site.enableMultilingual}
              <button type="button" class="btn btn-sm" onclick={toggleLang}>
                {langState.value === 'te' ? 'EN' : 'తె'}
              </button>
            {/if}
            <button type="button" class="btn btn-sm" onclick={handleLogout}>
              <LogOut size={14} />
              <span>{tr('Sign out', 'లాగ్ అవుట్')}</span>
            </button>
          </div>
        </div>
      </aside>
    {/if}

    <CommandBar {user} bind:open={cmdOpen} />

    {#if canQrCheckin}
      <QrCheckinDrawer open={qrOpen} onClose={() => (qrOpen = false)} />
    {/if}
  </div>
{/if}

<style>
  .shell-loading {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 1.5rem;
    background-color: var(--bg-stage);
  }

  .loading-card {
    width: min(35rem, 100%);
    background-color: var(--bg-surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-card);
    padding: 1.5rem;
  }

  .brand-mark {
    width: 2.05rem;
    height: 2.05rem;
    border-radius: 10px;
    flex-shrink: 0;
    object-fit: cover;
    box-shadow: var(--shadow-raised-xs);
    border: 1px solid var(--border-subtle);
  }

  .brand-mark-sm {
    display: block;
    flex-shrink: 0;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 8px;
    object-fit: cover;
    border: 1px solid var(--border-subtle);
  }

  .qr-trigger-btn {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
  }

  .qr-trigger-btn:hover { color: var(--accent-signal); }
</style>

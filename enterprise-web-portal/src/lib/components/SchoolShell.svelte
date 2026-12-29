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
    QrCode,
    Search,
    Settings,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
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
    NAV_GROUPS,
    getNavEntryByPath,
    getNavForUser,
    getNavLabel,
    getNavTeLabel,
    isNavEntryActive,
    isNavEntryVisible,
    type NavEntry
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

  let user = $state<UserProfile | null>(null);
  let verifiedToken = '';
  let viewportWidth = $state(1440);
  let theme = $state<'light' | 'dark'>('light');
  let cmdOpen = $state(false);
  let qrOpen = $state(false);
  let mobileMenu = $state(false);
  let moreOpen = $state(false);
  let profileOpen = $state(false);
  let emergencyAlert = $state<{ id?: number; title: string; sub: string; href: string } | null>(null);
  let alertRef = $state<{ markRead: (a: { id?: number; title: string; sub: string; href: string } | null) => void } | null>(null);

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

  $effect(() => {
    const _p = pathname;
    moreOpen = false;
    profileOpen = false;
    mobileMenu = false;
  });

  $effect(() => {
    if (!mobileMenu || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  });

  let sheetDragY = $state(0);
  let sheetTouchStartY = 0;

  function onSheetTouchStart(e: TouchEvent) {
    sheetTouchStartY = e.touches[0]?.clientY ?? 0;
  }

  function onSheetTouchMove(e: TouchEvent) {
    const dy = (e.touches[0]?.clientY ?? 0) - sheetTouchStartY;
    if (dy > 0) sheetDragY = Math.min(dy, 180);
  }

  function onSheetTouchEnd() {
    if (sheetDragY > 72) mobileMenu = false;
    sheetDragY = 0;
  }

  function onDockClick(e: MouseEvent, item: NavEntry) {
    if (isNavEntryActive(item, pathname, appHref) && typeof window !== 'undefined') {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
  const canQrCheckin = $derived(canAccess(user, 'Principal', 'Teacher', 'Staff'));

  const navModel = $derived(getNavForUser(user, site));
  const activeNavEntry = $derived(navModel.allVisible.find((item) => isNavEntryActive(item, pathname, appHref)) || null);
  // Narrow desktops (1024-1179px) show 4 primary links so the masthead never crowds.
  const maxTopLinks = $derived(viewportWidth > 0 && viewportWidth < 1180 ? 4 : 5);
  const topLinks = $derived(navModel.primary.slice(0, maxTopLinks));
  const overflowPrimary = $derived(navModel.primary.slice(maxTopLinks));
  const showMore = $derived(overflowPrimary.length > 0 || navModel.groupedMore.length > 0);
  const moreActive = $derived(
    [...overflowPrimary, ...navModel.secondary].some((item) => isNavEntryActive(item, pathname, appHref))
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

  function resolveHref(href: string) {
    if (href === '/student-profile' && user?.linkedStudentId && !href.includes('?')) {
      return appHref(`/student-profile?id=${encodeURIComponent(user.linkedStudentId)}`);
    }
    return appHref(href);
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
    onUser?.(profile);
    return true;
  }

  $effect(() => {
    const _path = pathname;
    if (typeof window === 'undefined') return;
    const savedTheme = getTheme();
    theme = savedTheme;
    initLang();
    untrack(() => applyTheme(savedTheme));

    const tok = getToken();
    if (!tok) {
      verifiedToken = '';
      goto(appHref('/login'), { replaceState: true });
      return;
    }

    // Re-use verified session profile across client navigations for the same token.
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
    moreOpen = false;
    profileOpen = false;
    verifiedToken = '';
    user = null;
    clearSession();
    goto(appHref('/login'), { replaceState: true });
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      cmdOpen = true;
    } else if (e.key === 'Escape') {
      cmdOpen = false;
      qrOpen = false;
      mobileMenu = false;
      moreOpen = false;
      profileOpen = false;
    }
  }
</script>

<svelte:head>
  <title>{title} · Jananvarta</title>
</svelte:head>

<svelte:window onkeydown={handleWindowKeydown} bind:innerWidth={viewportWidth} />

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
  <div class="app-shell">
    <header class="topnav">
      <div class="topnav-inner">
        <a
          href={appHref('/overview')}
          class="topnav-brand"
          aria-label={tenantState.value.schoolName || 'Jananvarta'}
        >
          <img src={appHref('/school-icon.svg')} alt="" class="brand-mark" />
          <span class="topnav-brand-short">Jananvarta</span>
          <div class="topnav-brand-text">
            <strong>{tenantState.value.schoolName || 'Jananvarta'}</strong>
            <small>{tenantState.value.city || 'Campus'} · AY {tenantState.value.academicYear || '2026-27'}</small>
          </div>
        </a>

        <nav class="topnav-links" aria-label="Workspace">
          {#each topLinks as item (item.href)}
            <a
              class="topnav-link"
              class:active={isNavEntryActive(item, pathname, appHref)}
              aria-current={isNavEntryActive(item, pathname, appHref) ? 'page' : undefined}
              href={resolveHref(item.href)}
            >
              {labelFor(item)}
            </a>
          {/each}

          {#if showMore}
            <div class="topnav-more">
              <button
                type="button"
                class="topnav-link topnav-more-btn"
                class:active={moreActive}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                onclick={() => {
                  profileOpen = false;
                  moreOpen = !moreOpen;
                }}
              >
                {tr('More', 'మరిన్ని')}
                <ChevronDown size={14} />
              </button>

              {#if moreOpen}
                <div class="nav-panel" role="menu">
                  {#if overflowPrimary.length > 0}
                    <div class="nav-panel-group">
                      <div class="nav-panel-title">{tr('Workspace', 'పని ప్రదేశం')}</div>
                      {#each overflowPrimary as item (item.href)}
                        <a
                          class="nav-panel-link"
                          class:active={isNavEntryActive(item, pathname, appHref)}
                          role="menuitem"
                          href={resolveHref(item.href)}
                          onclick={() => (moreOpen = false)}
                        >
                          {@render navIcon(item.href)}
                          <span>{labelFor(item)}</span>
                        </a>
                      {/each}
                    </div>
                  {/if}

                  {#each navModel.groupedMore as section (section.group.id)}
                    <div class="nav-panel-group">
                      <div class="nav-panel-title">{groupLabel(section.group.id)}</div>
                      {#each section.items as item (item.href)}
                        <a
                          class="nav-panel-link"
                          class:active={isNavEntryActive(item, pathname, appHref)}
                          role="menuitem"
                          href={resolveHref(item.href)}
                          onclick={() => (moreOpen = false)}
                        >
                          {@render navIcon(item.href)}
                          <span>{labelFor(item)}</span>
                        </a>
                      {/each}
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          {/if}
        </nav>

        <div class="topnav-actions">
          <button
            type="button"
            class="nav-search"
            onclick={() => (cmdOpen = true)}
            aria-label="Search"
            title="Search (⌘K)"
          >
            <span class="search-inner">
              <Search size={15} />
              <span class="search-label">{tr('Search…', 'వెతకండి…')}</span>
            </span>
            <kbd>⌘K</kbd>
          </button>

          <LiveTelemetryPill {user} />

          {#if canQrCheckin}
            <button
              type="button"
              class="icon-btn qr-trigger-btn"
              onclick={() => (qrOpen = true)}
              aria-label="Quick QR check-in"
              title="Quick QR Check-In"
            >
              <QrCode size={17} />
            </button>
          {/if}

          <AlertStream bind:this={alertRef} onEmergency={(a) => (emergencyAlert = a)} />

          {#if site.enableMultilingual}
            <button
              type="button"
              class="icon-btn lang-btn"
              onclick={toggleLang}
              aria-label="Switch language"
              title={langState.value === 'te' ? 'Switch to English' : 'తెలుగుకు మార్చండి'}
            >
              {langState.value === 'te' ? 'తె' : 'EN'}
            </button>
          {/if}

          <button
            type="button"
            class="icon-btn"
            onclick={toggleTheme}
            aria-label="Toggle theme"
            title="Toggle theme"
          >
            {#if theme === 'dark'}<Sun size={17} />{:else}<Moon size={17} />{/if}
          </button>

          <div class="nav-profile">
            <button
              type="button"
              class="profile-btn"
              aria-haspopup="menu"
              aria-expanded={profileOpen}
              aria-label={user.fullName}
              onclick={() => {
                moreOpen = false;
                profileOpen = !profileOpen;
              }}
            >
              <span class="profile-avatar">{userInitials}</span>
              <span class="profile-name">{user.fullName}</span>
            </button>

            {#if profileOpen}
              <div class="profile-menu" role="menu">
                <div class="profile-menu-head">
                  <strong>{user.fullName}</strong>
                  <span>{user.role}</span>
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
                  <a
                    class="profile-menu-link"
                    role="menuitem"
                    href={appHref('/admin?tab=homepage')}
                    onclick={() => (profileOpen = false)}
                  >
                    <Building2 size={15} />
                    <span>{tr('Webpage Editor', 'వెబ్‌పేజీ ఎడిటర్')}</span>
                  </a>
                  <a
                    class="profile-menu-link"
                    role="menuitem"
                    href={appHref('/admin?tab=system')}
                    onclick={() => (profileOpen = false)}
                  >
                    <ShieldCheck size={15} />
                    <span>{tr('System & Server Health', 'సిస్టమ్ & సర్వర్ స్థితి')}</span>
                  </a>
                  <a
                    class="profile-menu-link"
                    role="menuitem"
                    href={appHref('/admin?tab=enquiry')}
                    onclick={() => (profileOpen = false)}
                  >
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
      </div>
    </header>

    {#if moreOpen || profileOpen}
      <button
        type="button"
        class="nav-dismiss"
        aria-label="Close menu"
        tabindex="-1"
        onclick={() => {
          moreOpen = false;
          profileOpen = false;
        }}
      ></button>
    {/if}

    <div class="main-col">
      <div class="page-masthead">
        <div class="page-masthead-copy">
          {#if !isOverview}
            <nav class="page-back-bar" aria-label="Breadcrumb">
              <button type="button" class="back-pill" onclick={handleBack}>
                <ArrowLeft size={14} />
                <span>{tr('Back', 'వెనక్కి')}</span>
              </button>
              <a href={appHref('/overview')} class="crumb-link">{tr('Today', 'ఈరోజు')}</a>
              {#if activeNavEntry}
                <span class="crumb-sep" aria-hidden="true">/</span>
                <span class="crumb-group">{groupLabel(activeNavEntry.group)}</span>
              {/if}
            </nav>
          {/if}
          {#if eyebrow}<p class="page-eyebrow">{eyebrow}</p>{/if}
          <h1 class="page-title">{title}</h1>
        </div>
      </div>

      <main class="content" id="main-content">
        {#if emergencyAlert}
          <div class="emergency-banner" role="status">
            <div><strong>{emergencyAlert.title}:</strong> {emergencyAlert.sub}</div>
            <button class="btn btn-sm" type="button" onclick={() => alertRef?.markRead(emergencyAlert)}>Acknowledge</button>
          </div>
        {/if}

        {#key pathname}
          <div class="tab-stage" in:fly={{ y: 6, duration: 180, easing: cubicOut }}>
            {@render children(user)}
          </div>
        {/key}
      </main>
    </div>

    <nav class="mobile-dock" aria-label="Mobile navigation">
      {#each navModel.mobileDock as item (item.href)}
        <a
          href={resolveHref(item.href)}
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
        class="dock-more-btn"
        class:active={mobileMenu}
        onclick={() => (mobileMenu = true)}
        aria-label="Open full navigation"
        aria-expanded={mobileMenu}
      >
        <MoreHorizontal size={19} />
        <span>{tr('More', 'మరిన్ని')}</span>
      </button>
    </nav>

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
        transition:fly={{ y: 40, duration: 210, easing: cubicOut }}
      >
        <div
          class="nav-sheet-head"
          ontouchstart={onSheetTouchStart}
          ontouchmove={onSheetTouchMove}
          ontouchend={onSheetTouchEnd}
        >
          <span class="nav-sheet-grab" aria-hidden="true"></span>
          <div class="nav-sheet-head-row">
            <strong>{tr('Menu', 'మెనూ')}</strong>
            <button type="button" class="icon-btn" onclick={() => (mobileMenu = false)} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>
        </div>

        <div class="nav-sheet-body">
          <div class="nav-sheet-group">
            <div class="nav-sheet-group-title">{tr('Quick Access', 'త్వరిత ప్రాప్యత')}</div>
            <div class="nav-sheet-grid">
              {#each navModel.primary as item (item.href)}
                <a
                  class="nav-sheet-link"
                  class:active={isNavEntryActive(item, pathname, appHref)}
                  aria-current={isNavEntryActive(item, pathname, appHref) ? 'page' : undefined}
                  href={resolveHref(item.href)}
                  onclick={() => (mobileMenu = false)}
                >
                  {@render navIcon(item.href)}
                  <span>{labelFor(item)}</span>
                </a>
              {/each}
            </div>
          </div>

          {#each navModel.groupedMore as section (section.group.id)}
            <div class="nav-sheet-group">
              <div class="nav-sheet-group-title">{groupLabel(section.group.id)}</div>
              <div class="nav-sheet-grid">
                {#each section.items as item (item.href)}
                  <a
                    class="nav-sheet-link"
                    class:active={isNavEntryActive(item, pathname, appHref)}
                    aria-current={isNavEntryActive(item, pathname, appHref) ? 'page' : undefined}
                    href={resolveHref(item.href)}
                    onclick={() => (mobileMenu = false)}
                  >
                    {@render navIcon(item.href)}
                    <span>{labelFor(item)}</span>
                  </a>
                {/each}
              </div>
            </div>
          {/each}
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
            {#if canQrCheckin}
              <button
                type="button"
                class="btn btn-sm"
                onclick={() => {
                  mobileMenu = false;
                  qrOpen = true;
                }}
              >
                <QrCode size={14} />
                <span>QR</span>
              </button>
            {/if}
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
    width: 2.125rem;
    height: 2.125rem;
    border-radius: 10px;
    flex-shrink: 0;
    object-fit: cover;
    box-shadow: var(--shadow-raised-xs);
    border: 1px solid var(--border-subtle);
  }

  .search-inner {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }

  .qr-trigger-btn {
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
  }

  .qr-trigger-btn:hover { color: var(--accent-signal); }

  .lang-btn {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    font-weight: 600;
    width: auto;
    min-width: 2.125rem;
    padding: 0 0.4375rem;
  }

  .dock-more-btn {
    appearance: none;
    border: 0;
    background: transparent;
  }
</style>

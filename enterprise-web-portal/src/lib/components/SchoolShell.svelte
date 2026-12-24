<script lang="ts">
  import type { Snippet } from 'svelte';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import {
    BarChart3,
    BookOpen,
    Building2,
    Bus,
    Calendar,
    CalendarCheck2,
    ChevronDown,
    ClipboardCheck,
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
    apiFetch,
    appHref,
    applyTheme,
    canAccess,
    clearSession,
    getLandingPage,
    getSiteSettings,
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

  interface FlatNavItem {
    href: string;
    label: string;
    teLabel: string;
    roles?: Role[];
    adminOnly?: boolean;
    matchPrefixes?: string[];
  }

  const PRIMARY_NAV: FlatNavItem[] = [
    { href: '/overview', label: 'Today', teLabel: 'ఈరోజు' },
    {
      href: '/students',
      label: 'Students',
      teLabel: 'విద్యార్థులు',
      roles: ['Principal', 'Teacher', 'Staff'],
      matchPrefixes: ['/students', '/student-profile']
    },
    {
      href: '/student-profile',
      label: 'My Profile',
      teLabel: 'నా ప్రొఫైల్',
      roles: ['Parent', 'Student'],
      matchPrefixes: ['/student-profile']
    },
    {
      href: '/academics',
      label: 'Academics',
      teLabel: 'విద్యా విషయాలు',
      roles: ['Principal', 'Teacher', 'Parent', 'Student']
    },
    {
      href: '/attendance',
      label: 'Attendance',
      teLabel: 'హాజరు',
      matchPrefixes: ['/attendance', '/attendance-class']
    },
    {
      href: '/finance',
      label: 'Finance',
      teLabel: 'ఫీజులు',
      roles: ['Principal', 'Accountant', 'Parent', 'Student']
    },
    { href: '/hostel', label: 'Hostel & Bus', teLabel: 'హాస్టల్ & బస్సు' },
    { href: '/communication', label: 'Notices', teLabel: 'ప్రకటనలు' },
    {
      href: '/reports',
      label: 'Reports',
      teLabel: 'నివేదికలు',
      roles: ['Principal', 'Teacher', 'Accountant', 'Staff']
    }
  ];

  const SECONDARY_NAV: FlatNavItem[] = [
    { href: '/timetable', label: 'Timetable', teLabel: 'టైమ్‌టేబుల్' },
    {
      href: '/ai',
      label: 'Marks helper',
      teLabel: 'AI సహాయకుడు',
      roles: ['Principal', 'Teacher', 'Parent', 'Student']
    },
    {
      href: '/admissions',
      label: 'Admissions',
      teLabel: 'ప్రవేశాలు',
      roles: ['Principal', 'Teacher', 'Staff']
    },
    {
      href: '/parents',
      label: 'Parents',
      teLabel: 'తల్లిదండ్రులు',
      roles: ['Principal', 'Teacher', 'Staff']
    },
    {
      href: '/teachers',
      label: 'Teachers',
      teLabel: 'ఉపాధ్యాయులు',
      roles: ['Principal', 'Teacher', 'Parent', 'Staff', 'Accountant']
    },
    {
      href: '/payroll',
      label: 'Payroll',
      teLabel: 'జీతాలు',
      roles: ['Principal', 'Accountant', 'Teacher', 'Staff']
    },
    {
      href: '/principal-ops',
      label: 'Morning Check',
      teLabel: 'ఉదయపు తనిఖీ',
      roles: ['Principal']
    },
    {
      href: '/parent-portal',
      label: 'Class Recap',
      teLabel: 'క్లాస్ రీక్యాప్',
      roles: ['Teacher', 'Parent']
    },
    {
      href: '/logins',
      label: 'Logins',
      teLabel: 'లాగిన్లు',
      roles: ['Principal']
    },
    {
      href: '/telangana',
      label: 'Telangana Ops',
      teLabel: 'తెలంగాణ సేవలు',
      roles: ['Principal', 'Staff', 'Accountant']
    },
    { href: '/schoolinfo', label: 'Bus & Certs', teLabel: 'బస్సు & ధృవీకరణలు' },
    {
      href: '/admin',
      label: 'Admin Console',
      teLabel: 'అడ్మిన్ కన్సోల్',
      roles: ['Admin'],
      adminOnly: true
    },
    { href: '/settings', label: 'Settings', teLabel: 'సెట్టింగులు' }
  ];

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
  const site = $derived(getSiteSettings(tenantState.value));

  $effect(() => {
    const _p = pathname;
    moreOpen = false;
    profileOpen = false;
    mobileMenu = false;
  });
  const canQrCheckin = $derived(canAccess(user, 'Principal', 'Teacher', 'Staff'));

  function isTabEnabledByPrincipal(href: string): boolean {
    if (href === '/attendance' && !site.enableAttendance) return false;
    if (href === '/academics' && !site.enableAcademics) return false;
    if (href === '/timetable' && !site.enableTimetable) return false;
    if (href === '/admissions' && !site.enableAdmissions) return false;
    if (href === '/finance' && !site.enableFees) return false;
    if (href === '/payroll' && !site.enablePayroll) return false;
    if (href === '/reports' && !site.enableReports) return false;
    if (href === '/hostel' && !site.enableHostel) return false;
    if (href === '/communication' && !site.enableNotices) return false;
    if (href === '/telangana' && !site.enableTelanganaOps) return false;
    if (href === '/ai' && !site.enableAiHelper) return false;
    return true;
  }

  // Admin is a group-level super-role: it sees every Principal tab and bypasses
  // module switches, plus its own Admin Console (while avoiding duplicate My Profile row).
  function tabVisible(t: FlatNavItem): boolean {
    if (!user) return false;
    if (t.adminOnly) return user.role === 'Admin';
    if (user.role === 'Admin') {
      if (t.href === '/student-profile') return false;
      return true;
    }
    if (t.roles && !t.roles.includes(user.role)) return false;
    if (user.role !== 'Principal' && !isTabEnabledByPrincipal(t.href)) return false;
    return true;
  }

  const visiblePrimary = $derived(user ? PRIMARY_NAV.filter((t) => tabVisible(t)) : []);
  const visibleSecondary = $derived(user ? SECONDARY_NAV.filter((t) => tabVisible(t)) : []);

  // Narrow desktops (1024-1179px) show 4 primary links so the masthead never crowds.
  const maxTopLinks = $derived(viewportWidth > 0 && viewportWidth < 1180 ? 4 : 5);
  const topLinks = $derived(visiblePrimary.slice(0, maxTopLinks));
  const morePrimary = $derived(visiblePrimary.slice(maxTopLinks));
  const showMore = $derived(morePrimary.length > 0 || visibleSecondary.length > 0);
  const moreActive = $derived(
    [...morePrimary, ...visibleSecondary].some((item) => isNavActive(item))
  );

  const userInitials = $derived(
    user?.fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'JV'
  );

  const mobileStudentsHref = $derived(
    user?.role === 'Parent' || user?.role === 'Student'
      ? '/student-profile'
      : user?.role === 'Accountant'
        ? '/teachers'
        : '/students'
  );
  const mobileStudentsLabel = $derived(
    user?.role === 'Parent' || user?.role === 'Student'
      ? tr('Profile', 'ప్రొఫైల్')
      : user?.role === 'Accountant'
        ? tr('Teachers', 'ఉపాధ్యాయులు')
        : tr('Students', 'విద్యార్థులు')
  );
  const mobileFinanceHref = $derived(
    user && user.role !== 'Admin' && (user.role === 'Teacher' || user.role === 'Staff') ? '/payroll' : '/finance'
  );
  const mobileFinanceLabel = $derived(
    user && user.role !== 'Admin' && (user.role === 'Teacher' || user.role === 'Staff')
      ? tr('Payroll', 'జీతాలు')
      : tr('Finance', 'ఫీజులు')
  );

  function resolveHref(href: string) {
    if (href === '/student-profile' && user?.linkedStudentId && !href.includes('?')) {
      return appHref(`/student-profile?id=${encodeURIComponent(user.linkedStudentId)}`);
    }
    return appHref(href);
  }

  function isNavActive(item: FlatNavItem): boolean {
    const cleanPath = pathname.replace(/\/$/, '') || '/';
    const targets = item.matchPrefixes && item.matchPrefixes.length ? item.matchPrefixes : [item.href];
    return targets.some((t) => {
      const cleanTarget = appHref(t).replace(/\/$/, '');
      return cleanPath === cleanTarget || cleanPath.startsWith(`${cleanTarget}/`);
    });
  }

  function isDockActive(href: string, extra: string[] = []): boolean {
    const cleanPath = pathname.replace(/\/$/, '') || '/';
    return [href, ...extra].some((t) => {
      const cleanTarget = appHref(t).replace(/\/$/, '');
      return cleanPath === cleanTarget || cleanPath.startsWith(`${cleanTarget}/`);
    });
  }

  $effect(() => {
    const _path = pathname;
    if (typeof window === 'undefined') return;
    theme = getTheme();
    initLang();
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
        if (allowedRoles && me.profile.role !== 'Admin' && !allowedRoles.includes(me.profile.role)) {
          showToast(`Access restricted for ${me.profile.role}`, true);
          goto(appHref(getLandingPage(me.profile)), { replaceState: true });
          return;
        }
        user = me.profile;
        onUser?.(me.profile);
        refreshTenantBranding();
      })
      .catch((err: unknown) => {
        const e = err as { name?: string; status?: number };
        if (cancelled || e?.name === 'AbortError') return;
        if (e?.status === 401 || e?.status === 403 || e?.status === 404) {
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
              class:active={isNavActive(item)}
              aria-current={isNavActive(item) ? 'page' : undefined}
              href={resolveHref(item.href)}
            >
              {tr(item.label, item.teLabel)}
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
                  {#if morePrimary.length > 0}
                    <div class="nav-panel-group">
                      <div class="nav-panel-title">{tr('Workspace', 'పని ప్రదేశం')}</div>
                      {#each morePrimary as item (item.href)}
                        <a
                          class="nav-panel-link"
                          class:active={isNavActive(item)}
                          role="menuitem"
                          href={resolveHref(item.href)}
                          onclick={() => (moreOpen = false)}
                        >
                          {@render navIcon(item.href)}
                          <span>{tr(item.label, item.teLabel)}</span>
                        </a>
                      {/each}
                    </div>
                  {/if}

                  {#if visibleSecondary.length > 0}
                    <div class="nav-panel-group">
                      <div class="nav-panel-title">{tr('School tools', 'పాఠశాల సాధనాలు')}</div>
                      {#each visibleSecondary as item (item.href)}
                        <a
                          class="nav-panel-link"
                          class:active={isNavActive(item)}
                          role="menuitem"
                          href={resolveHref(item.href)}
                          onclick={() => (moreOpen = false)}
                        >
                          {@render navIcon(item.href)}
                          <span>{tr(item.label, item.teLabel)}</span>
                        </a>
                      {/each}
                    </div>
                  {/if}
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
                  href={appHref(user.role === 'Principal' || user.role === 'Admin' ? '/settings' : '/overview')}
                  onclick={() => (profileOpen = false)}
                >
                  <Settings size={15} />
                  <span>
                    {user.role === 'Principal' || user.role === 'Admin'
                      ? tr('School settings', 'పాఠశాల సెట్టింగులు')
                      : tr('My workspace', 'నా పని ప్రదేశం')}
                  </span>
                </a>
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
      <a href={appHref('/overview')} class:active={isDockActive('/overview')}>
        <LayoutDashboard size={19} />
        <span>{tr('Today', 'ఈరోజు')}</span>
      </a>
      <a
        href={resolveHref(mobileStudentsHref)}
        class:active={isDockActive(mobileStudentsHref, mobileStudentsHref === '/students' ? ['/student-profile'] : [])}
      >
        <Users size={19} />
        <span>{mobileStudentsLabel}</span>
      </a>
      <a href={appHref(mobileFinanceHref)} class:active={isDockActive(mobileFinanceHref)}>
        <Wallet size={19} />
        <span>{mobileFinanceLabel}</span>
      </a>
      <a href={appHref('/communication')} class:active={isDockActive('/communication')}>
        <MessageSquare size={19} />
        <span>{tr('Notices', 'ప్రకటనలు')}</span>
      </a>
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
      <div class="nav-sheet-backdrop" role="presentation" onclick={() => (mobileMenu = false)}></div>
      <aside class="nav-sheet" aria-label="All navigation">
        <div class="nav-sheet-head">
          <strong>{tr('Menu', 'మెనూ')}</strong>
          <button type="button" class="icon-btn" onclick={() => (mobileMenu = false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <div class="nav-sheet-body">
          <div class="nav-sheet-group">
            <div class="nav-sheet-group-title">{tr('Workspace', 'పని ప్రదేశం')}</div>
            <div class="nav-sheet-grid">
              {#each visiblePrimary as item (item.href)}
                <a
                  class="nav-sheet-link"
                  class:active={isNavActive(item)}
                  aria-current={isNavActive(item) ? 'page' : undefined}
                  href={resolveHref(item.href)}
                  onclick={() => (mobileMenu = false)}
                >
                  {@render navIcon(item.href)}
                  <span>{tr(item.label, item.teLabel)}</span>
                </a>
              {/each}
            </div>
          </div>

          {#if visibleSecondary.length > 0}
            <div class="nav-sheet-group">
              <div class="nav-sheet-group-title">{tr('School tools', 'పాఠశాల సాధనాలు')}</div>
              <div class="nav-sheet-grid">
                {#each visibleSecondary as item (item.href)}
                  <a
                    class="nav-sheet-link"
                    class:active={isNavActive(item)}
                    aria-current={isNavActive(item) ? 'page' : undefined}
                    href={resolveHref(item.href)}
                    onclick={() => (mobileMenu = false)}
                  >
                    {@render navIcon(item.href)}
                    <span>{tr(item.label, item.teLabel)}</span>
                  </a>
                {/each}
              </div>
            </div>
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
          <button type="button" class="btn btn-sm" onclick={handleLogout}>
            <LogOut size={14} />
            <span>{tr('Sign out', 'లాగ్ అవుట్')}</span>
          </button>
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
    border-radius: 3px;
    flex-shrink: 0;
    object-fit: cover;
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

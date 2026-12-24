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
    ChevronRight,
    ClipboardCheck,
    GraduationCap,
    IndianRupee,
    KeyRound,
    LayoutDashboard,
    LogOut,
    MapPin,
    Menu,
    MessageSquare,
    Moon,
    MoreHorizontal,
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
  import {
    apiFetch,
    appHref,
    applyTheme,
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
    {
      href: '/hostel',
      label: 'Hostel & Bus',
      teLabel: 'హాస్టల్ & బస్సు'
    },
    {
      href: '/communication',
      label: 'Notices',
      teLabel: 'ప్రకటనలు'
    },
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
      roles: ['Principal', 'Teacher', 'Parent', 'Staff']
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
    {
      href: '/schoolinfo',
      label: 'Bus & Certs',
      teLabel: 'బస్సు & ధృవీకరణలు'
    },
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
  let theme = $state<'light' | 'dark'>('light');
  let cmdOpen = $state(false);
  let mobileMenu = $state(false);
  let emergencyAlert = $state<{ id?: number; title: string; sub: string; href: string } | null>(null);
  let alertRef = $state<any>(null);

  const pathname = $derived(page.url.pathname);
  const site = $derived(getSiteSettings(tenantState.value));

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

  const mobileStudentsHref = $derived(
    user?.role === 'Parent' || user?.role === 'Student' ? '/student-profile' : user?.role === 'Accountant' ? '/teachers' : '/students'
  );
  const mobileStudentsLabel = $derived(
    user?.role === 'Parent' || user?.role === 'Student' ? tr('Profile', 'ప్రొఫైల్') : user?.role === 'Accountant' ? tr('Teachers', 'ఉపాధ్యాయులు') : tr('Students', 'విద్యార్థులు')
  );
  const mobileFinanceHref = $derived(
    user && user.role !== 'Admin' && (user.role === 'Teacher' || user.role === 'Staff') ? '/payroll' : '/finance'
  );
  const mobileFinanceLabel = $derived(
    user && user.role !== 'Admin' && (user.role === 'Teacher' || user.role === 'Staff') ? tr('Payroll', 'జీతాలు') : tr('Finance', 'ఫీజులు')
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
      .catch((err: any) => {
        if (cancelled || err?.name === 'AbortError') return;
        if (err?.status === 401 || err?.status === 403 || err?.status === 404) {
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
      mobileMenu = false;
    }
  }
</script>

<svelte:head>
  <title>{title} · Jananvarta</title>
</svelte:head>

<svelte:window onkeydown={handleWindowKeydown} />

{#snippet navIcon(href: string)}
  {#if href === '/overview'}<LayoutDashboard size={16} />
  {:else if href === '/principal-ops'}<ShieldCheck size={15} />
  {:else if href === '/parent-portal'}<ClipboardCheck size={15} />
  {:else if href === '/students'}<Users size={16} />
  {:else if href === '/student-profile'}<User size={16} />
  {:else if href === '/parents'}<Users size={15} />
  {:else if href === '/teachers'}<GraduationCap size={15} />
  {:else if href === '/admissions'}<UserPlus size={15} />
  {:else if href === '/logins'}<KeyRound size={15} />
  {:else if href === '/attendance'}<CalendarCheck2 size={16} />
  {:else if href === '/academics'}<BookOpen size={16} />
  {:else if href === '/timetable'}<Calendar size={15} />
  {:else if href === '/ai'}<Sparkles size={15} />
  {:else if href === '/finance'}<Wallet size={16} />
  {:else if href === '/payroll'}<IndianRupee size={15} />
  {:else if href === '/reports'}<BarChart3 size={16} />
  {:else if href === '/hostel'}<Building2 size={16} />
  {:else if href === '/telangana'}<MapPin size={15} />
  {:else if href === '/schoolinfo'}<Bus size={15} />
  {:else if href === '/communication'}<MessageSquare size={16} />
  {:else if href === '/settings'}<Settings size={15} />
  {:else if href === '/admin'}<ShieldAlert size={15} />
  {:else}<LayoutDashboard size={16} />
  {/if}
{/snippet}

{#if !user}
  <div class="content" style="max-width:720px;margin:72px auto;">
    <div class="card">
      <div class="skeleton" style="width:32%;height:18px;margin-bottom:12px;"></div>
      <div class="skeleton" style="width:72%;height:14px;margin-bottom:8px;"></div>
      <div class="skeleton" style="width:54%;height:14px;"></div>
    </div>
  </div>
{:else}
  <div class="app-shell">
    <aside class="sidebar" class:open={mobileMenu} aria-label="Main navigation">
      <a href={appHref('/overview')} class="sidebar-brand" onclick={() => (mobileMenu = false)}>
        <img src={appHref('/school-icon.svg')} alt="Jananvarta" />
        <div>
          <strong>{tenantState.value.schoolName || 'Jananvarta'}</strong>
          <small>{tenantState.value.city ? `${tenantState.value.city} · ${tenantState.value.academicYear}` : user.role}</small>
        </div>
      </a>

      <nav class="sidebar-nav">
        <div class="nav-group">
          {#each visiblePrimary as item}
            <a
              class="nav-item"
              class:active={isNavActive(item)}
              href={resolveHref(item.href)}
              onclick={() => (mobileMenu = false)}
            >
              {@render navIcon(item.href)}
              <span>{tr(item.label, item.teLabel)}</span>
            </a>
          {/each}
        </div>

        {#if visibleSecondary.length > 0}
          <div class="nav-group nav-secondary">
            <div class="nav-group-title">{tr('More tools', 'ఇతర విభాగాలు')}</div>
            {#each visibleSecondary as item}
              <a
                class="nav-item nav-item-sm"
                class:active={isNavActive(item)}
                href={resolveHref(item.href)}
                onclick={() => (mobileMenu = false)}
              >
                {@render navIcon(item.href)}
                <span>{tr(item.label, item.teLabel)}</span>
              </a>
            {/each}
          </div>
        {/if}
      </nav>

      <div class="sidebar-foot">
        <div class="sidebar-user">
          <div class="sidebar-avatar">
            {user.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'JV'}
          </div>
          <div class="sidebar-user-meta">
            <strong>{user.fullName}</strong>
            <span class="badge info">{user.role}</span>
          </div>
        </div>
        <button type="button" class="btn btn-sm" style="width:100%;" onclick={handleLogout}>
          <LogOut size={14} />
          <span>{tr('Sign out', 'లాగ్ అవుట్')}</span>
        </button>
      </div>
    </aside>

    {#if mobileMenu}
      <div class="sidebar-backdrop" role="presentation" onclick={() => (mobileMenu = false)}></div>
    {/if}

    <div class="main-col">
      <header class="topbar">
        <button
          type="button"
          class="icon-btn mobile-menu-btn"
          onclick={() => (mobileMenu = !mobileMenu)}
          aria-label={mobileMenu ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileMenu}
        >
          {#if mobileMenu}<X size={18} />{:else}<Menu size={18} />{/if}
        </button>

        <div class="topbar-title">
          <h1>{title}</h1>
          {#if eyebrow}<small>{eyebrow}</small>{/if}
        </div>

        <div class="topbar-actions">
          <button
            type="button"
            class="topbar-search"
            onclick={() => (cmdOpen = true)}
            aria-label="Search"
            title="Search (⌘K)"
          >
            <Search size={15} />
            <span>{tr('Search…', 'వెతకండి…')}</span>
            <kbd>⌘K</kbd>
          </button>

          <AlertStream bind:this={alertRef} onEmergency={(a) => (emergencyAlert = a)} />

          {#if site.enableMultilingual}
            <button type="button" class="icon-btn" onclick={toggleLang} aria-label="Switch language">
              {langState.value === 'te' ? 'తె' : 'EN'}
            </button>
          {/if}

          <button type="button" class="icon-btn" onclick={toggleTheme} aria-label="Toggle theme">
            {#if theme === 'dark'}<Sun size={15} />{:else}<Moon size={15} />{/if}
          </button>

          <a href={appHref(user.role === 'Principal' || user.role === 'Admin' ? '/settings' : '/overview')} class="topbar-profile" aria-label={user.fullName}>
            <span class="topbar-profile-avatar">
              {user.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'JV'}
            </span>
            <span class="topbar-profile-name">{user.fullName}</span>
          </a>
        </div>
      </header>

      <main class="content" id="main-content">
        <div class="crumb-bar" aria-label="Breadcrumb">
          <div class="crumb-trail">
            <a href={appHref('/overview')}>{tr('Home', 'హోమ్')}</a>
            <ChevronRight size={13} />
            <strong>{title}</strong>
          </div>
        </div>

        {#if emergencyAlert}
          <div class="emergency-banner" role="status">
            <div><strong>{emergencyAlert.title}:</strong> {emergencyAlert.sub}</div>
            <button class="btn btn-sm" type="button" onclick={() => alertRef?.markRead(emergencyAlert)}>Acknowledge</button>
          </div>
        {/if}

        {#key pathname}
          <div class="tab-stage" in:fly={{ y: 8, duration: 200, easing: cubicOut }}>
            {@render children(user)}
          </div>
        {/key}
      </main>
    </div>

    <nav class="mobile-dock" aria-label="Mobile navigation">
      <a href={appHref('/overview')} class:active={isDockActive('/overview')}>
        <LayoutDashboard size={17} />
        <span>{tr('Today', 'ఈరోజు')}</span>
      </a>
      <a
        href={resolveHref(mobileStudentsHref)}
        class:active={isDockActive(mobileStudentsHref, mobileStudentsHref === '/students' ? ['/student-profile'] : [])}
      >
        <Users size={17} />
        <span>{mobileStudentsLabel}</span>
      </a>
      <a href={appHref(mobileFinanceHref)} class:active={isDockActive(mobileFinanceHref)}>
        <Wallet size={17} />
        <span>{mobileFinanceLabel}</span>
      </a>
      <a href={appHref('/communication')} class:active={isDockActive('/communication')}>
        <MessageSquare size={17} />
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
        <MoreHorizontal size={17} />
        <span>{tr('More', 'మరిన్ని')}</span>
      </button>
    </nav>

    <CommandBar {user} bind:open={cmdOpen} />
  </div>
{/if}

<style>
  .nav-secondary {
    padding-top: 12px;
    border-top: 1px solid var(--border);
  }
  .nav-item-sm {
    padding: 7px 12px;
    font-size: 0.8rem;
    color: var(--muted);
  }
  .nav-item-sm:hover {
    color: var(--text-strong);
  }
  .nav-item-sm.active {
    color: var(--primary-soft-text);
  }
  .dock-more-btn {
    appearance: none;
    border: none;
    background: transparent;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 6px 4px;
    font-family: var(--font-sans);
    font-size: 0.66rem;
    font-weight: 600;
    color: var(--muted);
    min-width: 54px;
    border-radius: var(--radius-sm);
    cursor: pointer;
  }
  .dock-more-btn.active {
    color: var(--primary);
    background: var(--primary-soft);
  }
</style>

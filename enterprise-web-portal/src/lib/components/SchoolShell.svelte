<script lang="ts">
  import type { Snippet } from 'svelte';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import {
    BookOpen,
    Building2,
    CalendarCheck2,
    IndianRupee,
    Languages,
    LogOut,
    Moon,
    Search,
    Sun,
    Users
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
    inferModuleKey,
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

  type VerbId = 'today' | 'people' | 'classes' | 'money' | 'campus';

  interface VerbDef {
    id: VerbId;
    label: string;
    teLabel: string;
    href: (role: Role) => string;
    tabs: { label: string; href: string; roles?: Role[] }[];
  }

  const VERBS: VerbDef[] = [
    {
      id: 'today',
      label: 'Today',
      teLabel: 'ఈరోజు',
      href: () => '/overview',
      tabs: [
        { label: 'Overview', href: '/overview' },
        { label: 'Morning Check', href: '/principal-ops', roles: ['Principal'] },
        { label: 'Class Recap & PTM', href: '/parent-portal', roles: ['Teacher', 'Parent'] }
      ]
    },
    {
      id: 'people',
      label: 'People',
      teLabel: 'విద్యార్థులు',
      href: (r) => (r === 'Parent' || r === 'Student' ? '/student-profile' : r === 'Accountant' ? '/teachers' : '/students'),
      tabs: [
        { label: 'Students', href: '/students', roles: ['Principal', 'Teacher', 'Staff'] },
        { label: 'My Profile', href: '/student-profile', roles: ['Parent', 'Student'] },
        { label: 'Parents', href: '/parents', roles: ['Principal', 'Teacher', 'Staff'] },
        { label: 'Teachers', href: '/teachers', roles: ['Principal', 'Teacher', 'Parent', 'Staff'] },
        { label: 'Admissions', href: '/admissions', roles: ['Principal', 'Teacher', 'Staff'] },
        { label: 'Logins & Roles', href: '/logins', roles: ['Principal'] }
      ]
    },
    {
      id: 'classes',
      label: 'Classes',
      teLabel: 'తరగతులు',
      href: (r) => (r === 'Accountant' ? '/timetable' : '/attendance'),
      tabs: [
        { label: 'Attendance', href: '/attendance', roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'] },
        { label: 'Marks & Homework', href: '/academics', roles: ['Principal', 'Teacher', 'Parent', 'Student'] },
        { label: 'Timetable', href: '/timetable', roles: ['Principal', 'Teacher', 'Parent', 'Student', 'Staff'] },
        { label: 'AI Helper', href: '/ai', roles: ['Principal', 'Teacher', 'Parent', 'Student'] }
      ]
    },
    {
      id: 'money',
      label: 'Money',
      teLabel: 'ఫీజులు',
      href: (r) => (r === 'Teacher' || r === 'Staff' ? '/payroll' : '/finance'),
      tabs: [
        { label: 'Fees & UPI', href: '/finance', roles: ['Principal', 'Accountant', 'Parent', 'Student'] },
        { label: 'Payroll', href: '/payroll', roles: ['Principal', 'Accountant', 'Teacher', 'Staff'] },
        { label: 'Reports', href: '/reports', roles: ['Principal', 'Teacher', 'Accountant', 'Staff'] }
      ]
    },
    {
      id: 'campus',
      label: 'Campus',
      teLabel: 'క్యాంపస్',
      href: () => '/hostel',
      tabs: [
        { label: 'Hostel & Mess', href: '/hostel' },
        { label: 'Telangana Ops', href: '/telangana' },
        { label: 'Bus & Certs', href: '/schoolinfo' },
        { label: 'Notices', href: '/communication' },
        { label: 'Principal Setup', href: '/settings' },
        { label: 'Admin Console', href: '/admin', roles: ['Admin'] }
      ]
    }
  ];

  function inferVerb(pathname: string): VerbId {
    const p = pathname.replace(/\/$/, '') || '/overview';
    if (['/students', '/parents', '/student-profile', '/teachers', '/admissions', '/logins'].some((x) => p.endsWith(x))) return 'people';
    if (['/attendance', '/attendance-class', '/academics', '/timetable', '/ai'].some((x) => p.endsWith(x))) return 'classes';
    if (['/finance', '/payroll', '/reports'].some((x) => p.endsWith(x))) return 'money';
    if (['/hostel', '/telangana', '/schoolinfo', '/communication', '/settings', '/admin'].some((x) => p.endsWith(x))) return 'campus';
    return 'today';
  }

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
  let emergencyAlert = $state<{ id?: number; title: string; sub: string; href: string } | null>(null);
  let alertRef = $state<any>(null);

  const pathname = $derived(page.url.pathname);
  const activeVerbId = $derived(inferVerb(pathname));
  const activeVerb = $derived(VERBS.find((v) => v.id === activeVerbId) || VERBS[0]);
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
  // module switches, plus its own Admin Console.
  function tabVisible(t: { roles?: Role[]; href: string }): boolean {
    if (!user) return false;
    if (user.role === 'Admin') return true;
    if (t.roles && !t.roles.includes(user.role)) return false;
    if (user.role !== 'Principal' && !isTabEnabledByPrincipal(t.href)) return false;
    return true;
  }

  const visibleVerbs = $derived(
    user ? VERBS.filter((v) => v.tabs.some((t) => tabVisible(t))) : []
  );

  const visibleVerbTabs = $derived(
    user ? activeVerb.tabs.filter((t) => tabVisible(t)) : []
  );

  function resolveHref(href: string) {
    if (href === '/student-profile' && user?.linkedStudentId && !href.includes('?')) {
      return appHref(`/student-profile?id=${encodeURIComponent(user.linkedStudentId)}`);
    }
    return appHref(href);
  }

  function isVerbTabActive(href: string): boolean {
    const clean = appHref(href);
    return pathname === clean || pathname === `${clean}/`;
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
    }
  }
</script>

<svelte:head>
  <title>{title} · Jananvarta</title>
</svelte:head>

<svelte:window onkeydown={handleWindowKeydown} />

{#snippet verbIcon(id: VerbId)}
  {#if id === 'today'}<CalendarCheck2 size={16} />
  {:else if id === 'people'}<Users size={16} />
  {:else if id === 'classes'}<BookOpen size={16} />
  {:else if id === 'money'}<IndianRupee size={16} />
  {:else}<Building2 size={16} />
  {/if}
{/snippet}

{#if !user}
  <div class="stu-canvas" style="max-width:720px;margin:72px auto;padding:0 16px;">
    <div class="stu-tile" style="padding:28px;">
      <div class="skeleton" style="width:32%;height:18px;margin-bottom:12px;"></div>
      <div class="skeleton" style="width:72%;height:14px;margin-bottom:8px;"></div>
      <div class="skeleton" style="width:54%;height:14px;"></div>
    </div>
  </div>
{:else}
  <div class="stu-shell">
    <!-- FLOATING CAPSULE TOP DOCK (Modern, non-sidebar layout!) -->
    <header class="stu-dock-bar">
      <a href={appHref('/overview')} class="stu-brand-pill">
        <img src={appHref('/school-icon.svg')} alt="Jananvarta" />
        <div class="stu-brand-copy">
          <strong>{tenantState.value.schoolName || 'Jananvarta'}</strong>
          <span>{user.role}</span>
        </div>
      </a>

      <!-- Desktop Floating Center Navigation Pill -->
      <nav class="stu-center-dock" aria-label="Main navigation">
        {#each visibleVerbs as v}
          <a
            href={resolveHref(v.href(user.role))}
            class={`stu-dock-item ${v.id === activeVerbId ? 'active' : ''}`}
          >
            {@render verbIcon(v.id)}
            <span>{tr(v.label, v.teLabel)}</span>
          </a>
        {/each}
      </nav>

      <!-- Right Action Capsule (Sign Out ALWAYS reachable on desktop & mobile!) -->
      <div class="stu-right-pill">
        <button type="button" class="stu-circle-btn" onclick={() => (cmdOpen = true)} aria-label="Search" title="Search (⌘K)">
          <Search size={15} />
        </button>
        <AlertStream bind:this={alertRef} onEmergency={(a) => (emergencyAlert = a)} />
        {#if site.enableMultilingual}
          <button type="button" class="stu-circle-btn stu-lang-btn" onclick={toggleLang} aria-label="Switch language">
            {langState.value === 'te' ? 'తె' : 'EN'}
          </button>
        {/if}
        <button type="button" class="stu-circle-btn" onclick={toggleTheme} aria-label="Toggle theme">
          {#if theme === 'dark'}<Sun size={15} />{:else}<Moon size={15} />{/if}
        </button>
        <button type="button" class="stu-logout-pill" onclick={handleLogout} aria-label="Sign Out" title="Sign Out">
          <LogOut size={15} />
          <span class="stu-logout-label">{tr('Out', 'లాగ్ అవుట్')}</span>
        </button>
      </div>
    </header>

    <!-- FULL-WIDTH WORKSPACE CANVAS -->
    <main class="stu-canvas" id="main-content">
      {#key pathname}
        <div in:fly={{ y: 8, duration: 200, easing: cubicOut }}>
          <div class="stu-page-head">
            <div>
              <div class="stu-eyebrow">{tr(activeVerb.label, activeVerb.teLabel)} · {user.fullName}</div>
              <h1>{title}</h1>
              <p>{eyebrow}</p>
            </div>
            {#if activeVerbId !== 'today'}
              <a class="stu-pill-ghost" href={appHref('/overview')}>← {tr('Today', 'ఈరోజు')}</a>
            {/if}
          </div>

          {#if visibleVerbTabs.length > 1}
            <nav class="stu-seg-tabs" aria-label="Section tabs">
              {#each visibleVerbTabs as t}
                <a href={resolveHref(t.href)} class={`stu-seg-tab ${isVerbTabActive(t.href) ? 'active' : ''}`}>
                  {t.label}
                </a>
              {/each}
            </nav>
          {/if}

          {#if emergencyAlert}
            <div class="emergency-banner" role="status" style="border-radius:18px;margin-bottom:16px;">
              <div><strong>{emergencyAlert.title}:</strong> {emergencyAlert.sub}</div>
              <button class="btn btn-sm" type="button" onclick={() => alertRef?.markRead(emergencyAlert)}>Acknowledge</button>
            </div>
          {/if}

          {@render children(user)}
        </div>
      {/key}
    </main>

    <!-- MOBILE FLOATING BOTTOM CAPSULE DOCK -->
    <nav class="stu-mob-dock" aria-label="Mobile navigation">
      {#each visibleVerbs as v}
        <a
          href={resolveHref(v.href(user.role))}
          class={`stu-mob-item ${v.id === activeVerbId ? 'active' : ''}`}
        >
          {@render verbIcon(v.id)}
          <span>{tr(v.label, v.teLabel)}</span>
        </a>
      {/each}
    </nav>

    <CommandBar {user} bind:open={cmdOpen} />
  </div>
{/if}

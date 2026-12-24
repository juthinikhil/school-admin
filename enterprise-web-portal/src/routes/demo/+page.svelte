<script lang="ts">
  import { goto } from '$app/navigation';
  import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    Building2,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    GraduationCap,
    Languages,
    Moon,
    RotateCcw,
    Settings,
    ShieldCheck,
    Sparkles,
    Sun,
    Users,
    Wallet
  } from '@lucide/svelte';
  import {
    ALL_ROLES,
    ROLE_META,
    apiFetch,
    appHref,
    applyTheme,
    getLandingPage,
    getTheme,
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

  const MISSIONS_STORAGE_KEY = 'jananvarta_demo_missions_v1';

  const PERSONAS: Record<Role, { num: string; headline: string; defaultUser: string; missions: string[] }> = {
    Admin: {
      num: '00',
      headline: 'Group Administration',
      defaultUser: 'enterprise.admin',
      missions: ['Create & switch school branches', 'Assign principals & import users via CSV', 'Configure WhatsApp/SMS/email channels']
    },
    Principal: {
      num: '01',
      headline: 'School Administration',
      defaultUser: 'enterprise.principal',
      missions: ['Toggle 19 module switches in Setup', 'Override a Hall-Ticket hold w/ audit', 'Review Morning Exception Ledger']
    },
    Teacher: {
      num: '02',
      headline: 'Class & Attendance',
      defaultUser: 'ramesh.sharma',
      missions: ['Tap Quick Roll-Call & save', 'Publish today’s class diary', 'Enter FA/SA marks']
    },
    Accountant: {
      num: '03',
      headline: 'Fee Counter & Accounts',
      defaultUser: 'meena.accounts',
      missions: ['Collect fee w/ UPI QR balance', 'Advance an ePass claim', 'Inspect Tally CSV & payroll']
    },
    Parent: {
      num: '04',
      headline: 'Parent & Family View',
      defaultUser: 'rajesh.kumar',
      missions: ['Check attendance & diary', 'Download PDF fee receipt', 'Submit a quick leave note']
    },
    Student: {
      num: '05',
      headline: 'Student Learning View',
      defaultUser: 'aarav.kumar',
      missions: ['Check homework & timetable', 'Attempt the Practice Quiz', 'Ask the local AI Study Helper']
    },
    Staff: {
      num: '06',
      headline: 'Hostel, Gate & Office',
      defaultUser: 'suresh.clerk',
      missions: ['Verify a hostel outpass OTP', 'Send a +15m bus delay SMS', 'Log Sunday hostel visitors']
    }
  };

  let users = $state<UserProfile[]>([]);
  let loading = $state(true);
  let loadError = $state('');
  let busyUser = $state('');
  let activeRole = $state<Role>('Principal');
  let showMoreFor = $state<Role | null>(null);
  let doneMissions = $state<Record<string, boolean>>({});
  let theme = $state<'light' | 'dark'>('dark');

  let initialized = false;

  async function loadDemoAccounts() {
    loading = true;
    loadError = '';
    try {
      const res = await apiFetch<{ users: UserProfile[] }>('/api/auth/demo-accounts');
      users = res.users || [];
    } catch (err: unknown) {
      users = [];
      loadError = err instanceof Error ? err.message : tr('Could not load sample accounts directory.', 'నమూనా ఖాతాల జాబితా లోడ్ కాలేదు.');
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    if (initialized) return;
    initialized = true;
    const currentTheme = getTheme();
    theme = currentTheme;
    initLang();
    applyTheme(currentTheme);
    refreshTenantBranding();
    if (typeof window !== 'undefined') {
      try {
        doneMissions = JSON.parse(localStorage.getItem(MISSIONS_STORAGE_KEY) || '{}');
      } catch {
        doneMissions = {};
      }
    }
    loadDemoAccounts();
  });

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
  }

  function toggleLang() {
    setLang(langState.value === 'en' ? 'te' : 'en');
  }

  function toggleMission(key: string) {
    doneMissions = { ...doneMissions, [key]: !doneMissions[key] };
    if (typeof window !== 'undefined') {
      localStorage.setItem(MISSIONS_STORAGE_KEY, JSON.stringify(doneMissions));
    }
  }

  function resetMissions() {
    doneMissions = {};
    if (typeof window !== 'undefined') localStorage.removeItem(MISSIONS_STORAGE_KEY);
    showToast(tr('Sandbox checklist reset.', 'సాండ్‌బాక్స్ చెక్‌లిస్ట్ రీసెట్ చేయబడింది.'));
  }

  function selectRole(role: Role) {
    activeRole = role;
  }

  function primaryFor(role: Role): UserProfile | undefined {
    return users.find((u) => u.username === PERSONAS[role].defaultUser) || users.find((u) => u.role === role);
  }

  function othersFor(role: Role): UserProfile[] {
    const pri = primaryFor(role)?.username;
    return users.filter((u) => u.role === role && u.username !== pri).slice(0, 6);
  }

  function roleDoneCount(role: Role): number {
    return PERSONAS[role].missions.reduce((acc, _, i) => acc + (doneMissions[`${role}-${i}`] ? 1 : 0), 0);
  }

  function roleProgressPct(role: Role): number {
    const total = PERSONAS[role].missions.length;
    return total ? Math.round((roleDoneCount(role) / total) * 100) : 0;
  }

  function roleBadgeClass(role: Role): string {
    const done = roleDoneCount(role);
    const total = PERSONAS[role].missions.length;
    if (total > 0 && done === total) return 'good';
    if (done > 0) return 'warn';
    return 'info';
  }

  async function launch(username: string) {
    busyUser = username;
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password: 'password123' })
      });
      setSession(res.token, res.profile);
      showToast(`${tr('Signed in as', 'సైన్ ఇన్:')} ${res.profile.fullName}`);
      goto(appHref(getLandingPage(res.profile)), { replaceState: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr('Sign in failed', 'సైన్ ఇన్ విఫలమైంది');
      showToast(msg, true);
    } finally {
      busyUser = '';
    }
  }

  const totalMissions = $derived(ALL_ROLES.reduce((acc, role) => acc + PERSONAS[role].missions.length, 0));
  const completedMissions = $derived(ALL_ROLES.reduce((acc, role) => acc + roleDoneCount(role), 0));
  const progressPct = $derived(totalMissions ? Math.round((completedMissions / totalMissions) * 100) : 0);

  const activePersona = $derived(PERSONAS[activeRole]);
  const activePrimary = $derived(primaryFor(activeRole));
  const activeOthers = $derived(othersFor(activeRole));
  const activePrimaryUser = $derived(activePrimary?.username || activePersona.defaultUser);
  const activeDoneCount = $derived(roleDoneCount(activeRole));
  const activeProgressPct = $derived(roleProgressPct(activeRole));
  const otherRoles = $derived(ALL_ROLES.filter((role) => role !== activeRole));

  const briefingLines = $derived.by(() => {
    const out: string[] = [];
    out.push(
      tr(
        `${completedMissions} of ${totalMissions} walkthrough missions checked off (${progressPct}% complete). Progress saves automatically in this browser.`,
        `${totalMissions} మిషన్లలో ${completedMissions} పూర్తయ్యాయి (${progressPct}%). మీ పురోగతి ఈ బ్రౌజర్‌లో భద్రపరచబడుతుంది.`
      )
    );
    out.push(
      tr(
        `Currently focused on ${ROLE_META[activeRole].label} (@${activePrimaryUser}) — launch in one click to inspect live views for this role.`,
        `ప్రస్తుతం ${ROLE_META[activeRole].label} (@${activePrimaryUser}) ఎంచుకోబడింది — ఒక్క క్లిక్‌తో తెరవండి.`
      )
    );
    if (loadError) {
      out.push(
        tr(
          'Live directory preview is offline, so alternate accounts are hidden. Default role logins remain ready for direct launch.',
          'ఖాతాల జాబితా తాత్కాలికంగా అందుబాటులో లేదు; డిఫాల్ట్ ఖాతాలతో నేరుగా లాగిన్ అవ్వవచ్చు.'
        )
      );
    } else if (!loading) {
      out.push(
        tr(
          `${users.length} sample account${users.length === 1 ? '' : 's'} loaded across ${ALL_ROLES.length} roles with zero real personal data.`,
          `${ALL_ROLES.length} పాత్రలలో ${users.length} నమూనా ఖాతాలు సిద్ధంగా ఉన్నాయి.`
        )
      );
    }
    return out;
  });
</script>

<svelte:head>
  <title>{tr('Interactive Role Sandbox', 'ఇంటరాక్టివ్ రోల్ సాండ్‌బాక్స్')} · Jananvarta</title>
</svelte:head>

{#snippet roleIcon(role: Role, size: number)}
  {#if role === 'Admin'}
    <ShieldCheck {size} />
  {:else if role === 'Principal'}
    <Building2 {size} />
  {:else if role === 'Teacher'}
    <BookOpen {size} />
  {:else if role === 'Accountant'}
    <Wallet {size} />
  {:else if role === 'Parent'}
    <Users {size} />
  {:else if role === 'Student'}
    <GraduationCap {size} />
  {:else}
    <Settings {size} />
  {/if}
{/snippet}

<div class="demo-shell">
  <header class="demo-topbar">
    <a href={appHref('/')} class="demo-brand" aria-label={tr('Back to homepage', 'హోమ్ పేజీకి వెళ్ళండి')}>
      <img src={appHref('/school-icon.svg')} alt="Jananvarta" />
      <div class="demo-brand-copy">
        <strong>{tenantState.value.schoolName || 'Jananvarta'}</strong>
        <small>{tr('Sandbox Walkthrough', 'సాండ్‌బాక్స్ డెమో')}</small>
      </div>
    </a>

    <nav class="chip-row" aria-label={tr('Sandbox navigation', 'సాండ్‌బాక్స్ నావిగేషన్')}>
      <button
        type="button"
        class="btn btn-sm"
        onclick={resetMissions}
        disabled={completedMissions === 0}
        title={tr('Reset checklist', 'చెక్‌లిస్ట్ రీసెట్')}
        aria-label={tr('Reset checklist', 'చెక్‌లిస్ట్ రీసెట్')}
      >
        <RotateCcw size={13} />
        <span class="demo-hide-sm">{tr('Reset', 'రీసెట్')}</span>
      </button>
      <button
        type="button"
        class="btn btn-sm"
        onclick={toggleLang}
        aria-label={tr('Toggle English or Telugu', 'భాష మార్చండి')}
      >
        <Languages size={13} />
        <span>{langState.value === 'te' ? 'తెలుగు' : 'EN / తె'}</span>
      </button>
      <button
        type="button"
        class="btn btn-sm btn-icon"
        onclick={toggleTheme}
        aria-label={theme === 'dark' ? tr('Switch to light mode', 'లైట్ మోడ్‌కు మార్చండి') : tr('Switch to dark mode', 'డార్క్ మోడ్‌కు మార్చండి')}
      >
        {#if theme === 'dark'}<Sun size={14} />{:else}<Moon size={14} />{/if}
      </button>
      <a href={appHref('/')} class="btn btn-sm">
        <ArrowLeft size={13} />
        <span class="demo-hide-sm">{tr('Home', 'హోమ్')}</span>
      </a>
      <a href={appHref('/login')} class="btn btn-soft btn-sm">{tr('Sign In', 'సైన్ ఇన్')}</a>
    </nav>
  </header>

  <main class="demo-main">
    <section class="day-masthead" aria-labelledby="demo-page-title">
      <div>
        <div class="day-kicker">
          {tenantState.value.schoolName || tr('SAMPLE DATABASE', 'నమూనా డేటాబేస్')} · {tr('Interactive Walkthrough', 'ఇంటరాక్టివ్ డెమో')}
        </div>
        <h1 id="demo-page-title" class="demo-title">
          {tr('Interactive 6-Role Sandbox', 'ఇంటరాక్టివ్ 6-పాత్రల సాండ్‌బాక్స్')}
        </h1>
        <p>
          {tr(
            'Explore every campus persona with guided missions and one-click sample sign-in. Choose a role below to spotlight its checklist and launch directly.',
            'ప్రతి పాఠశాల పాత్రను ఒక్క క్లిక్‌తో తెరిచి పరీక్షించండి. క్రింద ఒక పాత్రను ఎంచుకుని దాని పనులను చూడండి.'
          )}
        </p>
      </div>
      <div class="chip-row">
        {#if loading}
          <span class="badge warn" role="status">{tr('Loading accounts…', 'ఖాతాలు లోడ్ అవుతున్నాయి…')}</span>
        {:else if loadError}
          <span class="badge bad" role="status">{tr('Fallback mode', 'డిఫాల్ట్ మోడ్')}</span>
        {:else}
          <span class="badge good" role="status">{tr('Sample DB ready', 'నమూనా DB సిద్ధం')}</span>
        {/if}
        <span class="badge info">{ALL_ROLES.length} {tr('roles', 'పాత్రలు')}</span>
      </div>
    </section>

    {#if loadError && !loading}
      <div class="card demo-error-bar" role="alert">
        <div class="demo-error-copy">
          <span class="badge bad">{tr('Directory unavailable', 'జాబితా లోడ్ కాలేదు')}</span>
          <span>{loadError}</span>
        </div>
        <button type="button" class="btn btn-soft btn-sm" onclick={loadDemoAccounts}>
          <RotateCcw size={13} /> {tr('Retry', 'మళ్ళీ ప్రయత్నించండి')}
        </button>
      </div>
    {/if}

    <!-- KPI summary tiles -->
    <section class="dash-grid" aria-label={tr('Sandbox metrics', 'సాండ్‌బాక్స్ గణాంకాలు')}>
      <div class="stat-tile dash-3">
        <div class="stat-label"><ShieldCheck size={13} /> {tr('Roles Ready', 'సిద్ధమైన పాత్రలు')}</div>
        <div class="stat-value">{ALL_ROLES.length}</div>
        <div class="stat-foot">
          <span class="demo-muted">{tr('Full RBAC coverage', 'పూర్తి పాత్రల కవరేజ్')}</span>
          <span class="delta up">{tr('Live', 'లైవ్')}</span>
        </div>
      </div>

      <div class="stat-tile dash-3">
        <div class="stat-label"><CheckCircle2 size={13} /> {tr('Missions Completed', 'పూర్తయిన మిషన్లు')}</div>
        <div class="stat-value">{completedMissions}/{totalMissions}</div>
        <div class="meter" aria-label={tr(`Completed ${progressPct} percent`, `${progressPct}% పూర్తయింది`)}>
          <i style:width={`${progressPct}%`}></i>
        </div>
        <div class="stat-foot">
          <span class="demo-muted">{progressPct}% {tr('walkthrough done', 'పూర్తయింది')}</span>
          <span class={`delta ${progressPct === 100 ? 'up' : progressPct > 0 ? 'flat' : 'down'}`}>{progressPct}%</span>
        </div>
      </div>

      <div class="stat-tile dash-3">
        <div class="stat-label"><Users size={13} /> {tr('Demo Accounts', 'డెమో ఖాతాలు')}</div>
        <div class="stat-value">{loading ? '—' : users.length}</div>
        <div class="stat-foot">
          <span class="demo-muted">{loading ? tr('Fetching…', 'తీసుకుంటోంది…') : tr('1-click auto sign-in', '1-క్లిక్ సైన్ ఇన్')}</span>
          <span class={`delta ${loadError ? 'down' : users.length ? 'up' : 'flat'}`}>
            {loadError ? tr('Offline', 'ఆఫ్‌లైన్') : users.length ? tr('Ready', 'సిద్ధం') : tr('Default', 'డిఫాల్ట్')}
          </span>
        </div>
      </div>

      <div class="stat-tile dash-3">
        <div class="stat-label">
          {@render roleIcon(activeRole, 13)}
          {tr('Active Focus', 'ఎంచుకున్న పాత్ర')}
        </div>
        <div class="stat-value demo-stat-sm">{ROLE_META[activeRole].label}</div>
        <div class="stat-foot">
          <span class="demo-muted mono">{activePersona.num} · @{activePrimaryUser}</span>
          <span class={`delta ${activeDoneCount === activePersona.missions.length ? 'up' : 'flat'}`}>
            {activeDoneCount}/{activePersona.missions.length}
          </span>
        </div>
      </div>
    </section>

    <!-- Briefing insight card -->
    <section class="insight-card" aria-labelledby="demo-briefing-title">
      <div class="insight-head">
        <span class="insight-ico"><Sparkles size={16} /></span>
        <h2 id="demo-briefing-title" class="demo-insight-heading">{tr('Walkthrough briefing', 'డెమో మార్గదర్శి')}</h2>
        <span class="ai-tag">{tr('Sandbox Guide', 'గైడ్')}</span>
      </div>
      <ul class="insight-list">
        {#each briefingLines as line}
          <li><CheckCircle2 size={14} /><span>{line}</span></li>
        {/each}
      </ul>
      <div class="insight-actions">
        <a href={appHref('/login')} class="btn btn-soft btn-sm">{tr('Manual sign in', 'మాన్యువల్ సైన్ ఇన్')}</a>
        <button type="button" class="btn btn-sm" onclick={resetMissions} disabled={completedMissions === 0}>
          <RotateCcw size={13} /> {tr('Reset progress', 'పురోగతి రీసెట్')}
        </button>
      </div>
    </section>

    {#if loading}
      <div class="dash-grid" role="status" aria-live="polite" aria-label={tr('Loading role cards', 'పాత్రల కార్డులు లోడ్ అవుతున్నాయి')}>
        <div class="card dash-8">
          <div class="skeleton" style="width: 38%; height: 20px; margin-bottom: 12px;"></div>
          <div class="skeleton" style="width: 72%; height: 14px; margin-bottom: 10px;"></div>
          <div class="skeleton" style="width: 58%; height: 14px; margin-bottom: 16px;"></div>
          <div class="skeleton" style="width: 100%; height: 40px;"></div>
        </div>
        <div class="card dash-4">
          <div class="skeleton" style="width: 48%; height: 18px; margin-bottom: 12px;"></div>
          <div class="skeleton" style="width: 85%; height: 34px; margin-bottom: 8px;"></div>
          <div class="skeleton" style="width: 85%; height: 34px;"></div>
        </div>
      </div>
    {:else}
      <!-- Role selector chips -->
      <section aria-label={tr('Select focused role', 'ప్రధాన పాత్రను ఎంచుకోండి')}>
        <div class="section-title" style="margin-bottom: 10px;">
          <h2>{tr('Focus a persona', 'ఒక పాత్రను ఎంచుకోండి')}</h2>
          <small>{tr('Switch spotlight or jump directly into any role workspace.', 'ఏ పాత్రనైనా ఇక్కడి నుండి మార్చుకోండి.')}</small>
        </div>
        <div class="chip-row" role="group" aria-label={tr('Persona selector', 'పాత్రల ఎంపిక')}>
          {#each ALL_ROLES as role (role)}
            {@const p = PERSONAS[role]}
            <button
              type="button"
              class={`chip ${activeRole === role ? 'active' : ''}`}
              aria-pressed={activeRole === role}
              onclick={() => selectRole(role)}
            >
              {@render roleIcon(role, 13)}
              <span>{ROLE_META[role].label}</span>
              <span class="mono" style="font-size: 0.68rem; opacity: 0.8;">{p.num}</span>
            </button>
          {/each}
        </div>
      </section>

      <!-- Focused spotlight: ONLY primary action on the page -->
      <section class="dash-grid" aria-labelledby="spotlight-heading">
        <article class="card dash-8 demo-spotlight">
          <div class="card-header">
            <div class="demo-card-title">
              <span class="demo-role-ico" aria-hidden="true">{@render roleIcon(activeRole, 18)}</span>
              <div>
                <h2 id="spotlight-heading" class="demo-h2-card">{activePersona.headline}</h2>
                <small>{ROLE_META[activeRole].tag}</small>
              </div>
            </div>
            <div class="chip-row">
              <span class="badge info mono">{activePersona.num} · {ROLE_META[activeRole].label}</span>
              <span class={`badge ${roleBadgeClass(activeRole)}`}>
                {activeDoneCount}/{activePersona.missions.length} {tr('done', 'పూర్తి')}
              </span>
            </div>
          </div>

          <p class="demo-desc">{ROLE_META[activeRole].desc}</p>

          <div class="demo-progress-row">
            <span class="demo-muted">{tr('Checklist progress', 'చెక్‌లిస్ట్ పురోగతి')}</span>
            <span class="mono demo-strong">{activeProgressPct}%</span>
          </div>
          <div class="meter" aria-label={`${ROLE_META[activeRole].label} progress ${activeProgressPct}%`}>
            <i style:width={`${activeProgressPct}%`}></i>
          </div>

          <div class="list-stack" style="margin-top: 14px;">
            {#each activePersona.missions as m, i (`${activeRole}-${i}`)}
              {@const mkey = `${activeRole}-${i}`}
              {@const checked = Boolean(doneMissions[mkey])}
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                class="list-item demo-mission-btn"
                onclick={() => toggleMission(mkey)}
              >
                <span class={`demo-check ${checked ? 'checked' : ''}`} aria-hidden="true">
                  {#if checked}<Check size={11} strokeWidth={3} />{/if}
                </span>
                <span class={`demo-mission-text ${checked ? 'done' : ''}`}>{m}</span>
                <span class={`badge ${checked ? 'good' : 'info'}`}>
                  {checked ? tr('Done', 'పూర్తి') : tr('Try it', 'ప్రయత్నించండి')}
                </span>
              </button>
            {/each}
          </div>

          <div class="demo-spotlight-foot">
            <div class="demo-account-meta">
              <span class="demo-muted">{tr('Default login', 'డిఫాల్ట్ లాగిన్')}</span>
              <strong class="mono demo-strong">@{activePrimaryUser}</strong>
            </div>
            <button
              type="button"
              class="btn btn-primary"
              disabled={busyUser !== ''}
              onclick={() => launch(activePrimaryUser)}
            >
              {busyUser === activePrimaryUser
                ? tr('Opening…', 'తెరుస్తోంది…')
                : tr(`Launch ${ROLE_META[activeRole].label}`, `${ROLE_META[activeRole].label} ప్రారంభించండి`)}
              <ArrowRight size={15} />
            </button>
          </div>
        </article>

        <aside class="card dash-4 demo-accounts-card" aria-labelledby="active-accounts-heading">
          <div class="card-header">
            <div>
              <h3 id="active-accounts-heading">{tr('Role accounts', 'పాత్ర ఖాతాలు')}</h3>
              <small>{ROLE_META[activeRole].label} · {tr('1-click switch', '1-క్లిక్ మార్పు')}</small>
            </div>
            <span class="badge info">{1 + activeOthers.length}</span>
          </div>

          <div class="list-stack">
            <div class="list-item">
              <div class="demo-acct-copy">
                <strong>{activePrimary?.fullName || ROLE_META[activeRole].label}</strong>
                <small class="mono">@{activePrimaryUser}</small>
              </div>
              <span class="badge good">{tr('Primary', 'ప్రధాన')}</span>
            </div>

            {#if activeOthers.length}
              {#each activeOthers as acc (acc.username)}
                <div class="list-item">
                  <div class="demo-acct-copy">
                    <strong>{acc.fullName}</strong>
                    <small class="mono">@{acc.username}</small>
                  </div>
                  <button
                    type="button"
                    class="btn btn-soft btn-sm"
                    disabled={busyUser !== ''}
                    onclick={() => launch(acc.username)}
                  >
                    {busyUser === acc.username ? tr('Opening…', '…') : tr('Open', 'తెరువు')}
                    <ArrowRight size={12} />
                  </button>
                </div>
              {/each}
            {:else}
              <div class="soft-panel demo-muted" style="font-size: 0.8rem;">
                {tr(
                  'No additional accounts for this role in the current sample snapshot.',
                  'ఈ పాత్ర కోసం అదనపు నమూనా ఖాతాలు లేవు.'
                )}
              </div>
            {/if}
          </div>
        </aside>
      </section>

      <!-- All remaining personas in a balanced 3x2 grid -->
      <section aria-labelledby="other-personas-heading">
        <div class="section-title" style="margin-bottom: 12px;">
          <h2 id="other-personas-heading">{tr('All other personas', 'ఇతర అన్ని పాత్రలు')}</h2>
          <small>{tr('Track checklists, inspect extra accounts, or launch directly.', 'చెక్‌లిస్ట్‌లు చూడండి లేదా నేరుగా ప్రారంభించండి.')}</small>
        </div>

        <div class="dash-grid">
          {#each otherRoles as role (role)}
            {@const p = PERSONAS[role]}
            {@const primary = primaryFor(role)}
            {@const others = othersFor(role)}
            {@const launchUser = primary?.username || p.defaultUser}
            {@const doneCount = roleDoneCount(role)}
            {@const pct = roleProgressPct(role)}
            <article class="card dash-4 demo-persona-card">
              <div>
                <div class="card-header">
                  <div class="demo-card-title">
                    <span class="demo-role-ico demo-role-ico-sm" aria-hidden="true">{@render roleIcon(role, 15)}</span>
                    <div>
                      <h3>{p.headline}</h3>
                      <small class="mono">{p.num} · {ROLE_META[role].label}</small>
                    </div>
                  </div>
                  <span class={`badge ${roleBadgeClass(role)}`}>{doneCount}/{p.missions.length}</span>
                </div>

                <p class="demo-card-desc">{ROLE_META[role].desc}</p>

                <div class="meter" style="margin-bottom: 12px;" aria-label={`${ROLE_META[role].label} progress ${pct}%`}>
                  <i style:width={`${pct}%`}></i>
                </div>

                <div class="list-stack">
                  {#each p.missions as m, i (`${role}-${i}`)}
                    {@const mkey = `${role}-${i}`}
                    {@const checked = Boolean(doneMissions[mkey])}
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      class="list-item demo-mission-btn demo-mission-compact"
                      onclick={() => toggleMission(mkey)}
                    >
                      <span class={`demo-check ${checked ? 'checked' : ''}`} aria-hidden="true">
                        {#if checked}<Check size={10} strokeWidth={3} />{/if}
                      </span>
                      <span class={`demo-mission-text ${checked ? 'done' : ''}`}>{m}</span>
                    </button>
                  {/each}
                </div>
              </div>

              <div class="demo-card-actions">
                <div class="demo-action-row">
                  <button
                    type="button"
                    class="btn btn-soft btn-sm demo-flex-1"
                    disabled={busyUser !== ''}
                    onclick={() => launch(launchUser)}
                  >
                    {busyUser === launchUser ? tr('Opening…', 'తెరుస్తోంది…') : tr(`Launch ${ROLE_META[role].label}`, `${ROLE_META[role].label} తెరువు`)}
                    <ArrowRight size={13} />
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm"
                    onclick={() => selectRole(role)}
                    aria-label={tr(`Focus ${ROLE_META[role].label}`, `${ROLE_META[role].label} ఎంచుకోండి`)}
                  >
                    {tr('Focus', 'చూడు')}
                  </button>
                </div>

                {#if others.length}
                  <button
                    type="button"
                    class="btn btn-sm demo-expand-btn"
                    aria-expanded={showMoreFor === role}
                    onclick={() => (showMoreFor = showMoreFor === role ? null : role)}
                  >
                    <span>{tr(`Other accounts (${others.length})`, `ఇతర ఖాతాలు (${others.length})`)}</span>
                    {#if showMoreFor === role}<ChevronUp size={13} />{:else}<ChevronDown size={13} />{/if}
                  </button>
                  {#if showMoreFor === role}
                    <div class="list-stack" style="margin-top: 2px;">
                      {#each others as acc (acc.username)}
                        <div class="list-item demo-acct-mini">
                          <div class="demo-acct-copy">
                            <strong>{acc.fullName}</strong>
                            <small class="mono">@{acc.username}</small>
                          </div>
                          <button
                            type="button"
                            class="btn btn-sm"
                            disabled={busyUser !== ''}
                            onclick={() => launch(acc.username)}
                          >
                            {busyUser === acc.username ? tr('…', '…') : tr('Open', 'తెరువు')}
                          </button>
                        </div>
                      {/each}
                    </div>
                  {/if}
                {/if}
              </div>
            </article>
          {/each}
        </div>
      </section>
    {/if}
  </main>
</div>

<style>
  .demo-shell {
    min-height: 100vh;
    background: var(--bg);
    color: var(--text);
    display: flex;
    flex-direction: column;
  }

  .demo-topbar {
    position: sticky;
    top: var(--banner-offset, 0px);
    z-index: 40;
    min-height: var(--topbar-h, 56px);
    padding: 10px 24px;
    background: var(--surface);
    border-bottom: 1px solid var(--border-strong);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .demo-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .demo-brand img {
    width: 30px;
    height: 30px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-strong);
    flex-shrink: 0;
  }
  .demo-brand-copy {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .demo-brand-copy strong {
    font-family: var(--font-display);
    font-size: 0.94rem;
    font-weight: 700;
    line-height: 1.15;
    color: var(--text-strong);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 38vw;
  }
  .demo-brand-copy small {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .demo-main {
    flex: 1;
    width: 100%;
    max-width: 1280px;
    margin: 0 auto;
    padding: 24px 24px 64px;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .demo-title {
    margin: 4px 0 6px;
    font-family: var(--font-display);
    font-size: clamp(1.45rem, 2.6vw, 2rem);
    font-weight: 700;
    line-height: 1.1;
    color: var(--chalk);
  }

  .demo-error-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 16px;
    border-color: var(--danger);
  }
  .demo-error-copy {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    font-size: 0.84rem;
    color: var(--text-strong);
  }

  .demo-stat-sm {
    font-size: 1.35rem;
    word-break: break-word;
  }

  .demo-muted {
    font-size: 0.75rem;
    color: var(--muted);
  }

  .demo-strong {
    color: var(--text-strong);
    font-size: 0.8rem;
  }

  .demo-insight-heading {
    margin: 0;
    font-family: var(--font-display);
    font-size: 0.98rem;
    font-weight: 600;
    color: var(--text-strong);
  }

  .demo-card-title {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .demo-h2-card {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.12rem;
    font-weight: 700;
    color: var(--text-strong);
  }

  .demo-role-ico {
    width: 36px;
    height: 36px;
    border-radius: var(--radius-sm);
    background: var(--primary-soft);
    color: var(--primary);
    border: 1px solid var(--border);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .demo-role-ico-sm {
    width: 30px;
    height: 30px;
  }

  .demo-spotlight {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .demo-desc {
    margin: 0 0 4px;
    font-size: 0.88rem;
    color: var(--text);
    line-height: 1.55;
  }

  .demo-card-desc {
    margin: 0 0 12px;
    font-size: 0.82rem;
    color: var(--muted);
    line-height: 1.5;
  }

  .demo-progress-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }

  .demo-mission-btn {
    width: 100%;
    text-align: left;
    cursor: pointer;
    justify-content: flex-start;
    flex-wrap: nowrap;
    transition: border-color 0.14s ease, background 0.14s ease;
  }
  .demo-mission-btn:hover {
    background: var(--surface-subtle);
    border-color: var(--border-strong);
  }
  .demo-mission-compact {
    padding: 8px 10px;
  }

  .demo-check {
    width: 18px;
    height: 18px;
    border-radius: 5px;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--success);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: background 0.14s ease, border-color 0.14s ease;
  }
  .demo-check.checked {
    background: var(--success-bg);
    border-color: var(--success);
  }

  .demo-mission-text {
    flex: 1;
    min-width: 0;
    font-size: 0.83rem;
    color: var(--text-strong);
  }
  .demo-mission-text.done {
    text-decoration: line-through;
    color: var(--muted);
  }

  .demo-spotlight-foot {
    margin-top: auto;
    padding-top: 14px;
    border-top: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .demo-account-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .demo-accounts-card {
    display: flex;
    flex-direction: column;
  }
  .demo-acct-copy {
    min-width: 0;
    flex: 1;
  }
  .demo-acct-copy strong {
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .demo-acct-mini {
    padding: 7px 10px;
    flex-wrap: nowrap;
  }

  .demo-persona-card {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 16px;
  }

  .demo-card-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
  }
  .demo-action-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .demo-flex-1 {
    flex: 1;
  }
  .demo-expand-btn {
    width: 100%;
    justify-content: space-between;
  }

  @media (max-width: 640px) {
    .demo-topbar {
      padding: 10px 14px;
    }
    .demo-main {
      padding: 16px 14px 48px;
    }
    .demo-hide-sm {
      display: none;
    }
    .demo-spotlight-foot {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>

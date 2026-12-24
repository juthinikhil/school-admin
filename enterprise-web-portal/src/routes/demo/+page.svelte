<script lang="ts">
  import { goto } from '$app/navigation';
  import {
    ArrowRight,
    BookOpen,
    Building2,
    Check,
    GraduationCap,
    Moon,
    RotateCcw,
    Settings,
    ShieldCheck,
    Sun,
    Users,
    Wallet
  } from '@lucide/svelte';
  import {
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

  const ROLE_ORDER: Role[] = ['Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff', 'Admin'];

  const PERSONAS: Record<Role, { defaultUser: string; missions: string[] }> = {
    Admin: {
      defaultUser: 'enterprise.admin',
      missions: ['Switch school branches', 'Assign principals & users', 'Review audit logs']
    },
    Principal: {
      defaultUser: 'enterprise.principal',
      missions: ['Review the morning overview', 'Open the Principal Desk', 'Manage logins & school setup']
    },
    Teacher: {
      defaultUser: 'ramesh.sharma',
      missions: ['Mark quick roll-call', 'Publish today’s class diary', 'Enter FA / SA marks']
    },
    Accountant: {
      defaultUser: 'meena.accounts',
      missions: ['Collect a fee with UPI QR', 'Inspect the fee ledger', 'Export Tally CSV & payroll']
    },
    Parent: {
      defaultUser: 'rajesh.kumar',
      missions: ['Check attendance & diary', 'Pay fees and print receipts', 'Submit a leave note']
    },
    Student: {
      defaultUser: 'aarav.kumar',
      missions: ['Check homework & timetable', 'Take a practice quiz', 'Ask the study helper']
    },
    Staff: {
      defaultUser: 'suresh.clerk',
      missions: ['Verify a hostel outpass', 'Send a bus delay notice', 'Issue a Bonafide / TC']
    }
  };

  let users = $state<UserProfile[]>([]);
  let loading = $state(true);
  let loadError = $state('');
  let busyUser = $state('');
  let theme = $state<'light' | 'dark'>('light');
  let initialized = false;

  $effect(() => {
    if (initialized) return;
    initialized = true;
    const currentTheme = getTheme();
    theme = currentTheme;
    initLang();
    applyTheme(currentTheme);
    refreshTenantBranding();
    loadAccounts();
  });

  async function loadAccounts() {
    loading = true;
    loadError = '';
    try {
      const res = await apiFetch<{ users: UserProfile[] }>('/api/auth/demo-accounts');
      users = Array.isArray(res?.users) ? res.users : [];
    } catch (err: unknown) {
      users = [];
      loadError = err instanceof Error ? err.message : tr('Could not load extra accounts.', 'అదనపు ఖాతాలు లోడ్ కాలేదు.');
    } finally {
      loading = false;
    }
  }

  function othersFor(role: Role): UserProfile[] {
    const primary = PERSONAS[role].defaultUser;
    return users.filter((u) => u.role === role && u.username !== primary).slice(0, 4);
  }

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
  }

  function toggleLang() {
    setLang(langState.value === 'en' ? 'te' : 'en');
  }

  async function launch(username: string) {
    if (busyUser) return;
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
      showToast(err instanceof Error ? err.message : tr('Sign in failed', 'సైన్ ఇన్ విఫలమైంది'), true);
    } finally {
      busyUser = '';
    }
  }
</script>

<svelte:head>
  <title>{tr('Sandbox & demo logins', 'సాండ్‌బాక్స్ & డెమో లాగిన్లు')} · Jananvarta</title>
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

<div class="sandbox">
  <header class="topnav">
    <div class="topnav-inner">
      <a href={appHref('/')} class="topnav-brand" aria-label={tenantState.value.schoolName || 'Jananvarta'}>
        <img src={appHref('/school-icon.svg')} alt="" />
        <span class="topnav-brand-short">Jananvarta</span>
        <span class="topnav-brand-text">
          <strong>{tenantState.value.schoolName || 'Jananvarta'}</strong>
          <small>{tr('Sandbox · one-click demo logins', 'సాండ్‌బాక్స్ · డెమో లాగిన్లు')}</small>
        </span>
      </a>

      <nav class="topnav-links" aria-label={tr('Sandbox navigation', 'సాండ్‌బాక్స్ నావిగేషన్')}>
        <a class="topnav-link" href={appHref('/')}>{tr('Home', 'హోమ్')}</a>
        <a class="topnav-link active" href={appHref('/demo')} aria-current="page">{tr('Sandbox', 'డెమో')}</a>
      </nav>

      <div class="topnav-actions">
        <button
          type="button"
          class="icon-btn lang-btn"
          onclick={toggleLang}
          aria-label={tr('Switch language', 'భాష మార్చండి')}
        >
          {langState.value === 'te' ? 'తె' : 'EN'}
        </button>
        <button type="button" class="icon-btn" onclick={toggleTheme} aria-label={tr('Toggle theme', 'థీమ్ మార్చండి')}>
          {#if theme === 'dark'}<Sun size={16} />{:else}<Moon size={16} />{/if}
        </button>
        <a href={appHref('/login')} class="btn btn-primary btn-sm">{tr('Sign in', 'లాగిన్')}</a>
      </div>
    </div>
  </header>

  <section class="sandbox-head">
    <div class="sandbox-inner">
      <p class="sandbox-eyebrow">{tr('Sandbox · live role views', 'సాండ్‌బాక్స్ · లైవ్ పాత్ర వీక్షణలు')}</p>
      <h1 class="sandbox-title">{tr('Step into any role.', 'ఏ పాత్రలోనైనా ప్రవేశించండి.')}</h1>
      <p class="sandbox-lede">
        {tr(
          'Every login below opens the same live workspace that role gets after a normal sign-in — one clear view per role, with sample data only.',
          'క్రింది ప్రతి లాగిన్ ఆ పాత్రకు లభించే అదే లైవ్ వర్క్‌స్పేస్‌ను తెరుస్తుంది — ప్రతి పాత్రకూ ఒకే స్పష్టమైన వీక్షణ, నమూనా డేటాతో.'
        )}
      </p>
      <div class="sandbox-chips">
        <span class="badge info">{ROLE_ORDER.length} {tr('role logins', 'పాత్ర లాగిన్లు')}</span>
        <span class="badge"><code>password123</code> {tr('for all', 'అన్నింటికీ')}</span>
        <span class="badge good">{tr('Sample data only', 'నమూనా డేటా మాత్రమే')}</span>
      </div>
    </div>
  </section>

  <main class="sandbox-main">
    {#if loadError && !loading}
      <div class="sandbox-notice" role="status">
        <span>{tr('Live directory preview is offline — the default role logins below still work.', 'ఖాతాల జాబితా ఆఫ్‌లైన్‌లో ఉంది — క్రింది డిఫాల్ట్ లాగిన్లు పనిచేస్తాయి.')}</span>
        <button type="button" class="btn btn-sm" onclick={loadAccounts}>
          <RotateCcw size={13} /> {tr('Retry', 'మళ్ళీ ప్రయత్నించండి')}
        </button>
      </div>
    {/if}

    <section class="role-grid" aria-label={tr('Demo logins by role', 'పాత్రల వారీగా డెమో లాగిన్లు')}>
      {#each ROLE_ORDER as role (role)}
        {@const persona = PERSONAS[role]}
        {@const extras = othersFor(role)}
        <article class="card role-card" data-role={role}>
          <div class="role-card-head">
            <span class="role-icon" aria-hidden="true">{@render roleIcon(role, 20)}</span>
            <div class="role-card-title">
              <h2>{ROLE_META[role].label}</h2>
              <p>{ROLE_META[role].tag}</p>
            </div>
          </div>

          <p class="role-desc">{ROLE_META[role].desc}</p>

          <ul class="role-try" aria-label={tr('What to try', 'ఏమి ప్రయత్నించాలి')}>
            {#each persona.missions as mission}
              <li>
                <Check size={13} aria-hidden="true" />
                <span>{mission}</span>
              </li>
            {/each}
          </ul>

          <dl class="role-cred">
            <div>
              <dt>{tr('Login ID', 'లాగిన్ ID')}</dt>
              <dd><code>{persona.defaultUser}</code></dd>
            </div>
            <div>
              <dt>{tr('Password', 'పాస్‌వర్డ్')}</dt>
              <dd><code>password123</code></dd>
            </div>
          </dl>

          <button
            type="button"
            class="btn btn-primary role-launch"
            disabled={busyUser !== ''}
            onclick={() => launch(persona.defaultUser)}
          >
            <span>
              {busyUser === persona.defaultUser
                ? tr('Signing in…', 'సైన్ ఇన్ అవుతోంది…')
                : tr(`Open ${ROLE_META[role].label} view`, `${ROLE_META[role].label} వ్యూ తెరవండి`)}
            </span>
            <ArrowRight size={15} />
          </button>

          {#if extras.length}
            <details class="role-more">
              <summary>
                <span>{tr(`More ${ROLE_META[role].label} accounts`, `మరిన్ని ${ROLE_META[role].label} ఖాతాలు`)}</span>
                <span class="role-more-count">{extras.length}</span>
              </summary>
              <div class="role-more-list">
                {#each extras as acc (acc.username)}
                  <div class="role-more-row">
                    <div>
                      <strong>{acc.fullName}</strong>
                      <small>@{acc.username}</small>
                    </div>
                    <button
                      type="button"
                      class="btn btn-sm"
                      disabled={busyUser !== ''}
                      onclick={() => launch(acc.username)}
                    >
                      {busyUser === acc.username ? '…' : tr('Use', 'వాడండి')}
                    </button>
                  </div>
                {/each}
              </div>
            </details>
          {:else if loading}
            <p class="role-loading">{tr('Checking other accounts…', 'ఇతర ఖాతాలను చూస్తోంది…')}</p>
          {/if}
        </article>
      {/each}
    </section>

    <footer class="sandbox-foot">
      <p>
        {tr(
          'All demo logins use password123. This sandbox uses sample data only — never enter real personal information.',
          'అన్ని డెమో లాగిన్లకు password123 వాడండి. ఇది నమూనా డేటా మాత్రమే — వాస్తవ వ్యక్తిగత సమాచారం నమోదు చేయవద్దు.'
        )}
      </p>
      <div class="chip-row">
        <a class="btn btn-sm" href={appHref('/login')}>{tr('Manual sign in', 'మాన్యువల్ సైన్ ఇన్')}</a>
        <a class="btn btn-sm" href={appHref('/')}>{tr('Back to home', 'హోమ్‌కు తిరిగి')}</a>
      </div>
    </footer>
  </main>
</div>

<style>
  .sandbox {
    min-height: 100dvh;
    background-color: var(--bg-stage);
    color: var(--ink-primary);
    display: flex;
    flex-direction: column;
  }

  .sandbox-head {
    padding: clamp(2rem, 5vw, 3.75rem) 0 1.5rem;
  }

  .sandbox-inner,
  .sandbox-main {
    width: 100%;
    max-width: var(--page-max);
    margin: 0 auto;
    padding-left: clamp(1rem, 3vw, 1.75rem);
    padding-right: clamp(1rem, 3vw, 1.75rem);
  }

  .sandbox-eyebrow {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.68rem;
    font-weight: 500;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent-signal);
  }

  .sandbox-title {
    margin: 0.5rem 0 0.75rem;
    max-width: 22ch;
    font-family: var(--font-display);
    font-size: clamp(2.1rem, 4.4vw, 3.4rem);
    font-weight: 500;
    line-height: 1.08;
    letter-spacing: -0.025em;
    color: var(--ink-primary);
  }

  .sandbox-lede {
    margin: 0 0 1rem;
    max-width: 64ch;
    font-size: 0.96rem;
    line-height: 1.6;
    color: var(--ink-secondary);
  }

  .sandbox-chips {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .sandbox-chips code {
    font-family: var(--font-mono);
    font-size: 0.82em;
  }

  .sandbox-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    padding-top: 0.5rem;
    padding-bottom: 2.75rem;
  }

  .sandbox-notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.75rem;
    padding: 0.75rem 0.875rem;
    border: 1px solid transparent;
    border-radius: var(--radius-control);
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    color: var(--ink-secondary);
    font-size: 0.82rem;
  }

  .role-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr));
    gap: 1rem;
    align-items: stretch;
  }

  .role-card {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    padding: 1.25rem;
    min-width: 0;
  }

  .role-card-head {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 0;
  }

  .role-icon {
    width: 2.5rem;
    height: 2.5rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border-radius: 12px;
    background-color: var(--accent-wash);
    color: var(--accent-signal);
    box-shadow: var(--shadow-raised-xs);
  }

  .role-card-title {
    min-width: 0;
  }

  .role-card-title h2 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.18rem;
    font-weight: 600;
    line-height: 1.2;
    letter-spacing: -0.015em;
    color: var(--ink-primary);
  }

  .role-card-title p {
    margin: 0.18rem 0 0;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .role-desc {
    margin: 0;
    font-size: 0.85rem;
    line-height: 1.55;
    color: var(--ink-secondary);
  }

  .role-try {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .role-try li {
    display: flex;
    align-items: flex-start;
    gap: 0.45rem;
    font-size: 0.79rem;
    line-height: 1.4;
    color: var(--ink-secondary);
  }

  .role-try :global(svg) {
    flex-shrink: 0;
    margin-top: 0.1rem;
    color: var(--accent-signal);
  }

  .role-cred {
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
    margin: 0.1rem 0 0;
    padding: 0.55rem 0.7rem;
    background-color: var(--bg-subtle);
    border-radius: var(--radius-control);
    box-shadow: var(--shadow-inset-sm);
  }

  .role-cred div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
    min-width: 0;
  }

  .role-cred dt {
    flex-shrink: 0;
    font-family: var(--font-mono);
    font-size: 0.54rem;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .role-cred dd {
    margin: 0;
    min-width: 0;
    text-align: right;
  }

  .role-cred code {
    font-family: var(--font-mono);
    font-size: 0.73rem;
    color: var(--ink-primary);
    overflow-wrap: anywhere;
  }

  .role-launch {
    width: 100%;
    justify-content: center;
    margin-top: auto;
  }

  .role-more {
    padding-top: 0.6rem;
    border-top: 1px solid var(--border-subtle);
  }

  .role-more summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    cursor: pointer;
    list-style: none;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--ink-secondary);
  }

  .role-more summary::-webkit-details-marker {
    display: none;
  }

  .role-more-count {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--ink-muted);
  }

  .role-more-list {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin-top: 0.5rem;
  }

  .role-more-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.375rem 0.5rem;
    border-radius: var(--radius-control);
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
  }

  .role-more-row div {
    min-width: 0;
  }

  .role-more-row strong {
    display: block;
    font-size: 0.77rem;
    color: var(--ink-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .role-more-row small {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.64rem;
    color: var(--ink-muted);
  }

  .role-loading {
    margin: 0;
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .sandbox-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 1rem;
    padding-top: 0.5rem;
    color: var(--ink-muted);
    font-size: 0.78rem;
  }

  .sandbox-foot p {
    margin: 0;
    max-width: 66ch;
    line-height: 1.5;
  }

  @media (max-width: 720px) {
    .role-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .role-card {
      padding: 1.05rem;
    }
  }
</style>

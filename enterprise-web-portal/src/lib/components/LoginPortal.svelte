<script lang="ts">
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import {
    ArrowLeft,
    ArrowRight,
    ChevronDown,
    ChevronUp,
    Download,
    Eye,
    EyeOff,
    Lock,
    Moon,
    Phone,
    Sun,
    User
  } from '@lucide/svelte';
  import {
    ALL_ROLES,
    IS_STATIC_DEMO,
    ROLE_META,
    apiFetch,
    appHref,
    applyTheme,
    clearSession,
    getLandingPage,
    getTheme,
    getToken,
    initLang,
    langState,
    pwaState,
    refreshTenantBranding,
    setLang,
    setSession,
    showToast,
    tenantState,
    tr,
    triggerPwaInstall,
    type Role,
    type UserProfile
  } from '#lib/school.svelte';
  import {
    getRoleFieldPolicy,
    validateFullName,
    validatePassword,
    validatePhoneDigits,
    validateStudentIdOptional,
    validateUsername
  } from '#lib/validation';

  let { redirectIfSignedIn = false }: { redirectIfSignedIn?: boolean } = $props();

  const PUBLIC_SIGNUP_ROLES: Role[] = ['Student', 'Parent'];
  const SAVED_USER_KEY = 'school_os_enterprise_saved_username';
  const LAST_MODE_KEY = 'jananvarta_last_login_mode';

  const ROLE_DEFAULT_USER: Record<Role, string> = {
    Admin: 'enterprise.admin',
    Principal: 'enterprise.principal',
    Teacher: 'ramesh.sharma',
    Parent: 'rajesh.kumar',
    Student: 'aarav.kumar',
    Accountant: 'meena.accounts',
    Staff: 'suresh.clerk'
  };

  let mode = $state<'otp' | 'staff' | 'reg'>('otp');
  let theme = $state<'light' | 'dark'>('light');
  let busy = $state(false);
  let authError = $state('');
  let savedHintUser = $state('');
  let demoDirOpen = $state(false);
  let demoAccounts = $state<UserProfile[]>([]);
  const curatedDemoAccounts = $derived(
    ALL_ROLES.map((role) => {
      const username = ROLE_DEFAULT_USER[role];
      const found = demoAccounts.find((u) => u.username === username) || demoAccounts.find((u) => u.role === role);
      return { role, username, fullName: found?.fullName || ROLE_META[role].label };
    })
  );

  // OTP state
  let otpPhone = $state('');
  let otpCode = $state('');
  let otpSentInfo = $state<{ maskedPhone: string; demoOtp?: string; accountName?: string } | null>(null);

  // Staff ID state
  let username = $state('');
  let password = $state('');
  let showPassword = $state(false);
  let rememberUser = $state(true);

  // Register state
  let regName = $state('');
  let regUser = $state('');
  let regRole = $state<Role>('Parent');
  let regGrade = $state('');
  let regStudentId = $state('');
  let regPass = $state('');
  let regShowPass = $state(false);

  const loginUserWarn = $derived.by(() => {
    const value = username.trim();
    if (!value) return '';
    if (value.includes('@')) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? '' : 'Enter a valid email address';
    }
    return validateUsername(value);
  });
  const regPolicy = $derived(getRoleFieldPolicy(regRole));
  const regNameWarn = $derived(regName.trim() ? validateFullName(regName) : '');
  const regUserWarn = $derived(regUser.trim() ? validateUsername(regUser) : '');
  const regPassWarn = $derived(regPass ? validatePassword(regPass, { minLength: 6 }) : '');

  let autoTriggered = false;
  let initialized = false;

  $effect(() => {
    if (initialized) return;
    initialized = true;
    const initTheme = getTheme();
    theme = initTheme;
    initLang();
    applyTheme(initTheme);
    refreshTenantBranding();

    const autoParam = page.url.searchParams.get('auto');
    const roleParam = page.url.searchParams.get('role') as Role | null;
    const tok = getToken();
    const shouldAutoLogin = autoParam === '1' && Boolean(roleParam && ALL_ROLES.includes(roleParam));

    apiFetch<{ demoMode?: boolean; users?: UserProfile[] }>('/api/auth/demo-accounts')
      .then((res) => {
        if (Array.isArray(res?.users) && res.users.length) demoAccounts = res.users;
        if (shouldAutoLogin && roleParam && (IS_STATIC_DEMO || res?.demoMode === true) && !autoTriggered) {
          autoTriggered = true;
          submitLogin(ROLE_DEFAULT_USER[roleParam], 'password123');
        }
      })
      .catch(() => {
        if (shouldAutoLogin && roleParam && IS_STATIC_DEMO && !autoTriggered) {
          autoTriggered = true;
          submitLogin(ROLE_DEFAULT_USER[roleParam], 'password123');
        }
      });

    const modeParam = page.url.searchParams.get('mode');
    if (modeParam === 'staff' || modeParam === 'reg' || modeParam === 'otp') {
      mode = modeParam;
    } else if (typeof window !== 'undefined') {
      const lastMode = localStorage.getItem(LAST_MODE_KEY);
      if (lastMode === 'staff' || lastMode === 'otp') mode = lastMode;
    }
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(SAVED_USER_KEY);
      if (saved) {
        savedHintUser = saved;
        if (!username) username = saved;
      }
    }

    if (redirectIfSignedIn && tok && !autoParam) {
      apiFetch<{ profile: UserProfile }>('/api/auth/me')
        .then((me) => {
          setSession(tok, me.profile);
          goto(appHref(getLandingPage(me.profile)), { replaceState: true });
        })
        .catch(() => clearSession());
      return;
    }
  });

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
  }

  function handlePageShow() {
    if (getToken() && redirectIfSignedIn) {
      goto(appHref('/overview'), { replaceState: true });
    }
  }

  async function requestOtp(e: Event) {
    e.preventDefault();
    authError = '';
    const err = validatePhoneDigits(otpPhone);
    if (err) {
      authError = err;
      return;
    }
    busy = true;
    try {
      const res = await apiFetch<{ sent: boolean; maskedPhone: string; demoOtp?: string; accountName?: string }>(
        '/api/auth/otp/request',
        {
          method: 'POST',
          body: JSON.stringify({ phone: otpPhone.trim() })
        }
      );
      otpSentInfo = res;
      if (res.demoOtp) otpCode = res.demoOtp;
      showToast(`OTP sent to ${res.maskedPhone}`);
    } catch (err: unknown) {
      authError = err instanceof Error ? err.message : 'Could not send OTP';
    } finally {
      busy = false;
    }
  }

  async function verifyOtp(e: Event) {
    e.preventDefault();
    authError = '';
    if (!/^\d{6}$/.test(otpCode.trim())) {
      authError = 'Enter the 6-digit OTP.';
      return;
    }
    busy = true;
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone: otpPhone.trim(), code: otpCode.trim() })
      });
      setSession(res.token, res.profile);
      if (typeof window !== 'undefined') localStorage.setItem(LAST_MODE_KEY, 'otp');
      showToast(`Welcome, ${res.profile.fullName}`);
      goto(appHref(getLandingPage(res.profile)), { replaceState: true });
    } catch (err: unknown) {
      authError = err instanceof Error ? err.message : 'Invalid OTP';
    } finally {
      busy = false;
    }
  }

  async function submitLogin(u: string, p: string) {
    authError = '';
    const identifier = u.trim().toLowerCase();
    const uErr = identifier.includes('@')
      ? (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(identifier) ? '' : 'Enter a valid email address')
      : validateUsername(identifier);
    if (uErr) {
      authError = uErr;
      return;
    }
    busy = true;
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: identifier, password: p })
      });
      if (typeof window !== 'undefined') {
        localStorage.setItem(LAST_MODE_KEY, 'staff');
        if (rememberUser) localStorage.setItem(SAVED_USER_KEY, identifier);
        else localStorage.removeItem(SAVED_USER_KEY);
      }
      setSession(res.token, res.profile);
      showToast(`Signed in as ${res.profile.fullName}`);
      goto(appHref(getLandingPage(res.profile)), { replaceState: true });
    } catch (err: unknown) {
      authError = err instanceof Error ? err.message : 'Invalid login ID or password.';
    } finally {
      busy = false;
    }
  }

  function handleRegRoleChange(nextRole: Role) {
    regRole = nextRole;
    const pol = getRoleFieldPolicy(nextRole);
    regGrade = pol.gradeDisabled ? (pol.gradeFixedValue ?? '') : nextRole === 'Student' ? 'Class 8' : '';
    if (pol.studentIdDisabled) regStudentId = '';
  }

  async function handleRegister(e: Event) {
    e.preventDefault();
    authError = '';
    const nameErr = validateFullName(regName);
    const userErr = validateUsername(regUser);
    const passErr = validatePassword(regPass, { minLength: 6 });
    const sidErr = regPolicy.studentIdDisabled
      ? ''
      : validateStudentIdOptional(regStudentId, regPolicy.studentIdRequired);
    if (nameErr || userErr || passErr || sidErr) {
      authError = nameErr || userErr || passErr || sidErr;
      return;
    }
    busy = true;
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: regName.trim(),
          username: regUser.trim().toLowerCase(),
          password: regPass,
          role: regRole,
          grade: regPolicy.gradeDisabled ? (regPolicy.gradeFixedValue ?? '') : regGrade.trim(),
          linkedStudentId: regPolicy.studentIdDisabled ? null : regStudentId.trim() || null
        })
      });
      setSession(res.token, res.profile);
      showToast(`Account created for ${res.profile.fullName}`);
      goto(appHref(getLandingPage(res.profile)), { replaceState: true });
    } catch (err: unknown) {
      authError = err instanceof Error ? err.message : 'Could not create account';
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>{tenantState.value.schoolName || 'Jananvarta'} · Sign In</title>
</svelte:head>

<svelte:window onpageshow={handlePageShow} />

<div class="login-split">
  <!-- Left: Campus Ledger brand panel (always ink) -->
  <aside class="login-brand-panel" aria-label="Jananvarta Campus Operating System">
    <div class="showcase-inner">
      <div class="showcase-brand">
        <img src={appHref('/school-icon.svg')} alt="Jananvarta" class="showcase-logo" />
        <div>
          <h1 class="showcase-title">Jananvarta</h1>
          <div class="showcase-te te-label" lang="te">జనన్వర్త</div>
          <p class="showcase-sub">
            {tenantState.value.schoolName || 'TS Model High School'} · {tenantState.value.city || 'Hanamkonda'}
          </p>
        </div>
      </div>

      <blockquote class="showcase-quote">
        <p>“Every roll-call, receipt and notice — kept in one calm place.”</p>
        <cite>Jananvarta · {tenantState.value.academicYear || '2026–27'}</cite>
      </blockquote>

      <div class="showcase-dock" aria-label="Live platform telemetry">
        <div class="dock-row dock-live">
          <span class="dock-dot" aria-hidden="true"></span>
          <span>
            {IS_STATIC_DEMO ? 'DEMO · Interactive Sandbox Ready' : 'LIVE · SSE Stream Connected'}
          </span>
        </div>
        <div class="dock-row">Local-First Auth · Zero Safety Flags</div>
        <div class="dock-row dock-muted tabular">
          AY {tenantState.value.academicYear || '2026–27'} · UDISE {tenantState.value.udiseCode || '36090100101'}
        </div>
      </div>
    </div>
  </aside>

  <!-- Right 55%: Luminous Elevated Auth Stage -->
  <div class="login-stage">
    <header class="login-topbar">
      <a href={appHref('/')} class="login-back">
        <ArrowLeft size={14} />
        <span>{tr('Home', 'హోమ్')}</span>
      </a>

      <div class="login-utils">
        {#if pwaState.prompt && !pwaState.installed}
          <button type="button" class="btn btn-sm" onclick={() => triggerPwaInstall()}>
            <Download size={13} />
            {tr('Install', 'ఇన్‌స్టాల్')}
          </button>
        {/if}

        <div class="lang-seg" role="group" aria-label="Language selector">
          <button type="button" class:active={langState.value === 'en'} onclick={() => setLang('en')}>EN</button>
          <button type="button" class:active={langState.value === 'te'} lang="te" onclick={() => setLang('te')}>తె</button>
        </div>

        <button type="button" class="icon-btn util-theme-btn" onclick={toggleTheme} aria-label="Toggle theme">
          {#if theme === 'dark'}<Sun size={14} />{:else}<Moon size={14} />{/if}
        </button>
      </div>
    </header>

    <main class="login-stack">
      <section class="login-card" aria-label="Sign in">
        <div class="seg-tabs" role="tablist" aria-label="Sign in method">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'otp'}
            class="seg-tab"
            class:active={mode === 'otp'}
            onclick={() => { mode = 'otp'; authError = ''; }}
          >
            {tr('One-Time Code', 'వన్‌టైమ్ కోడ్')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'staff'}
            class="seg-tab"
            class:active={mode === 'staff'}
            onclick={() => { mode = 'staff'; authError = ''; }}
          >
            {tr('Password', 'పాస్‌వర్డ్')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'reg'}
            class="seg-tab"
            class:active={mode === 'reg'}
            onclick={() => { mode = 'reg'; authError = ''; }}
          >
            {tr('Create account', 'ఖాతా సృష్టించండి')}
          </button>
        </div>

        {#if authError}
          <div class="login-alert" role="alert">
            <strong>{authError}</strong>
          </div>
        {/if}

        {#if savedHintUser && mode === 'otp'}
          <div class="login-hint-bar">
            <small>{tr('Used staff login before?', 'ఇంతకు ముందు సిబ్బంది లాగిన్ వాడారా?')}</small>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              onclick={() => { mode = 'staff'; username = savedHintUser; }}
            >
              @{savedHintUser} →
            </button>
          </div>
        {/if}

        {#key mode}
          <div in:fly={{ y: 5, duration: 150, easing: cubicOut }}>
            {#if mode === 'otp'}
              {#if !otpSentInfo}
                <form onsubmit={requestOtp} class="form-stack">
                  <label class="field">
                    <span>{tr('Registered Mobile Number', 'నమోదిత మొబైల్ నంబర్')}</span>
                    <div class="input-icon-wrap">
                      <span class="input-icon"><Phone size={15} /></span>
                      <input
                        type="tel"
                        required
                        autocomplete="tel"
                        bind:value={otpPhone}
                        placeholder="+91 98XXX XXXXX"
                        class="has-left-icon"
                      />
                    </div>
                    <span class="field-hint">
                      {tr('We will send a 6-digit one-time code to this number.', '6-అంకెల OTP ఈ నంబర్‌కు పంపబడుతుంది.')}
                    </span>
                  </label>

                  <button type="submit" class="btn-signal-full" disabled={busy}>
                    {busy ? tr('Sending code…', 'పంపబడుతోంది…') : tr('Send 6-Digit OTP', 'OTP పంపండి')}
                    <ArrowRight size={15} />
                  </button>
                </form>
              {:else}
                <form onsubmit={verifyOtp} class="form-stack">
                  <div class="login-hint-bar">
                    <div>
                      <strong>{tr('Code sent to', 'OTP పంపబడింది:')} {otpSentInfo.maskedPhone}</strong>
                      {#if otpSentInfo.demoOtp}
                        <div class="otp-demo-line">Test OTP: <code>{otpSentInfo.demoOtp}</code></div>
                      {/if}
                    </div>
                    <button
                      type="button"
                      class="btn btn-sm"
                      onclick={() => { otpSentInfo = null; otpCode = ''; }}
                    >
                      {tr('Change', 'మార్చండి')}
                    </button>
                  </div>

                  <label class="field">
                    <span>{tr('6-Digit OTP Code', '6-అంకెల OTP')}</span>
                    <input
                      required
                      inputmode="numeric"
                      autocomplete="one-time-code"
                      minlength={6}
                      maxlength={6}
                      bind:value={otpCode}
                      placeholder="• • • • • •"
                      class="otp-input tabular"
                    />
                  </label>

                  <button type="submit" class="btn-signal-full" disabled={busy}>
                    {busy ? tr('Verifying…', 'ధృవీకరిస్తున్నాము…') : tr('Verify & Sign In', 'ధృవీకరించి ప్రవేశించండి')}
                    <ArrowRight size={15} />
                  </button>
                </form>
              {/if}
            {:else if mode === 'staff'}
              <form
                onsubmit={(e) => {
                  e.preventDefault();
                  submitLogin(username, password);
                }}
                class="form-stack"
              >
                <label class="field">
                  <span>{tr('Email or Login ID', 'ఇమెయిల్ లేదా లాగిన్ ID')}</span>
                  <div class="input-icon-wrap">
                    <span class="input-icon"><User size={15} /></span>
                    <input
                      bind:value={username}
                      autocomplete="username"
                      required
                      placeholder="name@school.edu or login ID"
                      class="has-left-icon"
                    />
                  </div>
                  {#if loginUserWarn}<span class="field-error">{loginUserWarn}</span>{/if}
                </label>

                <label class="field">
                  <span>{tr('Password', 'పాస్‌వర్డ్')}</span>
                  <div class="input-icon-wrap">
                    <span class="input-icon"><Lock size={15} /></span>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      bind:value={password}
                      autocomplete="current-password"
                      required
                      placeholder="Enter password"
                      class="has-both-icons"
                    />
                    <button
                      type="button"
                      class="input-toggle"
                      onclick={() => (showPassword = !showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {#if showPassword}<EyeOff size={15} />{:else}<Eye size={15} />{/if}
                    </button>
                  </div>
                </label>

                <label class="remember-row">
                  <input type="checkbox" bind:checked={rememberUser} />
                  <span>{tr('Remember email or login ID on this device', 'ఈ పరికరంలో ఇమెయిల్/ID గుర్తుంచుకోండి')}</span>
                </label>

                <button type="submit" class="btn-signal-full" disabled={busy}>
                  {busy ? tr('Signing in…', 'సైన్ ఇన్ అవుతోంది…') : tr('Sign In', 'సైన్ ఇన్')}
                  <ArrowRight size={15} />
                </button>
              </form>
            {:else}
              <form onsubmit={handleRegister} novalidate class="form-stack">
                <div class="form-row">
                  <label class="field">
                    <span>{tr('Full Name', 'పూర్తి పేరు')}</span>
                    <input bind:value={regName} required placeholder="e.g. Kavya Reddy" />
                    {#if regNameWarn}<span class="field-error">{regNameWarn}</span>{/if}
                  </label>
                  <label class="field">
                    <span>{tr('Login ID', 'లాగిన్ ID')}</span>
                    <input bind:value={regUser} required placeholder="kavya.reddy" />
                    {#if regUserWarn}<span class="field-error">{regUserWarn}</span>{/if}
                  </label>
                </div>

                <div class="form-row">
                  <label class="field">
                    <span>{tr('Account Type', 'ఖాతా రకం')}</span>
                    <select
                      value={regRole}
                      onchange={(e) => handleRegRoleChange((e.target as HTMLSelectElement).value as Role)}
                    >
                      {#each PUBLIC_SIGNUP_ROLES as r (r)}
                        <option value={r}>{ROLE_META[r].label}</option>
                      {/each}
                    </select>
                  </label>
                  <label class="field">
                    <span>{regPolicy.studentIdLabel}</span>
                    <input
                      bind:value={regStudentId}
                      disabled={regPolicy.studentIdDisabled}
                      placeholder={regPolicy.studentIdPlaceholder}
                    />
                  </label>
                </div>

                <label class="field">
                  <span>{tr('Password', 'పాస్‌వర్డ్')}</span>
                  <div class="input-icon-wrap">
                    <input
                      type={regShowPass ? 'text' : 'password'}
                      bind:value={regPass}
                      required
                      minlength={6}
                      placeholder="Min 6 characters"
                      class="has-right-icon"
                    />
                    <button
                      type="button"
                      class="input-toggle"
                      onclick={() => (regShowPass = !regShowPass)}
                      aria-label={regShowPass ? 'Hide password' : 'Show password'}
                    >
                      {#if regShowPass}<EyeOff size={15} />{:else}<Eye size={15} />{/if}
                    </button>
                  </div>
                  {#if regPassWarn}<span class="field-error">{regPassWarn}</span>{/if}
                </label>

                <button type="submit" class="btn-signal-full" disabled={busy}>
                  {busy ? tr('Creating…', 'సృష్టిస్తోంది…') : tr('Create Account', 'ఖాతా సృష్టించండి')}
                  <ArrowRight size={15} />
                </button>
              </form>
            {/if}
          </div>
        {/key}
      </section>

      <!-- Collapsible Demo Accounts Accordion -->
      <section class="demo-card">
        <button
          type="button"
          class="demo-toggle"
          aria-expanded={demoDirOpen}
          onclick={() => (demoDirOpen = !demoDirOpen)}
        >
          <span>{tr('Demo accounts & quick login', 'డెమో ఖాతాలు & త్వరిత లాగిన్')}</span>
          {#if demoDirOpen}<ChevronUp size={16} />{:else}<ChevronDown size={16} />{/if}
        </button>

        {#if demoDirOpen}
          <div class="demo-list">
            <small class="demo-sub">{tr('Try any role with password123', 'ఏ పాత్రనైనా password123 తో పరీక్షించండి')}</small>

            {#each curatedDemoAccounts as acc (acc.role)}
              <div class="demo-row">
                <div class="demo-meta">
                  <strong>{acc.fullName}</strong>
                  <small><code>{acc.username}</code> · {ROLE_META[acc.role].label}</small>
                </div>
                <button
                  type="button"
                  class="btn btn-soft btn-sm"
                  disabled={busy}
                  onclick={() => {
                    mode = 'staff';
                    username = acc.username;
                    password = 'password123';
                    submitLogin(acc.username, 'password123');
                  }}
                >
                  {tr('Use', 'వాడండి')}
                </button>
              </div>
            {/each}

            <a href={appHref('/demo')} class="btn btn-sm demo-sandbox-link">
              {tr('Open sandbox · all logins', 'సాండ్‌బాక్స్ · అన్ని లాగిన్లు తెరవండి')}
              <ArrowRight size={14} />
            </a>
          </div>
        {/if}
      </section>
    </main>
  </div>
</div>

<style>
  .login-split {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-height: 100dvh;
    background-color: var(--bg-stage);
  }

  @media (min-width: 960px) {
    .login-split {
      grid-template-columns: minmax(0, 44%) minmax(0, 56%);
    }
  }

  /* Left Brand Panel — ink ledger, always dark */
  .login-brand-panel {
    position: relative;
    overflow: hidden;
    background-color: var(--sidebar-bg);
    border-right: 1px solid var(--sidebar-border);
    color: var(--sidebar-ink);
    min-height: 11.875rem;
  }

  .login-brand-panel::before {
    content: "";
    position: absolute;
    inset: 0;
    background-image:
      radial-gradient(circle at 86% 12%, rgba(157, 185, 214, 0.18), transparent 42%),
      radial-gradient(circle at 8% 94%, rgba(212, 178, 122, 0.10), transparent 42%);
    pointer-events: none;
  }

  .showcase-inner {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 1.5rem;
    height: 100%;
    min-height: inherit;
    padding: clamp(1.375rem, 3.2vw, 2.625rem);
    color: var(--sidebar-ink);
  }

  .showcase-brand {
    display: flex;
    align-items: flex-start;
    gap: 0.875rem;
  }

  .showcase-logo {
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 10px;
    box-shadow: var(--shadow-raised-xs);
    border: 1px solid rgba(246, 240, 228, 0.16);
    background-color: rgba(246, 240, 228, 0.06);
    flex-shrink: 0;
    object-fit: cover;
  }

  .showcase-title {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.4rem, 2.2vw, 1.85rem);
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1.12;
    color: var(--sidebar-ink);
  }

  .showcase-te {
    font-size: 0.92rem;
    font-weight: 500;
    color: var(--sidebar-accent);
    margin-top: 0.125rem;
  }

  .showcase-sub {
    margin: 0.375rem 0 0;
    font-family: var(--font-sans);
    font-size: 0.84rem;
    color: var(--sidebar-muted);
  }

  .showcase-quote {
    margin: 0;
    padding-left: 1rem;
    border-left: 2px solid var(--sidebar-accent);
    max-width: 34ch;
  }

  .showcase-quote p {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.05rem, 1.7vw, 1.35rem);
    font-style: italic;
    font-weight: 400;
    line-height: 1.4;
    letter-spacing: -0.01em;
    color: var(--sidebar-ink);
  }

  .showcase-quote cite {
    display: block;
    margin-top: 0.5rem;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    font-style: normal;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--sidebar-muted);
  }

  .showcase-dock {
    background-color: rgba(246, 240, 228, 0.05);
    border: 1px solid rgba(246, 240, 228, 0.14);
    border-radius: var(--radius-panel);
    padding: 0.875rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--sidebar-muted);
  }

  .dock-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .dock-live {
    color: var(--sidebar-ink);
    font-weight: 600;
  }

  .dock-dot {
    width: 0.4375rem;
    height: 0.4375rem;
    border-radius: 999px;
    background-color: var(--sidebar-accent);
    box-shadow: 0 0 0 3px rgba(240, 172, 69, 0.2);
    flex-shrink: 0;
  }

  .dock-muted {
    color: var(--sidebar-muted);
    font-size: 0.68rem;
  }

  @media (max-width: 959px) {
    .showcase-inner {
      padding: 1.125rem 1.25rem;
      gap: 0.875rem;
    }
    .showcase-dock {
      display: none;
    }
    .showcase-quote {
      display: none;
    }
  }

  /* Right Elevated Auth Stage */
  .login-stage {
    background-color: var(--bg-stage);
    color: var(--ink-primary);
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    padding: 1rem clamp(1rem, 3.5vw, 2.25rem) 2.25rem;
  }

  @media (max-width: 959px) {
    .login-stage {
      min-height: auto;
      padding-top: 0.875rem;
    }
  }

  .login-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    width: 100%;
    margin-bottom: 1.125rem;
  }

  .login-back {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    font-family: var(--font-sans);
    font-size: 0.82rem;
    font-weight: 500;
    color: var(--ink-secondary);
    text-decoration: none;
    transition: color var(--dur-ui) var(--ease-os);
  }

  .login-back:hover {
    color: var(--ink-primary);
  }

  .login-utils {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .lang-seg {
    display: inline-flex;
    align-items: center;
    gap: 0.125rem;
    padding: 0.125rem;
    border-radius: var(--radius-control);
    border: 1px solid transparent;
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
  }

  .lang-seg button {
    appearance: none;
    border: 0;
    background: transparent;
    color: var(--ink-muted);
    font-family: var(--font-mono);
    font-size: 0.68rem;
    font-weight: 600;
    padding: 0.1875rem 0.5rem;
    border-radius: calc(var(--radius-control) - 4px);
    cursor: pointer;
    transition:
      background-color var(--dur-ui) var(--ease-os),
      color var(--dur-ui) var(--ease-os);
  }

  .lang-seg button.active {
    background-color: var(--bg-surface);
    color: var(--ink-primary);
    box-shadow: var(--shadow-raised-xs);
  }

  .util-theme-btn {
    width: 1.875rem;
    height: 1.875rem;
  }

  .login-stack {
    width: 100%;
    max-width: 27.5rem;
    margin: auto;
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
  }

  .login-card {
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-raised);
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1.125rem;
  }

  /* Segmented Auth Tabs */
  .seg-tabs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    padding: 0.1875rem;
    border-radius: var(--radius-panel);
    background-color: var(--bg-subtle);
    border: 1px solid transparent;
    box-shadow: var(--shadow-inset-sm);
    gap: 0.125rem;
  }

  .seg-tab {
    appearance: none;
    border: 1px solid transparent;
    background: transparent;
    color: var(--ink-secondary);
    height: 1.875rem;
    padding: 0 0.5rem;
    border-radius: var(--radius-control);
    font-family: var(--font-sans);
    font-size: 0.78rem;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    transition:
      background-color var(--dur-ui) var(--ease-os),
      color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os);
  }

  .seg-tab:hover {
    color: var(--ink-primary);
  }

  .seg-tab.active {
    background-color: var(--bg-surface);
    border-color: var(--border-subtle);
    box-shadow: var(--shadow-raised-xs);
    color: var(--ink-primary);
    font-weight: 600;
  }

  .login-alert {
    padding: 0.625rem 0.75rem;
    border-radius: var(--radius-control);
    border: 1px solid rgba(220, 38, 38, 0.35);
    background-color: var(--status-danger-wash);
    color: var(--status-danger);
    font-size: 0.82rem;
  }

  .login-hint-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    flex-wrap: wrap;
    padding: 0.625rem 0.75rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--accent-wash);
    font-size: 0.78rem;
    color: var(--ink-primary);
  }

  .otp-demo-line {
    font-size: 0.73rem;
    color: var(--ink-muted);
    margin-top: 0.125rem;
  }

  .form-stack {
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
  }

  .input-icon-wrap {
    position: relative;
  }

  .input-icon-wrap :global(.has-left-icon) {
    padding-left: 2.125rem;
  }

  .input-icon-wrap :global(.has-right-icon) {
    padding-right: 2.375rem;
  }

  .input-icon-wrap :global(.has-both-icons) {
    padding-left: 2.125rem;
    padding-right: 2.375rem;
  }

  .input-icon {
    position: absolute;
    left: 0.6875rem;
    top: 50%;
    transform: translateY(-50%);
    color: var(--ink-muted);
    display: flex;
    pointer-events: none;
  }

  .input-toggle {
    position: absolute;
    right: 0.25rem;
    top: 50%;
    transform: translateY(-50%);
    background: transparent;
    border: 0;
    border-radius: var(--radius-control);
    color: var(--ink-muted);
    cursor: pointer;
    display: flex;
    padding: 0.375rem;
    transition: color var(--dur-ui) var(--ease-os);
  }

  .input-toggle:hover {
    color: var(--ink-primary);
  }

  .otp-input {
    font-family: var(--font-mono);
    font-size: 1.15rem;
    letter-spacing: 0.25em;
    text-align: center;
  }

  .remember-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.78rem;
    font-weight: 500;
    color: var(--ink-secondary);
    cursor: pointer;
  }

  .remember-row input {
    width: 0.9375rem;
    height: 0.9375rem;
    min-height: auto;
    accent-color: var(--accent-signal);
  }

  .btn-signal-full {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    width: 100%;
    height: 2.5rem;
    padding: 0 1rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--accent-signal);
    background-color: var(--accent-signal);
    color: var(--ink-on-accent);
    font-family: var(--font-sans);
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: var(--shadow-raised-sm);
    transition:
      background-color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os),
      transform var(--dur-press) var(--ease-os);
  }

  .btn-signal-full:hover:not(:disabled) {
    background-color: var(--accent-signal-hover);
    border-color: var(--accent-signal-hover);
    box-shadow: var(--shadow-raised);
  }

  .btn-signal-full:active:not(:disabled) {
    transform: translateY(1px);
    box-shadow: var(--shadow-inset-sm);
  }

  .btn-signal-full:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  /* Demo Accounts Accordion */
  .demo-card {
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-raised-sm);
    padding: 0.8125rem 1.125rem;
  }

  .demo-toggle {
    appearance: none;
    border: 0;
    background: transparent;
    width: 100%;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    text-align: left;
    cursor: pointer;
    font-family: var(--font-sans);
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .demo-list {
    margin-top: 0.75rem;
    padding-top: 0.625rem;
    border-top: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
  }

  .demo-sub {
    font-size: 0.72rem;
    color: var(--ink-muted);
    margin-bottom: 0.5rem;
  }

  .demo-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    padding: 0.5625rem 0.25rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .demo-row:last-of-type {
    border-bottom: 0;
  }

  .demo-meta {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
  }

  .demo-meta strong {
    font-size: 0.8rem;
    color: var(--ink-primary);
  }

  .demo-meta small {
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .demo-sandbox-link {
    width: 100%;
    margin-top: 0.625rem;
    justify-content: center;
  }
</style>

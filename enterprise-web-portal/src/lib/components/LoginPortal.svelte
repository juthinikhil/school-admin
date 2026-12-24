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
    Languages,
    Lock,
    Moon,
    Phone,
    Sun,
    User
  } from '@lucide/svelte';
  import {
    ALL_ROLES,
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
  let selectedRole = $state<Role>('Parent');
  let theme = $state<'light' | 'dark'>('light');
  let busy = $state(false);
  let authError = $state('');
  let savedHintUser = $state('');
  let demoDirOpen = $state(false);
  let demoAccounts = $state<UserProfile[]>([]);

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

  const loginUserWarn = $derived(username.trim() ? validateUsername(username) : '');
  const regPolicy = $derived(getRoleFieldPolicy(regRole));
  const regNameWarn = $derived(regName.trim() ? validateFullName(regName) : '');
  const regUserWarn = $derived(regUser.trim() ? validateUsername(regUser) : '');
  const regPassWarn = $derived(regPass ? validatePassword(regPass, { minLength: 6 }) : '');

  const todayFormatted = $derived(
    new Date().toLocaleDateString(langState.value === 'te' ? 'te-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    })
  );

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

    apiFetch<{ demoMode?: boolean; users?: UserProfile[] }>('/api/auth/demo-accounts')
      .then((res) => {
        if (Array.isArray(res?.users) && res.users.length) demoAccounts = res.users;
      })
      .catch(() => {});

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

    const autoParam = page.url.searchParams.get('auto');
    const roleParam = page.url.searchParams.get('role') as Role | null;
    if (roleParam && ALL_ROLES.includes(roleParam)) {
      selectedRole = roleParam;
    }
    const tok = getToken();
    if (redirectIfSignedIn && tok && !autoParam) {
      apiFetch<{ profile: UserProfile }>('/api/auth/me')
        .then((me) => {
          setSession(tok, me.profile);
          goto(appHref(getLandingPage(me.profile)), { replaceState: true });
        })
        .catch(() => clearSession());
      return;
    }
    if (autoParam === '1' && roleParam && ALL_ROLES.includes(roleParam) && !autoTriggered) {
      autoTriggered = true;
      submitLogin(ROLE_DEFAULT_USER[roleParam], 'password123');
    }
  });

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
  }

  function toggleLang() {
    setLang(langState.value === 'en' ? 'te' : 'en');
  }

  function handlePageShow() {
    if (getToken() && redirectIfSignedIn) {
      goto(appHref('/overview'), { replaceState: true });
    }
  }

  function pickRole(role: Role) {
    selectedRole = role;
    authError = '';
    if (role === 'Parent' || role === 'Student') {
      if (mode === 'reg') {
        handleRegRoleChange(role);
      } else {
        username = ROLE_DEFAULT_USER[role];
      }
    } else {
      mode = 'staff';
      username = ROLE_DEFAULT_USER[role];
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
      const res = await apiFetch<{ sent: boolean; maskedPhone: string; demoOtp?: string; accountName?: string }>('/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: otpPhone.trim() })
      });
      otpSentInfo = res;
      if (res.demoOtp) otpCode = res.demoOtp;
      showToast(`OTP sent to ${res.maskedPhone}`);
    } catch (err: any) {
      authError = err.message || 'Could not send OTP';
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
    } catch (err: any) {
      authError = err.message || 'Invalid OTP';
    } finally {
      busy = false;
    }
  }

  async function submitLogin(u: string, p: string) {
    authError = '';
    const uErr = validateUsername(u);
    if (uErr) {
      authError = uErr;
      return;
    }
    busy = true;
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: u.trim().toLowerCase(), password: p })
      });
      if (typeof window !== 'undefined') {
        localStorage.setItem(LAST_MODE_KEY, 'staff');
        if (rememberUser) localStorage.setItem(SAVED_USER_KEY, u.trim().toLowerCase());
        else localStorage.removeItem(SAVED_USER_KEY);
      }
      setSession(res.token, res.profile);
      showToast(`Signed in as ${res.profile.fullName}`);
      goto(appHref(getLandingPage(res.profile)), { replaceState: true });
    } catch (err: any) {
      authError = err.message || 'Invalid login ID or password.';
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
    const sidErr = regPolicy.studentIdDisabled ? '' : validateStudentIdOptional(regStudentId, regPolicy.studentIdRequired);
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
    } catch (err: any) {
      authError = err.message || 'Could not create account';
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>{tenantState.value.schoolName || 'Jananvarta'} · Sign In</title>
</svelte:head>

<svelte:window onpageshow={handlePageShow} />

<div class="login-page">
  <div class="login-topbar">
    <a href={appHref('/')} class="login-back">
      <ArrowLeft size={14} /> {tr('Home', 'హోమ్')}
    </a>
    <div class="chip-row">
      {#if pwaState.prompt && !pwaState.installed}
        <button type="button" class="btn btn-sm" onclick={() => triggerPwaInstall()}>
          <Download size={13} /> {tr('Install', 'ఇన్‌స్టాల్')}
        </button>
      {/if}
      <button type="button" class="btn btn-sm" onclick={toggleLang} aria-label="Toggle English or Telugu">
        <Languages size={14} /> {langState.value === 'te' ? 'తె' : 'EN'}
      </button>
      <button type="button" class="icon-btn login-theme-btn" onclick={toggleTheme} aria-label="Toggle theme">
        {#if theme === 'dark'}<Sun size={14} />{:else}<Moon size={14} />{/if}
      </button>
    </div>
  </div>

  <main class="login-stack">
    <section class="card login-card">
      <div class="login-brand">
        <img src={appHref('/school-icon.svg')} alt="Jananvarta Crest" class="login-logo" />
        <div>
          <h1>{tenantState.value.schoolName || 'Jananvarta'}</h1>
          <small>{tenantState.value.city || 'Hanamkonda'} · {todayFormatted} · AY {tenantState.value.academicYear || '2026-27'}</small>
        </div>
      </div>

      <div class="login-role-block">
        <span class="field-hint">{tr('Select role', 'పాత్రను ఎంచుకోండి')}</span>
        <div class="chip-row" role="group" aria-label="Role selector">
          {#each ALL_ROLES as role}
            <button
              type="button"
              class={`chip ${selectedRole === role ? 'active' : ''}`}
              aria-pressed={selectedRole === role}
              onclick={() => pickRole(role)}
            >
              {role}
            </button>
          {/each}
        </div>
        <small class="field-hint">{ROLE_META[selectedRole].tag}</small>
      </div>

      <div class="tabs" role="tablist" aria-label="Sign in method" style="margin-bottom:0;">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'otp'}
          class={`tab-btn ${mode === 'otp' ? 'active' : ''}`}
          onclick={() => { mode = 'otp'; authError = ''; }}
        >
          {tr('Mobile OTP', 'మొబైల్ OTP')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'staff'}
          class={`tab-btn ${mode === 'staff' ? 'active' : ''}`}
          onclick={() => { mode = 'staff'; authError = ''; }}
        >
          {tr('Staff ID', 'సిబ్బంది ID')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'reg'}
          class={`tab-btn ${mode === 'reg' ? 'active' : ''}`}
          onclick={() => { mode = 'reg'; authError = ''; }}
        >
          {tr('Register', 'నమోదు')}
        </button>
      </div>

      {#if authError}
        <div
          class="soft-panel"
          role="alert"
          style="border-color:var(--danger);border-left:3px solid var(--danger);background:var(--danger-bg);color:var(--danger);font-size:0.84rem;"
        >
          <strong>{authError}</strong>
        </div>
      {/if}

      {#if savedHintUser && mode === 'otp'}
        <div class="soft-panel login-saved-hint">
          <small style="color:var(--muted);">{tr('Used staff login before?', 'ఇంతకు ముందు సిబ్బంది లాగిన్ వాడారా?')}</small>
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
              <form onsubmit={requestOtp} class="list-stack" style="gap:12px;">
                <label class="field">
                  {tr('Registered Mobile Number', 'నమోదిత మొబైల్ నంబర్')}
                  <div class="input-icon-wrap">
                    <span class="input-icon"><Phone size={15} /></span>
                    <input
                      type="tel"
                      required
                      autocomplete="tel"
                      bind:value={otpPhone}
                      placeholder="+91 98XXX XXXXX"
                      style="padding-left:34px;"
                    />
                  </div>
                  <span class="field-hint">{tr('We will send a 6-digit one-time code to this number.', '6-అంకెల OTP ఈ నంబర్‌కు పంపబడుతుంది.')}</span>
                </label>
                <button type="submit" class="btn btn-primary" disabled={busy} style="width:100%;">
                  {busy ? tr('Sending code…', 'పంపబడుతోంది…') : tr('Send 6-Digit OTP', 'OTP పంపండి')} <ArrowRight size={15} />
                </button>
              </form>
            {:else}
              <form onsubmit={verifyOtp} class="list-stack" style="gap:12px;">
                <div class="soft-panel login-otp-info">
                  <div>
                    <strong style="color:var(--text-strong);font-size:0.84rem;">{tr('Code sent to', 'OTP పంపబడింది:')} {otpSentInfo.maskedPhone}</strong>
                    {#if otpSentInfo.demoOtp}
                      <div style="font-size:0.76rem;color:var(--muted);margin-top:2px;">
                        Test OTP: <code>{otpSentInfo.demoOtp}</code>
                      </div>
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
                  {tr('6-Digit OTP Code', '6-అంకెల OTP')}
                  <input
                    required
                    inputmode="numeric"
                    autocomplete="one-time-code"
                    minlength={6}
                    maxlength={6}
                    bind:value={otpCode}
                    placeholder="• • • • • •"
                    class="mono"
                    style="font-size:1.1rem;letter-spacing:0.25em;text-align:center;"
                  />
                </label>
                <button type="submit" class="btn btn-primary" disabled={busy} style="width:100%;">
                  {busy ? tr('Verifying…', 'ధృవీకరిస్తున్నాము…') : tr('Verify & Sign In', 'ధృవీకరించి ప్రవేశించండి')} <ArrowRight size={15} />
                </button>
              </form>
            {/if}
          {:else if mode === 'staff'}
            <form
              onsubmit={(e) => {
                e.preventDefault();
                submitLogin(username, password);
              }}
              class="list-stack"
              style="gap:12px;"
            >
              <label class="field">
                {tr('Campus Login ID', 'లాగిన్ ID')}
                <div class="input-icon-wrap">
                  <span class="input-icon"><User size={15} /></span>
                  <input bind:value={username} autocomplete="username" required placeholder="e.g. ramesh.sharma" style="padding-left:34px;" />
                </div>
                {#if loginUserWarn}<span class="field-error">{loginUserWarn}</span>{/if}
              </label>

              <label class="field">
                {tr('Password', 'పాస్‌వర్డ్')}
                <div class="input-icon-wrap">
                  <span class="input-icon"><Lock size={15} /></span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    bind:value={password}
                    autocomplete="current-password"
                    required
                    placeholder="Enter password"
                    style="padding-left:34px;padding-right:40px;"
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
                {tr('Remember login ID on this device', 'ఈ పరికరంలో ID గుర్తుంచుకోండి')}
              </label>

              <button type="submit" class="btn btn-primary" disabled={busy} style="width:100%;">
                {busy ? tr('Signing in…', 'సైన్ ఇన్ అవుతోంది…') : tr('Sign In', 'సైన్ ఇన్')} <ArrowRight size={15} />
              </button>
            </form>
          {:else}
            <form onsubmit={handleRegister} novalidate class="list-stack" style="gap:10px;">
              <div class="form-row">
                <label class="field">
                  {tr('Full Name', 'పూర్తి పేరు')}
                  <input bind:value={regName} required placeholder="e.g. Kavya Reddy" />
                  {#if regNameWarn}<span class="field-error">{regNameWarn}</span>{/if}
                </label>
                <label class="field">
                  {tr('Login ID', 'లాగిన్ ID')}
                  <input bind:value={regUser} required placeholder="kavya.reddy" />
                  {#if regUserWarn}<span class="field-error">{regUserWarn}</span>{/if}
                </label>
              </div>
              <div class="form-row">
                <label class="field">
                  {tr('Account Type', 'ఖాతా రకం')}
                  <select value={regRole} onchange={(e) => handleRegRoleChange((e.target as HTMLSelectElement).value as Role)}>
                    {#each PUBLIC_SIGNUP_ROLES as r}
                      <option value={r}>{ROLE_META[r].label}</option>
                    {/each}
                  </select>
                </label>
                <label class="field">
                  {regPolicy.studentIdLabel}
                  <input bind:value={regStudentId} disabled={regPolicy.studentIdDisabled} placeholder={regPolicy.studentIdPlaceholder} />
                </label>
              </div>
              <label class="field">
                {tr('Password', 'పాస్‌వర్డ్')}
                <div class="input-icon-wrap">
                  <input type={regShowPass ? 'text' : 'password'} bind:value={regPass} required minlength={6} placeholder="Min 6 characters" style="padding-right:38px;" />
                  <button
                    type="button"
                    class="input-toggle"
                    onclick={() => (regShowPass = !regShowPass)}
                    aria-label="Toggle password"
                  >
                    {#if regShowPass}<EyeOff size={15} />{:else}<Eye size={15} />{/if}
                  </button>
                </div>
                {#if regPassWarn}<span class="field-error">{regPassWarn}</span>{/if}
              </label>
              <button type="submit" class="btn btn-primary" disabled={busy} style="width:100%;">
                {busy ? tr('Creating…', 'సృష్టిస్తోంది…') : tr('Create Account', 'ఖాతా సృష్టించండి')} <ArrowRight size={15} />
              </button>
            </form>
          {/if}
        </div>
      {/key}
    </section>

    <!-- Collapsible demo-account directory -->
    <section class="card demo-card">
      <button
        type="button"
        class="demo-toggle"
        aria-expanded={demoDirOpen}
        onclick={() => (demoDirOpen = !demoDirOpen)}
      >
        <div>
          <strong>{tr('Demo accounts & quick login', 'డెమో ఖాతాలు & త్వరిత లాగిన్')}</strong>
          <small>{tr('Try any role with password123', 'ఏ పాత్రనైనా password123 తో పరీక్షించండి')}</small>
        </div>
        {#if demoDirOpen}<ChevronUp size={16} />{:else}<ChevronDown size={16} />{/if}
      </button>

      {#if demoDirOpen}
        <div class="demo-list">
          {#if demoAccounts.length > 0}
            {#each demoAccounts as acc}
              <div class="list-item demo-row">
                <div>
                  <strong>{acc.fullName}</strong>
                  <small><code>{acc.username}</code> · {acc.role}</small>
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
          {:else}
            {#each ALL_ROLES as role}
              <div class="list-item demo-row">
                <div>
                  <strong>{ROLE_META[role].label}</strong>
                  <small><code>{ROLE_DEFAULT_USER[role]}</code></small>
                </div>
                <button
                  type="button"
                  class="btn btn-soft btn-sm"
                  disabled={busy}
                  onclick={() => {
                    mode = 'staff';
                    username = ROLE_DEFAULT_USER[role];
                    password = 'password123';
                    submitLogin(ROLE_DEFAULT_USER[role], 'password123');
                  }}
                >
                  {tr('Sign in', 'లాగిన్')}
                </button>
              </div>
            {/each}
          {/if}
          <a href={appHref('/demo')} class="btn btn-sm" style="width:100%;">
            {tr('Open 6-Role Sandbox', '6 పాత్రల సాండ్‌బాక్స్ తెరవండి')} <ArrowRight size={14} />
          </a>
        </div>
      {/if}
    </section>
  </main>
</div>

<style>
  .login-page {
    min-height: 100vh;
    background: var(--bg);
    color: var(--text);
    display: flex;
    flex-direction: column;
    padding: 16px 16px 40px;
  }
  .login-topbar {
    width: 100%;
    max-width: 440px;
    margin: 0 auto 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .login-back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--muted);
  }
  .login-back:hover {
    color: var(--primary);
  }
  .login-theme-btn {
    width: 32px;
    height: 32px;
  }
  .login-stack {
    width: 100%;
    max-width: 440px;
    margin: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .login-card {
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .login-brand {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .login-logo {
    width: 40px;
    height: 40px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    flex-shrink: 0;
  }
  .login-brand h1 {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 700;
    line-height: 1.2;
    color: var(--text-strong);
  }
  .login-brand small {
    color: var(--muted);
    font-size: 0.75rem;
  }
  .login-role-block {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .login-saved-hint,
  .login-otp-info {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    border-left: 3px solid var(--primary);
  }
  .input-icon-wrap {
    position: relative;
  }
  .input-icon {
    position: absolute;
    left: 10px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--muted);
    display: flex;
    pointer-events: none;
  }
  .input-toggle {
    position: absolute;
    right: 6px;
    top: 50%;
    transform: translateY(-50%);
    background: transparent;
    border: none;
    color: var(--muted);
    cursor: pointer;
    display: flex;
    padding: 6px;
  }
  .remember-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.78rem;
    color: var(--muted);
    cursor: pointer;
  }
  .remember-row input {
    width: auto;
    min-height: auto;
  }
  .demo-card {
    padding: 14px 16px;
  }
  .demo-toggle {
    appearance: none;
    border: none;
    background: transparent;
    width: 100%;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    text-align: left;
    cursor: pointer;
    color: var(--text-strong);
    font-family: var(--font-sans);
  }
  .demo-toggle strong {
    display: block;
    font-size: 0.86rem;
  }
  .demo-toggle small {
    color: var(--muted);
    font-size: 0.75rem;
  }
  .demo-list {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .demo-row {
    padding: 9px 11px;
    flex-wrap: nowrap;
  }
</style>

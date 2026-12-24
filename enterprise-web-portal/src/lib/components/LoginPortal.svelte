<script lang="ts">
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { ArrowRight, Download, Eye, EyeOff, Languages, Lock, Moon, Phone, Sun, User } from '@lucide/svelte';
  import {
    ALL_ROLES,
    ROLE_META,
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

  const site = $derived(getSiteSettings(tenantState.value));
  const loginUserWarn = $derived(username.trim() ? validateUsername(username) : '');
  const regPolicy = $derived(getRoleFieldPolicy(regRole));
  const regNameWarn = $derived(regName.trim() ? validateFullName(regName) : '');
  const regUserWarn = $derived(regUser.trim() ? validateUsername(regUser) : '');
  const regPassWarn = $derived(regPass ? validatePassword(regPass, { minLength: 6 }) : '');

  const todayFormatted = $derived(
    new Date().toLocaleDateString(langState.value === 'te' ? 'te-IN' : 'en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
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
  <title>{tenantState.value.schoolName || 'Jananvarta'} · Daybook Sign In</title>
</svelte:head>

<svelte:window onpageshow={handlePageShow} />

<div style="min-height:100vh;background:var(--bg);color:var(--text);display:flex;flex-direction:column;justify-content:center;padding:24px;">
  <div class="dash-grid" style="max-width:1160px;width:100%;margin:0 auto;align-items:stretch;">
    <!-- LEFT: VIOLET GRADIENT BRAND PANEL -->
    <section
      class="gradient-hero dash-6"
      style="display:flex;flex-direction:column;justify-content:space-between;gap:28px;padding:32px;min-width:0;"
    >
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <a
          href={appHref('/')}
          aria-label="Back to Jananvarta homepage"
          style="display:inline-flex;align-items:center;gap:10px;color:#fff;min-width:0;"
        >
          <img
            src={appHref('/school-icon.svg')}
            alt="Jananvarta Crest"
            style="width:36px;height:36px;border-radius:var(--radius-sm);border:1px solid rgba(255,255,255,0.3);background:rgba(255,255,255,0.12);flex-shrink:0;"
          />
          <div style="min-width:0;">
            <strong style="display:block;font-family:var(--font-display);font-size:1rem;line-height:1.15;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              {tenantState.value.schoolName || 'Jananvarta'}
            </strong>
            <small style="display:block;font-size:0.72rem;color:rgba(255,255,255,0.8);">← Back to Homepage</small>
          </div>
        </a>

        <div class="chip-row">
          {#if pwaState.prompt && !pwaState.installed}
            <button
              type="button"
              class="btn btn-sm"
              style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.3);"
              onclick={() => triggerPwaInstall()}
            >
              <Download size={13} /> Install
            </button>
          {/if}
          <button
            type="button"
            class="btn btn-sm"
            style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.3);"
            onclick={toggleLang}
            aria-label="Toggle English or Telugu"
          >
            <Languages size={13} /> {langState.value === 'te' ? 'తెలుగు' : 'EN / తె'}
          </button>
          <button
            type="button"
            class="btn btn-sm"
            style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.3);width:32px;padding:0;"
            onclick={toggleTheme}
            aria-label="Toggle theme"
          >
            {#if theme === 'dark'}<Sun size={13} />{:else}<Moon size={13} />{/if}
          </button>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:12px;">
        <span
          class="mono"
          style="display:inline-flex;width:fit-content;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.24);font-size:0.68rem;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#fff;"
        >
          {todayFormatted} · {tenantState.value.academicYear || '2026–27'}
        </span>
        <h1 style="margin:0;font-family:var(--font-display);font-size:clamp(1.75rem,3vw,2.4rem);line-height:1.1;font-weight:700;color:#fff;">
          {tr('The daily register for your entire campus.', 'మీ పాఠశాల రోజువారీ డైబుక్.')}
        </h1>
        <p style="margin:0;font-size:0.92rem;line-height:1.6;color:rgba(255,255,255,0.88);max-width:500px;">
          {tr(
            'Attendance roll-call, homework diary, FA/SA marks, ₹ UPI fee receipts, hostel outpass & mess menu — organized around what needs doing today.',
            'రోజువారీ హాజరు, హోంవర్క్ డైరీ, పరీక్షా మార్కులు, UPI ఫీజు రసీదులు, హాస్టల్ మరియు బస్సు వివరాలు ఒకే చోట.'
          )}
        </p>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
        <div style="padding:12px 14px;border-radius:var(--radius-sm);background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);">
          <span class="mono" style="display:block;font-size:0.66rem;letter-spacing:0.08em;text-transform:uppercase;color:rgba(255,255,255,0.75);">01 · Today</span>
          <strong style="display:block;font-size:0.84rem;color:#fff;margin-top:3px;">{tr('Role-first daily queue & alerts', 'నేటి పనులు & అలర్ట్‌లు')}</strong>
        </div>
        <div style="padding:12px 14px;border-radius:var(--radius-sm);background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);">
          <span class="mono" style="display:block;font-size:0.66rem;letter-spacing:0.08em;text-transform:uppercase;color:rgba(255,255,255,0.75);">02 · Attendance</span>
          <strong style="display:block;font-size:0.84rem;color:#fff;margin-top:3px;">{tr('Fast roll-call & leave approvals', 'త్వరిత హాజరు & సెలవులు')}</strong>
        </div>
        <div style="padding:12px 14px;border-radius:var(--radius-sm);background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);">
          <span class="mono" style="display:block;font-size:0.66rem;letter-spacing:0.08em;text-transform:uppercase;color:rgba(255,255,255,0.75);">03 · Fees (₹)</span>
          <strong style="display:block;font-size:0.84rem;color:#fff;margin-top:3px;">{tr('UPI QR counter & instant PDF receipt', 'UPI QR & తక్షణ PDF రసీదు')}</strong>
        </div>
        <div style="padding:12px 14px;border-radius:var(--radius-sm);background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);">
          <span class="mono" style="display:block;font-size:0.66rem;letter-spacing:0.08em;text-transform:uppercase;color:rgba(255,255,255,0.75);">04 · Hostel & Bus</span>
          <strong style="display:block;font-size:0.84rem;color:#fff;margin-top:3px;">{tr('Outpass OTP, mess menu & routes', 'అవుట్‌పాస్ OTP & బస్సు రూట్లు')}</strong>
        </div>
      </div>

      <div
        class="mono"
        style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-top:14px;border-top:1px solid rgba(255,255,255,0.2);font-size:0.7rem;color:rgba(255,255,255,0.8);"
      >
        <span>{tenantState.value.city || 'Hanamkonda'}, {tenantState.value.state || 'Telangana'}</span>
        <span>UDISE {tenantState.value.udiseCode || '36090100101'} · {tenantState.value.phone || '+91-870-2450100'}</span>
      </div>
    </section>

    <!-- RIGHT: AUTH FORM CARD -->
    <main class="dash-6" style="display:flex;flex-direction:column;justify-content:center;gap:14px;min-width:0;">
      <div class="card" style="padding:28px;display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;flex-direction:column;gap:6px;">
          <span class="badge info" style="width:fit-content;">
            {#if mode === 'otp'}{tr('Parent & Student Access', 'తల్లిదండ్రులు & విద్యార్థులు')}
            {:else if mode === 'staff'}{tr('Staff & Office Access', 'సిబ్బంది లాగిన్')}
            {:else}{tr('New Account', 'కొత్త ఖాతా')}
            {/if}
          </span>
          <h2 style="margin:2px 0 0;font-size:1.5rem;line-height:1.2;">
            {#if mode === 'otp'}{tr('Sign in with mobile OTP', 'మొబైల్ OTP తో సైన్ ఇన్')}
            {:else if mode === 'staff'}{tr('Staff ID sign in', 'సిబ్బంది ID సైన్ ఇన్')}
            {:else}{tr('Register parent / student', 'తల్లిదండ్రులు / విద్యార్థి నమోదు')}
            {/if}
          </h2>
          <p style="margin:0;font-size:0.86rem;color:var(--muted);">
            {#if mode === 'otp'}{tr('Enter your registered mobile number to open today’s daybook.', 'మీ నమోదిత మొబైల్ నంబర్ నమోదు చేయండి.')}
            {:else if mode === 'staff'}{tr('Principals, teachers, accountants & office clerks sign in here.', 'ప్రిన్సిపాల్, ఉపాధ్యాయులు, అకౌంటెంట్లు ఇక్కడ లాగిన్ అవ్వండి.')}
            {:else}{tr('Create a family or student login linked to your admission ID.', 'మీ అడ్మిషన్ ID తో కొత్త ఖాతా తెరవండి.')}
            {/if}
          </p>
        </div>

        <div class="tabs" role="tablist" aria-label="Sign in method">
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
          <div
            class="soft-panel"
            style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-left:3px solid var(--primary);"
          >
            <small style="color:var(--muted);">Used staff login before?</small>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              onclick={() => { mode = 'staff'; username = savedHintUser; }}
            >
              Continue as @{savedHintUser} →
            </button>
          </div>
        {/if}

        {#key mode}
          <div in:fly={{ y: 6, duration: 160, easing: cubicOut }}>
            {#if mode === 'otp'}
              {#if !otpSentInfo}
                <form onsubmit={requestOtp} class="list-stack" style="gap:12px;">
                  <label class="field">
                    {tr('Registered Mobile Number', 'నమోదిత మొబైల్ నంబర్')}
                    <div style="position:relative;">
                      <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--muted);display:flex;">
                        <Phone size={15} />
                      </span>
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
                  <button type="submit" class="btn btn-primary btn-lg" disabled={busy} style="width:100%;">
                    {busy ? 'Sending code…' : tr('Send 6-Digit OTP', 'OTP పంపండి')} <ArrowRight size={15} />
                  </button>
                </form>
              {:else}
                <form onsubmit={verifyOtp} class="list-stack" style="gap:12px;">
                  <div
                    class="soft-panel"
                    style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-left:3px solid var(--primary);"
                  >
                    <div>
                      <strong style="color:var(--text-strong);font-size:0.84rem;">Code sent to {otpSentInfo.maskedPhone}</strong>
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
                      Change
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
                  <button type="submit" class="btn btn-primary btn-lg" disabled={busy} style="width:100%;">
                    {busy ? 'Verifying…' : tr('Verify & Open Daybook', 'ధృవీకరించి ప్రవేశించండి')} <ArrowRight size={15} />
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
                  <div style="position:relative;">
                    <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--muted);display:flex;">
                      <User size={15} />
                    </span>
                    <input bind:value={username} autocomplete="username" required placeholder="e.g. ramesh.sharma" style="padding-left:34px;" />
                  </div>
                  {#if loginUserWarn}<span class="field-error">{loginUserWarn}</span>{/if}
                </label>

                <label class="field">
                  {tr('Password', 'పాస్‌వర్డ్')}
                  <div style="position:relative;">
                    <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--muted);display:flex;">
                      <Lock size={15} />
                    </span>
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
                      onclick={() => (showPassword = !showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      style="position:absolute;right:6px;top:50%;transform:translateY(-50%);background:transparent;border:none;color:var(--muted);cursor:pointer;display:flex;padding:6px;"
                    >
                      {#if showPassword}<EyeOff size={15} />{:else}<Eye size={15} />{/if}
                    </button>
                  </div>
                </label>

                <label style="display:flex;align-items:center;gap:8px;font-size:0.78rem;color:var(--muted);cursor:pointer;">
                  <input type="checkbox" bind:checked={rememberUser} />
                  {tr('Remember login ID on this device', 'ఈ పరికరంలో ID గుర్తుంచుకోండి')}
                </label>

                <button type="submit" class="btn btn-primary btn-lg" disabled={busy} style="width:100%;">
                  {busy ? 'Signing in…' : tr('Sign In', 'సైన్ ఇన్')} <ArrowRight size={15} />
                </button>
              </form>
            {:else}
              <form onsubmit={handleRegister} novalidate class="list-stack" style="gap:10px;">
                <div class="form-row">
                  <label class="field">
                    Full Name
                    <input bind:value={regName} required placeholder="e.g. Kavya Reddy" />
                    {#if regNameWarn}<span class="field-error">{regNameWarn}</span>{/if}
                  </label>
                  <label class="field">
                    Login ID
                    <input bind:value={regUser} required placeholder="kavya.reddy" />
                    {#if regUserWarn}<span class="field-error">{regUserWarn}</span>{/if}
                  </label>
                </div>
                <div class="form-row">
                  <label class="field">
                    Account Type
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
                  Password
                  <div style="position:relative;">
                    <input type={regShowPass ? 'text' : 'password'} bind:value={regPass} required minlength={6} placeholder="Min 6 characters" style="padding-right:38px;" />
                    <button
                      type="button"
                      onclick={() => (regShowPass = !regShowPass)}
                      aria-label="Toggle password"
                      style="position:absolute;right:6px;top:50%;transform:translateY(-50%);background:transparent;border:none;color:var(--muted);cursor:pointer;display:flex;padding:6px;"
                    >
                      {#if regShowPass}<EyeOff size={15} />{:else}<Eye size={15} />{/if}
                    </button>
                  </div>
                  {#if regPassWarn}<span class="field-error">{regPassWarn}</span>{/if}
                </label>
                <button type="submit" class="btn btn-primary btn-lg" disabled={busy} style="width:100%;">
                  {busy ? 'Creating…' : 'Create Account'} <ArrowRight size={15} />
                </button>
              </form>
            {/if}
          </div>
        {/key}

        <div class="chip-row" style="justify-content:space-between;padding-top:12px;border-top:1px solid var(--border);">
          {#if mode === 'otp'}
            <button type="button" class="btn btn-sm" onclick={() => { mode = 'staff'; authError = ''; }}>
              {tr('Staff ID login', 'సిబ్బంది ID లాగిన్')}
            </button>
            <button type="button" class="btn btn-sm" onclick={() => { mode = 'reg'; authError = ''; }}>
              {tr('New parent/student?', 'కొత్త ఖాతా?')}
            </button>
          {:else if mode === 'staff'}
            <button type="button" class="btn btn-sm" onclick={() => { mode = 'otp'; authError = ''; }}>
              ← {tr('Back to Mobile OTP', 'మొబైల్ OTP కి వెళ్ళండి')}
            </button>
            <button type="button" class="btn btn-sm" onclick={() => { mode = 'reg'; authError = ''; }}>
              Register
            </button>
          {:else}
            <button type="button" class="btn btn-sm" onclick={() => { mode = 'otp'; authError = ''; }}>
              ← {tr('Back to Mobile OTP', 'మొబైల్ OTP కి వెళ్ళండి')}
            </button>
            <button type="button" class="btn btn-sm" onclick={() => { mode = 'staff'; authError = ''; }}>
              Staff ID login
            </button>
          {/if}
        </div>
      </div>

      <a href={appHref('/demo')} class="card list-item" style="padding:14px 18px;text-decoration:none;">
        <div>
          <strong>{tr('Evaluating Jananvarta? Open 6-Role Sandbox', 'డెమో పరిశీలిస్తున్నారా? 6 పాత్రల సాండ్‌బాక్స్')}</strong>
          <small>{tr('Try Principal, Teacher, Accountant, Parent, Student & Gate roles with sample data.', 'నమూనా డేటాతో అన్ని పాత్రలను వెంటనే పరీక్షించండి.')}</small>
        </div>
        <span class="btn btn-soft btn-sm">Open <ArrowRight size={14} /></span>
      </a>
    </main>
  </div>
</div>

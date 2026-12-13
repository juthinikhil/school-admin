<script lang="ts">
  import { fly, slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { ArrowLeft, ChevronDown, ChevronUp, Download, Eye, EyeOff, Lock, User } from '@lucide/svelte';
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
    pwaState,
    setSession,
    showToast,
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

  let tab = $state<'login' | 'otp' | 'reg'>('login');
  let username = $state('');
  let password = $state('');
  let showPassword = $state(false);
  let rememberUser = $state(true);
  let otpPhone = $state('+91-98490-20001');
  let otpCode = $state('');
  let otpSentInfo = $state<{ maskedPhone: string; demoOtp?: string; accountName?: string } | null>(null);
  let authError = $state('');
  let busy = $state(false);

  async function requestOtp(e: Event) {
    e.preventDefault();
    authError = '';
    const phoneErr = validatePhoneDigits(otpPhone);
    if (phoneErr) {
      authError = phoneErr;
      showToast(phoneErr, true);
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
      showToast(authError, true);
    } finally {
      busy = false;
    }
  }

  async function verifyOtp(e: Event) {
    e.preventDefault();
    authError = '';
    if (!/^\d{6}$/.test(otpCode.trim())) {
      authError = 'Enter a valid 6-digit numeric OTP.';
      showToast(authError, true);
      return;
    }
    busy = true;
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone: otpPhone.trim(), code: otpCode.trim() })
      });
      setSession(res.token, res.profile);
      showToast(`Signed in via OTP as ${res.profile.fullName}`);
      goto(appHref(getLandingPage(res.profile)), { replaceState: true });
    } catch (err: any) {
      authError = err.message || 'Invalid OTP';
      showToast(authError, true);
    } finally {
      busy = false;
    }
  }

  let demoOpen = $state(IS_STATIC_DEMO);
  let activeRole = $state<Role>('Parent');
  let users = $state<UserProfile[]>([]);

  let regName = $state('');
  let regUser = $state('');
  let regRole = $state<Role>('Student');
  let regGrade = $state('Class 8');
  let regStudentId = $state('');
  let regPass = $state('');
  let regShowPass = $state(false);

  const loginUserWarn = $derived(username.trim() ? validateUsername(username) : '');
  const regPolicy = $derived(getRoleFieldPolicy(regRole));
  const regNameWarn = $derived(regName.trim() ? validateFullName(regName) : '');
  const regUserWarn = $derived(regUser.trim() ? validateUsername(regUser) : '');
  const regPassWarn = $derived(regPass ? validatePassword(regPass, { minLength: 6 }) : '');

  function handleRegRoleChange(nextRole: Role) {
    regRole = nextRole;
    const pol = getRoleFieldPolicy(nextRole);
    if (pol.gradeDisabled) {
      regGrade = pol.gradeFixedValue ?? '';
    } else if (nextRole === 'Student' && (!regGrade || ['Administration', 'Accounts & Fees', 'School Office & Library'].includes(regGrade))) {
      regGrade = 'Class 8';
    } else if (nextRole === 'Teacher' && ['Administration', 'Accounts & Fees', 'School Office & Library'].includes(regGrade)) {
      regGrade = '';
    }
    if (pol.studentIdDisabled) regStudentId = '';
  }

  $effect(() => {
    applyTheme(getTheme());
    const demoParam = page.url.searchParams.get('demo');
    const roleParam = page.url.searchParams.get('role') as Role | null;
    if (demoParam === '1' || demoParam === 'true') demoOpen = true;
    if (roleParam && ALL_ROLES.includes(roleParam)) {
      activeRole = roleParam;
      demoOpen = true;
    }
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(SAVED_USER_KEY);
      if (saved) username = saved;
    }
    const tok = getToken();
    if (redirectIfSignedIn && tok) {
      apiFetch<{ profile: UserProfile }>('/api/auth/me')
        .then((me) => {
          setSession(tok, me.profile);
          goto(appHref(getLandingPage(me.profile)), { replaceState: true });
        })
        .catch(() => clearSession());
    }
    if (demoOpen) {
      apiFetch<{ users: UserProfile[] }>('/api/auth/demo-accounts')
        .then((res) => {
          users = res.users || [];
        })
        .catch(() => (users = []));
    }
  });

  async function submitLogin(userToLogin: string, passToUse: string) {
    authError = '';
    const uErr = validateUsername(userToLogin);
    if (uErr) {
      authError = uErr;
      showToast(uErr, true);
      return;
    }
    if (!passToUse) {
      authError = 'Password is required.';
      return;
    }
    busy = true;
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: userToLogin.trim(), password: passToUse })
      });
      if (typeof window !== 'undefined') {
        if (rememberUser) localStorage.setItem(SAVED_USER_KEY, userToLogin.trim());
        else localStorage.removeItem(SAVED_USER_KEY);
      }
      setSession(res.token, res.profile);
      showToast(`Welcome, ${res.profile.fullName}`);
      goto(appHref(getLandingPage(res.profile)), { replaceState: true });
    } catch (err: any) {
      authError = err.message || 'Invalid credentials';
      showToast(authError, true);
    } finally {
      busy = false;
    }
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
      showToast(authError, true);
      return;
    }
    if (!regPolicy.gradeDisabled && regPolicy.gradeRequired && !regGrade.trim()) {
      authError = `${regPolicy.gradeLabel} is required for ${regRole}.`;
      showToast(authError, true);
      return;
    }
    busy = true;
    try {
      const res = await apiFetch<{ token: string; user: UserProfile; profile?: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: regName.trim(),
          username: regUser.trim().toLowerCase(),
          role: regRole,
          grade: regPolicy.gradeDisabled ? (regPolicy.gradeFixedValue || null) : (regGrade.trim() || null),
          linkedStudentId: regPolicy.studentIdDisabled ? null : (regStudentId.trim() || null),
          password: regPass
        })
      });
      const profile = res.profile || res.user;
      setSession(res.token, profile);
      showToast(`Account created for ${profile.fullName}`);
      goto(appHref(getLandingPage(profile)), { replaceState: true });
    } catch (err: any) {
      authError = err.message;
      showToast(err.message, true);
    } finally {
      busy = false;
    }
  }

  const meta = $derived(ROLE_META[activeRole]);
  const matching = $derived(users.filter((u) => u.role === activeRole).slice(0, 6));

  function handleLoginPageShow(ev: PageTransitionEvent) {
    const tok = getToken();
    if (redirectIfSignedIn && tok) {
      apiFetch<{ profile: UserProfile }>('/api/auth/me')
        .then((me) => {
          setSession(tok, me.profile);
          goto(appHref(getLandingPage(me.profile)), { replaceState: true });
        })
        .catch(() => clearSession());
      return;
    }
    if (ev.persisted || !tok) {
      authError = '';
      password = '';
      regPass = '';
      otpCode = '';
      otpSentInfo = null;
    }
  }
</script>

<svelte:head>
  <title>Sign In · School OS Enterprise</title>
</svelte:head>

<svelte:window onpageshow={handleLoginPageShow} />

<div class="auth-body">
  <main class="auth-shell">
    <section class="auth-intro">
      <a href={appHref('/')} class="btn btn-sm" style="width: fit-content;">
        <ArrowLeft size={14} /> Back to Homepage
      </a>
      <div class="school-brand">
        <img src={appHref('/school-icon.svg')} alt="School OS Enterprise Crest" width="42" height="42" style="border-radius: 10px; flex-shrink: 0;" />
        <div>
          <strong style="font-size: 1.05rem;">School OS Enterprise</strong>
          <small>Telangana Campus · Classes 1–10 (State &amp; CBSE)</small>
        </div>
      </div>

      <div class="auth-headline">
        <span class="badge info">Academic Year 2026–27 · Telangana</span>
        <h1>Sign in to your school portal</h1>
        <p>
          Check daily attendance, FA/SA exam marks &amp; progress cards, school bus routes, fee receipts (₹),
          new admissions, and parent–teacher messages.
        </p>
      </div>

      <div class="auth-highlights">
        <div class="auth-highlight-item">
          <strong>All School Work in One Place</strong>
          <small>Separate logins for Principal, Teachers, Parents, Students, Accountant, and Office Clerk.</small>
        </div>
        <div class="auth-highlight-item">
          <strong>Instant School Alerts</strong>
          <small>Quick notifications for attendance, homework, Parent-Teacher Meetings, and fee receipts.</small>
        </div>
      </div>

      {#if pwaState.prompt && !pwaState.installed}
        <button
          type="button"
          class="btn btn-soft"
          style="width: fit-content;"
          onclick={() => triggerPwaInstall()}
        >
          <Download size={15} /> Install App on Home Screen
        </button>
      {/if}
    </section>

    <section class="auth-card">
      <div class="tabs">
        <button type="button" class={`tab-btn ${tab === 'login' ? 'active' : ''}`} onclick={() => { tab = 'login'; authError = ''; }}>
          Sign In
        </button>
        <button type="button" class={`tab-btn ${tab === 'otp' ? 'active' : ''}`} onclick={() => { tab = 'otp'; authError = ''; }}>
          Mobile OTP
        </button>
        <button type="button" class={`tab-btn ${tab === 'reg' ? 'active' : ''}`} onclick={() => { tab = 'reg'; authError = ''; }}>
          Create Account
        </button>
      </div>

      {#if authError}
        <div class="role-info-banner" style="border-color: var(--danger); background: var(--danger-bg); color: var(--danger);">
          <strong>{authError}</strong>
        </div>
      {/if}

      {#key tab}
        <div in:fly={{ y: 8, duration: 200, easing: cubicOut }}>
          {#if tab === 'login'}
            <form
              onsubmit={(e) => {
                e.preventDefault();
                submitLogin(username, password);
              }}
              class="list-stack"
              style="gap: 14px;"
            >
          <label class="field">
            Username or Login ID
            <div style="position: relative;">
              <span style="position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--muted); display: flex;">
                <User size={15} />
              </span>
              <input
                bind:value={username}
                autocomplete="username"
                required
                placeholder="e.g. rajesh.kumar or aarav.kumar"
                style="padding-left: 34px;"
              />
            </div>
            {#if loginUserWarn}<span class="field-error">{loginUserWarn}</span>{/if}
          </label>

          <label class="field">
            Password
            <div style="position: relative;">
              <span style="position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--muted); display: flex;">
                <Lock size={15} />
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                bind:value={password}
                autocomplete="current-password"
                required
                placeholder="Enter your password"
                style="padding-left: 34px; padding-right: 40px;"
              />
              <button
                type="button"
                onclick={() => (showPassword = !showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style="position: absolute; right: 6px; top: 50%; transform: translateY(-50%); background: transparent; border: none; color: var(--muted); cursor: pointer; display: flex; padding: 6px;"
              >
                {#if showPassword}<EyeOff size={16} />{:else}<Eye size={16} />{/if}
              </button>
            </div>
          </label>

          <label style="display: flex; align-items: center; gap: 8px; font-size: 0.8rem; color: var(--muted); cursor: pointer;">
            <input type="checkbox" bind:checked={rememberUser} />
            Remember my username on this device
          </label>

          <button
            class="btn btn-primary btn-lg"
            type="submit"
            disabled={busy}
            style="width: 100%; justify-content: center;"
          >
            {busy ? 'Signing in...' : 'Sign In →'}
          </button>
        </form>

        <div style="border-top: 1px solid var(--border); padding-top: 12px; margin-top: 4px;">
          <button
            type="button"
            class="btn btn-sm"
            style="width: 100%; justify-content: space-between;"
            onclick={() => (demoOpen = !demoOpen)}
          >
            <span>Quick Sample Login (6 School Roles)</span>
            {#if demoOpen}<ChevronUp size={15} />{:else}<ChevronDown size={15} />{/if}
          </button>

          {#if demoOpen}
            <div class="list-stack" style="gap: 10px; margin-top: 12px;" transition:slide={{ duration: 220, easing: cubicOut }}>
              <div class="role-grid">
                {#each ALL_ROLES as r}
                  <button
                    type="button"
                    class={`role-tile ${activeRole === r ? 'active' : ''}`}
                    onclick={() => (activeRole = r)}
                  >
                    <strong>{ROLE_META[r].label}</strong>
                    <small>{ROLE_META[r].tag}</small>
                  </button>
                {/each}
              </div>

              {#key activeRole}
                <div class="list-stack" style="gap: 10px;" in:fly={{ y: 6, duration: 180, easing: cubicOut }}>
                  <div class="role-info-banner">
                    <strong>{meta.label} · {meta.tag}</strong>
                    <small>{meta.desc}</small>
                  </div>

                  <div class="quick-grid">
                    {#if matching.length}
                      {#each matching as u}
                        <button type="button" class="quick-btn" onclick={() => submitLogin(u.username, 'password123')}>
                          <strong>{u.fullName}</strong>
                          <small>@{u.username}{u.grade ? ` · ${u.grade}` : ''}</small>
                        </button>
                      {/each}
                    {:else}
                      <small style="color: var(--muted);">Loading accounts...</small>
                    {/if}
                  </div>
                </div>
              {/key}
            </div>
          {/if}
        </div>
      {:else if tab === 'otp'}
        <div class="list-stack" style="gap: 12px;">
          <div class="role-info-banner">
            <strong>Parent &amp; Staff Quick Mobile Login</strong>
            <small>No username needed—enter your school-registered phone number (e.g. <code>+91-98490-20001</code>).</small>
          </div>
          <form onsubmit={requestOtp} class="list-stack" style="gap: 10px;">
            <label class="field">
              Registered Mobile Number
              <input required bind:value={otpPhone} placeholder="+91-98490-20001" />
            </label>
            <button class="btn btn-soft" type="submit" disabled={busy}>
              {busy ? 'Sending...' : otpSentInfo ? 'Resend 6-Digit OTP' : 'Send 6-Digit OTP'}
            </button>
          </form>
          {#if otpSentInfo}
            <form onsubmit={verifyOtp} class="list-stack" style="gap: 10px; border-top: 1px solid var(--border); padding-top: 12px;">
              {#if otpSentInfo.demoOtp}
                <div class="role-info-banner">
                  <strong>Sandbox OTP Preview for {otpSentInfo.accountName || 'User'}: <code>{otpSentInfo.demoOtp}</code></strong>
                  <small>In production this dispatches via SMS/WhatsApp gateway.</small>
                </div>
              {/if}
              <label class="field">
                Enter 6-Digit OTP
                <input required minlength={6} maxlength={6} bind:value={otpCode} placeholder="123456" />
              </label>
              <button class="btn btn-primary btn-lg" type="submit" disabled={busy} style="width: 100%; justify-content: center;">
                {busy ? 'Verifying...' : 'Verify OTP & Sign In →'}
              </button>
            </form>
          {/if}
        </div>
      {:else}
        <form onsubmit={handleRegister} novalidate class="list-stack" style="gap: 11px;">
          <div class="form-row">
            <label class="field">
              Full Name
              <input bind:value={regName} required placeholder="e.g. Kavya Reddy" />
              {#if regNameWarn}<span class="field-error">{regNameWarn}</span>{/if}
            </label>
            <label class="field">
              Username
              <input bind:value={regUser} required placeholder="e.g. kavya.reddy" />
              {#if regUserWarn}<span class="field-error">{regUserWarn}</span>{/if}
            </label>
          </div>
          <div class="form-row">
            <label class="field">
              Role
              <select value={regRole} onchange={(e) => handleRegRoleChange((e.target as HTMLSelectElement).value as Role)}>
                {#each PUBLIC_SIGNUP_ROLES as r}
                  <option value={r}>{ROLE_META[r].label}</option>
                {/each}
              </select>
            </label>
            <label class="field">
              {regPolicy.gradeLabel}
              <input
                bind:value={regGrade}
                disabled={regPolicy.gradeDisabled}
                required={!regPolicy.gradeDisabled && regPolicy.gradeRequired}
                placeholder={regPolicy.gradePlaceholder}
              />
              {#if regPolicy.gradeDisabled}<span class="field-hint">{regPolicy.gradeHint}</span>{/if}
            </label>
          </div>
          <div class="form-row">
            <label class="field">
              {regPolicy.studentIdLabel}
              <input
                bind:value={regStudentId}
                disabled={regPolicy.studentIdDisabled}
                required={!regPolicy.studentIdDisabled && regPolicy.studentIdRequired}
                placeholder={regPolicy.studentIdPlaceholder}
              />
              {#if regPolicy.studentIdDisabled}<span class="field-hint">{regPolicy.studentIdHint}</span>{/if}
            </label>
            <label class="field">
              Password
              <div style="position: relative;">
                <input
                  type={regShowPass ? 'text' : 'password'}
                  bind:value={regPass}
                  required
                  minlength={6}
                  placeholder="Min 6 characters"
                  style="padding-right: 38px;"
                />
                <button
                  type="button"
                  onclick={() => (regShowPass = !regShowPass)}
                  aria-label={regShowPass ? 'Hide password' : 'Show password'}
                  style="position: absolute; right: 6px; top: 50%; transform: translateY(-50%); background: transparent; border: none; color: var(--muted); cursor: pointer; display: flex; padding: 6px;"
                >
                  {#if regShowPass}<EyeOff size={16} />{:else}<Eye size={16} />{/if}
                </button>
              </div>
              {#if regPassWarn}<span class="field-error">{regPassWarn}</span>{/if}
            </label>
          </div>
          <button
            class="btn btn-primary btn-lg"
            type="submit"
            disabled={busy}
            style="width: 100%; justify-content: center; margin-top: 2px;"
          >
            {busy ? 'Creating account...' : 'Register & Sign In'}
          </button>
        </form>
      {/if}
        </div>
      {/key}
    </section>
  </main>
</div>

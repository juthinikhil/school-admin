<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Avatar from '#lib/components/Avatar.svelte';
  import { readTabParam, selectTab } from '#lib/tabs.svelte';

  const SET_TABS = ['profile', 'setup', 'tenants'] as const;
  import {
    ACCENT_THEMES,
    DEFAULT_SITE_SETTINGS,
    apiFetch,
    appHref,
    applyAccentTheme,
    applyTheme,
    canAccess,
    getActiveTenantId,
    getChildIds,
    getSiteSettings,
    getTheme,
    refreshTenantBranding,
    setActiveTenantId,
    setLang,
    setSession,
    showToast,
    tenantState,
    type AccentTheme,
    type Lang,
    type SiteSettings,
    type TenantConfig,
    type UserProfile
  } from '#lib/school.svelte';

  let tab = $state<'profile' | 'setup' | 'tenants'>('profile');
  let theme = $state<'light' | 'dark'>(getTheme());
  let currentPassword = $state('');
  let newPassword = $state('');
  let saving = $state(false);

  let brandForm = $state({
    schoolName: tenantState.value.schoolName,
    board: tenantState.value.board,
    udiseCode: tenantState.value.udiseCode,
    city: tenantState.value.city,
    state: tenantState.value.state,
    phone: tenantState.value.phone,
    feePrefix: tenantState.value.feePrefix,
    academicYear: tenantState.value.academicYear
  });
  let siteForm = $state<SiteSettings>({ ...getSiteSettings(tenantState.value) });
  let tenants = $state<TenantConfig[]>([]);
  let activeUser = $state<UserProfile | null>(null);
  let activeTid = $state(getActiveTenantId());
  let newTenant = $state({ id: '', schoolName: '', city: 'Hyderabad', board: 'CBSE (Classes 1-10)', udiseCode: '' });

  $effect(() => {
    const t = readTabParam(SET_TABS, 'profile');
    if (t) tab = t;
  });

  async function loadSettings(user: UserProfile) {
    activeUser = user;
    const cur = await refreshTenantBranding();
    if (cur) {
      brandForm = {
        schoolName: cur.schoolName,
        board: cur.board,
        udiseCode: cur.udiseCode,
        city: cur.city,
        state: cur.state,
        phone: cur.phone,
        feePrefix: cur.feePrefix,
        academicYear: cur.academicYear
      };
      siteForm = { ...getSiteSettings(cur) };
    }
    if (user.role === 'Principal') {
      try {
        const res = await apiFetch<{ tenants: TenantConfig[]; activeTenantId?: string }>('/api/auth/tenants');
        tenants = res.tenants || [];
      } catch {}
    }
  }

  function applyFeaturePreset(preset: 'all' | 'dayscholar' | 'residential') {
    const isAll = preset === 'all';
    const isRes = preset === 'residential';
    siteForm = {
      ...siteForm,
      enableAttendance: true,
      enableAcademics: true,
      enableTimetable: true,
      enableAdmissions: true,
      enableFees: true,
      enablePayroll: true,
      enableReports: true,
      enableLibrary: true,
      enableCertificates: true,
      enableNotices: true,
      enableTelanganaOps: true,
      enableHallTicketGate: true,
      enableEpass: true,
      enableParentOtp: true,
      enableOnlinePay: true,
      enableMultilingual: true,
      enableTransport: true,
      enableHostel: isAll || isRes,
      enableAiHelper: isAll || isRes
    };
    showToast(`Applied ${preset === 'all' ? 'All Modules ON' : preset === 'dayscholar' ? 'Day-Scholar' : 'Residential Hostel'} preset — click Save to persist`);
  }

  async function saveSchoolBranding(e: Event) {
    e.preventDefault();
    saving = true;
    try {
      const swatch = ACCENT_THEMES.find((a) => a.id === siteForm.accentTheme)?.swatch || '#101b2d';
      await apiFetch('/api/auth/tenants/current', {
        method: 'PUT',
        body: JSON.stringify({
          ...brandForm,
          accentColor: swatch,
          setupCompleted: true,
          siteSettings: siteForm
        })
      });
      applyAccentTheme(siteForm.accentTheme);
      applyTheme(siteForm.themeMode);
      setLang(siteForm.defaultLang);
      theme = siteForm.themeMode;
      await refreshTenantBranding();
      showToast('Full school & website customization saved live!');
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      saving = false;
    }
  }

  function applyLiveVisual(nextAccent?: AccentTheme, nextMode?: 'light' | 'dark', nextLang?: Lang) {
    if (nextAccent) {
      siteForm.accentTheme = nextAccent;
      applyAccentTheme(nextAccent);
    }
    if (nextMode) {
      siteForm.themeMode = nextMode;
      theme = nextMode;
      applyTheme(nextMode);
    }
    if (nextLang) {
      siteForm.defaultLang = nextLang;
      setLang(nextLang);
    }
  }

  async function resetToDefaultPreset() {
    brandForm = {
      schoolName: 'Telangana State Model High School',
      board: 'Telangana SSC / CBSE',
      udiseCode: '36090100101',
      city: 'Hanamkonda',
      state: 'Telangana',
      phone: '+91 70368 88559',
      feePrefix: 'RCPT',
      academicYear: '2026-27'
    };
    siteForm = { ...DEFAULT_SITE_SETTINGS };
    applyLiveVisual(DEFAULT_SITE_SETTINGS.accentTheme, DEFAULT_SITE_SETTINGS.themeMode, DEFAULT_SITE_SETTINGS.defaultLang);
    showToast('Restored default school configuration — click Save to persist');
  }

  async function applyTelanganaPreset() {
    saving = true;
    try {
      await apiFetch('/api/auth/tenants/preset-setup', {
        method: 'POST',
        body: JSON.stringify({ board: brandForm.board, academicYear: brandForm.academicYear })
      });
      await refreshTenantBranding();
      showToast('Telangana Classes 1–10 preset verified & activated');
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      saving = false;
    }
  }

  async function createTenantBranch(e: Event) {
    e.preventDefault();
    saving = true;
    try {
      const res = await apiFetch<{ tenant: TenantConfig; seededPrincipalUsername: string }>('/api/auth/tenants', {
        method: 'POST',
        body: JSON.stringify(newTenant)
      });
      showToast(`Created ${res.tenant.schoolName} (Principal: ${res.seededPrincipalUsername})`);
      newTenant = { id: '', schoolName: '', city: 'Hyderabad', board: 'CBSE (Classes 1-10)', udiseCode: '' };
      const tRes = await apiFetch<{ tenants: TenantConfig[] }>('/api/auth/tenants');
      tenants = tRes.tenants || [];
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      saving = false;
    }
  }

  async function switchTenant(tid: string) {
    setActiveTenantId(tid);
    activeTid = tid;
    await refreshTenantBranding();
    showToast(`Switched active school workspace to ${tid}`);
  }

  function toggleTheme(next: 'light' | 'dark') {
    theme = next;
    applyTheme(next);
    showToast(`Switched to ${next} theme`);
  }

  async function changePassword(e: Event) {
    e.preventDefault();
    saving = true;
    try {
      const res = await apiFetch<{ updated?: boolean; token?: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      if (res?.token && activeUser) {
        setSession(res.token, activeUser);
      }
      currentPassword = '';
      newPassword = '';
      showToast('Password updated successfully');
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      saving = false;
    }
  }
</script>

<SchoolShell title="Profile & School Setup" eyebrow="Security · School Onboarding · Multi-Tenant Branches" onUser={loadSettings}>
  {#snippet children(user)}
    {@const isPrincipal = canAccess(user, 'Principal')}
    {@const childIds = getChildIds(user)}

    {#if isPrincipal}
      <div class="tabs">
        <button type="button" class={`tab-btn ${tab === 'profile' ? 'active' : ''}`} onclick={() => selectTab('profile', 'profile')}>Profile &amp; Security</button>
        <button type="button" class={`tab-btn ${tab === 'setup' ? 'active' : ''}`} onclick={() => selectTab('setup', 'profile')}>Website &amp; School Customizer</button>
        <button type="button" class={`tab-btn ${tab === 'tenants' ? 'active' : ''}`} onclick={() => selectTab('tenants', 'profile')}>Multi-School Branches ({tenants.length || 1})</button>
      </div>
    {/if}

    {#if tab === 'profile' || !isPrincipal}
    <div class="two-col">
      <section class="card">
        <div class="card-header">
          <h3>Active Session Profile</h3>
          <span class="badge info">{user.role}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 14px; margin-bottom: 16px;">
          <Avatar name={user.fullName || user.username} />
          <div>
            <strong style="font-size: 16px;">{user.fullName}</strong><br />
            <small>Username: <code>{user.username}</code> {user.email ? `· ${user.email}` : ''}</small>
          </div>
        </div>

        <div class="list" style="margin-bottom: 16px;">
          <div class="list-item"><span>Campus Branch</span><span class="badge info">{user.campusId || 'CAMPUS-MAIN'}</span></div>
          {#if user.grade}<div class="list-item"><span>Class</span><strong>{user.grade} {user.section || ''}</strong></div>{/if}
          {#if user.homeroomClass}<div class="list-item"><span>Homeroom</span><strong>{user.homeroomClass}</strong></div>{/if}
          {#if childIds.length > 0}
            <div class="list-item">
              <span>Linked Children</span>
              <div class="chip-row">
                {#each childIds as cid}
                  <a class="badge info" href={appHref(`/student-profile?id=${encodeURIComponent(cid)}`)}>{cid}</a>
                {/each}
              </div>
            </div>
          {/if}
        </div>

        <div class="card-header">
          <h4>Appearance</h4>
          <div class="chip-row">
            <button type="button" class={`chip ${theme === 'light' ? 'active' : ''}`} onclick={() => toggleTheme('light')}>☀ Light</button>
            <button type="button" class={`chip ${theme === 'dark' ? 'active' : ''}`} onclick={() => toggleTheme('dark')}>☾ Dark</button>
          </div>
        </div>

        {#if isPrincipal}
          <div style="margin-top: 14px;">
            <h4>Principal Platform Tools</h4>
            <div class="chip-row">
              <a class="btn btn-primary btn-sm" href={appHref('/logins')}>Open Logins &amp; RBAC</a>
              <a class="btn btn-soft btn-sm" href={typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:8282` : 'http://localhost:8282'} target="_blank" rel="noreferrer">Workflow Studio (:8282) ↗</a>
              <a class="btn btn-soft btn-sm" href={typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:8181` : 'http://localhost:8181'} target="_blank" rel="noreferrer">Swagger API Hub (:8181) ↗</a>
            </div>
          </div>
        {/if}
      </section>

      <section class="card">
        <div class="card-header"><h3>Change Password</h3></div>
        <form onsubmit={changePassword} class="list">
          <label class="field">Current Password<input required type="password" bind:value={currentPassword} /></label>
          <label class="field">New Password (min 6 chars)<input required minlength={6} type="password" bind:value={newPassword} /></label>
          <button class="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Updating...' : 'Update Password'}</button>
        </form>
      </section>
    </div>
    {:else if tab === 'setup' && isPrincipal}
      <div class="two-col">
        <section class="card">
          <div class="card-header">
            <div><h3>Website Identity, Headlines &amp; Fee QR</h3><small>Changes update the public homepage, portal header, receipts &amp; QR codes</small></div>
            <a class="btn btn-soft btn-sm" href={appHref('/')}>Preview Homepage ↗</a>
          </div>
          <form onsubmit={saveSchoolBranding} class="form-grid">
            <label class="field" style="grid-column: 1 / -1;">School Name<input required bind:value={brandForm.schoolName} /></label>
            <label class="field" style="grid-column: 1 / -1;">Header Tagline / Motto<input bind:value={siteForm.tagline} placeholder="Telangana SSC / CBSE · Residential Campus" /></label>
            <label class="field" style="grid-column: 1 / -1;">Homepage Hero Headline<input bind:value={siteForm.heroHeadline} /></label>
            <label class="field" style="grid-column: 1 / -1;">Homepage Hero Description<textarea rows="2" bind:value={siteForm.heroSubhead}></textarea></label>
            <label class="field" style="grid-column: 1 / -1;">Top Website Announcement Strip (leave blank to hide)<input bind:value={siteForm.announcementBanner} /></label>
            <label class="field">Board<select bind:value={brandForm.board}><option>Telangana SSC / CBSE</option><option>Telangana State Board (SSC)</option><option>CBSE (Classes 1-10)</option><option>ICSE (Classes 1-10)</option></select></label>
            <label class="field">Academic Year<input required bind:value={brandForm.academicYear} /></label>
            <label class="field">UDISE+ Code<input bind:value={brandForm.udiseCode} /></label>
            <label class="field">City / District<input bind:value={brandForm.city} /></label>
            <label class="field">State<input bind:value={brandForm.state} /></label>
            <label class="field">Office Phone<input bind:value={brandForm.phone} /></label>
            <label class="field">Official School UPI ID (Live QR)<input bind:value={siteForm.upiId} placeholder="yourschool@sbi" /></label>
            <label class="field">Fee Receipt Prefix<input bind:value={brandForm.feePrefix} /></label>
            <label class="field" style="grid-column: 1 / -1;">Official Contact Email<input type="email" bind:value={siteForm.officialEmail} /></label>
            <label class="field" style="grid-column: 1 / -1;">Campus Address (Footer &amp; Certificates)<input bind:value={siteForm.campusAddress} /></label>

            <div style="grid-column: 1 / -1; border-top: 1px solid var(--border); padding-top: 12px;">
              <strong style="display: block; margin-bottom: 8px; font-size: 0.85rem;">Surface Mode &amp; Language</strong>
              <div class="chip-row">
                <button type="button" class={`chip ${siteForm.themeMode === 'light' ? 'active' : ''}`} onclick={() => applyLiveVisual(undefined, 'light')}>☀ Light</button>
                <button type="button" class={`chip ${siteForm.themeMode === 'dark' ? 'active' : ''}`} onclick={() => applyLiveVisual(undefined, 'dark')}>☾ Dark</button>
                <button type="button" class={`chip ${siteForm.defaultLang === 'en' ? 'active' : ''}`} onclick={() => applyLiveVisual(undefined, undefined, 'en')}>English</button>
                <button type="button" class={`chip ${siteForm.defaultLang === 'te' ? 'active' : ''}`} onclick={() => applyLiveVisual(undefined, undefined, 'te')}>తెలుగు</button>
              </div>
            </div>

            <div style="grid-column: 1 / -1; border-top: 1px solid var(--border); padding-top: 14px;">
              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                <strong style="font-size: 0.9rem;">Full Principal Control — Every App Module &amp; Feature</strong>
                <div class="chip-row">
                  <button type="button" class="btn btn-sm" onclick={() => applyFeaturePreset('all')}>Enable All</button>
                  <button type="button" class="btn btn-sm" onclick={() => applyFeaturePreset('dayscholar')}>Day-Scholar</button>
                  <button type="button" class="btn btn-sm" onclick={() => applyFeaturePreset('residential')}>Residential</button>
                </div>
              </div>
              <small style="display:block;color:var(--muted);margin-bottom:10px;">Turning off a module immediately hides it from navigation &amp; sub-tabs for Teachers, Parents, Students, Accountants &amp; Staff.</small>

              <div class="list-stack" style="gap: 8px;">
                <label class="list-item" style="cursor: pointer;"><span><strong>Daily Attendance &amp; Leave Queue</strong><small>Roll-call register &amp; absence alerts</small></span><input type="checkbox" bind:checked={siteForm.enableAttendance} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Academics, Marks &amp; Homework</strong><small>FA/SA grading, quizzes, diary &amp; report cards</small></span><input type="checkbox" bind:checked={siteForm.enableAcademics} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Timetable &amp; Exam Schedules</strong><small>Period grids &amp; exam dates</small></span><input type="checkbox" bind:checked={siteForm.enableTimetable} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Admissions &amp; Inquiry Pipeline</strong><small>Walk-in enquiries &amp; seat conversion</small></span><input type="checkbox" bind:checked={siteForm.enableAdmissions} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Fees, Receipts &amp; UPI (₹)</strong><small>Invoices, part-payments &amp; PDF receipts</small></span><input type="checkbox" bind:checked={siteForm.enableFees} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Online Payment / UPI QR Standee</strong><small>Show scannable UPI QR on fee counter &amp; receipts</small></span><input type="checkbox" bind:checked={siteForm.enableOnlinePay} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Payroll &amp; School Expenses</strong><small>Salary slips, expenses &amp; Tally CSV</small></span><input type="checkbox" bind:checked={siteForm.enablePayroll} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Reports &amp; UDISE+ Exports</strong><small>Analytics summaries &amp; official CSVs</small></span><input type="checkbox" bind:checked={siteForm.enableReports} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Hostel, Mess &amp; Canteen (₹)</strong><small>Rooms, beds, menus, OTP outpass &amp; visiting log</small></span><input type="checkbox" bind:checked={siteForm.enableHostel} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>School Bus Routes &amp; Delay SMS</strong><small>Hanamkonda/Kazipet route board &amp; delay alerts</small></span><input type="checkbox" bind:checked={siteForm.enableTransport} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Library Catalog &amp; Book Loans</strong><small>Issue/return tracking for students &amp; staff</small></span><input type="checkbox" bind:checked={siteForm.enableLibrary} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Bonafide &amp; Transfer Certificates</strong><small>Official PDF certificate generation</small></span><input type="checkbox" bind:checked={siteForm.enableCertificates} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Notices, Circulars &amp; Parent Alerts</strong><small>School broadcasts, SMS &amp; PTM scheduling</small></span><input type="checkbox" bind:checked={siteForm.enableNotices} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Telangana Operations Suite (/telangana)</strong><small>District calendar, SSC GPA &amp; audit trail</small></span><input type="checkbox" bind:checked={siteForm.enableTelanganaOps} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>SSC Hall-Ticket Fee-Clearance Gate</strong><small>Require ₹0 due or audited Principal override</small></span><input type="checkbox" bind:checked={siteForm.enableHallTicketGate} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>TS ePass Scholarship Tracker</strong><small>SC/ST/BC/Minority reimbursement pipeline</small></span><input type="checkbox" bind:checked={siteForm.enableEpass} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Parent Mobile OTP Login</strong><small>Allow parents to sign in via phone OTP</small></span><input type="checkbox" bind:checked={siteForm.enableParentOtp} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Safe Local AI Study &amp; Teaching Helper</strong><small>Enable PII-redacted on-server AI assistant</small></span><input type="checkbox" bind:checked={siteForm.enableAiHelper} /></label>
                <label class="list-item" style="cursor: pointer;"><span><strong>Bilingual EN / తెలుగు Switcher</strong><small>Allow users to toggle Telugu across UI</small></span><input type="checkbox" bind:checked={siteForm.enableMultilingual} /></label>
              </div>
            </div>

            <div class="chip-row" style="grid-column: 1 / -1;">
              <button class="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save All Website Changes Live →'}</button>
              <button class="btn btn-soft" type="button" onclick={resetToDefaultPreset}>Reset Defaults</button>
            </div>
          </form>
        </section>

        <section class="card">
          <div class="card-header"><h3>One-Click Campus Data &amp; Imports</h3></div>
          <div class="list">
            <div class="list-item">
              <div><strong>Telangana Classes 1–10 Curriculum Preset</strong><small>Activate FA-1 / SA-1 / SA-2 grading &amp; grade levels</small></div>
              <button class="btn btn-soft btn-sm" type="button" onclick={applyTelanganaPreset} disabled={saving}>Apply Preset</button>
            </div>
            <div class="list-item">
              <div><strong>Import Student Directory via CSV</strong><small>Bulk enroll students + parent phone numbers</small></div>
              <a class="btn btn-primary btn-sm" href={appHref('/students')}>Open Student CSV →</a>
            </div>
            <div class="list-item">
              <div><strong>Configure Class Fee Bands (₹)</strong><small>Upload Tuition, Bus &amp; Lab fee bands via CSV</small></div>
              <a class="btn btn-primary btn-sm" href={appHref('/finance?tab=struct')}>Open Fee Bands →</a>
            </div>
            <div class="list-item">
              <div><strong>Configure Payment Gateway Portal</strong><small>Connect Razorpay, PhonePe, Cashfree, Stripe or Direct UPI QR &amp; webhooks</small></div>
              <a class="btn btn-primary btn-sm" href={appHref('/finance?tab=payments')}>Open Payment Portal →</a>
            </div>
            <div class="list-item">
              <div><strong>Upload School Documents &amp; Templates</strong><small>Add admission forms, syllabus PDFs &amp; circulars</small></div>
              <a class="btn btn-soft btn-sm" href={appHref('/schoolinfo?tab=docs')}>Open Document Vault →</a>
            </div>
          </div>
        </section>
      </div>
    {:else if tab === 'tenants' && isPrincipal}
      <div class="two-col">
        <section class="card">
          <div class="card-header"><h3>Active SaaS School Tenants</h3><span class="badge info">Active: {activeTid}</span></div>
          <div class="list">
            {#each tenants as t}
              <div class="list-item">
                <div>
                  <strong>{t.schoolName}</strong> <code>{t.id}</code>
                  <small>{t.city}, {t.state} · {t.board} · UDISE: {t.udiseCode}</small>
                </div>
                <button
                  class={`btn btn-sm ${activeTid === t.id ? 'btn-primary' : 'btn-soft'}`}
                  type="button"
                  onclick={() => switchTenant(t.id)}
                >
                  {activeTid === t.id ? '✓ Active Workspace' : 'Switch Here'}
                </button>
              </div>
            {/each}
          </div>
        </section>

        <section class="card">
          <div class="card-header"><h3>Provision New School Tenant</h3></div>
          <form onsubmit={createTenantBranch} class="list">
            <label class="field">Tenant Code (e.g. TS-KNR-03)<input required bind:value={newTenant.id} placeholder="TS-KNR-03" /></label>
            <label class="field">School Name<input required bind:value={newTenant.schoolName} placeholder="Kakatiya Vidya Niketan" /></label>
            <div class="form-row">
              <label class="field">City<input required bind:value={newTenant.city} /></label>
              <label class="field">UDISE+ Code<input bind:value={newTenant.udiseCode} placeholder="36080100211" /></label>
            </div>
            <label class="field">Board<select bind:value={newTenant.board}><option>Telangana SSC / CBSE</option><option>CBSE (Classes 1-10)</option><option>Telangana State Board (SSC)</option></select></label>
            <button class="btn btn-primary" type="submit" disabled={saving}>Create School &amp; Seed Principal Login</button>
          </form>
        </section>
      </div>
    {/if}
  {/snippet}
</SchoolShell>

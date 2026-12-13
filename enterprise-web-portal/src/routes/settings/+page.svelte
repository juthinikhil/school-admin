<script lang="ts">
  import { page } from '$app/state';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Avatar from '#lib/components/Avatar.svelte';
  import {
    apiFetch,
    appHref,
    applyTheme,
    canAccess,
    getActiveTenantId,
    getChildIds,
    getTheme,
    refreshTenantBranding,
    setActiveTenantId,
    setSession,
    showToast,
    tenantState,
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
  let tenants = $state<TenantConfig[]>([]);
  let activeUser = $state<UserProfile | null>(null);
  let activeTid = $state(getActiveTenantId());
  let newTenant = $state({ id: '', schoolName: '', city: 'Hyderabad', board: 'CBSE (Classes 1-10)', udiseCode: '' });

  $effect(() => {
    const t = page.url.searchParams.get('tab');
    if (t === 'profile' || t === 'setup' || t === 'tenants') tab = t;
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
    }
    if (user.role === 'Principal') {
      try {
        const res = await apiFetch<{ tenants: TenantConfig[]; activeTenantId?: string }>('/api/auth/tenants');
        tenants = res.tenants || [];
      } catch {}
    }
  }

  async function saveSchoolBranding(e: Event) {
    e.preventDefault();
    saving = true;
    try {
      await apiFetch('/api/auth/tenants/current', {
        method: 'PUT',
        body: JSON.stringify({ ...brandForm, setupCompleted: true })
      });
      await refreshTenantBranding();
      showToast('School branding & academic details saved');
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      saving = false;
    }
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
        <button type="button" class={`tab-btn ${tab === 'profile' ? 'active' : ''}`} onclick={() => (tab = 'profile')}>Profile &amp; Security</button>
        <button type="button" class={`tab-btn ${tab === 'setup' ? 'active' : ''}`} onclick={() => (tab = 'setup')}>School Setup Wizard</button>
        <button type="button" class={`tab-btn ${tab === 'tenants' ? 'active' : ''}`} onclick={() => (tab = 'tenants')}>Multi-School Branches ({tenants.length || 1})</button>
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
            <button type="button" class={`chip ${theme === 'light' ? 'active' : ''}`} onclick={() => toggleTheme('light')}>☀ Light Paper</button>
            <button type="button" class={`chip ${theme === 'dark' ? 'active' : ''}`} onclick={() => toggleTheme('dark')}>☾ Dark Ink</button>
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
            <div><h3>Step 1 · School Branding &amp; UDISE+ Identity</h3><small>Displayed across headers, PDF report cards, and fee receipts</small></div>
            <span class={`badge ${tenantState.value.setupCompleted ? 'good' : 'warn'}`}>{tenantState.value.setupCompleted ? 'Setup Complete' : 'Pending'}</span>
          </div>
          <form onsubmit={saveSchoolBranding} class="form-grid">
            <label class="field" style="grid-column: 1 / -1;">School Name<input required bind:value={brandForm.schoolName} /></label>
            <label class="field">Board<select bind:value={brandForm.board}><option>Telangana SSC / CBSE</option><option>Telangana State Board (SSC)</option><option>CBSE (Classes 1-10)</option></select></label>
            <label class="field">Academic Year<input required bind:value={brandForm.academicYear} /></label>
            <label class="field">UDISE+ Code<input bind:value={brandForm.udiseCode} /></label>
            <label class="field">City / Town<input bind:value={brandForm.city} /></label>
            <label class="field">Office Phone<input bind:value={brandForm.phone} /></label>
            <label class="field">Fee Receipt Prefix<input bind:value={brandForm.feePrefix} /></label>
            <div style="grid-column: 1 / -1;"><button class="btn btn-primary" type="submit" disabled={saving}>Save Branding &amp; Complete Step 1</button></div>
          </form>
        </section>

        <section class="card">
          <div class="card-header"><h3>Step 2 &amp; 3 · One-Click Structure &amp; Data Import</h3></div>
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

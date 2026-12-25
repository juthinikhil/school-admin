<script lang="ts">
  import { readTabParam, selectTab } from '#lib/tabs.svelte';
  import {
    Building2,
    CheckCircle2,
    Clock,
    FileSpreadsheet,
    Plus,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    Upload,
    Users
  } from '@lucide/svelte';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import {
    apiFetch,
    getActiveTenantId,
    refreshTenantBranding,
    setActiveTenantId,
    showToast,
    type TenantConfig,
    type UserProfile
  } from '#lib/school.svelte';

  type AdminTab = 'branches' | 'setup' | 'people' | 'audit';

  interface BranchRecord extends TenantConfig {
    branchCode?: string | null;
    principalUsername?: string | null;
    address?: string | null;
    active?: boolean;
    createdAt?: string;
  }

  interface SetupStep {
    key: string;
    label: string;
    done: boolean;
  }

  interface SetupProgress {
    branch: BranchRecord;
    counts: Record<string, number>;
    steps: SetupStep[];
    completed: number;
    total: number;
    percent: number;
  }

  interface AuditLog {
    id?: number;
    username: string;
    role: string;
    action: string;
    createdAt: string;
  }

  interface CsvImportError {
    row: string;
    error: string;
  }

  interface CsvImportResult {
    dryRun: boolean;
    createdCount: number;
    skippedCount: number;
    errorCount: number;
    errors: CsvImportError[];
    skipped?: { username: string; reason: string }[];
  }

  const ALL_ADMIN_ROLES = ['Admin', 'Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'] as const;

  let tab = $state<AdminTab>('branches');
  let loading = $state(true);
  let loadError = $state('');
  let activeTid = $state(getActiveTenantId());

  // Branches state
  let branches = $state<BranchRecord[]>([]);
  let createForm = $state({
    id: '',
    schoolName: '',
    city: 'Hyderabad',
    board: 'Telangana SSC / CBSE',
    academicYear: '2026-27',
    feePrefix: 'RCPT'
  });
  let creatingBranch = $state(false);
  let assignForms = $state<Record<string, { username: string; fullName: string }>>({});
  let busyBranchId = $state('');

  // Setup progress state
  let selectedBranchId = $state('');
  let setupLoading = $state(false);
  let setupError = $state('');
  let setupData = $state<SetupProgress | null>(null);

  // People & Roles state
  let users = $state<UserProfile[]>([]);
  let peopleLoading = $state(false);
  let peopleSearch = $state('');
  let peopleRoleFilter = $state('');
  let busyUserId = $state<number | null>(null);
  let csvText = $state('');
  let csvBusy = $state<'dry' | 'import' | ''>('');
  let csvResult = $state<CsvImportResult | null>(null);

  // Audit state
  let auditLogs = $state<AuditLog[]>([]);
  let auditLoading = $state(false);
  let auditFilter = $state('');

  $effect(() => {
    const t = readTabParam<AdminTab>(['branches', 'setup', 'people', 'audit']);
    if (t) tab = t;
  });

  function isAdmin(u: UserProfile | null): boolean {
    return Boolean(u && (u.role as string) === 'Admin');
  }

  function getAssignForm(id: string): { username: string; fullName: string } {
    return assignForms[id] || { username: '', fullName: '' };
  }

  function formatDateTime(raw?: string): string {
    if (!raw) return '—';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function roleBadgeClass(role: string): string {
    if (role === 'Admin' || role === 'Principal') return 'good';
    if (role === 'Accountant' || role === 'Staff') return 'warn';
    if (role === 'Teacher') return 'info';
    return '';
  }

  async function loadBranches() {
    const res = await apiFetch<{ tenants: BranchRecord[]; activeTenantId?: string }>('/api/auth/tenants');
    branches = res.tenants || [];
    const nextAssign: Record<string, { username: string; fullName: string }> = { ...assignForms };
    for (const b of branches) {
      if (!nextAssign[b.id]) {
        nextAssign[b.id] = { username: '', fullName: '' };
      }
    }
    assignForms = nextAssign;
    if (!selectedBranchId && branches[0]) {
      selectedBranchId = branches.find((b) => b.id === activeTid)?.id || branches[0].id;
    }
  }

  async function loadSetup(branchId = selectedBranchId) {
    if (!branchId) return;
    setupLoading = true;
    setupError = '';
    try {
      setupData = await apiFetch<SetupProgress>(`/api/auth/tenants/${encodeURIComponent(branchId)}/setup`);
    } catch (err: any) {
      setupError = err?.message || 'Could not load setup progress';
      showToast(setupError, true);
    } finally {
      setupLoading = false;
    }
  }

  async function loadUsers() {
    peopleLoading = true;
    try {
      const res = await apiFetch<{ users: UserProfile[] }>('/api/auth/users');
      users = res.users || [];
    } catch (err: any) {
      showToast(err?.message || 'Could not load users', true);
    } finally {
      peopleLoading = false;
    }
  }

  async function loadAudit() {
    auditLoading = true;
    try {
      const res = await apiFetch<{ logs: AuditLog[] }>('/api/auth/audit');
      auditLogs = res.logs || [];
    } catch (err: any) {
      showToast(err?.message || 'Could not load audit logs', true);
    } finally {
      auditLoading = false;
    }
  }

  async function loadAll(u: UserProfile) {
    if (!isAdmin(u)) {
      loading = false;
      return;
    }
    loading = true;
    loadError = '';
    activeTid = getActiveTenantId();
    try {
      await Promise.all([loadBranches(), loadUsers(), loadAudit()]);
      if (selectedBranchId) {
        await loadSetup(selectedBranchId);
      }
    } catch (err: any) {
      loadError = err?.message || 'Could not load admin console data';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  async function switchBranch(id: string) {
    try {
      setActiveTenantId(id);
      activeTid = id;
      await refreshTenantBranding();
      showToast(`Switched active branch to ${id}`);
      await loadUsers();
    } catch (err: any) {
      showToast(err?.message || 'Could not switch branch', true);
    }
  }

  async function handleCreateBranch(e: Event) {
    e.preventDefault();
    if (!createForm.id.trim() || !createForm.schoolName.trim()) {
      showToast('Branch ID and school name are required', true);
      return;
    }
    creatingBranch = true;
    try {
      const res = await apiFetch<{ tenant: BranchRecord; seededPrincipalUsername?: string }>('/api/auth/tenants', {
        method: 'POST',
        body: JSON.stringify({
          id: createForm.id.trim(),
          schoolName: createForm.schoolName.trim(),
          city: createForm.city.trim(),
          board: createForm.board.trim(),
          academicYear: createForm.academicYear.trim(),
          feePrefix: createForm.feePrefix.trim()
        })
      });
      showToast(
        `Created ${res.tenant?.schoolName || createForm.schoolName}${res.seededPrincipalUsername ? ` (Principal: ${res.seededPrincipalUsername})` : ''}`
      );
      createForm = {
        id: '',
        schoolName: '',
        city: 'Hyderabad',
        board: 'Telangana SSC / CBSE',
        academicYear: '2026-27',
        feePrefix: 'RCPT'
      };
      await loadBranches();
    } catch (err: any) {
      showToast(err?.message || 'Failed to create branch', true);
    } finally {
      creatingBranch = false;
    }
  }

  async function handleAssignPrincipal(e: Event, branchId: string) {
    e.preventDefault();
    const form = getAssignForm(branchId);
    if (!form.username.trim()) {
      showToast('Enter a principal username', true);
      return;
    }
    busyBranchId = branchId;
    try {
      const res = await apiFetch<{ branchId: string; principalUsername: string }>(
        `/api/auth/tenants/${encodeURIComponent(branchId)}/assign-principal`,
        {
          method: 'POST',
          body: JSON.stringify({
            username: form.username.trim().toLowerCase(),
            fullName: form.fullName.trim()
          })
        }
      );
      assignForms[branchId] = { username: '', fullName: '' };
      showToast(`Assigned ${res.principalUsername} as Principal for ${res.branchId}`);
      await Promise.all([loadBranches(), loadAudit()]);
      if (selectedBranchId === branchId) await loadSetup(branchId);
    } catch (err: any) {
      showToast(err?.message || 'Failed to assign principal', true);
    } finally {
      busyBranchId = '';
    }
  }

  async function handleDeactivateBranch(branch: BranchRecord) {
    if (branch.id === 'TS-WARANGAL-01') {
      showToast('Primary demo branch cannot be deactivated', true);
      return;
    }
    const ok = window.confirm(`Deactivate branch "${branch.schoolName}" (${branch.id})?`);
    if (!ok) return;
    busyBranchId = branch.id;
    try {
      await apiFetch(`/api/auth/tenants/${encodeURIComponent(branch.id)}`, { method: 'DELETE' });
      showToast(`Deactivated branch ${branch.id}`);
      await Promise.all([loadBranches(), loadAudit()]);
    } catch (err: any) {
      showToast(err?.message || 'Failed to deactivate branch', true);
    } finally {
      busyBranchId = '';
    }
  }

  async function handleRoleChange(userRow: UserProfile, nextRole: string) {
    if (nextRole === (userRow.role as string)) return;
    busyUserId = userRow.id;
    try {
      await apiFetch(`/api/auth/users/${encodeURIComponent(String(userRow.id))}/role`, {
        method: 'PUT',
        body: JSON.stringify({ role: nextRole })
      });
      showToast(`Updated ${userRow.username} role to ${nextRole}`);
      await Promise.all([loadUsers(), loadAudit()]);
      if (selectedBranchId) await loadSetup(selectedBranchId);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update role', true);
    } finally {
      busyUserId = null;
    }
  }

  async function runCsvImport(dryRun: boolean) {
    if (!csvText.trim()) {
      showToast('Paste CSV rows before running import', true);
      return;
    }
    csvBusy = dryRun ? 'dry' : 'import';
    try {
      const res = await apiFetch<CsvImportResult>('/api/auth/users/import', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText, dryRun })
      });
      csvResult = res;
      showToast(
        dryRun
          ? `Dry run complete: ${res.createdCount} valid, ${res.errorCount} errors`
          : `Import complete: ${res.createdCount} created, ${res.skippedCount} skipped, ${res.errorCount} errors`,
        res.errorCount > 0 && res.createdCount === 0
      );
      if (!dryRun) {
        await Promise.all([loadUsers(), loadAudit()]);
        if (selectedBranchId) await loadSetup(selectedBranchId);
      }
    } catch (err: any) {
      showToast(err?.message || 'CSV import failed', true);
    } finally {
      csvBusy = '';
    }
  }

  const activeBranchCount = $derived(branches.filter((b) => b.active !== false).length);
  const setupDoneCount = $derived(branches.filter((b) => b.setupCompleted).length);
  const assignedPrincipalCount = $derived(branches.filter((b) => Boolean(b.principalUsername)).length);

  const filteredUsers = $derived.by(() => {
    const q = peopleSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (peopleRoleFilter && (u.role as string) !== peopleRoleFilter) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        (u.fullName || '').toLowerCase().includes(q) ||
        (u.grade || '').toLowerCase().includes(q) ||
        (u.tenantId || '').toLowerCase().includes(q)
      );
    });
  });

  const filteredAudit = $derived.by(() => {
    const q = auditFilter.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.username.toLowerCase().includes(q) ||
        l.role.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q)
    );
  });

  const roleCountEntries = $derived.by(() => {
    const counts = setupData?.counts || {};
    const ordered: string[] = [...ALL_ADMIN_ROLES];
    for (const k of Object.keys(counts)) {
      if (!ordered.includes(k)) ordered.push(k);
    }
    return ordered.map((role) => ({ role, count: Number(counts[role] || 0) }));
  });
</script>

<SchoolShell
  title="Admin Console"
  eyebrow="Group Branches · Onboarding Progress · Roles &amp; Audit"
  allowedRoles={['Admin']}
  onUser={loadAll}
>
  {#snippet children(user)}
    {#if !isAdmin(user)}
      <section class="card" style="text-align: center; padding: 36px 24px;" role="alert">
        <div style="display: inline-flex; padding: 12px; border-radius: var(--radius); background: var(--danger-bg); color: var(--danger); margin-bottom: 12px;">
          <ShieldAlert size={24} />
        </div>
        <h2 style="margin: 0 0 6px;">Admin access only</h2>
        <p style="margin: 0 auto; max-width: 48ch; color: var(--muted);">
          This console is restricted to group-level <strong>Admin</strong> accounts. Your current role is
          <span class="badge info">{user.role}</span>. Contact your group administrator if you need branch provisioning access.
        </p>
      </section>
    {:else}
      {#if loadError && !loading}
        <ErrorState message={loadError} onRetry={() => loadAll(user)} />
      {/if}

      <div class="tabs" role="tablist" aria-label="Admin Console sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'branches'}
          class={`tab-btn ${tab === 'branches' ? 'active' : ''}`}
          onclick={() => selectTab('branches', 'branches')}
        >
          <Building2 size={14} style="vertical-align: -2px; margin-right: 5px;" />
          Branches ({branches.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'setup'}
          class={`tab-btn ${tab === 'setup' ? 'active' : ''}`}
          onclick={() => {
            selectTab('setup', 'branches');
            if (selectedBranchId && !setupData) loadSetup(selectedBranchId);
          }}
        >
          <CheckCircle2 size={14} style="vertical-align: -2px; margin-right: 5px;" />
          Setup Progress
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'people'}
          class={`tab-btn ${tab === 'people' ? 'active' : ''}`}
          onclick={() => selectTab('people', 'branches')}
        >
          <Users size={14} style="vertical-align: -2px; margin-right: 5px;" />
          People &amp; Roles ({users.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'audit'}
          class={`tab-btn ${tab === 'audit' ? 'active' : ''}`}
          onclick={() => selectTab('audit', 'branches')}
        >
          <ShieldCheck size={14} style="vertical-align: -2px; margin-right: 5px;" />
          Audit ({auditLogs.length})
        </button>
      </div>

      {#if loading}
        <div class="dash-grid">
          <div class="card dash-6">
            <div class="skeleton" style="width: 48%; height: 18px; margin-bottom: 12px;"></div>
            <div class="skeleton" style="width: 82%; height: 14px; margin-bottom: 8px;"></div>
            <div class="skeleton" style="width: 65%; height: 14px;"></div>
          </div>
          <div class="card dash-6">
            <div class="skeleton" style="width: 42%; height: 18px; margin-bottom: 12px;"></div>
            <div class="skeleton" style="width: 78%; height: 14px; margin-bottom: 8px;"></div>
            <div class="skeleton" style="width: 60%; height: 14px;"></div>
          </div>
        </div>
      {:else}
        {#key tab}
          <div class="tab-stage">
            {#if tab === 'branches'}
              <section class="dash-grid" style="margin-bottom: 16px;">
                <div class="stat-tile dash-3">
                  <div class="stat-label"><Building2 size={14} /> Total Branches</div>
                  <div class="stat-value">{branches.length}</div>
                  <div class="stat-foot">
                    <span class="delta up">{activeBranchCount} active</span>
                  </div>
                </div>
                <div class="stat-tile dash-3">
                  <div class="stat-label"><CheckCircle2 size={14} /> Setup Completed</div>
                  <div class="stat-value">{setupDoneCount}/{branches.length || 0}</div>
                  <div class="stat-foot">
                    <span class={`delta ${branches.length && setupDoneCount === branches.length ? 'up' : 'flat'}`}>
                      {branches.length ? Math.round((setupDoneCount / branches.length) * 100) : 0}% ready
                    </span>
                  </div>
                </div>
                <div class="stat-tile dash-3">
                  <div class="stat-label"><Users size={14} /> Principals Assigned</div>
                  <div class="stat-value">{assignedPrincipalCount}</div>
                  <div class="stat-foot">
                    <span class={`delta ${assignedPrincipalCount < activeBranchCount ? 'down' : 'up'}`}>
                      {activeBranchCount - assignedPrincipalCount > 0
                        ? `${activeBranchCount - assignedPrincipalCount} pending`
                        : 'All covered'}
                    </span>
                  </div>
                </div>
                <div class="stat-tile dash-3">
                  <div class="stat-label"><ShieldCheck size={14} /> Active Workspace</div>
                  <div class="stat-value" style="font-size: 1.25rem; word-break: break-all;">{activeTid}</div>
                  <div class="stat-foot">
                    <span class="delta flat">Current tenant</span>
                  </div>
                </div>
              </section>

              <div class="section-title">
                <h2>School Branches</h2>
                <small>Switch context, assign a principal, or deactivate non-primary branches.</small>
              </div>

              {#if branches.length}
                <div class="dash-grid" style="margin-bottom: 18px;">
                  {#each branches as b (b.id)}
                    {@const isActiveWorkspace = activeTid === b.id}
                    {@const isEnabled = b.active !== false}
                    <article class="card dash-6" style="display: flex; flex-direction: column; gap: 12px;">
                      <div class="card-header" style="margin-bottom: 0; align-items: flex-start;">
                        <div>
                          <h3 style="margin: 0 0 4px;">{b.schoolName}</h3>
                          <small class="mono" style="color: var(--muted);">
                            {b.id}{b.branchCode ? ` · ${b.branchCode}` : ''}
                          </small>
                        </div>
                        <div class="chip-row" style="justify-content: flex-end;">
                          <span class={`badge ${isEnabled ? 'good' : 'bad'}`}>
                            {isEnabled ? 'Active' : 'Inactive'}
                          </span>
                          <span class={`badge ${b.setupCompleted ? 'good' : 'warn'}`}>
                            {b.setupCompleted ? 'Setup Done' : 'Pending'}
                          </span>
                        </div>
                      </div>

                      <div class="chip-row">
                        <span class="badge info">{b.city || '—'}</span>
                        <span class="badge">{b.board || '—'}</span>
                        <span class="badge">{b.academicYear || '2026-27'}</span>
                      </div>

                      <div class="soft-panel" style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
                        <div>
                          <small style="display: block; color: var(--muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em;">Assigned Principal</small>
                          {#if b.principalUsername}
                            <strong class="mono">{b.principalUsername}</strong>
                          {:else}
                            <span class="invoice-pill pending">Unassigned</span>
                          {/if}
                        </div>
                        <div class="chip-row">
                          <button
                            type="button"
                            class={`btn btn-sm ${isActiveWorkspace ? 'btn-primary' : 'btn-soft'}`}
                            onclick={() => switchBranch(b.id)}
                          >
                            {isActiveWorkspace ? 'Active branch' : 'Switch to branch'}
                          </button>
                          <button
                            type="button"
                            class="btn btn-sm"
                            onclick={() => {
                              selectedBranchId = b.id;
                              selectTab('setup', 'branches');
                              loadSetup(b.id);
                            }}
                          >
                            Setup
                          </button>
                          <button
                            type="button"
                            class="btn btn-danger btn-sm"
                            disabled={busyBranchId === b.id || !isEnabled || b.id === 'TS-WARANGAL-01'}
                            title={b.id === 'TS-WARANGAL-01' ? 'Primary demo branch cannot be deactivated' : 'Deactivate branch'}
                            onclick={() => handleDeactivateBranch(b)}
                          >
                            <Trash2 size={13} /> Deactivate
                          </button>
                        </div>
                      </div>

                      {#if assignForms[b.id]}
                        <form
                          onsubmit={(e) => handleAssignPrincipal(e, b.id)}
                          style="display: flex; flex-direction: column; gap: 8px; padding-top: 8px; border-top: 1px solid var(--border);"
                        >
                          <small style="font-weight: 600; color: var(--text-strong);">Assign principal</small>
                          <div class="form-row">
                            <label class="field">
                              Username
                              <input
                                required
                                placeholder="e.g. principal.hyd"
                                bind:value={assignForms[b.id].username}
                              />
                            </label>
                            <label class="field">
                              Full name (optional)
                              <input
                                placeholder="e.g. Smt. Kavitha Rao"
                                bind:value={assignForms[b.id].fullName}
                              />
                            </label>
                          </div>
                          <div>
                            <button
                              type="submit"
                              class="btn btn-soft btn-sm"
                              disabled={busyBranchId === b.id}
                            >
                              {busyBranchId === b.id ? 'Assigning…' : 'Assign Principal'}
                            </button>
                          </div>
                        </form>
                      {/if}
                    </article>
                  {/each}
                </div>
              {:else}
                <EmptyState title="No branches configured" hint="Create your first school branch using the form below." />
              {/if}

              <section class="card" style="margin-top: 16px;">
                <div class="card-header">
                  <div>
                    <h3 style="margin: 0;">Create branch</h3>
                    <small style="color: var(--muted);">Provisions a new tenant workspace and seeds its initial Principal login.</small>
                  </div>
                  <span class="badge info"><Plus size={12} style="vertical-align: -1px;" /> New Tenant</span>
                </div>
                <form class="form-grid" onsubmit={handleCreateBranch}>
                  <label class="field">
                    Branch ID
                    <input required placeholder="TS-KNR-03" bind:value={createForm.id} />
                  </label>
                  <label class="field">
                    School Name
                    <input required placeholder="Kakatiya Vidya Niketan" bind:value={createForm.schoolName} />
                  </label>
                  <label class="field">
                    City
                    <input required placeholder="Karimnagar" bind:value={createForm.city} />
                  </label>
                  <label class="field">
                    Board
                    <input required placeholder="CBSE (Classes 1-10)" bind:value={createForm.board} />
                  </label>
                  <label class="field">
                    Academic Year
                    <input required placeholder="2026-27" bind:value={createForm.academicYear} />
                  </label>
                  <label class="field">
                    Fee Prefix
                    <input required placeholder="KVN" bind:value={createForm.feePrefix} />
                  </label>
                  <div style="grid-column: 1 / -1; display: flex; justify-content: flex-end;">
                    <button type="submit" class="btn btn-primary" disabled={creatingBranch}>
                      <Plus size={15} /> {creatingBranch ? 'Creating…' : 'Create Branch'}
                    </button>
                  </div>
                </form>
              </section>

            {:else if tab === 'setup'}
              <section class="card" style="margin-bottom: 16px;">
                <div class="card-header" style="margin-bottom: 0;">
                  <div>
                    <h3 style="margin: 0;">Branch Setup Progress</h3>
                    <small style="color: var(--muted);">Select a branch to inspect onboarding completion and role headcount.</small>
                  </div>
                  <div class="chip-row">
                    <label class="field" style="min-width: 240px;">
                      Branch
                      <select
                        bind:value={selectedBranchId}
                        onchange={() => loadSetup(selectedBranchId)}
                      >
                        {#each branches as b (b.id)}
                          <option value={b.id}>{b.schoolName} ({b.id})</option>
                        {/each}
                      </select>
                    </label>
                    <button
                      type="button"
                      class="btn btn-soft btn-sm"
                      disabled={setupLoading || !selectedBranchId}
                      onclick={() => loadSetup(selectedBranchId)}
                      style="align-self: flex-end;"
                    >
                      <RefreshCw size={13} /> Refresh
                    </button>
                  </div>
                </div>
              </section>

              {#if setupError && !setupLoading}
                <ErrorState message={setupError} onRetry={() => loadSetup(selectedBranchId)} />
              {:else if setupLoading}
                <div class="dash-grid">
                  <div class="card dash-4"><div class="skeleton" style="height: 84px;"></div></div>
                  <div class="card dash-8"><div class="skeleton" style="height: 84px;"></div></div>
                </div>
              {:else if setupData}
                <div class="dash-grid" style="margin-bottom: 16px;">
                  <div class="stat-tile dash-4">
                    <div class="stat-label">Onboarding Completion</div>
                    <div class="stat-value">{setupData.percent}%</div>
                    <div class="meter" aria-label={`Setup completion ${setupData.percent}%`}>
                      <i style:width={`${Math.max(0, Math.min(100, setupData.percent))}%`}></i>
                    </div>
                    <div class="stat-foot">
                      <span class={`delta ${setupData.percent >= 80 ? 'up' : setupData.percent >= 40 ? 'flat' : 'down'}`}>
                        {setupData.completed} of {setupData.total} steps done
                      </span>
                      <small class="mono" style="color: var(--muted);">{setupData.branch?.id}</small>
                    </div>
                  </div>

                  <div class="card dash-8">
                    <div class="card-header">
                      <h3 style="margin: 0;">Checklist Steps</h3>
                      <span class={`badge ${setupData.completed === setupData.total ? 'good' : 'warn'}`}>
                        {setupData.completed}/{setupData.total} complete
                      </span>
                    </div>
                    <div class="list">
                      {#each setupData.steps as step (step.key)}
                        <div class="list-item">
                          <span style="display: inline-flex; align-items: center; gap: 8px;">
                            {#if step.done}
                              <CheckCircle2 size={16} style="color: var(--success);" />
                            {:else}
                              <Clock size={16} style="color: var(--muted);" />
                            {/if}
                            <strong style="color: var(--text-strong);">{step.label}</strong>
                          </span>
                          <span class={`badge ${step.done ? 'good' : ''}`}>
                            {step.done ? 'done' : 'pending'}
                          </span>
                        </div>
                      {/each}
                    </div>
                  </div>
                </div>

                <div class="section-title">
                  <h2>Role Headcount</h2>
                  <small>Accounts provisioned in {setupData.branch?.schoolName || selectedBranchId}</small>
                </div>
                <section class="kpi-grid">
                  {#each roleCountEntries as item (item.role)}
                    <div class="kpi-card">
                      <div class="kpi-label">{item.role}</div>
                      <div class="kpi-value">{item.count}</div>
                      <div class="kpi-sub">
                        <span class={`badge ${item.count > 0 ? roleBadgeClass(item.role) : ''}`}>
                          {item.count > 0 ? 'Active' : 'None yet'}
                        </span>
                      </div>
                    </div>
                  {/each}
                </section>
              {:else}
                <EmptyState title="Select a branch" hint="Choose a branch above to review its setup checklist." />
              {/if}

            {:else if tab === 'people'}
              <section class="card" style="margin-bottom: 16px;">
                <div class="card-header">
                  <div>
                    <h3 style="margin: 0;">People &amp; Roles</h3>
                    <small style="color: var(--muted);">Directory for active tenant <code class="mono">{activeTid}</code>. Change roles inline.</small>
                  </div>
                  <div class="chip-row">
                    <button type="button" class="btn btn-soft btn-sm" disabled={peopleLoading} onclick={loadUsers}>
                      <RefreshCw size={13} /> Refresh
                    </button>
                  </div>
                </div>

                <div class="form-row" style="margin-bottom: 12px; align-items: flex-end;">
                  <label class="field">
                    Search directory
                    <input placeholder="Username, full name, grade, tenant…" bind:value={peopleSearch} />
                  </label>
                  <div class="chip-row" style="flex-wrap: wrap;">
                    <button
                      type="button"
                      class={`chip ${peopleRoleFilter === '' ? 'active' : ''}`}
                      onclick={() => (peopleRoleFilter = '')}
                    >
                      All ({users.length})
                    </button>
                    {#each ALL_ADMIN_ROLES as r}
                      <button
                        type="button"
                        class={`chip ${peopleRoleFilter === r ? 'active' : ''}`}
                        onclick={() => (peopleRoleFilter = peopleRoleFilter === r ? '' : r)}
                      >
                        {r}
                      </button>
                    {/each}
                  </div>
                </div>

                {#if peopleLoading}
                  <div class="skeleton" style="height: 160px;"></div>
                {:else if filteredUsers.length}
                  <div class="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Username</th>
                          <th>Full Name</th>
                          <th>Role</th>
                          <th>Grade</th>
                          <th>Tenant</th>
                        </tr>
                      </thead>
                      <tbody>
                        {#each filteredUsers as u (u.id)}
                          <tr>
                            <td><code class="mono">{u.username}</code></td>
                            <td>
                              <strong>{u.fullName}</strong>
                              {#if u.email}<br /><small style="color: var(--muted);">{u.email}</small>{/if}
                            </td>
                            <td>
                              <select
                                value={u.role}
                                disabled={busyUserId === u.id}
                                aria-label={`Role for ${u.username}`}
                                onchange={(e) => handleRoleChange(u, (e.target as HTMLSelectElement).value)}
                                style="min-width: 132px; padding: 5px 8px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--surface-subtle);"
                              >
                                {#each ALL_ADMIN_ROLES as r}
                                  <option value={r}>{r}</option>
                                {/each}
                              </select>
                            </td>
                            <td><small>{u.grade || '—'}</small></td>
                            <td><span class="badge">{u.tenantId || activeTid}</span></td>
                          </tr>
                        {/each}
                      </tbody>
                    </table>
                  </div>
                {:else}
                  <EmptyState title="No matching users" hint="Adjust the search or role filter, or import accounts below." />
                {/if}
              </section>

              <section class="card">
                <div class="card-header">
                  <div>
                    <h3 style="margin: 0;">CSV Bulk Import</h3>
                    <small style="color: var(--muted);">
                      Sample header: <code class="mono">username,fullName,role,grade,section,email,guardianPhone</code>
                    </small>
                  </div>
                  <span class="badge info"><FileSpreadsheet size={12} style="vertical-align: -1px;" /> Dry run supported</span>
                </div>

                <div class="list">
                  <label class="field">
                    CSV Content
                    <textarea
                      rows={6}
                      class="mono"
                      placeholder={'username,fullName,role,grade,section,email,guardianPhone\narjun.9a,Arjun Rao,Student,Class 9,A,arjun@school.edu,+919849011223\nsunita.t,Sunita Nair,Teacher,Class 9,A,sunita@school.edu,+919849044556'}
                      bind:value={csvText}
                    ></textarea>
                  </label>
                  <div class="chip-row">
                    <button
                      type="button"
                      class="btn btn-soft"
                      disabled={csvBusy !== ''}
                      onclick={() => runCsvImport(true)}
                    >
                      {csvBusy === 'dry' ? 'Validating…' : 'Dry run'}
                    </button>
                    <button
                      type="button"
                      class="btn btn-primary"
                      disabled={csvBusy !== ''}
                      onclick={() => runCsvImport(false)}
                    >
                      <Upload size={14} /> {csvBusy === 'import' ? 'Importing…' : 'Import'}
                    </button>
                  </div>
                </div>

                {#if csvResult}
                  <div class="soft-panel" style="margin-top: 14px;">
                    <div class="card-header" style="margin-bottom: 10px;">
                      <strong style="color: var(--text-strong);">
                        {csvResult.dryRun ? 'Dry Run Preview' : 'Import Summary'}
                      </strong>
                      <div class="chip-row">
                        <span class="invoice-pill paid">Created: {csvResult.createdCount}</span>
                        <span class="invoice-pill pending">Skipped: {csvResult.skippedCount}</span>
                        <span class={`invoice-pill ${csvResult.errorCount > 0 ? 'overdue' : 'partial'}`}>
                          Errors: {csvResult.errorCount}
                        </span>
                      </div>
                    </div>

                    {#if csvResult.errors?.length}
                      <div class="table-wrap">
                        <table>
                          <thead><tr><th>Row</th><th>Error</th></tr></thead>
                          <tbody>
                            {#each csvResult.errors as er}
                              <tr>
                                <td><code class="mono">{er.row}</code></td>
                                <td style="color: var(--danger);">{er.error}</td>
                              </tr>
                            {/each}
                          </tbody>
                        </table>
                      </div>
                    {:else}
                      <small style="color: var(--success);">No validation errors reported.</small>
                    {/if}
                  </div>
                {/if}
              </section>

            {:else if tab === 'audit'}
              <section class="card">
                <div class="card-header">
                  <div>
                    <h3 style="margin: 0;">Authentication &amp; Admin Audit Log</h3>
                    <small style="color: var(--muted);">Recent sign-ins, branch changes, role updates, and imports.</small>
                  </div>
                  <div class="chip-row">
                    <input
                      placeholder="Filter username, role, action…"
                      bind:value={auditFilter}
                      style="padding: 6px 10px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--surface-subtle); min-width: 210px;"
                    />
                    <button type="button" class="btn btn-soft btn-sm" disabled={auditLoading} onclick={loadAudit}>
                      <RefreshCw size={13} /> Refresh
                    </button>
                  </div>
                </div>

                {#if auditLoading}
                  <div class="skeleton" style="height: 180px;"></div>
                {:else if filteredAudit.length}
                  <div class="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Timestamp</th>
                          <th>Username</th>
                          <th>Role</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {#each filteredAudit as log, idx (`${log.id ?? idx}-${log.createdAt}`)}
                          <tr>
                            <td><small class="mono">{formatDateTime(log.createdAt)}</small></td>
                            <td><code class="mono">{log.username}</code></td>
                            <td><span class={`badge ${roleBadgeClass(log.role)}`}>{log.role}</span></td>
                            <td><code class="mono" style="color: var(--text-strong);">{log.action}</code></td>
                          </tr>
                        {/each}
                      </tbody>
                    </table>
                  </div>
                {:else}
                  <EmptyState title="No audit events found" hint="Try clearing the filter or performing an admin action." />
                {/if}
              </section>
            {/if}
          </div>
        {/key}
      {/if}
    {/if}
  {/snippet}
</SchoolShell>

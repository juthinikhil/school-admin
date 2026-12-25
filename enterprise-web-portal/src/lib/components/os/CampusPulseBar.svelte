<script lang="ts">
  import { AlertTriangle, BookOpenCheck, ClipboardCheck, RefreshCw } from '@lucide/svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import { apiFetch, tr, type UserProfile } from '#lib/school.svelte';

  interface UninformedItem {
    id?: string | number;
    classId: string;
    studentId: string;
    studentName: string;
    date?: string;
    markedBy?: string;
  }

  interface HomeworkSlaRow {
    courseId?: string;
    courseTitle?: string;
    assignmentId?: string;
    title?: string;
    teacher?: string;
    assignmentsCount?: number;
    submissionsCount?: number;
    ungradedCount?: number;
    slaStatus?: string;
  }

  interface RegistryRow {
    classId: string;
    title?: string;
    teacher?: string;
    period?: string;
    date?: string;
    markedCount?: number;
    lastMarkedAt?: string | null;
    markedBy?: string | null;
    status?: string;
  }

  type DrawerTab = 'absences' | 'sla' | 'registry' | null;

  const REGISTRY_DONE_RE = /submitted|marked|done|complete/i;

  let { user }: { user: UserProfile } = $props();

  let loading = $state(false);
  let loaded = $state(false);
  let activeDrawer = $state<DrawerTab>(null);
  let uninformed = $state<UninformedItem[]>([]);
  let slaRows = $state<HomeworkSlaRow[]>([]);
  let registryRows = $state<RegistryRow[]>([]);
  let pulseDate = $state('');
  let loadSeq = 0;

  let allowed = $derived(['Principal', 'Teacher', 'Staff', 'Admin'].includes(user.role));

  function isSlaFlagged(row: HomeworkSlaRow): boolean {
    if ((row.ungradedCount ?? 0) > 0) return true;
    if (row.slaStatus) return !/on\s*track/i.test(row.slaStatus);
    return false;
  }

  function isRegistryDone(row: RegistryRow): boolean {
    if ((row.markedCount ?? 0) > 0) return true;
    return Boolean(row.status && REGISTRY_DONE_RE.test(row.status));
  }

  let slaBreachCount = $derived(slaRows.filter(isSlaFlagged).length);

  let registryPct = $derived.by((): number | null => {
    if (!registryRows.length) return null;
    const markedClasses = registryRows.filter(isRegistryDone).length;
    return Math.round((markedClasses / registryRows.length) * 1000) / 10;
  });

  let registryDisplay = $derived(
    registryPct === null ? '—' : `${Number.isInteger(registryPct) ? registryPct : registryPct.toFixed(1)}%`
  );

  let drawerTitle = $derived.by(() => {
    if (activeDrawer === 'absences') return `Uninformed Absences (${uninformed.length})`;
    if (activeDrawer === 'sla') return `Homework SLA Radar (${slaBreachCount} flagged)`;
    if (activeDrawer === 'registry') return `Roll-Call Registry (${registryDisplay})`;
    return 'Campus Pulse';
  });

  async function loadPulse() {
    if (!allowed) return;
    const seq = ++loadSeq;
    loading = true;
    try {
      const [absRes, slaRes, regRes] = await Promise.all([
        apiFetch<{ date?: string; uninformed?: UninformedItem[] }>(
          '/api/attendance/compliance/uninformed-absences'
        ).catch(() => ({ date: '', uninformed: [] })),
        apiFetch<{ sla?: HomeworkSlaRow[] }>('/api/academic/compliance/homework-sla').catch(() => ({
          sla: []
        })),
        apiFetch<{ date?: string; compliance?: RegistryRow[] }>(
          '/api/attendance/compliance/registry'
        ).catch(() => ({ date: '', compliance: [] }))
      ]);

      if (seq !== loadSeq) return;
      pulseDate = absRes.date || regRes.date || '';
      uninformed = Array.isArray(absRes.uninformed) ? absRes.uninformed : [];
      slaRows = Array.isArray(slaRes.sla) ? slaRes.sla : [];
      registryRows = Array.isArray(regRes.compliance) ? regRes.compliance : [];
      loaded = true;
    } finally {
      if (seq === loadSeq) loading = false;
    }
  }

  $effect(() => {
    if (!allowed) return;
    loadPulse();
    return () => {
      loadSeq += 1;
    };
  });
</script>

{#if allowed}
  <section class="pulse-dock" aria-label="Live Campus Pulse and Compliance Radar">
    <div class="pulse-grid">
      <button
        type="button"
        class="pulse-tile is-danger"
        onclick={() => (activeDrawer = 'absences')}
      >
        <span class="pulse-count tabular">{loaded ? uninformed.length : '—'}</span>
        <span class="pulse-meta">
          <AlertTriangle size={13} aria-hidden="true" />
          <span class="pulse-label">{tr('Uninformed Absences', 'తెలియని గైర్హాజర్లు')}</span>
        </span>
      </button>

      <button
        type="button"
        class="pulse-tile is-warn"
        onclick={() => (activeDrawer = 'sla')}
      >
        <span class="pulse-count tabular">{loaded ? slaBreachCount : '—'}</span>
        <span class="pulse-meta">
          <BookOpenCheck size={13} aria-hidden="true" />
          <span class="pulse-label">{tr('Homework SLA', 'హోమ్‌వర్క్ SLA')}</span>
        </span>
      </button>

      <button
        type="button"
        class="pulse-tile is-ok"
        onclick={() => (activeDrawer = 'registry')}
      >
        <span class="pulse-count tabular">{loaded ? registryDisplay : '—'}</span>
        <span class="pulse-meta">
          <ClipboardCheck size={13} aria-hidden="true" />
          <span class="pulse-label">{tr('Roll-Call Registry', 'హాజరు నమోదు')}</span>
        </span>
      </button>
    </div>

    <div class="pulse-tail">
      {#if pulseDate}
        <span class="pulse-date tabular" title="Compliance snapshot date">{pulseDate}</span>
      {/if}
      <button
        type="button"
        class="icon-btn pulse-refresh"
        onclick={loadPulse}
        disabled={loading}
        aria-label="Refresh campus pulse"
        title="Refresh compliance telemetry"
      >
        <RefreshCw size={14} class={loading ? 'spin' : ''} />
      </button>
    </div>
  </section>

  <Drawer open={activeDrawer !== null} title={drawerTitle} onClose={() => (activeDrawer = null)}>
    {#if activeDrawer === 'absences'}
      {#if uninformed.length}
        <div class="drill-list">
          {#each uninformed as row, i (row.id ?? `${row.studentId}-${row.classId}-${i}`)}
            <div class="drill-row">
              <div class="drill-main">
                <strong>{row.studentName}</strong>
                <small class="tabular">{row.studentId} · {row.classId}</small>
              </div>
              <div class="drill-meta">
                <span class="badge bad">Uninformed</span>
                {#if row.markedBy}
                  <small>By {row.markedBy}</small>
                {/if}
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <p class="drill-empty">Zero uninformed absences recorded today.</p>
      {/if}
    {:else if activeDrawer === 'sla'}
      {#if slaRows.length}
        <div class="drill-list">
          {#each slaRows as row, i (row.courseId ?? row.assignmentId ?? `sla-${i}`)}
            {@const ungraded = row.ungradedCount ?? 0}
            {@const flagged = isSlaFlagged(row)}
            <div class="drill-row">
              <div class="drill-main">
                <strong>{row.courseTitle || row.title || row.courseId || row.assignmentId || 'Course'}</strong>
                <small>
                  {row.teacher || row.courseId || 'Academic SLA'}
                  {#if row.submissionsCount !== undefined}
                    <span class="tabular"> · {row.submissionsCount} submissions</span>
                  {/if}
                </small>
              </div>
              <div class="drill-meta">
                <span class={`badge ${flagged ? 'warn' : 'good'}`}>
                  {flagged
                    ? ungraded > 0
                      ? `${ungraded} Ungraded`
                      : row.slaStatus || 'Pending Grading'
                    : row.slaStatus || 'On Track'}
                </span>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <p class="drill-empty">All classes are within homework SLA targets.</p>
      {/if}
    {:else if activeDrawer === 'registry'}
      {#if registryRows.length}
        <div class="drill-list">
          {#each registryRows as row (row.classId)}
            {@const done = isRegistryDone(row)}
            <div class="drill-row">
              <div class="drill-main">
                <strong>{row.title || row.classId}</strong>
                <small>
                  {row.teacher || 'Class Teacher'}
                  {#if row.period}
                    <span class="tabular"> · {row.period}</span>
                  {/if}
                </small>
              </div>
              <div class="drill-meta">
                <span class={`badge ${done ? 'good' : 'warn'}`}>
                  {#if row.markedCount !== undefined && row.markedCount > 0}
                    {row.markedCount} Marked
                  {:else if done}
                    {row.status || 'Submitted'}
                  {:else}
                    {row.status || 'Missing'}
                  {/if}
                </span>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <p class="drill-empty">No class registry records available yet.</p>
      {/if}
    {/if}
  </Drawer>
{/if}

<style>
  .pulse-dock {
    display: flex;
    align-items: stretch;
    gap: 0.5rem;
  }

  .pulse-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
    flex: 1 1 auto;
    min-width: 0;
  }

  .pulse-tile {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    min-height: 2.75rem;
    padding: 0.5rem 0.875rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    color: var(--ink-primary);
    font-family: var(--font-sans);
    text-align: left;
    cursor: pointer;
    box-shadow: var(--shadow-raised-xs);
    transition:
      border-color var(--dur-ui) var(--ease-os),
      background-color var(--dur-ui) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os),
      transform var(--dur-press) var(--ease-os);
  }

  .pulse-tile:hover {
    transform: translateY(-1px);
    box-shadow: var(--shadow-raised-sm);
  }

  .pulse-tile:active {
    transform: translateY(0);
    box-shadow: var(--shadow-inset-sm);
    transition-duration: var(--dur-press);
  }

  .pulse-tile.is-danger {
    color: color-mix(in srgb, var(--status-danger) 78%, var(--ink-primary));
    background-color: var(--status-danger-wash);
    border-color: color-mix(in srgb, var(--status-danger) 20%, transparent);
  }

  .pulse-tile.is-danger:hover {
    border-color: color-mix(in srgb, var(--status-danger) 36%, transparent);
  }

  .pulse-tile.is-warn {
    color: color-mix(in srgb, var(--status-warn) 78%, var(--ink-primary));
    background-color: var(--status-warn-wash);
    border-color: color-mix(in srgb, var(--status-warn) 20%, transparent);
  }

  .pulse-tile.is-warn:hover {
    border-color: color-mix(in srgb, var(--status-warn) 36%, transparent);
  }

  .pulse-tile.is-ok {
    color: color-mix(in srgb, var(--status-ok) 78%, var(--ink-primary));
    background-color: var(--status-ok-wash);
    border-color: color-mix(in srgb, var(--status-ok) 20%, transparent);
  }

  .pulse-tile.is-ok:hover {
    border-color: color-mix(in srgb, var(--status-ok) 36%, transparent);
  }

  .pulse-count {
    font-family: var(--font-mono);
    font-size: 1rem;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.02em;
    flex-shrink: 0;
  }

  .pulse-meta {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    min-width: 0;
  }

  .pulse-label {
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--ink-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pulse-tail {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    flex-shrink: 0;
  }

  .pulse-date {
    padding: 0.1875rem 0.5rem;
    border-radius: var(--radius-tag);
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--ink-muted);
    white-space: nowrap;
  }

  .pulse-refresh {
    width: 2.125rem;
    height: 2.125rem;
    flex-shrink: 0;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-control);
    background-color: var(--bg-surface);
    box-shadow: var(--shadow-raised-xs);
    transition:
      background-color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os),
      transform var(--dur-press) var(--ease-os);
  }

  .pulse-refresh:hover:not(:disabled) {
    transform: translateY(-1px);
    background-color: var(--bg-elevated);
    box-shadow: var(--shadow-raised-sm);
  }

  .pulse-refresh:active:not(:disabled) {
    transform: translateY(0);
    box-shadow: var(--shadow-inset-sm);
    transition-duration: var(--dur-press);
  }

  .pulse-refresh:disabled {
    opacity: 0.55;
    cursor: not-allowed;
    box-shadow: var(--shadow-inset-sm);
  }

  .pulse-refresh :global(.spin) {
    animation: osSpin 800ms linear infinite;
  }

  @keyframes osSpin {
    to {
      transform: rotate(360deg);
    }
  }

  .drill-list {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    padding: 0.375rem;
    border-radius: var(--radius-panel);
    border: 1px solid transparent;
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
  }

  .drill-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.625rem 0.75rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    box-shadow: var(--shadow-raised-xs);
    transition:
      box-shadow var(--dur-ui) var(--ease-os),
      transform var(--dur-press) var(--ease-os);
  }

  .drill-row:hover {
    transform: translateY(-1px);
    box-shadow: var(--shadow-raised-sm);
  }

  .drill-main {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
  }

  .drill-main strong {
    font-size: var(--text-sm);
    color: var(--ink-primary);
  }

  .drill-main small {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .drill-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.1875rem;
    flex-shrink: 0;
  }

  .drill-meta small {
    font-size: 0.7rem;
    color: var(--ink-muted);
  }

  .drill-empty {
    margin: 0;
    padding: 1.25rem 0.75rem;
    border-radius: var(--radius-panel);
    border: 1px solid transparent;
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    text-align: center;
    font-family: var(--font-mono);
    font-size: 0.8rem;
    color: var(--ink-muted);
  }

  @media (max-width: 860px) {
    .pulse-dock {
      flex-direction: column;
    }

    .pulse-grid {
      grid-template-columns: 1fr;
    }

    .pulse-tail {
      justify-content: flex-end;
    }
  }
</style>

<script lang="ts">
  import { CheckCircle2, QrCode, ScanLine } from '@lucide/svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import { apiFetch, showToast } from '#lib/school.svelte';

  interface CheckinRecord {
    id?: string | number;
    studentId: string;
    studentName: string;
    classId: string;
    status: string;
    date: string;
    scannedAt: string;
  }

  interface QrCheckinResponse {
    id?: string | number;
    studentId?: string;
    studentName?: string;
    classId?: string;
    status?: string;
    date?: string;
    markedBy?: string;
    record?: {
      id?: string | number;
      studentId: string;
      studentName: string;
      classId: string;
      status: string;
      date: string;
    };
  }

  interface CourseOption {
    id: string;
    title?: string;
  }

  let { open, onClose }: { open: boolean; onClose: () => void } = $props();

  let scanToken = $state('');
  let classId = $state('');
  let courses = $state<CourseOption[]>([]);
  let busy = $state(false);
  let inputEl = $state<HTMLInputElement | null>(null);
  let ticker = $state<CheckinRecord[]>([]);
  let refocusTimer: number | undefined;
  let coursesRequested = false;

  $effect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputEl?.focus(), 40);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(refocusTimer);
    };
  });

  $effect(() => {
    if (!open || coursesRequested) return;
    coursesRequested = true;
    loadCourses();
  });

  async function loadCourses() {
    const res = await apiFetch<{ courses: CourseOption[] }>('/api/academic/courses').catch(() => ({ courses: [] as CourseOption[] }));
    courses = res.courses || [];
    if (!classId.trim()) classId = courses[0]?.id || '';
  }

  function formatStatus(status: string): string {
    const clean = status.trim();
    if (!clean) return 'Present';
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  function parseToken(raw: string): { studentId: string; studentName?: string; classId: string } {
    const cleaned = raw.trim();
    const parts = cleaned.split('|').map((p) => p.trim());
    const defaultClass = classId.trim() || courses[0]?.id || '';
    if (parts.length >= 2) {
      return {
        studentId: parts[0],
        ...(parts[1] ? { studentName: parts[1] } : {}),
        classId: parts[2] || defaultClass
      };
    }
    return {
      studentId: cleaned,
      classId: defaultClass
    };
  }

  async function submitCheckin(e: SubmitEvent) {
    e.preventDefault();
    const raw = scanToken.trim();
    if (!raw || busy) return;

    const payload = parseToken(raw);
    busy = true;
    try {
      const res = await apiFetch<QrCheckinResponse>('/api/attendance/attendance/qr-checkin', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      const rec = res.record ?? res;
      const entry: CheckinRecord = {
        id: rec.id,
        studentId: rec.studentId || payload.studentId,
        studentName: rec.studentName || payload.studentName || payload.studentId,
        classId: rec.classId || payload.classId,
        status: formatStatus(rec.status || 'present'),
        date: rec.date || new Date().toISOString().slice(0, 10),
        scannedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      };

      ticker = [entry, ...ticker].slice(0, 20);
      scanToken = '';
      showToast(`Checked in ${entry.studentName} (${entry.studentId})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'QR check-in failed';
      showToast(msg, true);
    } finally {
      busy = false;
      window.clearTimeout(refocusTimer);
      if (open) {
        refocusTimer = window.setTimeout(() => {
          if (open) inputEl?.focus();
        }, 20);
      }
    }
  }
</script>

<Drawer {open} title="Quick QR Check-In" {onClose}>
  <div class="qr-wrap">
    <div class="qr-banner">
      <div class="qr-banner-ico">
        <QrCode size={18} />
      </div>
      <div>
        <strong>Scanner Wedge Ready</strong>
        <small>Scan student QR or type <code>studentId</code> / <code>id|name|classId</code> and press Enter.</small>
      </div>
    </div>

    <form class="qr-form" onsubmit={submitCheckin}>
      <div class="field">
        <label for="qr-scan-input">Student ID / Scanned Token</label>
        <input
          id="qr-scan-input"
          bind:this={inputEl}
          bind:value={scanToken}
          placeholder="e.g. STU-901 or STU-901|Aarav Kumar|cls9-math"
          autocomplete="off"
          disabled={busy}
        />
      </div>

      <div class="field">
        <label for="qr-class-input">Default Class</label>
        {#if courses.length}
          <select id="qr-class-input" bind:value={classId} disabled={busy}>
            {#each courses as c (c.id)}
              <option value={c.id}>{c.title || c.id}</option>
            {/each}
          </select>
        {:else}
          <input
            id="qr-class-input"
            bind:value={classId}
            placeholder="Class ID"
            disabled={busy}
          />
        {/if}
      </div>

      <button type="submit" class="btn btn-primary" disabled={busy || !scanToken.trim()}>
        <ScanLine size={15} />
        {busy ? 'Verifying…' : 'Record Check-In'}
      </button>
    </form>

    <div class="qr-ticker">
      <div class="qr-ticker-head">
        <span>LIVE CHECK-IN TICKER</span>
        <span class="tabular">{ticker.length} recorded</span>
      </div>

      {#if ticker.length}
        <div class="qr-ticker-list">
          {#each ticker as item, i (item.id ?? `${item.studentId}-${item.scannedAt}-${i}`)}
            <div class="qr-ticker-row">
              <div class="qr-ticker-main">
                <CheckCircle2 size={15} class="qr-ok-ico" />
                <div>
                  <strong>{item.studentName}</strong>
                  <small class="tabular">{item.studentId} · {item.classId}</small>
                </div>
              </div>
              <div class="qr-ticker-meta">
                <span class="badge good">{item.status}</span>
                <small class="tabular">{item.scannedAt}</small>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <div class="qr-ticker-empty">Waiting for first scan…</div>
      {/if}
    </div>
  </div>
</Drawer>

<style>
  .qr-wrap {
    display: flex;
    flex-direction: column;
    gap: 1.125rem;
  }

  .qr-banner {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 0.875rem;
    background-color: var(--accent-wash);
    border: 1px solid color-mix(in srgb, var(--accent-signal) 18%, transparent);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-raised-sm);
  }

  .qr-banner-ico {
    width: 2.125rem;
    height: 2.125rem;
    border-radius: var(--radius-control);
    background-color: var(--bg-subtle);
    border: 1px solid transparent;
    box-shadow: var(--shadow-inset-sm);
    color: var(--accent-signal);
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .qr-banner strong {
    display: block;
    font-size: var(--text-sm);
    color: var(--ink-primary);
  }

  .qr-banner small {
    display: block;
    margin-top: 0.125rem;
    font-size: 0.74rem;
    color: var(--ink-secondary);
    line-height: 1.45;
  }

  .qr-form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .qr-ticker {
    border: 1px solid transparent;
    border-radius: var(--radius-panel);
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    overflow: hidden;
  }

  .qr-ticker-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.5rem 0.75rem;
    background-color: transparent;
    border-bottom: 1px solid var(--border-subtle);
    font-family: var(--font-kicker);
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--ink-muted);
  }

  .qr-ticker-list {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    max-height: 18.75rem;
    padding: 0.375rem;
    overflow-y: auto;
  }

  .qr-ticker-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    padding: 0.625rem 0.75rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    box-shadow: var(--shadow-raised-xs);
    transition:
      box-shadow var(--dur-ui) var(--ease-os),
      transform var(--dur-press) var(--ease-os);
  }

  .qr-ticker-row:hover {
    transform: translateY(-1px);
    box-shadow: var(--shadow-raised-sm);
  }

  .qr-ticker-main {
    display: flex;
    align-items: center;
    gap: 0.5625rem;
    min-width: 0;
  }

  .qr-ticker-main :global(.qr-ok-ico) {
    color: var(--status-ok);
    flex-shrink: 0;
  }

  .qr-ticker-main strong {
    display: block;
    font-size: var(--text-sm);
    color: var(--ink-primary);
  }

  .qr-ticker-main small {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .qr-ticker-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.125rem;
    flex-shrink: 0;
  }

  .qr-ticker-meta small {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--ink-muted);
  }

  .qr-ticker-empty {
    padding: 1.25rem 0.75rem;
    text-align: center;
    font-family: var(--font-mono);
    font-size: 0.76rem;
    color: var(--ink-muted);
  }
</style>

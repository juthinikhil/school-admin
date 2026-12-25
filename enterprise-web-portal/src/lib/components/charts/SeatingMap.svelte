<script lang="ts">
  interface SeatStudent {
    id: string;
    name: string;
    status: "present" | "absent" | "late" | "unmarked";
  }

  let {
    students,
    columns = 6,
    onSelect
  }: {
    students: SeatStudent[];
    columns?: number;
    onSelect?: (id: string) => void;
  } = $props();

  const codeMap: Record<SeatStudent["status"], string> = {
    present: "P",
    absent: "A",
    late: "L",
    unmarked: "—"
  };

  function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
</script>

<div class="df-seating-wrap">
  <div
    class="df-seating-grid"
    style:--seat-cols={columns}
    role="grid"
    aria-label="Classroom attendance register map"
  >
    {#each students as student (student.id)}
      <button
        type="button"
        class={`df-desk status-${student.status}`}
        onclick={() => onSelect?.(student.id)}
        disabled={!onSelect}
        title={`${student.name} — ${student.status.toUpperCase()}`}
        aria-label={`${student.name}, ${student.status}`}
      >
        <span class="df-desk-stamp">{codeMap[student.status]}</span>
        <span class="df-desk-name">{getInitials(student.name)}</span>
      </button>
    {/each}
  </div>

  <div class="df-seating-legend" aria-label="Attendance status legend">
    <span class="df-leg-item">
      <span class="df-leg-sq is-present"></span> Present (P)
    </span>
    <span class="df-leg-item">
      <span class="df-leg-sq is-absent"></span> Absent (A)
    </span>
    <span class="df-leg-item">
      <span class="df-leg-sq is-late"></span> Late (L)
    </span>
    <span class="df-leg-item">
      <span class="df-leg-sq is-unmarked"></span> Unmarked
    </span>
  </div>
</div>

<style>
  .df-seating-wrap {
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
  }

  .df-seating-grid {
    display: grid;
    grid-template-columns: repeat(var(--seat-cols, 6), minmax(0, 1fr));
    gap: 0.5rem;
  }

  .df-desk {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.1875rem;
    min-height: 3.375rem;
    padding: 0.375rem 0.25rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    color: var(--ink-primary);
    box-shadow: var(--shadow-raised-xs);
    cursor: pointer;
    transition:
      transform var(--dur-press) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os),
      background-color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os);
  }

  .df-desk:disabled {
    cursor: default;
  }

  .df-desk:not(:disabled):hover {
    transform: translateY(-1px);
    box-shadow: var(--shadow-raised-sm);
  }

  .df-desk:not(:disabled):active {
    transform: translateY(0);
    box-shadow: var(--shadow-inset-sm);
  }

  .df-desk-stamp {
    font-family: var(--font-mono);
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1;
    letter-spacing: 0.04em;
  }

  .df-desk-name {
    font-family: var(--font-kicker);
    font-size: 0.65rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    opacity: 0.88;
  }

  .df-desk.status-present {
    background-color: var(--status-ok-wash);
    border-color: color-mix(in srgb, var(--status-ok) 32%, transparent);
    color: var(--status-ok);
    box-shadow: var(--shadow-inset-sm);
  }

  .df-desk.status-absent {
    background-color: var(--status-danger-wash);
    border-color: color-mix(in srgb, var(--status-danger) 36%, transparent);
    color: var(--status-danger);
    box-shadow: var(--shadow-inset-sm);
  }

  .df-desk.status-late {
    background-color: var(--status-warn-wash);
    border-color: color-mix(in srgb, var(--status-warn) 36%, transparent);
    color: var(--status-warn);
    box-shadow: var(--shadow-inset-sm);
  }

  .df-desk.status-unmarked {
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    color: var(--ink-muted);
    box-shadow: var(--shadow-raised-xs);
  }

  .df-seating-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1rem;
    padding-top: 0.625rem;
    border-top: 1px solid var(--border-subtle);
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--ink-secondary);
  }

  .df-leg-item {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
  }

  .df-leg-sq {
    width: 0.5625rem;
    height: 0.5625rem;
    border-radius: var(--radius-tag);
    display: inline-block;
  }

  .df-leg-sq.is-present { background-color: var(--status-ok); }
  .df-leg-sq.is-absent { background-color: var(--status-danger); }
  .df-leg-sq.is-late { background-color: var(--status-warn); }
  .df-leg-sq.is-unmarked {
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    border: 1px solid var(--border-subtle);
  }
</style>

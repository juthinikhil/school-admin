<script lang="ts">
  let {
    students,
    columns = 8,
    onSelect
  }: {
    students: { id: string; name: string; status: 'present' | 'absent' | 'late' | 'unmarked' }[];
    columns?: number;
    onSelect?: (id: string) => void;
  } = $props();

  const statusColor: Record<string, string> = {
    present: 'var(--viz-4)',
    absent: 'var(--viz-6)',
    late: 'var(--viz-5)',
    unmarked: 'var(--border-strong)'
  };
  const statusLabel: Record<string, string> = {
    present: 'Present',
    absent: 'Absent',
    late: 'Late',
    unmarked: 'Unmarked'
  };
  function initials(name: string): string {
    return name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  }
  const counts = $derived.by(() => {
    const c = { present: 0, absent: 0, late: 0, unmarked: 0 };
    for (const s of students) c[s.status] = (c[s.status] || 0) + 1;
    return c;
  });
</script>

<div class="seating-wrap">
  <div class="seating-legend">
    {#each Object.keys(statusLabel) as k}
      <span class="legend-dot"><i style={`background:${statusColor[k]};`}></i> {statusLabel[k]} · {counts[k as keyof typeof counts] || 0}</span>
    {/each}
  </div>
  <div class="seating-grid" style={`grid-template-columns:repeat(${columns},minmax(0,1fr));`}>
    {#each students as s (s.id)}
      <button
        type="button"
        class="seat"
        class:present={s.status === 'present'}
        class:absent={s.status === 'absent'}
        class:late={s.status === 'late'}
        title={`${s.name} — ${statusLabel[s.status]}`}
        aria-label={`${s.name}, ${statusLabel[s.status]}`}
        onclick={() => onSelect?.(s.id)}
      >
        <span class="seat-dot" style={`background:${statusColor[s.status]};`}></span>
        <span class="seat-initials">{initials(s.name)}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .seating-wrap { display: flex; flex-direction: column; gap: 14px; }
  .seating-legend { display: flex; flex-wrap: wrap; gap: 14px; }
  .seating-grid { display: grid; gap: 8px; }
  .seat {
    appearance: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    aspect-ratio: 1 / 1;
    border-radius: var(--radius-sm, 10px);
    border: 1px solid var(--border);
    background: var(--surface-subtle);
    background-image: linear-gradient(180deg, var(--glass, rgba(255,255,255,0.03)), transparent);
    cursor: pointer;
    transition: transform 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;
    padding: 4px;
  }
  .seat:hover { transform: translateY(-2px); border-color: var(--border-strong); }
  .seat.present { border-color: color-mix(in srgb, var(--viz-4) 40%, transparent); }
  .seat.absent { border-color: color-mix(in srgb, var(--viz-6) 45%, transparent); }
  .seat.late { border-color: color-mix(in srgb, var(--viz-5) 45%, transparent); }
  .seat-dot { width: 8px; height: 8px; border-radius: 999px; }
  .seat.present .seat-dot { box-shadow: 0 0 10px -1px var(--viz-4); }
  .seat-initials { font-family: var(--font-mono); font-size: 0.66rem; font-weight: 600; color: var(--text); }
  @media (max-width: 640px) { .seating-grid { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; } }
</style>

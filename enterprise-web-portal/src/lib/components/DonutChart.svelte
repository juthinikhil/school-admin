<script lang="ts">
  let { pct, color = 'var(--primary)' }: { pct: number; color?: string } = $props();

  const p = $derived(Math.max(0, Math.min(100, Number(pct) || 0)));
  const r = 24;
  const c = 2 * Math.PI * r;
  const dash = $derived((p / 100) * c);
</script>

<svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={`${p}%`} style="flex-shrink: 0;">
  <circle cx="32" cy="32" r={r} fill="none" stroke="var(--surface-subtle)" stroke-width="7" />
  <circle
    cx="32"
    cy="32"
    r={r}
    fill="none"
    stroke={color}
    stroke-width="7"
    stroke-linecap="round"
    stroke-dasharray={`${dash.toFixed(1)} ${c.toFixed(1)}`}
    transform="rotate(-90 32 32)"
    style="transition: stroke-dasharray 0.6s cubic-bezier(0.22, 1, 0.36, 1);"
  />
  <text x="32" y="36" text-anchor="middle" font-size="12" font-weight="800" fill="var(--text-strong)">
    {p}%
  </text>
</svg>

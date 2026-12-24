<script lang="ts">
  let {
    points,
    color = 'var(--viz-1)',
    height = 40
  }: { points: number[]; color?: string; height?: number } = $props();

  const uid = Math.random().toString(36).slice(2, 8);
  const W = 120;
  const n = $derived(Math.max(1, points.length));
  const peak = $derived(Math.max(1, ...points));
  const x = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => height - 3 - (Math.max(0, v) / peak) * (height - 8);
  const line = $derived(points.map((v, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' '));
  const area = $derived(points.length ? `${line} L ${x(n - 1).toFixed(1)} ${height} L ${x(0).toFixed(1)} ${height} Z` : '');
</script>

<svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <linearGradient id={`spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color={color} stop-opacity="0.3" />
      <stop offset="100%" stop-color={color} stop-opacity="0" />
    </linearGradient>
  </defs>
  <path d={area} fill={`url(#spark-${uid})`} />
  <path d={line} fill="none" stroke={color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
</svg>

<script lang="ts">
  let {
    series,
    labels = [],
    height = 220,
    max = 0,
    valueFormat = (n: number) => String(n)
  }: {
    series: { label: string; color?: string; points: number[] }[];
    labels?: string[];
    height?: number;
    max?: number;
    valueFormat?: (n: number) => string;
  } = $props();

  const uid = Math.random().toString(36).slice(2, 8);
  const W = 640;
  const padL = 44;
  const padR = 12;
  const padT = 14;
  const padB = 26;

  const n = $derived(Math.max(1, ...series.map((s) => s.points.length)));
  const peak = $derived(max || Math.max(1, ...series.flatMap((s) => s.points)));
  const niceMax = $derived(Math.ceil(peak / 4) * 4 || 4);
  const innerW = W - padL - padR;
  const innerH = $derived(height - padT - padB);

  const x = (i: number) => padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => padT + innerH - (Math.max(0, v) / niceMax) * innerH;

  function linePath(points: number[]): string {
    return points.map((v, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  }
  function areaPath(points: number[]): string {
    if (!points.length) return '';
    const base = (padT + innerH).toFixed(1);
    return `${linePath(points)} L ${x(points.length - 1).toFixed(1)} ${base} L ${x(0).toFixed(1)} ${base} Z`;
  }
  const gridLines = $derived([0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: niceMax * f, yy: padT + innerH - f * innerH })));
  const palette = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-6)'];
</script>

<div class="chart-area">
  <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={series.map((s) => s.label).join(', ')}>
    <defs>
      {#each series as s, si}
        <linearGradient id={`area-${uid}-${si}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color={s.color || palette[si % palette.length]} stop-opacity="0.28" />
          <stop offset="100%" stop-color={s.color || palette[si % palette.length]} stop-opacity="0" />
        </linearGradient>
      {/each}
    </defs>

    {#each gridLines as g}
      <line x1={padL} y1={g.yy} x2={W - padR} y2={g.yy} stroke="var(--border)" stroke-width="1" />
      <text x={padL - 8} y={g.yy + 3.5} text-anchor="end" font-size="9" fill="var(--muted)" font-family="var(--font-mono)">{valueFormat(g.v)}</text>
    {/each}

    {#each series as s, si}
      <path d={areaPath(s.points)} fill={`url(#area-${uid}-${si})`} />
      <path d={linePath(s.points)} fill="none" stroke={s.color || palette[si % palette.length]} stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round" />
      {#each s.points as v, i}
        <circle cx={x(i)} cy={y(v)} r="2.6" fill="var(--surface)" stroke={s.color || palette[si % palette.length]} stroke-width="1.8">
          <title>{s.label}: {valueFormat(v)}</title>
        </circle>
      {/each}
    {/each}

    {#each labels as lb, i}
      <text x={x(i)} y={height - 7} text-anchor="middle" font-size="9" fill="var(--muted)" font-family="var(--font-mono)">{lb}</text>
    {/each}
  </svg>
</div>

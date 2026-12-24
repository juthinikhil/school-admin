<script lang="ts">
  let {
    points,
    color = "var(--accent-primary)",
    height = 24
  }: {
    points: number[];
    color?: string;
    height?: number;
  } = $props();

  const width = 84;
  const padX = 3;
  const padY = 3;

  let coords = $derived.by(() => {
    if (!points || points.length === 0) return [];
    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = max - min || 1;
    const innerW = width - padX * 2;
    const innerH = Math.max(4, height - padY * 2);

    return points.map((val, i) => {
      const x =
        points.length === 1
          ? width / 2
          : padX + (i / (points.length - 1)) * innerW;
      const y = padY + innerH - ((val - min) / range) * innerH;
      return { x, y };
    });
  });

  let polylinePoints = $derived(
    coords.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ")
  );

  let terminal = $derived(coords.length > 0 ? coords[coords.length - 1] : null);
</script>

<svg
  class="df-sparkline"
  viewBox={`0 0 ${width} ${height}`}
  width={width}
  height={height}
  aria-hidden="true"
>
  {#if coords.length > 1}
    <polyline
      fill="none"
      stroke={color}
      stroke-width="1.5"
      stroke-linecap="square"
      stroke-linejoin="miter"
      points={polylinePoints}
    />
  {/if}
  {#if terminal}
    <rect
      x={terminal.x - 1.5}
      y={terminal.y - 1.5}
      width="3"
      height="3"
      fill={color}
    />
  {/if}
</svg>

<style>
  .df-sparkline {
    display: block;
    overflow: visible;
    flex-shrink: 0;
  }
</style>

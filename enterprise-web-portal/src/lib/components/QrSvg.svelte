<script lang="ts">
  let { value = 'SCHOOL-OS-ENTERPRISE' }: { value?: string } = $props();

  const n = 15;
  const cells = $derived.by(() => {
    const str = String(value || 'SCHOOL-OS-ENTERPRISE');
    let seed = 2166136261;
    for (let i = 0; i < str.length; i++) {
      seed ^= str.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }
    const isFinder = (r: number, c: number) =>
      (r < 4 && c < 4) || (r < 4 && c >= n - 4) || (r >= n - 4 && c < 4);
    const out: { x: number; y: number }[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let on = false;
        if (isFinder(r, c)) {
          const lr = r < 4 ? r : r - (n - 4);
          const lc = c < 4 ? c : c - (n - 4);
          on = lr === 0 || lr === 3 || lc === 0 || lc === 3 || (lr >= 1 && lr <= 2 && lc >= 1 && lc <= 2);
        } else {
          seed = Math.imul(seed ^ (r * 31 + c), 1103515245) + 12345;
          on = ((seed >>> 16) & 1) === 1;
        }
        if (on) out.push({ x: c, y: r });
      }
    }
    return out;
  });
</script>

<svg viewBox={`0 0 ${n} ${n}`} width="72" height="72" shape-rendering="crispEdges" aria-label={`QR ${value}`}>
  {#each cells as cell}
    <rect x={cell.x} y={cell.y} width="1" height="1" fill="currentColor" />
  {/each}
</svg>

<script lang="ts">
  let {
    items
  }: {
    items: { label: string; value: number; max?: number; color?: string; hint?: string }[];
  } = $props();
</script>

<div class="list-stack">
  {#each items as item}
    {@const pct = Math.max(0, Math.min(100, item.max ? Math.round((item.value / item.max) * 100) : item.value))}
    <div style="display: flex; flex-direction: column; gap: 5px;">
      <div style="display: flex; justify-content: space-between; align-items: baseline; font-size: 0.82rem;">
        <strong style="color: var(--text-strong);">{item.label}</strong>
        <span class="tabular" style="color: var(--muted); font-weight: 600;">
          {item.hint || `${pct}%`}
        </span>
      </div>
      <div class="prog-track">
        <div
          class="prog-fill"
          style:width={`${pct}%`}
          style:background={item.color || 'var(--primary)'}
        ></div>
      </div>
    </div>
  {/each}
</div>

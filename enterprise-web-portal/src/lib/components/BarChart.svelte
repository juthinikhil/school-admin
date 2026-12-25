<script lang="ts">
  interface BarItem {
    label: string;
    value: number;
    max?: number;
    color?: string;
    hint?: string;
  }

  let { items }: { items: BarItem[] } = $props();

  let computedMax = $derived(
    Math.max(1, ...items.map((item) => item.max ?? item.value))
  );

  function getPct(item: BarItem): number {
    const cap = item.max && item.max > 0 ? item.max : computedMax;
    return Math.max(0, Math.min(100, (item.value / cap) * 100));
  }
</script>

<div class="df-bar-chart" role="list">
  {#each items as item, idx (item.label + idx)}
    {@const pct = getPct(item)}
    <div class="df-bar-row" role="listitem">
      <div class="df-bar-meta">
        <span class="df-bar-label">{item.label}</span>
        <span class="df-bar-val tabular">
          {#if item.hint}
            <span class="df-bar-hint">{item.hint}</span>
          {:else}
            {item.value.toLocaleString("en-IN")}
          {/if}
        </span>
      </div>
      <div
        class="df-bar-track"
        role="progressbar"
        aria-label={item.label}
        aria-valuenow={item.value}
        aria-valuemin={0}
        aria-valuemax={item.max ?? computedMax}
      >
        <div
          class="df-bar-fill"
          style:width={`${pct}%`}
          style:background-color={item.color ?? `var(--viz-${(idx % 6) + 1})`}
        ></div>
      </div>
    </div>
  {/each}
</div>

<style>
  .df-bar-chart {
    display: flex;
    flex-direction: column;
    width: 100%;
  }

  .df-bar-row {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    padding: 0.625rem 0;
    border-bottom: 1px solid var(--rule-subtle);
  }

  .df-bar-row:first-child {
    padding-top: 0.125rem;
  }

  .df-bar-row:last-child {
    padding-bottom: 0.125rem;
    border-bottom: 0;
  }

  .df-bar-meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .df-bar-label {
    font-family: var(--font-kicker);
    font-size: var(--text-kicker);
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-secondary);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .df-bar-val,
  .df-bar-hint {
    font-family: var(--font-mono);
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--ink-primary);
    white-space: nowrap;
    flex-shrink: 0;
  }

  .df-bar-track {
    position: relative;
    width: 100%;
    height: 0.625rem;
    border-radius: var(--radius-tag);
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    border: 1px solid var(--border-subtle);
    overflow: hidden;
  }

  .df-bar-fill {
    height: 100%;
    border-radius: var(--radius-tag);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
    transition: width 260ms var(--ease-os);
  }
</style>

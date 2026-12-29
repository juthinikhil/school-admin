<script lang="ts">
  import type { Component } from 'svelte';

  export interface TabItem<T extends string = string> {
    id: T;
    label: string;
    count?: number | string;
    disabled?: boolean;
    icon?: Component<{ size?: number }>;
  }

  let {
    items,
    active,
    ariaLabel = 'Sections',
    onSelect
  }: {
    items: TabItem[];
    active: string;
    ariaLabel?: string;
    onSelect: (id: string) => void;
  } = $props();

  let scroller = $state<HTMLDivElement | null>(null);
  let canScrollLeft = $state(false);
  let canScrollRight = $state(false);

  function updateFadeState() {
    if (!scroller) return;
    canScrollLeft = scroller.scrollLeft > 4;
    canScrollRight = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 4;
  }

  $effect(() => {
    const _len = items.length;
    const _act = active;
    if (!scroller) return;
    queueMicrotask(() => {
      updateFadeState();
      const el = scroller?.querySelector<HTMLButtonElement>(`[data-tab-id="${CSS.escape(_act)}"]`);
      el?.scrollIntoView({ behavior: 'auto', inline: 'nearest', block: 'nearest' });
    });
  });

  function handleKeydown(e: KeyboardEvent, idx: number) {
    const enabled = items.map((it, i) => ({ it, i })).filter((x) => !x.it.disabled);
    const pos = enabled.findIndex((x) => x.i === idx);
    if (pos === -1) return;

    let nextPos = pos;
    if (e.key === 'ArrowRight') nextPos = (pos + 1) % enabled.length;
    else if (e.key === 'ArrowLeft') nextPos = (pos - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') nextPos = 0;
    else if (e.key === 'End') nextPos = enabled.length - 1;
    else return;

    e.preventDefault();
    const target = enabled[nextPos];
    onSelect(target.it.id);
    scroller?.querySelector<HTMLButtonElement>(`[data-tab-id="${CSS.escape(target.it.id)}"]`)?.focus();
  }
</script>

<div
  class="tabs-shell"
  class:fade-left={canScrollLeft}
  class:fade-right={canScrollRight}
>
  <div
    bind:this={scroller}
    class="tabs"
    role="tablist"
    aria-label={ariaLabel}
    onscroll={updateFadeState}
  >
    {#each items as item, idx (item.id)}
      {@const isSelected = item.id === active}
      <button
        type="button"
        role="tab"
        data-tab-id={item.id}
        class="tab-btn"
        class:active={isSelected}
        aria-selected={isSelected}
        tabindex={isSelected ? 0 : -1}
        disabled={item.disabled}
        onclick={() => onSelect(item.id)}
        onkeydown={(e) => handleKeydown(e, idx)}
      >
        {#if item.icon}
          {@const Icon = item.icon}
          <Icon size={14} />
        {/if}
        <span>{item.label}</span>
        {#if item.count !== undefined}
          <span class="tab-count">{item.count}</span>
        {/if}
      </button>
    {/each}
  </div>
</div>

<style>
  .tab-count {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    opacity: 0.72;
    font-variant-numeric: tabular-nums;
  }
</style>

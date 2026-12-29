<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title = "No records in this register",
    hint = "Adjust your filters or add a new entry to populate this folio.",
    children
  }: {
    title?: string;
    hint?: string;
    children?: Snippet;
  } = $props();
</script>

<div class="df-empty" role="status">
  <div class="df-empty-emblem" aria-hidden="true">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
      <rect x="4" y="3" width="16" height="18" />
      <line x1="8" y1="8" x2="16" y2="8" />
      <line x1="8" y1="12" x2="16" y2="12" />
      <line x1="8" y1="16" x2="12" y2="16" />
    </svg>
  </div>

  <h3 class="df-empty-title">{title}</h3>
  {#if hint}
    <p class="df-empty-hint">{hint}</p>
  {/if}

  {#if children}
    <div class="df-empty-actions">
      {@render children()}
    </div>
  {/if}
</div>

<style>
  .df-empty {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 2.5rem 1.5rem;
    background-color: var(--bg-subtle);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-inset-sm);
  }

  .df-empty-emblem {
    width: 3.125rem;
    height: 3.125rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 0.9375rem;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-control);
    background-color: var(--bg-surface);
    box-shadow: var(--shadow-raised-sm);
    color: var(--accent-signal);
  }

  .df-empty-title {
    font-family: var(--font-display);
    font-optical-sizing: auto;
    font-variation-settings: "SOFT" 30, "WONK" 0;
    font-size: 1.2rem;
    font-weight: 500;
    letter-spacing: -0.015em;
    color: var(--ink-primary);
    margin: 0 0 0.375rem;
  }

  .df-empty-hint {
    max-width: 26.25rem;
    margin: 0;
    font-size: var(--text-sm);
    color: var(--ink-secondary);
    line-height: 1.5;
  }

  .df-empty-actions {
    margin-top: 1.125rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
  }
</style>

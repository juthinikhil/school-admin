<script lang="ts">
  import type { Snippet } from "svelte";
  import { fade, fly } from "svelte/transition";

  let {
    open,
    title,
    onClose,
    children
  }: {
    open: boolean;
    title: string;
    onClose: () => void;
    children: Snippet;
  } = $props();

  const headingId = `df-drawer-title-${Math.random().toString(36).slice(2, 8)}`;

  $effect(() => {
    if (!open || typeof document === "undefined") return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeydown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeydown);
    };
  });
</script>

{#if open}
  <div
    class="df-drawer-backdrop"
    role="presentation"
    transition:fade={{ duration: 160 }}
    onclick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      class="df-drawer-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      transition:fly={{ x: 28, duration: 220 }}
    >
      <header class="df-drawer-header">
        <h2 id={headingId} class="df-drawer-title">{title}</h2>
        <button
          type="button"
          class="df-drawer-close"
          onclick={onClose}
          aria-label="Close panel"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </header>

      <div class="df-drawer-body">
        {@render children()}
      </div>
    </div>
  </div>
{/if}

<style>
  .df-drawer-backdrop {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    justify-content: flex-end;
    background-color: var(--bg-scrim);
  }

  .df-drawer-panel {
    width: min(28.75rem, 100vw);
    height: 100%;
    display: flex;
    flex-direction: column;
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-right: 0;
    border-radius: var(--radius-overlay) 0 0 var(--radius-overlay);
    box-shadow: var(--shadow-overlay);
    outline: none;
  }

  .df-drawer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.875rem;
    padding: 1rem 1.25rem;
    background-color: var(--bg-surface);
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .df-drawer-title {
    font-family: var(--font-display);
    font-optical-sizing: auto;
    font-variation-settings: "SOFT" 30, "WONK" 0;
    font-size: 1.2rem;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--ink-primary);
    margin: 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .df-drawer-close {
    width: 2.125rem;
    height: 2.125rem;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    color: var(--ink-secondary);
    cursor: pointer;
    transition:
      background-color var(--dur-ui) var(--ease-ui),
      border-color var(--dur-ui) var(--ease-ui),
      box-shadow var(--dur-ui) var(--ease-ui),
      color var(--dur-ui) var(--ease-ui);
  }

  .df-drawer-close:hover {
    background-color: var(--bg-elevated);
    color: var(--ink-primary);
    box-shadow: var(--shadow-raised-xs);
  }

  .df-drawer-close:active {
    box-shadow: var(--shadow-inset-sm);
    color: var(--ink-primary);
  }

  .df-drawer-body {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 1.25rem;
  }
</style>

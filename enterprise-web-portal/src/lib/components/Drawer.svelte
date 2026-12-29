<script lang="ts">
  import { tick, type Snippet } from "svelte";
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

  const uid = $props.id();
  const headingId = `${uid}-title`;
  const FOCUSABLE =
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const SWIPE_DISMISS_PX = 96;

  let panelEl = $state<HTMLElement | null>(null);
  let bodyEl = $state<HTMLElement | null>(null);
  let closeEl = $state<HTMLButtonElement | null>(null);
  let isMobile = $state(false);
  let reduceMotion = $state(false);
  let dragOffset = $state(0);
  let dragging = false;
  let dragStartY = 0;

  function focusables(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.getClientRects().length > 0
    );
  }

  $effect(() => {
    if (typeof window === "undefined") return;
    const mobileQuery = window.matchMedia("(max-width: 768px)");
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      isMobile = mobileQuery.matches;
      reduceMotion = motionQuery.matches;
    };
    sync();
    mobileQuery.addEventListener("change", sync);
    motionQuery.addEventListener("change", sync);
    return () => {
      mobileQuery.removeEventListener("change", sync);
      motionQuery.removeEventListener("change", sync);
    };
  });

  $effect(() => {
    if (!open || typeof document === "undefined") return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "contain";

    function handleKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelEl) return;

      const items = focusables(panelEl);
      if (!items.length) {
        event.preventDefault();
        panelEl.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = Boolean(active && panelEl.contains(active));

      if (event.shiftKey) {
        if (!inside || active === first || active === panelEl) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeydown);

    void tick().then(() => {
      const firstField = !isMobile && bodyEl ? focusables(bodyEl)[0] : undefined;
      (firstField ?? closeEl ?? panelEl)?.focus({ preventScroll: true });
    });

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.overscrollBehavior = prevOverscroll;
      window.removeEventListener("keydown", handleKeydown);
      dragOffset = 0;
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  });

  function onGripDown(event: PointerEvent) {
    if (!isMobile) return;
    dragging = true;
    dragStartY = event.clientY;
    dragOffset = 0;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function onGripMove(event: PointerEvent) {
    if (!dragging) return;
    dragOffset = Math.max(0, event.clientY - dragStartY);
  }

  function onGripEnd() {
    if (!dragging) return;
    dragging = false;
    const dismiss = dragOffset >= SWIPE_DISMISS_PX;
    dragOffset = 0;
    if (dismiss) onClose();
  }

  const backdropDuration = $derived(reduceMotion ? 0 : 160);
  const panelDuration = $derived(reduceMotion ? 0 : 220);
</script>

{#if open}
  <div
    class="df-drawer-backdrop"
    class:is-sheet={isMobile}
    role="presentation"
    transition:fade={{ duration: backdropDuration }}
    onclick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      bind:this={panelEl}
      class="df-drawer-panel"
      class:is-sheet={isMobile}
      class:is-dragging={dragOffset > 0}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      tabindex="-1"
      style:transform={dragOffset ? `translateY(${dragOffset}px)` : undefined}
      transition:fly={isMobile ? { y: 48, duration: panelDuration } : { x: 28, duration: panelDuration }}
    >
      {#if isMobile}
        <div
          class="df-sheet-grip"
          role="presentation"
          onpointerdown={onGripDown}
          onpointermove={onGripMove}
          onpointerup={onGripEnd}
          onpointercancel={onGripEnd}
        >
          <span class="df-sheet-handle" aria-hidden="true"></span>
        </div>
      {/if}

      <header class="df-drawer-header">
        <h2 id={headingId} class="df-drawer-title">{title}</h2>
        <button
          bind:this={closeEl}
          type="button"
          class="df-drawer-close"
          onclick={onClose}
          aria-label="Close panel"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </header>

      <div bind:this={bodyEl} class="df-drawer-body">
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

  .df-drawer-backdrop.is-sheet {
    align-items: flex-end;
    justify-content: stretch;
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

  .df-drawer-panel.is-sheet {
    width: 100%;
    height: auto;
    max-height: 88dvh;
    border-right: 1px solid var(--border-subtle);
    border-radius: var(--radius-overlay) var(--radius-overlay) 0 0;
    padding-bottom: env(safe-area-inset-bottom);
    transition: transform 200ms var(--ease-ui);
  }

  .df-drawer-panel.is-sheet.is-dragging {
    transition: none;
  }

  .df-sheet-grip {
    display: flex;
    justify-content: center;
    padding: 0.5rem 0 0.25rem;
    flex-shrink: 0;
    cursor: grab;
    touch-action: none;
  }

  .df-sheet-handle {
    width: 2.5rem;
    height: 0.3125rem;
    border-radius: 999px;
    background-color: color-mix(in srgb, var(--ink-muted) 55%, transparent);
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
    overscroll-behavior: contain;
    padding: 1.25rem;
  }

  .df-drawer-panel.is-sheet .df-drawer-body {
    padding-bottom: calc(1.25rem + env(safe-area-inset-bottom));
  }

  @media (prefers-reduced-motion: reduce) {
    .df-drawer-panel.is-sheet {
      transition: none;
    }
  }
</style>

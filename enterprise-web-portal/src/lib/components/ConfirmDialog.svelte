<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { AlertTriangle, X } from '@lucide/svelte';

  let {
    open = false,
    title = 'Confirm action',
    message = 'Are you sure you want to continue?',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    danger = false,
    busy = false,
    onConfirm,
    onCancel
  }: {
    open?: boolean;
    title?: string;
    message?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    busy?: boolean;
    onConfirm: () => void | Promise<void>;
    onCancel: () => void;
  } = $props();

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && open && !busy) onCancel();
  }
</script>

<svelte:window onkeydown={onKey} />

{#if open}
  <div
    class="confirm-backdrop"
    transition:fade={{ duration: 160 }}
    onclick={(e) => {
      if (e.target === e.currentTarget && !busy) onCancel();
    }}
    role="presentation"
  >
    <div
      class="confirm-modal"
      class:is-danger={danger}
      transition:fly={{ y: 14, duration: 220, easing: cubicOut }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      tabindex="-1"
    >
      <div class="confirm-body">
        <div class="confirm-head">
          <div class="confirm-icon" class:danger>
            <AlertTriangle size={17} />
          </div>
          <div class="confirm-copy">
            <span class="confirm-kicker" class:danger>
              {danger ? 'CONFIRM · DESTRUCTIVE' : 'CONFIRM · ACTION'}
            </span>
            <h3 id="confirm-dialog-title">{title}</h3>
            <p id="confirm-dialog-message">{message}</p>
          </div>
          <button
            class="confirm-close"
            type="button"
            onclick={onCancel}
            disabled={busy}
            aria-label="Close confirmation"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div class="confirm-actions">
        <button class="btn" type="button" onclick={onCancel} disabled={busy}>
          {cancelLabel}
        </button>
        <button
          class="btn"
          class:btn-danger-solid={danger}
          class:btn-primary={!danger}
          type="button"
          onclick={onConfirm}
          disabled={busy}
        >
          {busy ? 'Please wait...' : confirmLabel}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .confirm-backdrop {
    position: fixed;
    inset: 0;
    background: var(--bg-scrim);
    z-index: 120;
    display: grid;
    place-items: center;
    padding: 1rem;
  }

  .confirm-modal {
    width: min(27.5rem, 100%);
    background-color: var(--bg-paper);
    border: 1px solid var(--rule-strong);
    border-top: 3px solid var(--accent-primary);
    border-radius: var(--radius-overlay);
    box-shadow: var(--shadow-overlay);
    overflow: hidden;
  }

  .confirm-modal.is-danger {
    border-top-color: var(--accent-seal);
  }

  .confirm-body {
    padding: 1.25rem;
  }

  .confirm-head {
    display: flex;
    align-items: flex-start;
    gap: 0.875rem;
  }

  .confirm-icon {
    width: 2.25rem;
    height: 2.25rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--accent-primary);
    display: grid;
    place-items: center;
    flex-shrink: 0;
    background: var(--accent-primary-wash);
    color: var(--accent-primary);
  }

  .confirm-icon.danger {
    border-color: var(--status-danger);
    background: var(--status-danger-wash);
    color: var(--status-danger);
  }

  .confirm-copy {
    flex: 1;
    min-width: 0;
  }

  .confirm-kicker {
    display: block;
    margin-bottom: 0.25rem;
    font-family: var(--font-mono);
    font-size: 0.65rem;
    font-weight: 600;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--accent-primary);
  }

  .confirm-kicker.danger {
    color: var(--status-danger);
  }

  .confirm-copy h3 {
    margin: 0 0 0.375rem;
    font-family: var(--font-display);
    font-optical-sizing: auto;
    font-variation-settings: "SOFT" 30, "WONK" 0;
    font-size: 1.15rem;
    font-weight: 600;
    letter-spacing: -0.015em;
    color: var(--ink-primary);
  }

  .confirm-copy p {
    margin: 0;
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--ink-secondary);
  }

  .confirm-close {
    width: 1.875rem;
    height: 1.875rem;
    flex-shrink: 0;
    display: grid;
    place-items: center;
    border-radius: var(--radius-control);
    border: 1px solid var(--rule-subtle);
    background: transparent;
    color: var(--ink-secondary);
    cursor: pointer;
    transition:
      background-color var(--dur-ui) var(--ease-ui),
      border-color var(--dur-ui) var(--ease-ui),
      color var(--dur-ui) var(--ease-ui);
  }

  .confirm-close:hover:not(:disabled) {
    background: var(--bg-recessed);
    border-color: var(--rule-strong);
    color: var(--ink-primary);
  }

  .confirm-close:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .confirm-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    padding: 0.75rem 1.25rem;
    background-color: var(--bg-recessed);
    border-top: 1px solid var(--rule-strong);
  }

  .btn-danger-solid {
    background-color: var(--status-danger);
    border-color: var(--status-danger);
    color: #FCF9F2;
  }

  .btn-danger-solid:hover:not(:disabled) {
    background-color: var(--accent-seal-hover);
    border-color: var(--accent-seal-hover);
    color: #FCF9F2;
  }

  :global(body.theme-dark) .btn-danger-solid {
    color: #160A0A;
  }

  @media (prefers-reduced-motion: reduce) {
    .confirm-backdrop,
    .confirm-modal {
      transition: none !important;
      animation: none !important;
    }
  }
</style>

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
      class="confirm-modal card"
      transition:fly={{ y: 14, duration: 220, easing: cubicOut }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      tabindex="-1"
    >
      <div class="confirm-head">
        <div class="confirm-icon" class:danger>
          <AlertTriangle size={18} />
        </div>
        <div class="confirm-copy">
          <h3 id="confirm-dialog-title">{title}</h3>
          <p id="confirm-dialog-message">{message}</p>
        </div>
        <button class="btn-icon" type="button" onclick={onCancel} disabled={busy} aria-label="Close confirmation">
          <X size={16} />
        </button>
      </div>
      <div class="confirm-actions">
        <button class="btn" type="button" onclick={onCancel} disabled={busy}>{cancelLabel}</button>
        <button
          class="btn"
          class:btn-danger={danger}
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
    background: rgba(16, 24, 19, 0.5);
    z-index: 120;
    display: grid;
    place-items: center;
    padding: 16px;
  }
  .confirm-modal {
    width: min(440px, 100%);
    padding: 20px;
    border-radius: var(--radius);
    box-shadow: var(--shadow-lg);
  }
  .confirm-head {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }
  .confirm-icon {
    width: 36px;
    height: 36px;
    border-radius: var(--radius-sm);
    display: grid;
    place-items: center;
    flex-shrink: 0;
    background: var(--primary-soft, #eef2ff);
    color: var(--primary, #4338ca);
  }
  .confirm-icon.danger {
    background: var(--danger-bg, #fee2e2);
    color: var(--danger, #b91c1c);
  }
  .btn-icon {
    background: transparent;
    border: 1px solid transparent;
    color: var(--muted, #64748b);
    border-radius: var(--radius-sm);
    width: 30px;
    height: 30px;
    display: grid;
    place-items: center;
    cursor: pointer;
    flex-shrink: 0;
  }
  .btn-icon:hover {
    background: var(--surface-subtle, #f1f5f9);
    color: var(--text-strong, #0f172a);
  }
  .confirm-copy {
    flex: 1;
    min-width: 0;
  }
  .confirm-copy h3 {
    margin: 0 0 6px;
    font-size: 16px;
  }
  .confirm-copy p {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--muted, #64748b);
  }
  .confirm-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 18px;
  }
  @media (prefers-reduced-motion: reduce) {
    .confirm-backdrop,
    .confirm-modal {
      transition: none !important;
      animation: none !important;
    }
  }
</style>

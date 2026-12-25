<script lang="ts">
  let {
    message = "Unable to load this register at the moment.",
    onRetry
  }: {
    message?: string;
    onRetry?: () => void;
  } = $props();
</script>

<div class="df-error" role="alert">
  <div class="df-error-body">
    <span class="df-error-kicker">STATUS · ERROR</span>
    <p class="df-error-msg">{message}</p>
  </div>

  {#if onRetry}
    <div class="df-error-actions">
      <button type="button" class="btn btn-sm btn-danger" onclick={onRetry}>
        Retry
      </button>
    </div>
  {/if}
</div>

<style>
  .df-error {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem 1.125rem;
    background-color: var(--bg-surface);
    border: 1px solid color-mix(in srgb, var(--status-danger) 28%, var(--border-subtle));
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-raised-sm);
  }

  .df-error-body {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }

  .df-error-kicker {
    display: inline-flex;
    width: fit-content;
    padding: 0.125rem 0.5rem;
    border-radius: var(--radius-tag);
    background-color: var(--status-danger-wash);
    font-family: var(--font-mono);
    font-size: var(--text-stamp);
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--status-danger);
  }

  .df-error-msg {
    margin: 0;
    font-size: var(--text-body);
    color: var(--ink-primary);
    line-height: 1.45;
  }

  .df-error-actions {
    flex-shrink: 0;
  }
</style>

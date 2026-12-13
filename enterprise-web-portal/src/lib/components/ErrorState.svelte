<script lang="ts">
  let {
    message = 'Could not load this data.',
    onRetry
  }: {
    message?: string;
    onRetry?: () => void;
  } = $props();
</script>

<div class="card" style="text-align: center; padding: 24px 20px; border-color: var(--danger);" role="alert">
  <strong style="display: block; color: var(--danger); font-size: 0.95rem;">Something went wrong</strong>
  <p style="color: var(--muted); font-size: 0.85rem; margin: 6px auto 0; max-width: 46ch;">{message}</p>
  {#if onRetry}
    <button type="button" class="btn btn-sm" style="margin-top: 12px;" onclick={onRetry}>Try again</button>
  {/if}
</div>
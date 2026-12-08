<script lang="ts">
  import type { Snippet } from 'svelte';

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

  function handleKeydown(e: KeyboardEvent) {
    if (open && e.key === 'Escape') onClose();
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div
    class="drawer-backdrop"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div class="drawer-panel" role="dialog" aria-modal="true" aria-label={title}>
      <div class="card-header">
        <h3>{title}</h3>
        <button class="btn btn-sm" type="button" onclick={onClose} aria-label="Close">✕</button>
      </div>
      {@render children()}
    </div>
  </div>
{/if}

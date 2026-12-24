<script lang="ts">
  import type { Snippet } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';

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

  const headingId = `drawer-title-${Math.random().toString(36).slice(2, 8)}`;

  $effect(() => {
    if (typeof document === 'undefined' || !open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  });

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
    transition:fade={{ duration: 180 }}
    onclick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      class="drawer-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      transition:fly={{ x: 280, duration: 240, easing: cubicOut }}
    >
      <div class="card-header">
        <h3 id={headingId}>{title}</h3>
        <button class="btn btn-sm" type="button" onclick={onClose} aria-label="Close">✕</button>
      </div>
      {@render children()}
    </div>
  </div>
{/if}

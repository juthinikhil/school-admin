<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title = 'Nothing here yet',
    hint = '',
    children
  }: {
    title?: string;
    hint?: string;
    children?: Snippet;
  } = $props();
</script>

<div class="card" style="text-align: center; padding: 28px 20px;" role="status">
  <strong style="display: block; color: var(--text-strong); font-size: 0.95rem;">{title}</strong>
  {#if hint}
    <p style="color: var(--muted); font-size: 0.85rem; margin: 6px auto 0; max-width: 46ch;">{hint}</p>
  {/if}
  {#if children}
    <div style="margin-top: 12px; display: flex; justify-content: center; gap: 8px;">
      {@render children()}
    </div>
  {/if}
</div>
<script lang="ts">
  let { rows = 5 }: { rows?: number } = $props();

  let indices = $derived(Array.from({ length: Math.max(1, rows) }, (_, i) => i));
</script>

<div class="df-skel-list" role="status" aria-busy="true" aria-label="Loading records">
  {#each indices as idx (idx)}
    <div class="df-skel-row">
      <span class="skeleton df-skel-code"></span>
      <div class="df-skel-main">
        <span class="skeleton df-skel-title" style:width={`${64 + ((idx * 17) % 28)}%`}></span>
        <span class="skeleton df-skel-sub" style:width={`${36 + ((idx * 13) % 24)}%`}></span>
      </div>
      <span class="skeleton df-skel-stamp"></span>
    </div>
  {/each}
</div>

<style>
  .df-skel-list {
    display: flex;
    flex-direction: column;
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-inset-sm);
    overflow: hidden;
  }

  .df-skel-row {
    display: flex;
    align-items: center;
    gap: 0.875rem;
    min-height: var(--row-height);
    padding: 0.625rem var(--cell-px);
    border-bottom: 1px solid var(--border-subtle);
  }

  .df-skel-row:last-child {
    border-bottom: 0;
  }

  .df-skel-code {
    width: 2.75rem;
    height: 0.875rem;
    flex-shrink: 0;
  }

  .df-skel-main {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    min-width: 0;
  }

  .df-skel-title {
    height: 0.8125rem;
  }

  .df-skel-sub {
    height: 0.625rem;
  }

  .df-skel-stamp {
    width: 4rem;
    height: 1.25rem;
    flex-shrink: 0;
  }
</style>

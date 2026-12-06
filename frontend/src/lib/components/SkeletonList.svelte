<script lang="ts">
  let { rows = 3 }: { rows?: number } = $props();
</script>

<div class="list-stack">
  {#each Array.from({ length: rows }) as _, idx (idx)}
    <div class="list-item" style="flex-direction: column; align-items: stretch; gap: 8px;">
      <div class="skeleton" style="width: 55%;"></div>
      <div class="skeleton" style="width: 80%; height: 10px;"></div>
    </div>
  {/each}
</div>

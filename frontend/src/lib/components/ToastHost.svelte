<script lang="ts">
  import { toastData } from '$lib/school.svelte';
</script>

{#if toastData.value}
  <div
    class="snackbar"
    role="status"
    style:background={toastData.value.isError ? '#b91c1c' : '#0f172a'}
  >
    {toastData.value.message}
  </div>
{/if}

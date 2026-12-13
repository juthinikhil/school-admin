<script lang="ts">
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { toastData } from '#lib/school.svelte';
</script>

{#if toastData.value}
  <div
    class="snackbar"
    role="status"
    transition:fly={{ y: 16, duration: 220, easing: cubicOut }}
    style:background={toastData.value.isError ? '#b91c1c' : '#0f172a'}
  >
    {toastData.value.message}
  </div>
{/if}

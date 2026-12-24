<script lang="ts">
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { toastData } from '#lib/school.svelte';
</script>

{#if toastData.value}
  <div
    class="snackbar"
    role={toastData.value.isError ? 'alert' : 'status'}
    aria-live={toastData.value.isError ? 'assertive' : 'polite'}
    transition:fly={{ y: 16, duration: 220, easing: cubicOut }}
    style:background={toastData.value.isError ? 'var(--danger)' : 'var(--primary)'}
    style:color="#ffffff"
    style:border="1px solid rgba(255,255,255,0.22)"
    style:border-radius="var(--radius-sm)"
  >
    {toastData.value.message}
  </div>
{/if}

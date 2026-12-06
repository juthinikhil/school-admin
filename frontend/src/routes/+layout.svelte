<script lang="ts">
  import type { Snippet } from 'svelte';
  import '../app.css';
  import ToastHost from '$lib/components/ToastHost.svelte';
  import { showToast } from '$lib/school.svelte';

  let { children }: { children: Snippet } = $props();

  $effect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const onReject = (ev: PromiseRejectionEvent) => {
      const msg = ev.reason?.message || (typeof ev.reason === 'string' ? ev.reason : '');
      if (msg) {
        ev.preventDefault();
        showToast(msg, true);
      }
    };
    window.addEventListener('unhandledrejection', onReject);
    return () => window.removeEventListener('unhandledrejection', onReject);
  });
</script>

{@render children()}
<ToastHost />

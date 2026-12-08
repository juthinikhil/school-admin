<script lang="ts">
  import type { Snippet } from 'svelte';
  import '../app.css';
  import ToastHost from '#lib/components/ToastHost.svelte';
  import { appHref, pwaState, showToast } from '#lib/school.svelte';

  let { children }: { children: Snippet } = $props();

  $effect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register(appHref('/sw.js'), { scope: appHref('/') }).catch(() => {});
    }
    if (window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone) {
      pwaState.installed = true;
    }
    const onInstallPrompt = (ev: Event) => {
      ev.preventDefault();
      pwaState.prompt = ev;
    };
    const onInstalled = () => {
      pwaState.prompt = null;
      pwaState.installed = true;
    };
    const onReject = (ev: PromiseRejectionEvent) => {
      const msg = ev.reason?.message || (typeof ev.reason === 'string' ? ev.reason : '');
      if (msg) {
        ev.preventDefault();
        showToast(msg, true);
      }
    };
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('unhandledrejection', onReject);
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('unhandledrejection', onReject);
    };
  });
</script>

{@render children()}
<ToastHost />

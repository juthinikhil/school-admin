<script lang="ts">
  import type { Snippet } from 'svelte';
  import '../app.css';
  import ToastHost from '#lib/components/ToastHost.svelte';
  import { appHref, pwaState, showToast } from '#lib/school.svelte';

  let { children }: { children: Snippet } = $props();
  let isPublicDemo = $state(false);

  $effect(() => {
    if (typeof window === 'undefined') return;
    isPublicDemo = window.location.hostname.endsWith('.ts.net');
    document.documentElement.style.setProperty('--banner-offset', isPublicDemo ? '28px' : '0px');
    return () => {
      document.documentElement.style.setProperty('--banner-offset', '0px');
    };
  });

  $effect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register(appHref('/sw.js'), { scope: appHref('/') })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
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

{#if isPublicDemo}
  <div class="sticky top-0 z-[100] bg-amber-400 px-3 py-1 text-center text-[11px] font-bold tracking-wide text-black" role="status">
    DEMO INSTANCE — public showcase with sample data. Do not enter real personal or institutional information.
  </div>
{/if}

{@render children()}
<ToastHost />

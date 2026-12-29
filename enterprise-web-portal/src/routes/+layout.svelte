<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onNavigate } from '$app/navigation';
  import '../app.css';
  import ToastHost from '#lib/components/ToastHost.svelte';
  import { appHref, pwaState, showToast } from '#lib/school.svelte';

  let { children }: { children: Snippet } = $props();
  let isPublicDemo = $state(false);

  onNavigate((navigation) => {
    if (typeof document === 'undefined' || !document.startViewTransition) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (navigation.from?.url.pathname === navigation.to?.url.pathname) return;

    return new Promise((resolve) => {
      document.startViewTransition(async () => {
        resolve();
        await navigation.complete;
      });
    });
  });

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

    // Progressively enhance every .tabs strip across all routes with:
    // - spring-sliding raised thumb indicator (.tabs-thumb)
    // - overflow fade cues (data-fade-left / data-fade-right)
    // - WAI-ARIA tablist/tab semantics + ArrowLeft/ArrowRight navigation
    const positionTabsThumb = (el: HTMLElement) => {
      const active = el.querySelector<HTMLButtonElement>(':scope > .tab-btn.active');
      let thumb = el.querySelector<HTMLSpanElement>(':scope > .tabs-thumb');
      if (!active) {
        if (thumb) thumb.style.opacity = '0';
        return;
      }
      if (!thumb) {
        thumb = document.createElement('span');
        thumb.className = 'tabs-thumb';
        thumb.setAttribute('aria-hidden', 'true');
        el.prepend(thumb);
        thumb.style.transition = 'none';
        thumb.style.width = `${active.offsetWidth}px`;
        thumb.style.transform = `translate3d(${active.offsetLeft}px, 0, 0)`;
        void thumb.offsetWidth;
        thumb.style.transition = '';
      } else {
        thumb.style.width = `${active.offsetWidth}px`;
        thumb.style.transform = `translate3d(${active.offsetLeft}px, 0, 0)`;
      }
      thumb.style.opacity = '1';
      if (!el.classList.contains('has-sliding-thumb')) {
        el.classList.add('has-sliding-thumb');
      }
    };

    const updateTabsStrip = (el: HTMLElement) => {
      if (!el.hasAttribute('role')) el.setAttribute('role', 'tablist');
      const btns = Array.from(el.querySelectorAll<HTMLButtonElement>(':scope > .tab-btn'));
      btns.forEach((b) => {
        if (!b.hasAttribute('role')) b.setAttribute('role', 'tab');
        const active = b.classList.contains('active');
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      const left = el.scrollLeft > 4;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      el.toggleAttribute('data-fade-left', left);
      el.toggleAttribute('data-fade-right', right);
      positionTabsThumb(el);
    };

    const enhanceAllTabs = () => {
      document.querySelectorAll<HTMLElement>('.tabs').forEach(updateTabsStrip);
    };

    enhanceAllTabs();
    const mo = new MutationObserver(() => requestAnimationFrame(enhanceAllTabs));
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

    const onScrollCapture = (e: Event) => {
      const target = e.target;
      if (target instanceof HTMLElement && target.classList.contains('tabs')) {
        updateTabsStrip(target);
      }
    };

    const onResize = () => enhanceAllTabs();

    const onTabsKeydown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const t = e.target;
      if (!(t instanceof HTMLButtonElement) || !t.classList.contains('tab-btn')) return;
      const strip = t.closest<HTMLElement>('.tabs');
      if (!strip) return;
      const btns = Array.from(strip.querySelectorAll<HTMLButtonElement>(':scope > .tab-btn:not(:disabled)'));
      const idx = btns.indexOf(t);
      if (idx === -1 || btns.length < 2) return;
      e.preventDefault();
      const nextIdx = e.key === 'ArrowRight' ? (idx + 1) % btns.length : (idx - 1 + btns.length) % btns.length;
      const next = btns[nextIdx];
      next.focus();
      next.click();
      next.scrollIntoView({ behavior: 'auto', inline: 'nearest', block: 'nearest' });
    };

    document.addEventListener('scroll', onScrollCapture, true);
    document.addEventListener('keydown', onTabsKeydown);
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('unhandledrejection', onReject);
      document.removeEventListener('scroll', onScrollCapture, true);
      document.removeEventListener('keydown', onTabsKeydown);
      window.removeEventListener('resize', onResize);
      mo.disconnect();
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

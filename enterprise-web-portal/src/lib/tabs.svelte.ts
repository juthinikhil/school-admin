import { goto } from '$app/navigation';
import { page } from '$app/state';

/**
 * Push a `?tab=` query param into SvelteKit history so browser Back/Forward
 * steps through previously opened tabs before leaving the route.
 */
export function selectTab<T extends string>(next: T, defaultTab?: T): void {
  const url = new URL(page.url.href);
  const current = url.searchParams.get('tab');
  if (defaultTab && next === defaultTab) {
    if (!current) return;
    url.searchParams.delete('tab');
  } else {
    if (current === next) return;
    url.searchParams.set('tab', next);
  }
  goto(`${url.pathname}${url.search}${url.hash}`, {
    replace: false,
    shallow: true,
    reset: false
  });
}

/**
 * Read a validated `?tab=` query param from the current route URL.
 */
export function readTabParam<T extends string>(allowed: readonly T[]): T | null {
  const raw = page.url.searchParams.get('tab');
  if (raw && (allowed as readonly string[]).includes(raw)) {
    return raw as T;
  }
  return null;
}

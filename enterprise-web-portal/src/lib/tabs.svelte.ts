import { goto } from '$app/navigation';
import { page } from '$app/state';

/**
 * In SvelteKit 3, `goto(..., { shallow: true })` updates `page.shallow.url`
 * while `page.url` remains at the initial URL. Read the active URL from
 * `page.shallow?.url ?? page.url` so tab clicks and Back/Forward stay reactive.
 */
export function getActiveUrl(): URL {
  return new URL((page.shallow?.url ?? page.url).href);
}

/**
 * Push a `?tab=` query param into SvelteKit history so browser Back/Forward
 * steps through previously opened tabs before leaving the route.
 */
export function selectTab<T extends string>(next: T, defaultTab?: T): void {
  const url = getActiveUrl();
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
 * Read a validated `?tab=` query param from the active route URL.
 * Pass `defaultTab` so returning to the default tab (no `?tab=`) updates state.
 */
export function readTabParam<T extends string>(allowed: readonly T[], defaultTab?: T): T | null {
  const raw = getActiveUrl().searchParams.get('tab');
  if (raw && (allowed as readonly string[]).includes(raw)) {
    return raw as T;
  }
  return defaultTab ?? null;
}

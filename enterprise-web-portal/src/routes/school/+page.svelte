<script lang="ts">
  import { page } from '$app/state';
  import { Building2, ArrowLeft } from '@lucide/svelte';
  import FlagshipHome from '#lib/components/FlagshipHome.svelte';
  import {
    apiFetch,
    appHref,
    applyTheme,
    getTheme,
    initLang,
    type TenantConfig
  } from '#lib/school.svelte';

  let loading = $state(true);
  let notFound = $state(false);
  let errorMsg = $state('');
  let slug = $state('');
  let schoolTenant = $state<TenantConfig | null>(null);

  $effect(() => {
    if (typeof window === 'undefined') return;
    initLang();
    applyTheme(getTheme());

    const nextSlug = (page.url.searchParams.get('slug') || '').trim();
    slug = nextSlug;

    if (!nextSlug) {
      schoolTenant = null;
      notFound = true;
      errorMsg = '';
      loading = false;
      return;
    }

    let cancelled = false;
    const ac = new AbortController();
    loading = true;
    notFound = false;
    errorMsg = '';

    apiFetch<{ tenant?: TenantConfig | null }>(
      `/api/auth/tenants/by-slug/${encodeURIComponent(nextSlug)}`,
      { signal: ac.signal }
    )
      .then((res) => {
        if (cancelled) return;
        if (res?.tenant && res.tenant.id) {
          schoolTenant = res.tenant;
          notFound = false;
          errorMsg = '';
        } else {
          schoolTenant = null;
          notFound = true;
          errorMsg = '';
        }
      })
      .catch((err: unknown) => {
        const e = err as { name?: string; status?: number; message?: string };
        if (cancelled || e?.name === 'AbortError') return;
        schoolTenant = null;
        notFound = true;
        errorMsg = e?.status === 404 ? '' : e?.message || '';
      })
      .finally(() => {
        if (!cancelled) loading = false;
      });

    return () => {
      cancelled = true;
      ac.abort();
    };
  });
</script>

<svelte:head>
  <title>
    {schoolTenant
      ? `${schoolTenant.schoolName} · School Homepage`
      : notFound
        ? 'School Not Found · Jananvarta'
        : 'Loading School · Jananvarta'}
  </title>
</svelte:head>

{#if loading}
  <div class="school-state-page" aria-busy="true" aria-label="Loading school homepage">
    <div class="school-state-card">
      <div class="skeleton" style="width: 34%; height: 14px; margin-bottom: 18px;"></div>
      <div class="skeleton" style="width: 72%; height: 34px; margin-bottom: 12px;"></div>
      <div class="skeleton" style="width: 58%; height: 16px; margin-bottom: 24px;"></div>
      <div class="school-skeleton-grid">
        <div class="skeleton" style="height: 84px;"></div>
        <div class="skeleton" style="height: 84px;"></div>
      </div>
    </div>
  </div>
{:else if notFound || !schoolTenant}
  <div class="school-state-page">
    <div class="school-state-card school-404">
      <div class="school-404-icon" aria-hidden="true">
        <Building2 size={28} />
      </div>
      <span class="school-404-code">404</span>
      <h1>School page not found</h1>
      <p>
        {#if slug}
          We couldn't find an active school homepage matching <code>{slug}</code>.
        {:else}
          No school slug was provided in the address bar.
        {/if}
        {#if errorMsg}
          <br /><small class="school-err-detail">{errorMsg}</small>
        {/if}
      </p>
      <div class="school-404-actions">
        <a href={appHref('/')} class="btn btn-primary">
          <ArrowLeft size={15} />
          <span>Platform Home</span>
        </a>
        <a href={appHref('/login')} class="btn btn-soft">Sign In</a>
      </div>
    </div>
  </div>
{:else}
  <FlagshipHome tenantOverride={schoolTenant} isSchoolSite={true} />
{/if}

<style>
  .school-state-page {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 1.5rem;
    background-color: var(--bg-stage);
    color: var(--ink-primary);
  }

  .school-state-card {
    width: min(36rem, 100%);
    background-color: var(--bg-surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-card);
    padding: clamp(1.5rem, 4vw, 2.5rem);
  }

  .school-skeleton-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .school-404 {
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.625rem;
  }

  .school-404-icon {
    width: 3.5rem;
    height: 3.5rem;
    display: grid;
    place-items: center;
    border-radius: var(--radius-control);
    background-color: var(--accent-wash);
    color: var(--accent-signal);
    margin-bottom: 0.25rem;
  }

  .school-404-code {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    color: var(--ink-muted);
  }

  .school-404 h1 {
    font-size: clamp(1.4rem, 3vw, 1.85rem);
  }

  .school-404 p {
    margin: 0.25rem 0 0.75rem;
    max-width: 40ch;
    color: var(--ink-secondary);
    font-size: 0.92rem;
    line-height: 1.55;
  }

  .school-err-detail {
    color: var(--status-danger);
  }

  .school-404-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0.625rem;
  }
</style>

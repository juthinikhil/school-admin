<script lang="ts">
  import { onMount } from 'svelte';
  import {
    ExternalLink,
    Eye,
    LayoutPanelTop,
    Megaphone,
    Palette,
    RotateCcw,
    Save,
    Sparkles,
    Type
  } from '@lucide/svelte';
  import {
    DEFAULT_HOMEPAGE_SETTINGS,
    DEFAULT_THEME_SETTINGS,
    THEME_PRESETS,
    apiFetch,
    appHref,
    applyWholeSiteTheme,
    computeThemeStyle,
    getSiteSettings,
    isValidHexColor,
    refreshTenantBranding,
    sanitizeHref,
    showToast,
    tenantState,
    type HomepageSettings,
    type ThemePresetId,
    type ThemeSettings
  } from '#lib/school.svelte';

  let { onSaved }: { onSaved?: () => void } = $props();

  const RADIUS_OPTIONS: { id: ThemeSettings['radius']; label: string; hint: string }[] = [
    { id: 'sharp', label: 'Sharp', hint: '6px' },
    { id: 'rounded', label: 'Rounded', hint: 'Default' },
    { id: 'soft', label: 'Soft', hint: '28px' }
  ];

  const VISIBILITY_ITEMS: { key: keyof Pick<
    HomepageSettings,
    | 'showTicker'
    | 'showSandbox'
    | 'showChapters'
    | 'showModules'
    | 'showScope'
    | 'showLiveStats'
    | 'showEnquiry'
    | 'showClosing'
  >; label: string; desc: string }[] = [
    { key: 'showTicker', label: 'Scrolling Module Ticker', desc: 'Dark chalkboard marquee strip beneath the hero cover.' },
    { key: 'showSandbox', label: 'Interactive Role Sandbox', desc: '“Step into any role” demo switcher before login.' },
    { key: 'showChapters', label: 'Four-Chapter Walkthrough (#chapters)', desc: 'Sticky narrative sections and side chapter rail.' },
    { key: 'showModules', label: 'Module Shelf Index (#modules)', desc: 'Numbered 14-workspace index linked to portal routes.' },
    { key: 'showScope', label: 'Complete Scope Pillars (#inside)', desc: 'Four capability cards covering day-scholar, hostel & ops.' },
    { key: 'showLiveStats', label: 'Live Ledger & Hero Snapshot (#live)', desc: 'Shows the hero snapshot card and live KPI ledger. Unauthenticated visitors see sample live ledger stats until signed in.' },
    { key: 'showEnquiry', label: 'Enquiry Form & Contact Cards (#enquiry)', desc: 'Public callback form, optional confirmation email, WhatsApp & phone cards.' },
    { key: 'showClosing', label: 'Closing CTA Band', desc: 'Final call-to-action panel directly above the footer.' }
  ];

  let form = $state<HomepageSettings>({ ...DEFAULT_HOMEPAGE_SETTINGS });
  let themeForm = $state<ThemeSettings>({ ...DEFAULT_THEME_SETTINGS });
  let loadedForTenant = $state('');
  let lastSnapshot = $state('');
  let dirty = $state(false);
  let saving = $state(false);
  let hexDraft = $state('');
  let hexError = $state('');

  function hydrateFromTenant(force = false) {
    const tenant = tenantState.value;
    const tid = tenant?.id || '';
    const site = getSiteSettings(tenant);
    const hp = site.homepage || DEFAULT_HOMEPAGE_SETTINGS;
    const th = site.theme || DEFAULT_THEME_SETTINGS;
    const snap = JSON.stringify({ hp, th });
    if (!force && tid === loadedForTenant && (dirty || snap === lastSnapshot)) return;
    form = { ...DEFAULT_HOMEPAGE_SETTINGS, ...hp };
    themeForm = { ...DEFAULT_THEME_SETTINGS, ...th };
    hexDraft = themeForm.accentHex || form.customAccentHex || '';
    hexError = '';
    loadedForTenant = tid;
    lastSnapshot = snap;
    dirty = false;
  }

  onMount(() => {
    hydrateFromTenant(true);
  });

  $effect(() => {
    const tid = tenantState.value?.id || '';
    const site = getSiteSettings(tenantState.value);
    const hp = site.homepage || DEFAULT_HOMEPAGE_SETTINGS;
    const th = site.theme || DEFAULT_THEME_SETTINGS;
    const snap = JSON.stringify({ hp, th });
    if (tid && tid !== loadedForTenant) {
      hydrateFromTenant(true);
    } else if (!dirty && snap !== lastSnapshot) {
      hydrateFromTenant(true);
    }
  });

  const previewIsDark = $derived(themeForm.defaultMode === 'dark');
  const previewAccentStyle = $derived(computeThemeStyle(themeForm, previewIsDark));

  const safePreviewLogo = $derived.by(() => {
    const clean = sanitizeHref(form.logoUrl, '');
    if (!clean || clean.startsWith('#') || /^(mailto:|tel:)/i.test(clean)) {
      return appHref('/school-icon.svg');
    }
    return clean.startsWith('/') ? appHref(clean) : clean;
  });

  let previewLogoFailed = $state(false);
  $effect(() => {
    form.logoUrl;
    previewLogoFailed = false;
  });

  function isHrefUnsafe(raw: string): boolean {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return false;
    return sanitizeHref(trimmed, '__INVALID__') === '__INVALID__';
  }

  function handleHexInput(value: string) {
    hexDraft = value;
    dirty = true;
    const trimmed = value.trim();
    if (!trimmed) {
      form.customAccentHex = '';
      themeForm.accentHex = '';
      hexError = '';
      return;
    }
    if (isValidHexColor(trimmed)) {
      const upper = trimmed.toUpperCase();
      form.customAccentHex = upper;
      themeForm.accentHex = upper;
      hexError = '';
    } else {
      hexError = 'Use a 6-digit hex color like #1B4332';
    }
  }

  function pickPreset(presetId: ThemePresetId) {
    dirty = true;
    themeForm.preset = presetId;
    themeForm.accentHex = '';
    form.customAccentHex = '';
    hexDraft = '';
    hexError = '';
  }

  function clearCustomHex() {
    dirty = true;
    hexDraft = '';
    form.customAccentHex = '';
    themeForm.accentHex = '';
    hexError = '';
  }

  function resetDefaults() {
    form = { ...DEFAULT_HOMEPAGE_SETTINGS };
    themeForm = { ...DEFAULT_THEME_SETTINGS };
    hexDraft = '';
    hexError = '';
    dirty = true;
    showToast('Defaults loaded — click Save Live to publish.');
  }

  async function saveLive(e?: Event) {
    e?.preventDefault();
    const trimmedHex = hexDraft.trim();
    if (trimmedHex && !isValidHexColor(trimmedHex)) {
      hexError = 'Enter a valid #RRGGBB hex color or click Clear.';
      showToast('Fix the custom accent hex color before saving.', true);
      return;
    }
    const normalizedHex = trimmedHex ? trimmedHex.toUpperCase() : '';
    form.customAccentHex = normalizedHex;
    form.defaultTheme = themeForm.defaultMode;
    themeForm.accentHex = normalizedHex;
    hexError = '';
    saving = true;
    try {
      await apiFetch('/api/auth/tenants/current', {
        method: 'PUT',
        body: JSON.stringify({
          siteSettings: {
            homepage: { ...form, customAccentHex: normalizedHex, defaultTheme: themeForm.defaultMode },
            theme: { ...themeForm, accentHex: normalizedHex },
            announcementBanner: form.showAnnouncement ? form.announcementText : '',
            themeMode: themeForm.defaultMode === 'system' ? 'light' : themeForm.defaultMode
          }
        })
      });
      await refreshTenantBranding();
      applyWholeSiteTheme(getSiteSettings(tenantState.value).theme);
      const nextSite = getSiteSettings(tenantState.value);
      lastSnapshot = JSON.stringify({ hp: nextSite.homepage || form, th: nextSite.theme || themeForm });
      loadedForTenant = tenantState.value?.id || loadedForTenant;
      dirty = false;
      showToast('Homepage & whole-site theme saved live!');
      onSaved?.();
    } catch (err: any) {
      showToast(err?.message || 'Could not save homepage & theme settings.', true);
    } finally {
      saving = false;
    }
  }
</script>

<form
  class="hp-editor"
  onsubmit={saveLive}
  oninput={() => (dirty = true)}
  onchange={() => (dirty = true)}
>
  <section class="card hp-toolbar">
    <div class="card-header" style="margin-bottom: 0; align-items: center;">
      <div>
        <h3 style="margin: 0 0 2px;">Public Homepage Editor</h3>
        <small style="color: var(--muted);">
          Customize copy, branding, section visibility, default theme, and accent color for <code class="mono">{tenantState.value.id}</code>. Plain text only — HTML is escaped safely.
        </small>
      </div>
      <div class="chip-row">
        <a class="btn btn-soft btn-sm" href={appHref('/')} target="_blank" rel="noopener">
          Preview / <ExternalLink size={13} />
        </a>
        <button type="button" class="btn btn-soft btn-sm" onclick={resetDefaults} disabled={saving}>
          <RotateCcw size={13} /> Reset Defaults
        </button>
        <button type="submit" class="btn btn-primary btn-sm" disabled={saving}>
          <Save size={13} /> {saving ? 'Saving…' : 'Save Live'}
        </button>
      </div>
    </div>
  </section>

  <div class="hp-layout">
    <div class="hp-main">
      <!-- 1. Announcement Ribbon -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="hp-section-title"><Megaphone size={16} /> 1. Announcement Ribbon</h3>
            <small style="color: var(--muted);">Top chalkboard strip displayed above the masthead.</small>
          </div>
          <span class={`badge ${form.showAnnouncement ? 'good' : ''}`}>
            {form.showAnnouncement ? 'Visible' : 'Hidden'}
          </span>
        </div>

        <div class="list" style="gap: 0.75rem;">
          <label class="list-item" style="cursor: pointer;">
            <span>
              <strong>Show Announcement Ribbon</strong>
              <small>Also syncs the legacy top announcement banner setting on save.</small>
            </span>
            <input type="checkbox" bind:checked={form.showAnnouncement} />
          </label>

          <label class="field">
            Announcement Text
            <input bind:value={form.announcementText} placeholder="Admissions Open 2026–27..." />
          </label>

          <div class="form-row">
            <label class="field">
              CTA Label
              <input bind:value={form.announcementCtaLabel} placeholder="Enquire →" />
            </label>
            <label class="field">
              CTA Link
              <input bind:value={form.announcementCtaHref} placeholder="#enquiry or /login" />
              {#if isHrefUnsafe(form.announcementCtaHref)}
                <small class="hp-warn">Only /, #, https://, http://, mailto:, or tel: links are allowed — unsafe URLs fall back safely.</small>
              {/if}
            </label>
          </div>
        </div>
      </section>

      <!-- 2. Brand & Masthead -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="hp-section-title"><Sparkles size={16} /> 2. Brand &amp; Masthead</h3>
            <small style="color: var(--muted);">Logo mark, wordmark, and tagline used in the header, browser tab, and footer.</small>
          </div>
        </div>

        <div class="list" style="gap: 0.75rem;">
          <div class="form-row">
            <label class="field">
              Brand Name
              <input bind:value={form.brandName} placeholder="Jananvarta" />
            </label>
            <label class="field">
              Tagline
              <input bind:value={form.brandTagline} placeholder="Campus operations" />
            </label>
          </div>

          <div class="hp-logo-row">
            <label class="field" style="flex: 1 1 auto;">
              Logo URL (optional)
              <input bind:value={form.logoUrl} placeholder="/school-icon.svg or https://example.com/logo.png" />
              <small style="color: var(--muted);">Leave blank to use the built-in campus icon. Relative paths (/…) or https:// URLs only.</small>
              {#if isHrefUnsafe(form.logoUrl)}
                <small class="hp-warn">Unsafe URL rejected — default emblem will be shown.</small>
              {/if}
            </label>
            <div class="soft-panel hp-logo-box" aria-label="Logo preview">
              <img
                src={previewLogoFailed ? appHref('/school-icon.svg') : safePreviewLogo}
                alt="Brand logo preview"
                onerror={() => (previewLogoFailed = true)}
              />
            </div>
          </div>
        </div>
      </section>

      <!-- 3. Hero Section -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="hp-section-title"><LayoutPanelTop size={16} /> 3. Hero Section</h3>
            <small style="color: var(--muted);">Above-the-fold editorial cover headline, supporting copy, and primary actions.</small>
          </div>
        </div>

        <div class="list" style="gap: 0.75rem;">
          <div class="form-row">
            <label class="field">
              Kicker Label
              <input bind:value={form.heroKicker} placeholder="The campus operating system" />
            </label>
            <label class="field">
              Number Tag
              <input bind:value={form.heroKickerNo} placeholder="No. 01" />
            </label>
          </div>

          <div class="form-row">
            <label class="field">
              Headline Line 1
              <input bind:value={form.heroHeadlineLine1} placeholder="Run the whole" />
            </label>
            <label class="field">
              Headline Line 2
              <input bind:value={form.heroHeadlineLine2} placeholder="school from one" />
            </label>
          </div>

          <label class="field">
            Italic Emphasis Line (accent color)
            <input bind:value={form.heroHeadlineEm} placeholder="calm place." />
          </label>

          <label class="field">
            Supporting Subcopy
            <textarea rows={3} bind:value={form.heroSubcopy} placeholder="Attendance, fees, classrooms..."></textarea>
          </label>

          <div class="form-row">
            <label class="field">
              Primary CTA Label
              <input bind:value={form.heroPrimaryCtaLabel} placeholder="Open dashboard" />
            </label>
            <label class="field">
              Primary CTA Link
              <input bind:value={form.heroPrimaryCtaHref} placeholder="/login" />
              {#if isHrefUnsafe(form.heroPrimaryCtaHref)}
                <small class="hp-warn">Unsafe link rejected — will fall back to /login.</small>
              {/if}
            </label>
          </div>

          <div class="form-row">
            <label class="field">
              Secondary CTA Label
              <input bind:value={form.heroSecondaryCtaLabel} placeholder="Read the features" />
            </label>
            <label class="field">
              Secondary CTA Link
              <input bind:value={form.heroSecondaryCtaHref} placeholder="#chapters" />
              {#if isHrefUnsafe(form.heroSecondaryCtaHref)}
                <small class="hp-warn">Unsafe link rejected — will fall back to #chapters.</small>
              {/if}
            </label>
          </div>
        </div>
      </section>

      <!-- 4. Section Visibility Toggles -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="hp-section-title"><Eye size={16} /> 4. Section Visibility</h3>
            <small style="color: var(--muted);">Toggle public sections on or off. Navigation links automatically hide for turned-off sections.</small>
          </div>
        </div>

        <div class="list">
          {#each VISIBILITY_ITEMS as item (item.key)}
            <label class="list-item" style="cursor: pointer;">
              <span>
                <strong>{item.label}</strong>
                <small>{item.desc}</small>
              </span>
              <input type="checkbox" bind:checked={form[item.key]} />
            </label>
          {/each}
        </div>
      </section>

      <!-- 5. Closing & Footer Copy -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="hp-section-title"><Type size={16} /> 5. Closing &amp; Footer Copy</h3>
            <small style="color: var(--muted);">Final call-to-action band and bottom copyright/status bar.</small>
          </div>
        </div>

        <div class="list" style="gap: 0.75rem;">
          <label class="field">
            Closing Kicker
            <input bind:value={form.closingKicker} placeholder="Start the day" />
          </label>

          <div class="form-row">
            <label class="field">
              Closing Title
              <input bind:value={form.closingTitle} placeholder="Bring the whole campus" />
            </label>
            <label class="field">
              Closing Italic Emphasis
              <input bind:value={form.closingTitleEm} placeholder="into focus." />
            </label>
          </div>

          <label class="field">
            Closing Note
            <textarea rows={2} bind:value={form.closingNote} placeholder="Principal, teacher, parent..."></textarea>
          </label>

          <div class="form-row">
            <label class="field">
              Footer Copyright Text
              <input bind:value={form.footerCopyright} placeholder="Jananvarta · Campus operations" />
              <small style="color: var(--muted);">Prefix with © and year yourself, or leave plain to prepend © {new Date().getFullYear()} automatically.</small>
            </label>
            <label class="field">
              Footer Status Text
              <input bind:value={form.footerStatusText} placeholder="All services operational" />
            </label>
          </div>
        </div>
      </section>
    </div>

    <!-- 6. Whole-Site Theme Engine & Live Mini Preview -->
    <aside class="hp-side">
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="hp-section-title"><Palette size={16} /> 6. Whole-Site Theme Engine</h3>
            <small style="color: var(--muted);">Applies across the public homepage <strong>and</strong> all logged-in workspaces for this school.</small>
          </div>
        </div>

        <div class="list" style="gap: 0.875rem;">
          <div>
            <span class="hp-label">Default Light / Dark Mode</span>
            <div class="chip-row" role="group" aria-label="Default site theme mode">
              <button
                type="button"
                class={`chip ${themeForm.defaultMode === 'light' ? 'active' : ''}`}
                onclick={() => {
                  themeForm.defaultMode = 'light';
                  form.defaultTheme = 'light';
                  dirty = true;
                }}
              >☀ Light</button>
              <button
                type="button"
                class={`chip ${themeForm.defaultMode === 'dark' ? 'active' : ''}`}
                onclick={() => {
                  themeForm.defaultMode = 'dark';
                  form.defaultTheme = 'dark';
                  dirty = true;
                }}
              >☾ Dark</button>
              <button
                type="button"
                class={`chip ${themeForm.defaultMode === 'system' ? 'active' : ''}`}
                onclick={() => {
                  themeForm.defaultMode = 'system';
                  form.defaultTheme = 'system';
                  dirty = true;
                }}
              >System</button>
            </div>
            <small style="display: block; margin-top: 0.35rem; color: var(--muted);">
              Used when a visitor has no saved light/dark override in their browser.
            </small>
          </div>

          <div>
            <span class="hp-label">Corner Radius Style</span>
            <div class="chip-row" role="group" aria-label="Whole-site corner radius">
              {#each RADIUS_OPTIONS as ro (ro.id)}
                <button
                  type="button"
                  class={`chip ${themeForm.radius === ro.id ? 'active' : ''}`}
                  onclick={() => {
                    themeForm.radius = ro.id;
                    dirty = true;
                  }}
                >{ro.label} <span style="opacity: 0.65; font-size: 0.68rem;">({ro.hint})</span></button>
              {/each}
            </div>
          </div>

          <div>
            <span class="hp-label">Theme Palette Presets (8)</span>
            <div class="hp-swatches">
              {#each THEME_PRESETS as preset (preset.id)}
                {@const isSelected = !themeForm.accentHex && themeForm.preset === preset.id}
                <button
                  type="button"
                  class={`hp-swatch ${isSelected ? 'active' : ''}`}
                  onclick={() => pickPreset(preset.id)}
                  aria-pressed={isSelected}
                  title={`${preset.label} (${preset.hex})`}
                >
                  <span
                    class="hp-swatch-dot"
                    style:background-color={preset.hex}
                  ></span>
                  <span>{preset.label}</span>
                </button>
              {/each}
            </div>
          </div>

          <div class="hp-hex-row">
            <label class="field" style="flex: 1 1 0%; min-width: 0;">
              Custom Brand Accent Hex (#RRGGBB)
              <input
                value={hexDraft}
                oninput={(e) => handleHexInput((e.target as HTMLInputElement).value)}
                placeholder="#1B4332 (overrides preset)"
                class="mono"
                maxlength={7}
              />
            </label>
            <input
              type="color"
              class="hp-color-picker"
              aria-label="Pick custom accent color"
              value={isValidHexColor(hexDraft) ? hexDraft : THEME_PRESETS.find((p) => p.id === themeForm.preset)?.hex || '#3C5A78'}
              oninput={(e) => handleHexInput((e.target as HTMLInputElement).value)}
            />
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="align-self: flex-end;"
              onclick={clearCustomHex}
            >Clear</button>
          </div>
          {#if hexError}
            <small class="hp-warn">{hexError}</small>
          {/if}
        </div>
      </section>

      <!-- Live Mini Preview -->
      <section class="card">
        <div class="card-header" style="margin-bottom: 0.75rem;">
          <div>
            <h3 style="margin: 0;">Live Mini Preview</h3>
            <small style="color: var(--muted);">Instant snapshot · {themeForm.defaultMode} · {themeForm.radius} · {themeForm.accentHex || themeForm.preset}</small>
          </div>
          <span class={`badge ${dirty ? 'warn' : 'good'}`}>
            {dirty ? 'Unsaved' : 'Synced'}
          </span>
        </div>

        <div
          class={`soft-panel hp-preview ${previewIsDark ? 'is-dark' : ''}`}
          style={previewAccentStyle}
        >
          {#if form.showAnnouncement && form.announcementText.trim()}
            <div class="hp-prev-ribbon">
              <span>{form.announcementText}</span>
              {#if form.announcementCtaLabel.trim()}
                <strong>{form.announcementCtaLabel}</strong>
              {/if}
            </div>
          {/if}

          <div class="hp-prev-mast">
            <img
              src={previewLogoFailed ? appHref('/school-icon.svg') : safePreviewLogo}
              alt=""
              onerror={() => (previewLogoFailed = true)}
            />
            <div class="hp-prev-brand">
              <strong>{form.brandName || 'Jananvarta'}</strong>
              <small>{form.brandTagline || 'Campus operations'}</small>
            </div>
            <span class="hp-prev-cta-mini">{form.heroPrimaryCtaLabel || 'Open'}</span>
          </div>

          <div class="hp-prev-hero">
            <div class="hp-prev-kicker">
              <span class="hp-prev-rule"></span>
              <span>{form.heroKicker || 'The campus operating system'}</span>
              {#if form.heroKickerNo}
                <span class="hp-prev-no">{form.heroKickerNo}</span>
              {/if}
            </div>

            <div class="hp-prev-title">
              <span>{form.heroHeadlineLine1}</span>
              <span>{form.heroHeadlineLine2}</span>
              <em>{form.heroHeadlineEm}</em>
            </div>

            <p class="hp-prev-sub">{form.heroSubcopy}</p>

            <div class="hp-prev-actions">
              <span class="hp-prev-btn">{form.heroPrimaryCtaLabel || 'Open dashboard'}</span>
              <span class="hp-prev-link">{form.heroSecondaryCtaLabel || 'Read the features'}</span>
            </div>
          </div>

          <div class="hp-prev-sections">
            {#if form.showTicker}<span>Ticker</span>{/if}
            {#if form.showSandbox}<span>Sandbox</span>{/if}
            {#if form.showChapters}<span>Chapters</span>{/if}
            {#if form.showModules}<span>Modules</span>{/if}
            {#if form.showScope}<span>Scope</span>{/if}
            {#if form.showLiveStats}<span>Live Stats</span>{/if}
            {#if form.showEnquiry}<span>Enquiry</span>{/if}
            {#if form.showClosing}<span>Closing</span>{/if}
          </div>

          <div class="hp-prev-foot">
            <span>{form.footerCopyright.trim().startsWith('©') ? form.footerCopyright : `© ${new Date().getFullYear()} ${form.footerCopyright}`}</span>
            <span class="hp-prev-status"><i></i>{form.footerStatusText}</span>
          </div>
        </div>

        <div class="hp-side-actions">
          <button type="submit" class="btn btn-primary" style="flex: 1 1 auto; justify-content: center;" disabled={saving}>
            <Save size={14} /> {saving ? 'Saving…' : 'Save Live'}
          </button>
          <a class="btn btn-soft" href={appHref('/')} target="_blank" rel="noopener">
            Preview / <ExternalLink size={14} />
          </a>
        </div>
      </section>
    </aside>
  </div>
</form>

<style>
  .hp-editor {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .hp-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.9fr);
    gap: 1rem;
    align-items: start;
  }

  .hp-main,
  .hp-side {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }

  .hp-side {
    position: sticky;
    top: calc(var(--masthead-height, 3.75rem) + 1rem);
  }

  .hp-section-title {
    margin: 0 0 2px;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
  }

  .hp-label {
    display: block;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--ink-secondary);
    margin-bottom: 0.45rem;
  }

  .hp-warn {
    color: var(--status-danger);
    font-size: 0.74rem;
    font-weight: 500;
  }

  .hp-logo-row {
    display: flex;
    align-items: flex-end;
    gap: 0.75rem;
  }

  .hp-logo-box {
    width: 3rem;
    height: 3rem;
    flex-shrink: 0;
    padding: 0.35rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .hp-logo-box img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    border-radius: 6px;
  }

  .hp-swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }

  .hp-swatch {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    height: 2rem;
    padding: 0 0.65rem 0 0.45rem;
    border: 1px solid var(--border-subtle);
    border-radius: 999px;
    background: var(--bg-surface);
    color: var(--ink-secondary);
    font-size: 0.74rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: var(--shadow-raised-xs);
    transition: border-color var(--dur-ui) var(--ease-os), color var(--dur-ui) var(--ease-os), box-shadow var(--dur-ui) var(--ease-os);
  }

  .hp-swatch:hover {
    color: var(--ink-primary);
    box-shadow: var(--shadow-raised-sm);
  }

  .hp-swatch.active {
    border-color: var(--accent-signal);
    color: var(--ink-primary);
    box-shadow: var(--shadow-inset-sm);
  }

  .hp-swatch-dot {
    width: 0.85rem;
    height: 0.85rem;
    border-radius: 50%;
    border: 1px solid rgba(255, 255, 255, 0.55);
    flex-shrink: 0;
  }

  .hp-hex-row {
    display: flex;
    align-items: flex-end;
    flex-wrap: nowrap;
    gap: 0.5rem;
    min-width: 0;
  }

  .hp-hex-row > .field {
    min-width: 0;
  }

  .hp-color-picker {
    width: 2.5rem !important;
    min-width: 2.5rem !important;
    max-width: 2.5rem !important;
    height: 2.5rem !important;
    min-height: 2.5rem !important;
    padding: 0.15rem !important;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background: var(--bg-surface);
    cursor: pointer;
    flex: 0 0 2.5rem;
  }

  .hp-side-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.875rem;
  }

  /* Live Mini Preview */
  .hp-preview {
    --prev-stage: #E9EEF2;
    --prev-surface: #EDF2F5;
    --prev-ink: #1E2A33;
    --prev-muted: #5E6E79;
    --prev-border: rgba(118, 137, 156, 0.34);
    --prev-chalk: #22303C;
    --prev-chalk-ink: #F2F6F8;
    background: var(--prev-stage);
    color: var(--prev-ink);
    border: 1px solid var(--prev-border);
    padding: 0;
    overflow: hidden;
    border-radius: var(--radius-panel);
  }

  .hp-preview.is-dark {
    --prev-stage: #172029;
    --prev-surface: #1F2A35;
    --prev-ink: #ECF2F6;
    --prev-muted: #A4B4C2;
    --prev-border: rgba(180, 200, 218, 0.2);
    --prev-chalk: #0F171F;
    --prev-chalk-ink: #E8F0F5;
  }

  .hp-prev-ribbon {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0.4rem;
    padding: 0.35rem 0.65rem;
    background: var(--prev-chalk);
    color: var(--prev-chalk-ink);
    font-size: 0.64rem;
    text-align: center;
  }

  .hp-prev-ribbon strong {
    text-decoration: underline;
  }

  .hp-prev-mast {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.55rem 0.75rem;
    background: var(--prev-surface);
    border-bottom: 1px solid var(--prev-border);
  }

  .hp-prev-mast img {
    width: 1.35rem;
    height: 1.35rem;
    border-radius: 3px;
    object-fit: contain;
    flex-shrink: 0;
  }

  .hp-prev-brand {
    display: flex;
    flex-direction: column;
    line-height: 1.05;
    min-width: 0;
  }

  .hp-prev-brand strong {
    font-family: var(--font-display);
    font-size: 0.78rem;
    color: var(--prev-ink);
  }

  .hp-prev-brand small {
    font-family: var(--font-mono);
    font-size: 0.5rem;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--prev-muted);
  }

  .hp-prev-cta-mini {
    margin-left: auto;
    padding: 0.2rem 0.5rem;
    border-radius: 6px;
    background: var(--accent-signal);
    color: var(--ink-on-accent);
    font-size: 0.6rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .hp-prev-hero {
    padding: 0.9rem 0.8rem 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    background-image: radial-gradient(ellipse 60% 60% at 10% 10%, var(--accent-wash), transparent 65%);
  }

  .hp-prev-kicker {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-family: var(--font-mono);
    font-size: 0.52rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--prev-muted);
  }

  .hp-prev-rule {
    width: 1rem;
    height: 1px;
    background: var(--accent-signal);
  }

  .hp-prev-no {
    padding: 0.05rem 0.25rem;
    border: 1px solid var(--prev-border);
    border-radius: 2px;
    color: var(--prev-ink);
  }

  .hp-prev-title {
    display: flex;
    flex-direction: column;
    font-family: var(--font-display);
    font-size: 1.32rem;
    line-height: 0.98;
    letter-spacing: -0.03em;
    color: var(--prev-ink);
  }

  .hp-prev-title em {
    font-style: italic;
    font-weight: 600;
    color: var(--accent-signal);
  }

  .hp-prev-sub {
    margin: 0;
    font-size: 0.68rem;
    line-height: 1.45;
    color: var(--prev-muted);
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .hp-prev-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.55rem;
    margin-top: 0.2rem;
  }

  .hp-prev-btn {
    padding: 0.32rem 0.65rem;
    border-radius: var(--radius-control, 7px);
    background: var(--accent-signal);
    color: var(--ink-on-accent);
    font-size: 0.64rem;
    font-weight: 600;
  }

  .hp-prev-link {
    font-size: 0.64rem;
    font-weight: 600;
    color: var(--prev-ink);
    border-bottom: 1px solid var(--prev-ink);
  }

  .hp-prev-sections {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    padding: 0.45rem 0.75rem;
    border-top: 1px solid var(--prev-border);
    background: var(--prev-surface);
  }

  .hp-prev-sections span {
    font-family: var(--font-mono);
    font-size: 0.52rem;
    padding: 0.1rem 0.35rem;
    border-radius: 999px;
    background: var(--accent-wash);
    color: var(--prev-ink);
  }

  .hp-prev-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.35rem;
    padding: 0.45rem 0.75rem;
    border-top: 1px solid var(--prev-border);
    font-size: 0.56rem;
    color: var(--prev-muted);
    background: var(--prev-surface);
  }

  .hp-prev-status {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  .hp-prev-status i {
    width: 0.35rem;
    height: 0.35rem;
    border-radius: 50%;
    background: var(--status-ok);
  }

  @media (max-width: 1080px) {
    .hp-layout {
      grid-template-columns: minmax(0, 1fr);
    }

    .hp-side {
      position: static;
    }
  }
</style>

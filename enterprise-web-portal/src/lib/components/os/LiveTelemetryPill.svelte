<script lang="ts">
  import { Play, Radio, X } from '@lucide/svelte';
  import {
    IS_STATIC_DEMO,
    apiFetch,
    appHref,
    getToken,
    showToast,
    type UserProfile
  } from '#lib/school.svelte';

  interface AutomationRule {
    ruleKey: string;
    label: string;
    description?: string;
    enabled?: boolean;
    scheduleTime?: string;
    lastRunAt?: string;
  }

  let { user }: { user?: UserProfile } = $props();

  let open = $state(false);
  let sseStatus = $state<'demo' | 'live' | 'ready'>(IS_STATIC_DEMO ? 'demo' : 'ready');
  let wrapEl = $state<HTMLDivElement | null>(null);
  let pillEl = $state<HTMLButtonElement | null>(null);
  let rules = $state<AutomationRule[]>([]);
  let loadingRules = $state(false);
  let runningKey = $state<string | null>(null);

  let canManageRules = $derived(
    user ? ['Principal', 'Staff', 'Accountant', 'Admin'].includes(user.role) : false
  );

  function closePopover(restoreFocus = false) {
    if (!open) return;
    open = false;
    if (restoreFocus) pillEl?.focus();
  }

  function handleKey(e: KeyboardEvent) {
    if (open && e.key === 'Escape') {
      e.stopPropagation();
      closePopover(true);
    }
  }

  function handleClickOutside(e: MouseEvent) {
    if (open && wrapEl && !wrapEl.contains(e.target as Node)) closePopover(false);
  }

  $effect(() => {
    if (typeof window === 'undefined') return;
    if (IS_STATIC_DEMO) {
      sseStatus = 'demo';
      return;
    }
    const tok = getToken();
    if (!tok) {
      sseStatus = 'ready';
      return;
    }

    let es: EventSource | null = null;
    try {
      es = new EventSource(appHref('/api/notify/events/stream?token=' + encodeURIComponent(tok)));
      es.addEventListener('connected', () => {
        sseStatus = 'live';
      });
      es.onopen = () => {
        sseStatus = 'live';
      };
      es.onerror = () => {
        sseStatus = 'ready';
      };
    } catch {
      sseStatus = 'ready';
    }

    return () => {
      es?.close();
    };
  });

  async function loadRules() {
    if (!canManageRules) return;
    loadingRules = true;
    try {
      const res = await apiFetch<{ rules?: AutomationRule[] }>('/api/notify/automation/rules').catch(
        () => ({ rules: [] })
      );
      rules = Array.isArray(res.rules) ? res.rules : [];
    } finally {
      loadingRules = false;
    }
  }

  function togglePopover() {
    open = !open;
    if (open && canManageRules && rules.length === 0) {
      loadRules();
    }
  }

  async function runRule(rule: AutomationRule) {
    if (runningKey) return;
    runningKey = rule.ruleKey;
    try {
      await apiFetch(`/api/notify/automation/rules/${encodeURIComponent(rule.ruleKey)}/run`, {
        method: 'POST'
      });
      showToast(`Triggered automation: ${rule.label}`);
      await loadRules();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to run rule';
      showToast(msg, true);
    } finally {
      runningKey = null;
    }
  }
</script>

<svelte:window onkeydown={handleKey} onclick={handleClickOutside} />

<div class="tele-wrap" bind:this={wrapEl}>
  <button
    type="button"
    class="tele-pill"
    class:is-live={sseStatus === 'live'}
    class:is-demo={sseStatus === 'demo'}
    bind:this={pillEl}
    onclick={togglePopover}
    aria-expanded={open}
    aria-haspopup="dialog"
    aria-label="Live system telemetry and automation rules"
  >
    <span class="tele-dot" aria-hidden="true"></span>
    <span class="tele-text">
      {#if sseStatus === 'demo'}
        DEMO
      {:else if sseStatus === 'live'}
        LIVE · SSE
      {:else}
        READY
      {/if}
    </span>
  </button>

  {#if open}
    <div class="tele-popover" role="dialog" aria-label="System telemetry">
      <div class="tele-head">
        <div class="tele-head-title">
          <Radio size={14} />
          <strong>System Telemetry</strong>
        </div>
        <button
          type="button"
          class="icon-btn tele-close"
          onclick={() => closePopover(true)}
          aria-label="Close telemetry"
        >
          <X size={13} />
        </button>
      </div>

      <div class="tele-status-row">
        <span>Event Stream</span>
        <span
          class={`badge ${sseStatus === 'live' ? 'good' : sseStatus === 'demo' ? 'info' : 'warn'}`}
        >
          {sseStatus === 'live'
            ? 'Redis SSE Connected'
            : sseStatus === 'demo'
              ? 'Static Demo'
              : 'Standby'}
        </span>
      </div>

      {#if canManageRules}
        <div class="tele-section-kicker">AUTOMATION RULES</div>
        {#if loadingRules}
          <div class="tele-empty">Loading rules…</div>
        {:else if rules.length}
          <div class="tele-rules">
            {#each rules as rule (rule.ruleKey)}
              <div class="tele-rule-row">
                <div class="tele-rule-info">
                  <strong>{rule.label}</strong>
                  {#if rule.description}
                    <small>{rule.description}</small>
                  {/if}
                  {#if rule.scheduleTime || rule.lastRunAt}
                    <span class="tele-rule-meta tabular">
                      {rule.scheduleTime ? `Sched ${rule.scheduleTime}` : ''}
                      {rule.lastRunAt ? ` · Last ${rule.lastRunAt}` : ''}
                    </span>
                  {/if}
                </div>
                <button
                  type="button"
                  class="btn btn-sm btn-soft"
                  disabled={runningKey === rule.ruleKey}
                  onclick={() => runRule(rule)}
                >
                  <Play size={11} />
                  {runningKey === rule.ruleKey ? 'Running…' : 'Run Now'}
                </button>
              </div>
            {/each}
          </div>
        {:else}
          <div class="tele-empty">No automation rules configured.</div>
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .tele-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  .tele-text {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.06em;
  }

  .tele-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    height: 1.75rem;
    padding: 0 0.5625rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-strong);
    background-color: var(--bg-surface);
    color: var(--ink-secondary);
    font-family: var(--font-mono);
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    white-space: nowrap;
    cursor: pointer;
    transition:
      border-color var(--dur-ui) var(--ease-os),
      background-color var(--dur-ui) var(--ease-os),
      color var(--dur-ui) var(--ease-os);
  }

  .tele-pill:hover {
    border-color: var(--ink-muted);
    background-color: var(--bg-subtle);
    color: var(--ink-primary);
  }

  .tele-dot {
    width: 0.375rem;
    height: 0.375rem;
    border-radius: 999px;
    background-color: var(--status-warn);
    flex-shrink: 0;
  }

  .tele-pill.is-live {
    color: var(--ink-primary);
  }

  .tele-pill.is-live .tele-dot {
    background-color: var(--status-ok);
    box-shadow: 0 0 0 3px var(--status-ok-wash);
  }

  .tele-pill.is-demo .tele-dot {
    background-color: var(--status-info);
    box-shadow: 0 0 0 3px var(--status-info-wash);
  }

  .tele-popover {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    z-index: 65;
    width: min(22.5rem, calc(100vw - 1.5rem));
    background-color: var(--bg-elevated);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-overlay);
    box-shadow: var(--shadow-popover);
    overflow: hidden;
  }

  .tele-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.625rem 0.875rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .tele-head-title {
    display: inline-flex;
    align-items: center;
    gap: 0.4375rem;
    font-size: var(--text-sm);
    color: var(--ink-primary);
  }

  .tele-close {
    width: 1.625rem;
    height: 1.625rem;
  }

  .tele-status-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.625rem 0.875rem;
    font-size: var(--text-sm);
    color: var(--ink-secondary);
    border-bottom: 1px solid var(--border-subtle);
  }

  .tele-section-kicker {
    padding: 0.5rem 0.875rem 0.25rem;
    font-family: var(--font-kicker);
    font-size: 0.65rem;
    font-weight: 700;
    letter-spacing: 0.09em;
    color: var(--ink-muted);
  }

  .tele-rules {
    max-height: 16.25rem;
    overflow-y: auto;
  }

  .tele-rule-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    padding: 0.625rem 0.875rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .tele-rule-row:last-child {
    border-bottom: 0;
  }

  .tele-rule-info {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
  }

  .tele-rule-info strong {
    font-size: 0.8rem;
    color: var(--ink-primary);
  }

  .tele-rule-info small {
    font-size: 0.72rem;
    color: var(--ink-secondary);
    line-height: 1.35;
  }

  .tele-rule-meta {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--ink-muted);
  }

  .tele-empty {
    padding: 1rem 0.875rem;
    text-align: center;
    font-family: var(--font-mono);
    font-size: 0.75rem;
    color: var(--ink-muted);
  }
</style>

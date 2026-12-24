<script lang="ts">
  import { ChevronDown, ChevronUp, Shield, Terminal } from '@lucide/svelte';
  import {
    IS_STATIC_DEMO,
    apiFetch,
    getSiteSettings,
    showToast,
    tenantState,
    type UserProfile
  } from '#lib/school.svelte';

  interface AiModel {
    id: string;
    label?: string;
    backend?: string;
    available?: boolean;
  }

  interface AiModelsResponse {
    defaultModel?: string;
    llamaServer?: boolean;
    models?: AiModel[];
  }

  interface AuditLog {
    id: string | number;
    riskFlag?: string;
  }

  let { user }: { user: UserProfile } = $props();

  let activeModel = $state('Local Ollama');
  let safetyFlags = $state(0);
  let generating = $state(false);
  let reply = $state('');
  let expanded = $state(true);

  let aiEnabled = $derived(getSiteSettings(tenantState.value).enableAiHelper !== false);
  let canAudit = $derived(['Principal', 'Teacher', 'Staff', 'Admin'].includes(user.role));

  $effect(() => {
    if (!aiEnabled) return;
    let cancelled = false;
    (async () => {
      const [mRes, aRes] = await Promise.all([
        IS_STATIC_DEMO
          ? Promise.resolve<AiModelsResponse>({ models: [] })
          : apiFetch<AiModelsResponse>('/api/ai/models').catch(
              (): AiModelsResponse => ({ models: [] })
            ),
        canAudit
          ? apiFetch<{ logs?: AuditLog[] }>('/api/ai/audit').catch(() => ({ logs: [] }))
          : Promise.resolve({ logs: [] as AuditLog[] })
      ]);
      if (cancelled) return;

      const models = Array.isArray(mRes.models) ? mRes.models : [];
      const preferred = mRes.defaultModel
        ? models.find((m) => m.id === mRes.defaultModel && m.available !== false)
        : undefined;
      const picked = preferred ?? models.find((m) => m.available !== false) ?? models[0];
      if (picked) {
        activeModel = picked.label || picked.id;
      } else if (mRes.defaultModel) {
        activeModel = mRes.defaultModel;
      } else {
        activeModel = 'Local Ollama';
      }

      const logs = Array.isArray(aRes.logs) ? aRes.logs : [];
      safetyFlags = logs.filter(
        (l) => Boolean(l.riskFlag) && l.riskFlag !== 'None' && l.riskFlag !== 'Safe'
      ).length;
    })();

    return () => {
      cancelled = true;
    };
  });

  async function generateBrief() {
    if (generating || !aiEnabled) return;
    generating = true;
    try {
      const res = await apiFetch<{ reply?: string; text?: string }>('/api/ai/generate', {
        method: 'POST',
        body: JSON.stringify({
          prompt:
            'Provide a concise 3-bullet morning operational briefing and top priority actions for our school today.'
        })
      });
      reply = res.reply || res.text || 'Briefing generated with no additional notes.';
      expanded = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI briefing unavailable';
      showToast(msg, true);
    } finally {
      generating = false;
    }
  }
</script>

{#if aiEnabled}
  <section class="ai-strip" aria-label="Zero-PII AI Copilot Briefing">
    <div class="ai-strip-top">
      <div class="ai-meta">
        <span class="ai-chip-model">
          <Terminal size={13} aria-hidden="true" />
          <span>{activeModel}</span>
        </span>
        <span class="ai-chip-shield">
          <Shield size={11} aria-hidden="true" />
          <span>ZERO-PII SHIELD</span>
        </span>
      </div>

      <div class="ai-controls">
        {#if canAudit}
          <span class={`ai-status-text tabular ${safetyFlags > 0 ? 'has-flags' : ''}`}>
            {safetyFlags === 0
              ? 'Ready · Offline model'
              : `${safetyFlags} safety ${safetyFlags === 1 ? 'flag' : 'flags'}`}
          </span>
        {:else}
          <span class="ai-status-text">Ready · Offline model</span>
        {/if}

        {#if reply}
          <button
            type="button"
            class="ai-toggle-btn"
            onclick={() => (expanded = !expanded)}
            aria-expanded={expanded}
          >
            {#if expanded}
              <ChevronUp size={14} /> Hide
            {:else}
              <ChevronDown size={14} /> Show
            {/if}
          </button>
        {/if}

        <button
          type="button"
          class="ai-cta-btn"
          disabled={generating}
          onclick={generateBrief}
        >
          {generating ? 'Synthesizing…' : 'Generate Morning Brief'}
        </button>
      </div>
    </div>

    {#if reply && expanded}
      <div class="ai-brief-body" aria-live="polite">
        <pre class="ai-brief-text">{reply}</pre>
      </div>
    {/if}
  </section>
{/if}

<style>
  .ai-strip {
    background-color: var(--bg-chalk);
    background-image: radial-gradient(circle at 92% 0%, color-mix(in srgb, var(--accent-cobalt) 26%, transparent), transparent 44%);
    color: var(--ink-on-chalk);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-card);
    overflow: hidden;
  }

  .ai-strip-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.625rem;
    padding: 0.625rem 0.875rem;
  }

  .ai-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
    min-width: 0;
  }

  .ai-chip-model,
  .ai-chip-shield {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    height: 1.625rem;
    padding: 0 0.625rem;
    border-radius: var(--radius-control);
    font-family: var(--font-mono);
    font-size: 0.68rem;
    font-weight: 500;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }

  .ai-chip-model {
    background-color: rgba(246, 240, 228, 0.07);
    border: 1px solid rgba(246, 240, 228, 0.18);
    color: var(--ink-on-chalk);
  }

  .ai-chip-shield {
    background-color: var(--accent-brass-wash);
    border: 1px solid color-mix(in srgb, var(--accent-brass) 45%, transparent);
    color: var(--accent-brass);
    letter-spacing: 0.06em;
  }

  .ai-controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.625rem;
    margin-left: auto;
  }

  .ai-status-text {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--sidebar-muted);
    white-space: nowrap;
  }

  .ai-status-text.has-flags {
    color: var(--seal-light);
  }

  .ai-toggle-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    height: 1.875rem;
    padding: 0 0.5625rem;
    border-radius: var(--radius-control);
    border: 1px solid rgba(246, 240, 228, 0.2);
    background: transparent;
    color: var(--sidebar-muted);
    font-family: var(--font-sans);
    font-size: 0.74rem;
    cursor: pointer;
    transition:
      color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os);
  }

  .ai-toggle-btn:hover {
    color: var(--ink-on-chalk);
    border-color: rgba(246, 240, 228, 0.4);
  }

  .ai-cta-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 2rem;
    padding: 0 0.875rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--sidebar-accent);
    background-color: var(--accent-signal);
    border-color: var(--accent-signal);
    color: var(--ink-on-accent);
    font-family: var(--font-sans);
    font-size: 0.8rem;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color var(--dur-ui) var(--ease-os),
      transform var(--dur-press) var(--ease-os);
  }

  .ai-cta-btn:hover:not(:disabled) {
    background-color: var(--accent-signal-hover);
    border-color: var(--accent-signal-hover);
  }

  .ai-cta-btn:active:not(:disabled) {
    transform: translateY(1px);
  }

  .ai-cta-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .ai-brief-body {
    padding: 0.75rem 1rem 0.875rem;
    border-top: 1px solid rgba(246, 240, 228, 0.14);
    background-color: rgba(0, 0, 0, 0.22);
  }

  .ai-brief-text {
    margin: 0;
    white-space: pre-wrap;
    font-family: var(--font-sans);
    font-size: var(--text-sm);
    line-height: 1.55;
    color: rgba(246, 240, 228, 0.88);
  }

  @media (max-width: 640px) {
    .ai-controls {
      margin-left: 0;
      width: 100%;
      justify-content: space-between;
    }
  }
</style>

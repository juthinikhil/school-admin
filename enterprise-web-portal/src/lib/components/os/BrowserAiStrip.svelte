<script lang="ts">
  import { ArrowUpRight, RefreshCw, ShieldCheck, Sparkles } from '@lucide/svelte';
  import { analyzeContext, type AiContext, type InsightLevel } from '#lib/insights';
  import { appHref } from '#lib/school.svelte';

  let {
    context,
    invoices = [],
    enquiries = [],
    metrics = null,
    services = []
  }: {
    context: AiContext;
    tenantId?: string;
    invoices?: any[];
    enquiries?: any[];
    metrics?: any;
    services?: any[];
  } = $props();

  let refreshTick = $state(0);
  let refreshedAt = $state('');

  const analysis = $derived.by(() => {
    void refreshTick;
    return analyzeContext(context, {
      invoices: Array.isArray(invoices) ? invoices : [],
      enquiries: Array.isArray(enquiries) ? enquiries : [],
      metrics: metrics ?? null,
      services: Array.isArray(services) ? services : []
    });
  });

  const counts = $derived({
    priority: analysis.insights.filter((i) => i.level === 'bad').length,
    watch: analysis.insights.filter((i) => i.level === 'warn').length
  });

  function levelText(level: InsightLevel): string {
    if (level === 'good') return 'Healthy';
    if (level === 'warn') return 'Watch';
    return 'Priority';
  }

  function refresh() {
    refreshTick += 1;
    refreshedAt = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
</script>

<section class="card ai-strip" aria-labelledby="smart-insights-title">
  <div class="ai-head">
    <div class="ai-title-wrap">
      <div class="ai-title-row">
        <span class="ai-icon-box" aria-hidden="true">
          <Sparkles size={15} />
        </span>
        <h3 class="ai-title" id="smart-insights-title">Smart Insights</h3>
        <span class="badge info ai-privacy-badge">
          <ShieldCheck size={11} aria-hidden="true" />
          Rule-based · Zero-PII
        </span>
      </div>

      <div class="ai-stats-row">
        {#if counts.priority}<span class="badge bad">{counts.priority} Priority</span>{/if}
        {#if counts.watch}<span class="badge warn">{counts.watch} Watch</span>{/if}
        {#if !counts.priority && !counts.watch}<span class="badge good">All signals healthy</span>{/if}
        {#if refreshedAt}<span class="ai-status-note">Refreshed {refreshedAt}</span>{/if}
      </div>
    </div>

    <div class="ai-actions">
      <button type="button" class="btn btn-soft btn-sm" onclick={refresh}>
        <RefreshCw size={12} aria-hidden="true" />
        Refresh
      </button>
    </div>
  </div>

  {#if analysis.insights.length}
    <div class="ai-grid">
      {#each analysis.insights as insight (insight.label)}
        <article class="soft-panel ai-insight-card">
          <div class="ai-insight-top">
            <span class="ai-insight-label">{insight.label}</span>
            <span class={`badge ${insight.level}`}>{levelText(insight.level)}</span>
          </div>

          <div class="ai-score-row">
            <strong class="ai-score tabular">{insight.score}%</strong>
            <div
              class="meter ai-meter"
              role="progressbar"
              aria-label={insight.label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={insight.score}
            >
              <i class={`ai-fill ${insight.level}`} style={`width:${insight.score}%`}></i>
            </div>
          </div>

          <div class="ai-insight-foot">
            <small class="ai-insight-detail">{insight.detail}</small>
            {#if insight.href}
              <a class="ai-link" href={appHref(insight.href)}>
                Inspect <ArrowUpRight size={12} aria-hidden="true" />
              </a>
            {/if}
          </div>
        </article>
      {/each}
    </div>
  {/if}
</section>

<style>
  .ai-strip {
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
    padding: 1rem 1.125rem;
  }

  .ai-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .ai-title-wrap {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    min-width: 0;
  }

  .ai-title-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .ai-icon-box {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: var(--radius-control);
    background-color: var(--accent-wash);
    color: var(--accent-signal);
    border: 1px solid var(--border-subtle);
    box-shadow: var(--shadow-inset-sm);
    flex-shrink: 0;
  }

  .ai-title {
    margin: 0;
    font-size: 0.96rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--ink-primary);
  }

  .ai-privacy-badge {
    text-transform: none;
    letter-spacing: 0.01em;
  }

  .ai-stats-row {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
  }

  .ai-status-note {
    font-size: 0.72rem;
    color: var(--ink-muted);
    margin-left: 0.2rem;
  }

  .ai-actions {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-shrink: 0;
  }

  .ai-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0.75rem;
  }

  .ai-insight-card {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    padding: 0.85rem 0.95rem;
    min-width: 0;
  }

  .ai-insight-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .ai-insight-label {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--ink-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ai-score-row {
    display: flex;
    align-items: center;
    gap: 0.65rem;
  }

  .ai-score {
    font-family: var(--font-mono);
    font-size: 1.05rem;
    font-weight: 600;
    color: var(--ink-primary);
    min-width: 2.8rem;
  }

  .ai-meter {
    flex: 1;
    height: 0.42rem;
    border-radius: 999px;
    box-shadow: var(--shadow-inset-sm);
  }

  .ai-fill.good {
    background-color: var(--status-ok);
  }

  .ai-fill.warn {
    background-color: var(--status-warn);
  }

  .ai-fill.bad {
    background-color: var(--status-danger);
  }

  .ai-insight-foot {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .ai-insight-detail {
    color: var(--ink-secondary);
    font-size: 0.74rem;
    line-height: 1.35;
  }

  .ai-link {
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
    font-size: 0.73rem;
    font-weight: 600;
    color: var(--accent-signal);
    text-decoration: none;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .ai-link:hover {
    color: var(--accent-signal-hover);
    text-decoration: underline;
  }

  @media (max-width: 640px) {
    .ai-strip {
      padding: 0.875rem;
    }

    .ai-actions {
      width: 100%;
    }

    .ai-actions :global(.btn) {
      flex: 1;
      justify-content: center;
    }
  }
</style>

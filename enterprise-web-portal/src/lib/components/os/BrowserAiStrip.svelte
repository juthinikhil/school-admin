<script lang="ts">
  import { untrack } from 'svelte';
  import { ArrowUpRight, BrainCircuit, RefreshCw, RotateCcw, ShieldCheck, Sparkles } from '@lucide/svelte';
  import {
    analyzeContext,
    computeDataFingerprint,
    extractSamplesForTask,
    getTasksForContext,
    loadNeuralModel,
    resetNeuralModel,
    saveNeuralModel,
    trainIncremental,
    type AiContext,
    type AiContextAnalysis,
    type InsightLevel,
    type NeuralTask
  } from '#lib/browser-ai';
  import { appHref } from '#lib/school.svelte';

  let {
    context,
    tenantId = 'default',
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

  let analysis = $state<AiContextAnalysis>({ insights: [], modelStats: [] });
  let busy = $state(false);
  let statusNote = $state('');
  let lastTrainedFp = '';

  const TASK_LABEL: Record<NeuralTask, string> = {
    fee_risk: 'Fee Risk',
    enquiry_conv: 'Enquiry Conv',
    server_sat: 'Server Sat'
  };

  function levelText(level: InsightLevel): string {
    if (level === 'good') return 'Healthy';
    if (level === 'warn') return 'Watch';
    return 'Priority';
  }

  function levelClass(level: InsightLevel): string {
    if (level === 'good') return 'good';
    if (level === 'warn') return 'warn';
    return 'bad';
  }

  const totalEpochs = $derived(analysis.modelStats.reduce((sum, s) => sum + s.epochs, 0));
  const totalSamples = $derived(analysis.modelStats.reduce((sum, s) => sum + s.samplesSeen, 0));
  const avgAccuracyPct = $derived(
    analysis.modelStats.length
      ? Math.round(analysis.modelStats.reduce((sum, s) => sum + s.accuracyPct, 0) / analysis.modelStats.length)
      : 0
  );
  const statsTooltip = $derived(
    analysis.modelStats
      .map((s) => `${TASK_LABEL[s.task]}: ${s.epochs} ep · ${s.samplesSeen} seen · ${s.accuracyPct}% acc (loss ${s.loss})`)
      .join(' | ')
  );

  function snapshotData() {
    return {
      invoices: Array.isArray(invoices) ? invoices : [],
      enquiries: Array.isArray(enquiries) ? enquiries : [],
      metrics: metrics ?? null,
      services: Array.isArray(services) ? services : []
    };
  }

  function runTrainingPass(ctx: AiContext, tid: string, data: ReturnType<typeof snapshotData>, epochs: number): number {
    const tasks = getTasksForContext(ctx);
    let trainedTasks = 0;
    for (const task of tasks) {
      const samples = extractSamplesForTask(task, data);
      if (!samples.length) continue;
      const current = loadNeuralModel(tid, task);
      const updated = trainIncremental(current, samples, epochs);
      saveNeuralModel(tid, task, updated);
      trainedTasks += 1;
    }
    return trainedTasks;
  }

  $effect(() => {
    const ctx = context;
    const tid = tenantId || 'default';
    const data = snapshotData();
    const fp = computeDataFingerprint(ctx, tid, data);

    // Keep all localStorage I/O and state writes outside reactive tracking so no loop can occur.
    untrack(() => {
      if (typeof window === 'undefined') {
        analysis = analyzeContext(ctx, tid, data);
        return;
      }

      if (fp !== lastTrainedFp) {
        lastTrainedFp = fp;
        const trainedCount = runTrainingPass(ctx, tid, data, 4);
        if (trainedCount > 0) {
          statusNote = `Auto-adapted ${trainedCount} model${trainedCount === 1 ? '' : 's'} on device`;
        }
      }

      analysis = analyzeContext(ctx, tid, data);
    });
  });

  function handleTrainNow() {
    if (busy || typeof window === 'undefined') return;
    busy = true;
    try {
      const ctx = context;
      const tid = tenantId || 'default';
      const data = snapshotData();
      const trainedCount = runTrainingPass(ctx, tid, data, 6);
      lastTrainedFp = computeDataFingerprint(ctx, tid, data);
      analysis = analyzeContext(ctx, tid, data);
      statusNote =
        trainedCount > 0
          ? `Trained +6 epochs across ${trainedCount} model${trainedCount === 1 ? '' : 's'}`
          : 'No labeled rows loaded yet — using calibrated priors';
    } finally {
      busy = false;
    }
  }

  function handleResetWeights() {
    if (busy || typeof window === 'undefined') return;
    busy = true;
    try {
      const ctx = context;
      const tid = tenantId || 'default';
      const data = snapshotData();
      for (const task of getTasksForContext(ctx)) {
        resetNeuralModel(tid, task);
      }
      // Lock the current fingerprint so the reactive effect does not immediately re-train over the reset priors.
      lastTrainedFp = computeDataFingerprint(ctx, tid, data);
      analysis = analyzeContext(ctx, tid, data);
      statusNote = 'Restored calibrated day-1 priors';
    } finally {
      busy = false;
    }
  }
</script>

<section class="card ai-strip" aria-label="On-Device Neural AI Insights">
  <div class="ai-head">
    <div class="ai-title-wrap">
      <div class="ai-title-row">
        <span class="ai-icon-box" aria-hidden="true">
          <BrainCircuit size={15} />
        </span>
        <h3 class="ai-title">On-Device Neural AI</h3>
        <span class="badge info ai-privacy-badge">
          <ShieldCheck size={11} aria-hidden="true" />
          Zero-PII · In-Browser
        </span>
      </div>

      <div class="ai-stats-row" title={statsTooltip}>
        <span class="ai-stat-pill tabular">
          <Sparkles size={11} aria-hidden="true" />
          Epochs <strong>{totalEpochs}</strong>
        </span>
        <span class="ai-stat-pill tabular">
          Samples <strong>{totalSamples}</strong>
        </span>
        <span class="ai-stat-pill tabular">
          Est. Acc <strong>{avgAccuracyPct}%</strong>
        </span>
        {#if statusNote}
          <span class="ai-status-note" role="status">{statusNote}</span>
        {/if}
      </div>
    </div>

    <div class="ai-actions">
      <button type="button" class="btn btn-soft btn-sm" onclick={handleTrainNow} disabled={busy}>
        <RefreshCw size={12} class={busy ? 'spin' : ''} aria-hidden="true" />
        Train Now
      </button>
      <button type="button" class="btn btn-soft btn-sm" onclick={handleResetWeights} disabled={busy}>
        <RotateCcw size={12} aria-hidden="true" />
        Reset Weights
      </button>
    </div>
  </div>

  {#if analysis.insights.length}
    <div class="ai-grid">
      {#each analysis.insights as insight (insight.label)}
        <article class="soft-panel ai-insight-card">
          <div class="ai-insight-top">
            <span class="ai-insight-label">{insight.label}</span>
            <span class={`badge ${levelClass(insight.level)}`}>{levelText(insight.level)}</span>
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
              <i class={`ai-fill ${levelClass(insight.level)}`} style={`width:${insight.score}%`}></i>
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

  .ai-stat-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.18rem 0.5rem;
    border-radius: var(--radius-tag);
    background-color: var(--bg-subtle);
    border: 1px solid var(--border-subtle);
    box-shadow: var(--shadow-inset-sm);
    color: var(--ink-secondary);
    font-family: var(--font-mono);
    font-size: 0.67rem;
    line-height: 1.25;
  }

  .ai-stat-pill strong {
    color: var(--ink-primary);
    font-weight: 600;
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

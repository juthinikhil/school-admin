<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, canAccess, showToast, tr, type UserProfile } from '#lib/school.svelte';

  const PRESETS = [
    { label: 'SA-1 Question Paper (Class 8 Math)', prompt: 'Draft a balanced 40-mark CBSE SA-1 Mathematics question paper covering Linear Equations and Quadrilaterals with MCQs, short answers, and 2 case-study questions.' },
    { label: 'Lesson Plan (Class 6 Science)', prompt: 'Create a 40-minute interactive lesson plan on Food Components & Nutrition with a classroom activity and 3 recap questions.' },
    { label: 'Parent Circular (Science Fair)', prompt: 'Draft a warm formal parent circular announcing Saturday Annual Science & Robotics Exhibition timings and project guidelines.' },
    { label: 'Study Revision Checklist (Class 10)', prompt: 'Provide a concise 7-day CBSE revision checklist for Class 10 Chemical Reactions and Electricity.' }
  ];

  let prompt = $state(PRESETS[0].prompt);
  let context = $state('Class 8 · Mathematics · Term 2026–27');
  let selectedModel = $state('gpt-oss:20b');
  let models = $state<Array<{ id: string; label: string; backend: string; available: boolean }>>([
    { id: 'gpt-oss:20b', label: 'GPT-OSS 20B MoE (Recommended)', backend: 'llama-server / ollama', available: true },
    { id: 'qwen3.5:9b-text-16k', label: 'Qwen 3.5 9B Text-Only', backend: 'ollama', available: true },
    { id: 'qwen3.5:4b', label: 'Qwen 3.5 4B (Lightweight)', backend: 'ollama', available: true }
  ]);
  let loading = $state(false);
  let output = $state('');
  let providerInfo = $state('');
  let backendInfo = $state('');
  let piiRedacted = $state(false);
  let audit = $state<any[]>([]);
  let loadError = $state('');

  async function loadAudit(u?: UserProfile) {
    try {
      const m = await apiFetch('/api/ai/models');
      if (Array.isArray(m.models) && m.models.length) {
        models = m.models;
      }
      if (m.defaultModel) {
        selectedModel = m.defaultModel;
      }
    } catch {}
    if (!u || !canAccess(u, 'Principal')) return;
    loadError = '';
    try {
      const res = await apiFetch('/api/ai/audit');
      audit = res.logs || [];
    } catch (err: any) {
      loadError = err?.message || 'Could not load AI activity log';
      showToast(loadError, true);
    }
  }

  async function runAi(e: Event, user: UserProfile) {
    e.preventDefault();
    if (!prompt.trim()) return;
    loading = true;
    try {
      const res = await apiFetch('/api/ai/generate', {
        method: 'POST',
        body: JSON.stringify({ role: user.role, prompt, context, model: selectedModel })
      });
      output = res.reply || 'No response generated.';
      providerInfo = res.model || selectedModel;
      backendInfo = res.backend || '';
      piiRedacted = Boolean(res.piiSanitized);
      showToast(`Draft ready via ${providerInfo}`);
      await loadAudit(user);
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      loading = false;
    }
  }
</script>

<SchoolShell
  title={tr('AI Desk', 'AI డెస్క్')}
  eyebrow={tr('Study & Teaching Helper · Privacy Protected', 'చదువు & బోధన సహాయకుడు · గోప్యత సురక్షితం')}
  allowedRoles={['Principal', 'Teacher', 'Parent', 'Student']}
  onUser={loadAudit}
>
  {#snippet children(user)}
    {@const isPrincipal = canAccess(user, 'Principal')}

    <div class="role-scope-banner">
      <span><strong>Privacy Guard Active:</strong> Student phone numbers, emails, and IDs are automatically masked before reaching the local model.</span>
      <span class="badge info">Local Engine · Zero Cloud</span>
    </div>

    <div class="two-col">
      <section class="card">
        <div class="card-header"><h3>Compose a Prompt</h3></div>
        <div class="chip-row" style="margin-bottom: 12px;">
          {#each PRESETS as p}
            <button type="button" class="chip" onclick={() => (prompt = p.prompt)}>{p.label}</button>
          {/each}
        </div>
        <form onsubmit={(e) => runAi(e, user)} class="list">
          <label class="field">
            Model Engine
            <select bind:value={selectedModel}>
              {#each models as m}
                <option value={m.id}>{m.label} — {m.backend}</option>
              {/each}
            </select>
          </label>
          <label class="field">Class or Subject Details (optional)<input bind:value={context} /></label>
          <label class="field">Your Question or Topic<textarea required rows={5} bind:value={prompt}></textarea></label>
          <button class="btn btn-primary" type="submit" disabled={loading}>{loading ? 'Generating with ' + selectedModel + '…' : 'Generate Draft'}</button>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h3>Generated Draft</h3>
          <div class="chip-row">
            {#if piiRedacted}<span class="badge warn">PII Masked</span>{/if}
            {#if backendInfo}<span class="badge info">{backendInfo}</span>{/if}
            {#if providerInfo}<span class="badge good">{providerInfo}</span>{/if}
          </div>
        </div>
        {#if output}
          <pre style="white-space: pre-wrap; font-family: inherit; margin: 0; line-height: 1.65;">{output}</pre>
        {:else}
          <p><small>Choose a model (including <strong>GPT-OSS 20B</strong> on the direct GPU engine) and enter a prompt to draft question papers, lesson plans, circulars, or student study hints.</small></p>
        {/if}
      </section>
    </div>

    {#if isPrincipal}
      <section class="card">
        <div class="card-header">
          <h3>Jananvarta AI Audit Ledger</h3>
          <span class="badge info">{audit.length} entries</span>
        </div>
        {#if loadError}
          <ErrorState message={loadError} onRetry={() => loadAudit(user)} />
        {/if}
        <div class="list">
          {#if audit.length}
            {#each audit.slice(0, 12) as a}
              <div class="list-item">
                <div><strong>{a.username}</strong> ({a.role}) · <span class="mono">{a.model}</span><small>{a.sanitizedPrompt}</small></div>
                <span class={`badge ${a.riskFlag && a.riskFlag !== 'None' ? 'bad' : 'good'}`}>{a.riskFlag || 'Clean'}</span>
              </div>
            {/each}
          {:else}
            <EmptyState title="No AI entries yet" hint="Generated drafts and privacy-masking events are logged in this ledger." />
          {/if}
        </div>
      </section>
    {/if}
  {/snippet}
</SchoolShell>

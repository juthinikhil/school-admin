<script lang="ts">
  import SchoolShell from '$lib/components/SchoolShell.svelte';
  import { apiFetch, canAccess, showToast, type UserProfile } from '$lib/school.svelte';

  const PRESETS = [
    { label: 'SA-1 Question Paper (Class 8 Math)', prompt: 'Draft a balanced 40-mark CBSE SA-1 Mathematics question paper covering Linear Equations and Quadrilaterals with MCQs, short answers, and 2 case-study questions.' },
    { label: 'Lesson Plan (Class 6 Science)', prompt: 'Create a 40-minute interactive lesson plan on Food Components & Nutrition with a classroom activity and 3 recap questions.' },
    { label: 'Parent Circular (Science Fair)', prompt: 'Draft a warm formal parent circular announcing Saturday Annual Science & Robotics Exhibition timings and project guidelines.' },
    { label: 'Study Revision Checklist (Class 10)', prompt: 'Provide a concise 7-day CBSE revision checklist for Class 10 Chemical Reactions and Electricity.' }
  ];

  let prompt = $state(PRESETS[0].prompt);
  let context = $state('Class 8 · Mathematics · Term 2026–27');
  let loading = $state(false);
  let output = $state('');
  let providerInfo = $state('');
  let piiRedacted = $state(false);
  let audit = $state<any[]>([]);

  async function loadAudit(u?: UserProfile) {
    if (!u || !canAccess(u, 'Principal')) return;
    try {
      const res = await apiFetch('/api/ai/audit');
      audit = res.logs || [];
    } catch {}
  }

  async function runAi(e: Event, user: UserProfile) {
    e.preventDefault();
    if (!prompt.trim()) return;
    loading = true;
    try {
      const res = await apiFetch('/api/ai/generate', {
        method: 'POST',
        body: JSON.stringify({ role: user.role, prompt, context })
      });
      output = res.reply || 'No response generated.';
      providerInfo = res.model || 'ai-copilot-gateway';
      piiRedacted = Boolean(res.piiSanitized);
      showToast('AI draft generated');
      await loadAudit(user);
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      loading = false;
    }
  }
</script>

<SchoolShell
  title="AI Assistant"
  eyebrow="Local Ollama Service (:5102) · Zero-PII Guardrail Protected"
  allowedRoles={['Principal', 'Teacher', 'Parent', 'Student']}
  onUser={loadAudit}
>
  {#snippet children(user)}
    {@const isPrincipal = canAccess(user, 'Principal')}

    <div class="role-scope-banner">
      <span><strong>Zero-PII Guardrail Active:</strong> Emails, 10-digit phone numbers, and personal refs are redacted automatically before Ollama inference.</span>
      <span class="badge info">Port 5102 · Ollama</span>
    </div>

    <div class="two-col">
      <section class="card">
        <div class="card-header"><h3>Academic Content Generator</h3></div>
        <div class="chip-row" style="margin-bottom: 12px;">
          {#each PRESETS as p}
            <button type="button" class="chip" onclick={() => (prompt = p.prompt)}>{p.label}</button>
          {/each}
        </div>
        <form onsubmit={(e) => runAi(e, user)} class="list">
          <label class="field">School Context (optional)<input bind:value={context} /></label>
          <label class="field">Prompt (PII is automatically masked)<textarea required rows={5} bind:value={prompt}></textarea></label>
          <button class="btn btn-primary" type="submit" disabled={loading}>{loading ? 'Generating...' : '✨ Generate with AI'}</button>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h3>Generated Output</h3>
          <div class="chip-row">
            {#if piiRedacted}<span class="badge warn">PII Masked</span>{/if}
            {#if providerInfo}<span class="badge good">{providerInfo}</span>{/if}
          </div>
        </div>
        {#if output}
          <pre style="white-space: pre-wrap; font-family: inherit; margin: 0; line-height: 1.55;">{output}</pre>
        {:else}
          <p><small>Pick a preset or enter a prompt on the left to generate question papers, lesson plans, or parent circulars.</small></p>
        {/if}
      </section>
    </div>

    {#if isPrincipal}
      <section class="card">
        <div class="card-header">
          <h3>Principal AI Usage &amp; Guardrail Audit</h3>
          <span class="badge info">{audit.length} requests</span>
        </div>
        <div class="list">
          {#if audit.length}
            {#each audit.slice(0, 12) as a}
              <div class="list-item">
                <div><strong>{a.username}</strong> ({a.role}) · {a.model}<small>{a.sanitizedPrompt}</small></div>
                <span class={`badge ${a.riskFlag && a.riskFlag !== 'None' ? 'bad' : 'good'}`}>{a.riskFlag || 'Clean'}</span>
              </div>
            {/each}
          {:else}
            <p><small>No AI audit entries recorded yet.</small></p>
          {/if}
        </div>
      </section>
    {/if}
  {/snippet}
</SchoolShell>

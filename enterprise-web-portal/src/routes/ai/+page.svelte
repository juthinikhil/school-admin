<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { ArrowUpRight, Copy, MessageCircle } from '@lucide/svelte';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, appHref, canAccess, showToast, tr, type UserProfile } from '#lib/school.svelte';

  type AssistantIntent = 'parent_circular' | 'fee_reminder' | 'question_paper' | 'lesson_plan' | 'revision_checklist' | 'attendance_help';
  type Lang = 'en' | 'te';
  type Tone = 'formal' | 'friendly';
  interface AssistantResult {
    intent: string;
    title: string;
    body: string;
    templates: { id: string; label: string; text: string }[];
    actions: { label: string; href: string }[];
    mode: string;
    piiSanitized: boolean;
    riskFlag: string;
    lang: Lang;
  }

  const CHIPS: { intent: AssistantIntent; label: string; topic?: string; classSubject?: string }[] = [
    { intent: 'parent_circular', label: 'Parent Circular' },
    { intent: 'fee_reminder', label: 'Fee Reminder' },
    { intent: 'lesson_plan', label: 'Lesson Plan', topic: 'Food Components & Nutrition', classSubject: 'Class 6 · Science' },
    { intent: 'question_paper', label: 'SA-1 Blueprint', topic: 'Linear Equations, Quadrilaterals', classSubject: 'Class 8 · Mathematics' },
    { intent: 'revision_checklist', label: 'Revision Checklist', topic: 'Chemical Reactions, Electricity', classSubject: 'Class 10 · Science' },
    { intent: 'attendance_help', label: 'Attendance Policy' }
  ];
  const INTENT_SET = new Set<string>(CHIPS.map((c) => c.intent));

  const LLM_PRESETS = [
    { label: 'SA-1 Question Paper (Class 8 Math)', prompt: 'Draft a balanced 40-mark CBSE SA-1 Mathematics question paper covering Linear Equations and Quadrilaterals with MCQs, short answers, and 2 case-study questions.' },
    { label: 'Lesson Plan (Class 6 Science)', prompt: 'Create a 40-minute interactive lesson plan on Food Components & Nutrition with a classroom activity and 3 recap questions.' },
    { label: 'Parent Circular (Science Fair)', prompt: 'Draft a warm formal parent circular announcing Saturday Annual Science & Robotics Exhibition timings and project guidelines.' }
  ];

  let intent = $state<AssistantIntent | ''>('');
  let lang = $state<Lang>('en');
  let tone = $state<Tone>('formal');
  let topic = $state('');
  let classSubject = $state('');
  let date = $state('');
  let amount = $state('');
  let studentName = $state('');
  let days = $state(7);
  let durationMinutes = $state(40);
  let question = $state('');
  let busy = $state(false);
  let errorMsg = $state('');
  let result = $state<AssistantResult | null>(null);

  let llmEnabled = $state(false);
  let prompt = $state(LLM_PRESETS[0].prompt);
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

  const showDate = $derived(intent === 'parent_circular' || intent === 'fee_reminder');
  const showFee = $derived(intent === 'fee_reminder');
  const showTone = $derived(intent === 'parent_circular' || intent === 'fee_reminder');

  $effect(() => {
    const requested = page.url.searchParams.get('intent');
    if (requested && INTENT_SET.has(requested)) {
      const chip = CHIPS.find((c) => c.intent === requested);
      if (chip) untrack(() => pickChip(chip));
    }
  });

  async function loadAudit(u?: UserProfile) {
    try {
      const m = await apiFetch('/api/ai/models');
      if (Array.isArray(m.models) && m.models.length) {
        models = m.models;
      }
      if (m.defaultModel) {
        selectedModel = m.defaultModel;
      }
      llmEnabled = m.llmEnabled === true;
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

  function pickChip(chip: (typeof CHIPS)[number]) {
    intent = chip.intent;
    if (chip.topic) topic = chip.topic;
    if (chip.classSubject) classSubject = chip.classSubject;
    void runAssistant(chip.intent);
  }

  function setLang(next: Lang) {
    lang = next;
    if (result) void runAssistant(result.intent as AssistantIntent);
  }

  async function runAssistant(override?: AssistantIntent | '') {
    const chosen = override !== undefined ? override : intent;
    busy = true;
    errorMsg = '';
    try {
      result = await apiFetch<AssistantResult>('/api/ai/assistant/query', {
        method: 'POST',
        body: JSON.stringify({
          intent: chosen || undefined,
          query: question.trim() || undefined,
          topic: topic.trim(),
          classSubject: classSubject.trim(),
          date: date.trim(),
          amount: amount.trim() || undefined,
          studentName: studentName.trim(),
          days,
          durationMinutes,
          lang,
          tone
        })
      });
    } catch (err: any) {
      errorMsg = err?.message || 'Could not prepare a draft';
      result = null;
    } finally {
      busy = false;
    }
  }

  async function copyText(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(done);
    } catch {
      showToast('Copy is not available on this device', true);
    }
  }

  function whatsAppLink(text: string): string {
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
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
  title={tr('School Assistant', 'స్కూల్ అసిస్టెంట్')}
  eyebrow={tr('Instant drafts · Privacy protected', 'తక్షణ ముసాయిదాలు · గోప్యత సురక్షితం')}
  allowedRoles={['Principal', 'Teacher', 'Parent', 'Student']}
  onUser={loadAudit}
>
  {#snippet children(user)}
    {@const isStudent = user.role === 'Student'}
    {@const isPrincipal = canAccess(user, 'Principal')}

    <div class="role-scope-banner">
      <span><strong>Privacy Guard Active:</strong> Student names, phone numbers and emails are masked before any draft is shown or logged.</span>
      <span class="badge good">Instant · No GPU wait</span>
    </div>

    <div class="two-col">
      <section class="card">
        <div class="card-header">
          <h3>{tr('Quick intents', 'త్వరిత ఎంపికలు')}</h3>
          <div class="chip-row" role="group" aria-label={tr('Output language', 'భాష')}>
            <button type="button" class="chip" aria-pressed={lang === 'en'} onclick={() => setLang('en')}>English</button>
            <button type="button" class="chip" aria-pressed={lang === 'te'} onclick={() => setLang('te')}>తెలుగు</button>
          </div>
        </div>

        <div class="chip-row" style="margin-bottom: 12px;">
          {#each CHIPS as chip (chip.intent)}
            <button
              type="button"
              class="chip"
              aria-pressed={intent === chip.intent}
              disabled={busy}
              onclick={() => pickChip(chip)}
            >{chip.label}</button>
          {/each}
        </div>

        <form class="list" onsubmit={(e) => { e.preventDefault(); void runAssistant(); }}>
          <label class="field">
            {tr('Topic, chapter or event', 'అంశం / అధ్యాయం / కార్యక్రమం')}
            <input bind:value={topic} placeholder="Science & Robotics Exhibition" maxlength="160" />
          </label>
          <label class="field">
            {tr('Class / subject', 'తరగతి / విషయం')}
            <input bind:value={classSubject} placeholder="Class 6 · Science" maxlength="160" />
          </label>

          {#if showDate}
            <label class="field">
              {showFee ? tr('Due date', 'గడువు తేదీ') : tr('Event date & time', 'కార్యక్రమ తేదీ & సమయం')}
              <input bind:value={date} placeholder="Sat, 10 Jan · 10:00 AM" maxlength="60" />
            </label>
          {/if}

          {#if showFee}
            <div class="two-col">
              <label class="field">
                {tr('Amount (₹)', 'మొత్తం (₹)')}
                <input bind:value={amount} inputmode="numeric" placeholder="12500" maxlength="9" />
              </label>
              <label class="field">
                {tr('Student name (optional)', 'విద్యార్థి పేరు (ఐచ్ఛికం)')}
                <input bind:value={studentName} maxlength="80" />
              </label>
            </div>
          {/if}

          {#if intent === 'revision_checklist'}
            <label class="field">
              {tr('Days (3–14)', 'రోజులు (3–14)')}
              <input type="number" min="3" max="14" bind:value={days} />
            </label>
          {/if}

          {#if intent === 'lesson_plan'}
            <label class="field">
              {tr('Duration in minutes (20–90)', 'వ్యవధి (నిమిషాలు, 20–90)')}
              <input type="number" min="20" max="90" bind:value={durationMinutes} />
            </label>
          {/if}

          {#if showTone}
            <label class="field">
              {tr('Tone', 'శైలి')}
              <select bind:value={tone}>
                <option value="formal">{tr('Formal', 'అధికారిక')}</option>
                <option value="friendly">{tr('Friendly', 'స్నేహపూర్వక')}</option>
              </select>
            </label>
          {/if}

          <label class="field">
            {tr('Or describe what you need', 'లేదా మీకు కావలసినది వివరించండి')}
            <textarea rows={3} maxlength="1000" bind:value={question} placeholder={tr('e.g. remind parents about the PTM on Friday', 'ఉదా: శుక్రవారం PTM గురించి తల్లిదండ్రులకు గుర్తు చేయండి')}></textarea>
          </label>

          <button class="btn btn-primary" type="submit" disabled={busy}>
            {busy ? tr('Preparing…', 'సిద్ధమవుతోంది…') : tr('Draft instantly', 'తక్షణమే రాయండి')}
          </button>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h3>{tr('Draft', 'ముసాయిదా')}</h3>
          {#if result}
            <div class="chip-row">
              <span class="badge good">{result.mode === 'deterministic' ? tr('Instant', 'తక్షణం') : result.mode}</span>
              <span class="badge info">{result.lang === 'te' ? 'తెలుగు' : 'English'}</span>
              {#if result.piiSanitized}<span class="badge warn">PII Masked</span>{/if}
              {#if result.riskFlag && result.riskFlag !== 'None'}<span class="badge bad">{result.riskFlag}</span>{/if}
            </div>
          {/if}
        </div>

        {#if errorMsg}
          <ErrorState message={errorMsg} onRetry={() => runAssistant()} />
        {/if}

        {#if result}
          <h4 class="assistant-title">{result.title}</h4>
          <pre class="assistant-body">{result.body}</pre>

          <div class="chip-row">
            <button type="button" class="btn btn-soft btn-sm" onclick={() => copyText(result?.body ?? '', 'Draft copied')}>
              <Copy size={12} aria-hidden="true" /> {tr('Copy draft', 'ముసాయిదా కాపీ')}
            </button>
            <a class="btn btn-soft btn-sm" href={whatsAppLink(result.body)} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={12} aria-hidden="true" /> WhatsApp
            </a>
          </div>

          {#each result.templates as t (t.id)}
            <div class="soft-panel assistant-template">
              <small>{t.label}</small>
              <pre class="assistant-body">{t.text}</pre>
              <div class="chip-row">
                <button type="button" class="btn btn-soft btn-sm" onclick={() => copyText(t.text, `${t.label} copied`)}>
                  <Copy size={12} aria-hidden="true" /> {tr('Copy', 'కాపీ')}
                </button>
                <a class="btn btn-soft btn-sm" href={whatsAppLink(t.text)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={12} aria-hidden="true" /> WhatsApp
                </a>
              </div>
            </div>
          {/each}

          {#if result.actions.length}
            <div class="chip-row" aria-label={tr('Open related pages', 'సంబంధిత పేజీలు')}>
              {#each result.actions as action (action.href)}
                <a class="chip" href={appHref(action.href)}>{action.label} <ArrowUpRight size={12} aria-hidden="true" /></a>
              {/each}
            </div>
          {/if}
        {:else if !errorMsg}
          <EmptyState title={tr('Pick a quick intent', 'ఒక త్వరిత ఎంపికను ఎంచుకోండి')} hint={tr('Drafts appear instantly in English or తెలుగు. No GPU or model download is needed.', 'ముసాయిదాలు ఇంగ్లీష్ లేదా తెలుగులో తక్షణమే కనిపిస్తాయి. GPU లేదా మోడల్ అవసరం లేదు.')} />
        {/if}

        {#if llmEnabled && !isStudent}
          <details class="llm-panel">
            <summary>{tr('Optional local AI drafting (GPU / Ollama)', 'ఐచ్ఛిక స్థానిక AI ముసాయిదా (GPU / Ollama)')}</summary>
            <div class="chip-row" style="margin: 10px 0;">
              {#each LLM_PRESETS as p (p.label)}
                <button type="button" class="chip" onclick={() => (prompt = p.prompt)}>{p.label}</button>
              {/each}
            </div>
            <form onsubmit={(e) => runAi(e, user)} class="list">
              <label class="field">
                Model Engine
                <select bind:value={selectedModel}>
                  {#each models as m (m.id)}
                    <option value={m.id}>{m.label} — {m.backend}</option>
                  {/each}
                </select>
              </label>
              <label class="field">{tr('Class or subject details (optional)', 'తరగతి / విషయ వివరాలు (ఐచ్ఛికం)')}<input bind:value={context} /></label>
              <label class="field">{tr('Your question or topic', 'మీ ప్రశ్న లేదా అంశం')}<textarea required rows={4} bind:value={prompt}></textarea></label>
              <button class="btn btn-soft" type="submit" disabled={loading}>{loading ? `Generating with ${selectedModel}…` : 'Generate with local AI'}</button>
            </form>
            {#if output}
              <div class="chip-row" style="margin: 10px 0;">
                {#if piiRedacted}<span class="badge warn">PII Masked</span>{/if}
                {#if backendInfo}<span class="badge info">{backendInfo}</span>{/if}
                {#if providerInfo}<span class="badge good">{providerInfo}</span>{/if}
              </div>
              <pre class="assistant-body">{output}</pre>
            {/if}
          </details>
        {:else}
          <p class="llm-note">
            <small>
              {isStudent
                ? 'Free-form AI drafting is available to staff and parent accounts. Use the instant desk above for study help.'
                : 'Optional local AI drafting is off on this campus. Instant drafts above are always available.'}
            </small>
          </p>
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
            {#each audit.slice(0, 12) as a (a.id)}
              <div class="list-item">
                <div><strong>{a.username}</strong> ({a.role}) · <span class="mono">{a.model}</span><small>{a.sanitizedPrompt}</small></div>
                <span class={`badge ${a.riskFlag && a.riskFlag !== 'None' ? 'bad' : 'good'}`}>{a.riskFlag || 'Clean'}</span>
              </div>
            {/each}
          {:else}
            <EmptyState title="No AI entries yet" hint="Drafts and privacy-masking events are logged in this ledger." />
          {/if}
        </div>
      </section>
    {/if}
  {/snippet}
</SchoolShell>

<style>
  .assistant-title {
    margin: 0.25rem 0 0.5rem;
    font-size: 0.95rem;
  }

  .assistant-body {
    white-space: pre-wrap;
    font-family: inherit;
    margin: 0 0 0.75rem;
    line-height: 1.65;
  }

  .assistant-template {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: 0.75rem 0;
  }

  .llm-panel {
    margin-top: 1rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--border-subtle);
  }

  .llm-panel summary {
    cursor: pointer;
    font-weight: 600;
    color: var(--ink-secondary);
  }

  .llm-note {
    margin-top: 1rem;
    color: var(--ink-muted);
  }
</style>

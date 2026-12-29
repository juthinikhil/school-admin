const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const http = require('http');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const { applyCors, applyObservability, createRateLimiter, createAuthHelpers, resolveTenantId } = require(
  fs.existsSync('./shared/express-base.js') ? './shared/express-base.js' : '../shared/express-base.js'
);

const app = express();
const PORT = process.env.PORT || 5002;
const OLLAMA_HOST = process.env.OLLAMA_HOST || '172.17.0.1';
const OLLAMA_PORT = process.env.OLLAMA_PORT || '11434';
const LLAMA_HOST = process.env.LLAMA_HOST || 'ollama';
const LLAMA_PORT = process.env.LLAMA_PORT || '18080';
const DEFAULT_MODEL = process.env.AI_MODEL || 'gpt-oss:20b';
const ALLOWED_MODELS = ['gpt-oss:20b', 'gpt-oss:20b-16k', 'qwen3.5:9b-text-16k', 'qwen3.5:9b', 'qwen3.5:4b'];
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/ai_db';
const JWT_SECRET = process.env.JWT_SECRET;
const LLM_ENABLED = process.env.ENABLE_LLM_ASSISTANT === 'true';
const WHATSAPP_INTERNAL_SECRET = process.env.WHATSAPP_INTERNAL_SECRET || '';
const PROBE_TTL_MS = 15_000;

function hasValidInternalSecret(req) {
  if (!WHATSAPP_INTERNAL_SECRET) return false;
  const provided = String(req.headers['x-internal-secret'] || '');
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(WHATSAPP_INTERNAL_SECRET, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
if (!JWT_SECRET || JWT_SECRET === 'school-os-enterprise-dev-jwt-secret') {
  throw new Error('JWT_SECRET must be set to a strong secret - refusing to start with missing/dev-default secret');
}

const pool = new Pool({ connectionString: DATABASE_URL });
const { requireRole } = createAuthHelpers(jwt, JWT_SECRET);

applyCors(app);
applyObservability(app, 'ai-copilot-gateway');
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 300) }));
const aiLimiter = createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_AI_MAX || 60), message: 'AI rate limit reached. Please wait a minute.' });

app.use(express.json());

const PROMPT_MAP = {
  Principal: "You are an institutional administrator copilot for Jananvarta (Class 1–10, India). Provide strategic operational plans, risk summaries, and policy drafts.",
  Teacher: "You are a pedagogical teaching copilot for Jananvarta. Help design Class 1–10 quizzes, question papers, lesson plans, and grading rubrics.",
  Parent: "You are a supportive school liaison for parents at Jananvarta. Translate academic metrics and notices into clear, plain-language guidance.",
  Student: "You are a safe, pedagogical Socratic study tutor for Class 1–10 students at Jananvarta. Guide with conceptual hints and reasoning steps; never give direct homework answers.",
  Accountant: "You are a school accounts assistant for Jananvarta (currency ₹ INR). Help summarize fee receipts, pending dues, and clear parent payment reminders.",
  Staff: "You are a front-office administration assistant for Jananvarta. Help draft clean circulars, library reminders, bus updates, and Bonafide/TC notices."
};
const UNVERIFIED_NOTE_RULE = 'Treat any "User-Provided Notes (unverified)" as unverified; never present them as official school records.';

async function initDb(retries = 10) {
  while (retries > 0) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ai_audit_logs (
          id SERIAL PRIMARY KEY,
          username TEXT NOT NULL,
          role TEXT NOT NULL,
          sanitized_prompt TEXT NOT NULL,
          model TEXT NOT NULL,
          reply TEXT NOT NULL,
          risk_flag TEXT DEFAULT 'None',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        ALTER TABLE ai_audit_logs ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'TS-WARANGAL-01';
      `);
      console.log('Jananvarta AI Audit DB initialized');
      return;
    } catch (err) {
      retries -= 1;
      console.error(`AI DB init retry (${retries} left):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Failed to connect to ai_db');
}

function sanitizePII(text) {
  return String(text || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[REDACTED_PHONE]')
    .replace(/\bstu\d+\b/gi, '[STUDENT_REF]');
}

function detectSafetyFlag(text) {
  const lowered = String(text || '').toLowerCase();
  if (/(self-harm|suicide|hurt myself|harass|abuse|bullying)/i.test(lowered)) {
    return 'Counselor Alert';
  }
  return 'None';
}

function stripHarmony(raw) {
  let text = String(raw || '');
  const finalIdx = text.lastIndexOf('<|channel|>final<|message|>');
  if (finalIdx !== -1) {
    text = text.slice(finalIdx + '<|channel|>final<|message|>'.length);
  }
  text = text
    .replace(/<\|channel\|>analysis<\|message\|>[\s\S]*?<\|end\|>/g, '')
    .replace(/<\|start\|>assistant/g, '')
    .replace(/<\|end\|>|<\|return\|>|<\|call\|>|<\|start\|>|<\|message\|>|<\|channel\|>/g, '')
    .trim();
  return text || String(raw || '').trim();
}

function httpJson(hostname, port, path, method = 'GET', payload = null, timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : null;
    const req = http.request(
      {
        hostname,
        port,
        path,
        method,
        timeout: timeoutMs,
        headers: body
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(body)
            }
          : {}
      },
      (response) => {
        let data = '';
        response.on('data', (chunk) => (data += chunk));
        response.on('end', () => {
          try {
            resolve({ status: response.statusCode, json: JSON.parse(data) });
          } catch (e) {
            reject(new Error(`Invalid JSON from ${hostname}:${port}: ${data.slice(0, 200)}`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Request timed out (${hostname}:${port}${path})`));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function isLlamaServerHealthy() {
  try {
    const r = await httpJson(LLAMA_HOST, LLAMA_PORT, '/health', 'GET', null, 1500);
    return r.status === 200;
  } catch {
    return false;
  }
}

async function runBackendProbe() {
  const llamaUp = await isLlamaServerHealthy();
  let ollamaOk = false;
  let ollamaModels = [];
  try {
    const tags = await httpJson(OLLAMA_HOST, OLLAMA_PORT, '/api/tags', 'GET', null, 3000);
    ollamaOk = true;
    ollamaModels = Array.isArray(tags.json?.models) ? tags.json.models.map((m) => m.name) : [];
  } catch (err) {
    console.warn('[ai-gateway] ollama probe failed:', err.message);
  }
  return { llamaUp, ollamaOk, ollamaModels };
}

let probeCache = null;
let probeCachedAt = 0;
let probeInflight = null;

function getBackendProbe() {
  if (probeCache && Date.now() - probeCachedAt < PROBE_TTL_MS) return Promise.resolve(probeCache);
  if (!probeInflight) {
    probeInflight = runBackendProbe()
      .then((value) => {
        probeCache = value;
        probeCachedAt = Date.now();
        return value;
      })
      .finally(() => {
        probeInflight = null;
      });
  }
  return probeInflight;
}

const TELUGU_RE = /[\u0C00-\u0C7F]/;
const ASCII_RE = /^[\x00-\x7f]+$/;

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function keywordPattern(word) {
  return new RegExp(ASCII_RE.test(word) ? `\\b${escapeRegExp(word)}\\b` : escapeRegExp(word));
}

const ASSISTANT_INTENT_LABELS = {
  parent_circular: 'Parent Circular',
  fee_reminder: 'Fee Reminder',
  question_paper: 'Question Paper Blueprint',
  lesson_plan: 'Lesson Plan Outline',
  revision_checklist: 'Revision Checklist',
  attendance_help: 'Attendance Guidance',
  homework_help: 'Homework Guidance',
  fees_help: 'Fees Guidance',
  campus_help: 'Campus, Hostel & Transport Help',
  help: 'How can I help?'
};

// Ordered by priority: on a score tie the earlier rule wins.
const INTENT_RULES = [
  { intent: 'fee_reminder', keywords: ['fee reminder', 'reminder', 'remind', 'overdue', 'outstanding', 'dues', 'due', 'pending', 'బకాయి', 'రిమైండర్'] },
  { intent: 'parent_circular', keywords: ['circular', 'notice', 'announcement', 'parents', 'parent', 'సర్క్యులర్', 'ప్రకటన', 'తల్లిదండ్రులు'] },
  { intent: 'question_paper', keywords: ['question paper', 'blueprint', 'sa-1', 'sa1', 'sa 1', 'sa-2', 'fa-1', 'paper pattern', 'exam paper', 'ప్రశ్నపత్రం', 'బ్లూప్రింట్'] },
  { intent: 'revision_checklist', keywords: ['revision', 'revise', 'checklist', 'పునశ్చరణ'] },
  { intent: 'lesson_plan', keywords: ['lesson plan', 'lesson', 'period', 'పాఠ ప్రణాళిక', 'ప్రణాళిక'] },
  { intent: 'attendance_help', keywords: ['attendance', 'absent', 'absence', 'roll call', 'హాజరు', 'గైర్హాజరు'] },
  { intent: 'homework_help', keywords: ['homework', 'assignment', 'హోంవర్క్', 'ఇంటి పని'] },
  { intent: 'fees_help', keywords: ['fee', 'fees', 'payment', 'receipt', 'upi', 'ఫీజు', 'రుసుము', 'చెల్లింపు', 'రసీదు'] },
  { intent: 'campus_help', keywords: ['hostel', 'mess', 'outpass', 'transport', 'bus', 'library', 'campus', 'హాస్టల్', 'బస్సు', 'రవాణా', 'మెస్', 'గ్రంథాలయ'] }
].map((rule) => ({ intent: rule.intent, patterns: rule.keywords.map(keywordPattern) }));

function routeAssistantIntent(query) {
  const q = String(query || '').toLowerCase();
  let best = 'help';
  let bestScore = 0;
  for (const rule of INTENT_RULES) {
    const score = rule.patterns.reduce((n, re) => n + (re.test(q) ? 1 : 0), 0);
    if (score > bestScore) {
      best = rule.intent;
      bestScore = score;
    }
  }
  return best;
}

function resolveAssistantIntent(explicit, query) {
  if (typeof explicit === 'string' && Object.prototype.hasOwnProperty.call(ASSISTANT_INTENT_LABELS, explicit)) {
    return explicit;
  }
  return routeAssistantIntent(query);
}

function resolveLang(requested, text) {
  const reqLang = String(requested || '').toLowerCase();
  if (reqLang === 'te' || reqLang === 'en') return reqLang;
  return TELUGU_RE.test(text || '') ? 'te' : 'en';
}

function collectAssistantFields(body) {
  let piiSanitized = false;
  const clean = (value, max = 160) => {
    const raw = String(value ?? '').replace(/\s+/g, ' ').trim();
    const safe = sanitizePII(raw);
    if (safe !== raw) piiSanitized = true;
    return safe.slice(0, max);
  };
  const amountNum = Number(String(body.amount ?? '').replace(/[^0-9.]/g, ''));
  const days = Math.round(Number(body.days));
  const duration = Math.round(Number(body.durationMinutes));
  const fields = {
    query: clean(body.query ?? body.prompt, 1000),
    topic: clean(body.topic),
    classSubject: clean(body.classSubject ?? body.context),
    studentName: clean(body.studentName, 80),
    date: clean(body.date, 60),
    tone: body.tone === 'friendly' ? 'friendly' : 'formal',
    amount: Number.isFinite(amountNum) && amountNum > 0 && amountNum <= 10_000_000 ? Math.round(amountNum) : 0,
    days: Number.isFinite(days) ? Math.min(14, Math.max(3, days)) : 7,
    durationMinutes: Number.isFinite(duration) ? Math.min(90, Math.max(20, duration)) : 40
  };
  return { fields, piiSanitized };
}

function buildQuestionPaper(cls, topic, te) {
  const headline = te
    ? `${cls} · ${topic} · 40 మార్కులు · 90 నిమిషాలు`
    : `${cls} · ${topic} · 40 marks · 90 minutes`;
  const sections = te
    ? [
        'విభాగం A – బహుళైచ్ఛిక ప్రశ్నలు (MCQ): 10 × 1 = 10 మార్కులు',
        'విభాగం B – అతి స్వల్ప సమాధాన ప్రశ్నలు: 5 × 2 = 10 మార్కులు',
        'విభాగం C – స్వల్ప సమాధాన ప్రశ్నలు: 4 × 3 = 12 మార్కులు',
        'విభాగం D – దీర్ఘ సమాధాన / కేస్ ఆధారిత ప్రశ్నలు: 2 × 4 = 8 మార్కులు',
        '',
        'మొత్తం: 40 మార్కులు',
        '',
        'గమనికలు:',
        '• సిలబస్‌లోని అన్ని అధ్యాయాలకు ప్రశ్నలు విస్తరించండి; బోధన కాలాన్ని బట్టి మార్కులు కేటాయించండి.',
        '• కనీసం ఒక చిత్రం/రేఖాచిత్రం లేదా కేస్ ఆధారిత ప్రశ్న చేర్చండి.',
        '• ముద్రించే ముందు జవాబు సూచిక (మార్కింగ్ స్కీమ్) సిద్ధం చేయండి.',
        '• ఇది సూచించిన నమూనా; మీ బోర్డు తాజా నమూనాకు సరిపోల్చండి.'
      ]
    : [
        'Section A – MCQs: 10 × 1 = 10 marks',
        'Section B – Very short answer: 5 × 2 = 10 marks',
        'Section C – Short answer: 4 × 3 = 12 marks',
        'Section D – Long answer / case-based: 2 × 4 = 8 marks',
        '',
        'Total: 40 marks',
        '',
        'Notes:',
        '• Spread questions across every chapter in the syllabus; weight marks by teaching periods.',
        '• Include at least one diagram or case-based item.',
        '• Prepare the marking scheme and answer key before printing.',
        '• This is a suggested pattern; align it with your board’s latest format.'
      ];
  return `${headline}\n\n${sections.join('\n')}`;
}

function buildLessonPlan(cls, topic, minutes, te) {
  const starter = Math.round(minutes * 0.1);
  const teach = Math.round(minutes * 0.35);
  const activity = Math.round(minutes * 0.3);
  const check = Math.round(minutes * 0.15);
  const recap = minutes - starter - teach - activity - check;
  if (te) {
    return [
      `పాఠ ప్రణాళిక · ${cls} · ${topic} · ${minutes} నిమిషాలు`,
      '',
      `లక్ష్యం: పాఠం ముగిసేసరికి విద్యార్థులు ${topic} గురించి తమ మాటల్లో వివరించి, ఒక ఉదాహరణకు వర్తింపజేయగలగాలి.`,
      '',
      `1. ప్రారంభం (${starter} నిమిషాలు) – ముందస్తు జ్ఞానంతో అనుసంధానించడానికి 2 నిజ జీవిత ప్రశ్నలు అడగండి.`,
      `2. బోధన (${teach} నిమిషాలు) – ముఖ్య భావనలను బోర్డుపై ఒక పరిష్కార ఉదాహరణతో వివరించండి.`,
      `3. కార్యకలాపం (${activity} నిమిషాలు) – జంటలు/గుంపులుగా ఒక సమస్యను పరిష్కరించి ప్రదర్శించాలి.`,
      `4. తనిఖీ (${check} నిమిషాలు) – 3–5 త్వరిత ప్రశ్నలు; ఎవరికి సహాయం అవసరమో గమనించండి.`,
      `5. పునఃసమీక్ష (${recap} నిమిషాలు) – 3 ముఖ్య అంశాలు సంగ్రహించి, ఒక చిన్న ఇంటి పని ఇవ్వండి.`,
      '',
      'సామగ్రి: బోర్డు, చార్ట్ పేపర్, పాఠ్యపుస్తకం పేజీ, వర్క్‌షీట్.'
    ].join('\n');
  }
  return [
    `Lesson Plan · ${cls} · ${topic} · ${minutes} minutes`,
    '',
    `Objective: By the end of the lesson, students can explain ${topic} in their own words and apply it to one example.`,
    '',
    `1. Starter (${starter} min) – Ask 2 real-life questions to connect with prior knowledge.`,
    `2. Teach (${teach} min) – Explain the key concepts with one worked example on the board.`,
    `3. Activity (${activity} min) – Pairs or groups solve one problem and present their method.`,
    `4. Check (${check} min) – 3–5 quick oral or written questions; note who needs support.`,
    `5. Recap (${recap} min) – Summarise 3 key points and set one short homework item.`,
    '',
    'Materials: board, chart paper, textbook page, worksheet.'
  ].join('\n');
}

const REVISION_TASKS_EN = [
  'Read your notes and list key terms with definitions',
  'Solve 5 textbook examples step by step',
  'Make a one-page summary or mind map',
  'Attempt the chapter exercise without notes',
  'Re-solve the topics you got wrong on Day 4',
  'Attempt one section of a previous-year paper under time'
];
const REVISION_TASKS_TE = [
  'నోట్స్ చదివి ముఖ్య పదాలు, నిర్వచనాలు రాయండి',
  'పాఠ్యపుస్తకంలోని 5 ఉదాహరణలను దశలవారీగా సాధించండి',
  'ఒక పేజీ సారాంశం లేదా మైండ్ మ్యాప్ తయారు చేయండి',
  'అధ్యాయ అభ్యాసాన్ని నోట్స్ లేకుండా చేయండి',
  'నాలుగో రోజు తప్పిన అంశాలను మళ్లీ సాధించండి',
  'గత సంవత్సరం ప్రశ్నపత్రంలో ఒక విభాగాన్ని సమయం పెట్టి సాధించండి'
];

function buildRevisionChecklist(cls, topic, days, te) {
  const tasks = te ? REVISION_TASKS_TE : REVISION_TASKS_EN;
  const lines = [];
  for (let day = 1; day < days; day += 1) {
    lines.push(`☐ ${te ? 'రోజు' : 'Day'} ${day}: ${tasks[(day - 1) % tasks.length]}`);
  }
  lines.push(
    te
      ? `☐ రోజు ${days}: చివరి తేలికపాటి పునఃసమీక్ష; ఫార్ములాలు, ముఖ్య అంశాలు చూడండి; బాగా నిద్రపోండి`
      : `☐ Day ${days}: Final light revision of formulas and key points; rest well`
  );
  const header = te
    ? `${days}-రోజుల పునశ్చరణ జాబితా · ${cls} · ${topic}`
    : `${days}-day revision checklist · ${cls} · ${topic}`;
  return `${header}\n\n${lines.join('\n')}`;
}

function buildAssistantDraft(intent, f, lang) {
  const te = lang === 'te';
  const pick = (en, tel) => (te ? tel : en);
  const cls = f.classSubject || pick('[class / subject]', '[తరగతి / విషయం]');
  const topic = f.topic || pick('[topic]', '[అంశం]');
  const date = f.date || pick('[date]', '[తేదీ]');
  const who = f.studentName || pick('your ward', 'మీ పిల్లల');
  const amt = f.amount ? `₹${f.amount.toLocaleString('en-IN')}` : pick('₹[amount]', '₹[మొత్తం]');
  const actionLabel = (en, tel) => pick(en, tel);
  const friendly = f.tone === 'friendly';
  const salutationEn = friendly ? 'Hello Parents,' : 'Dear Parent / Guardian,';
  const salutationTe = friendly ? 'నమస్కారం తల్లిదండ్రులారా,' : 'ప్రియమైన తల్లిదండ్రులు / సంరక్షకులకు,';
  const signOffEn = friendly ? 'With warm wishes,\nPrincipal, Jananvarta' : 'Warm regards,\nPrincipal, Jananvarta';
  const signOffTe = friendly ? 'ప్రేమతో,\nప్రధానోపాధ్యాయులు, జనన్‌వార్త' : 'ధన్యవాదాలు,\nప్రధానోపాధ్యాయులు, జనన్‌వార్త';

  switch (intent) {
    case 'parent_circular':
      return {
        title: ASSISTANT_INTENT_LABELS.parent_circular,
        body: te
          ? `${salutationTe}\n\nజనన్‌వార్త పాఠశాల తరఫున శుభాకాంక్షలు.\n\nదయచేసి గమనించండి: ${cls} కోసం ${date} న ${topic} నిర్వహించబడుతుంది. మీ పిల్లలు అవసరమైన సామగ్రితో సమయానికి హాజరయ్యేలా చూడగలరు.\n\nఏవైనా సందేహాలుంటే పాఠశాల కార్యాలయాన్ని సంప్రదించండి.\n\n${signOffTe}`
          : `${salutationEn}\n\nGreetings from Jananvarta.\n\nKindly note: ${topic} is scheduled on ${date} for ${cls}. Please ensure your ward attends on time with the required materials.\n\nFor any clarification, please contact the school office.\n\n${signOffEn}`,
        templates: [
          {
            id: 'whatsapp',
            label: pick('WhatsApp short version', 'వాట్సాప్ చిన్న వెర్షన్'),
            text: te
              ? `ప్రియమైన తల్లిదండ్రులకు: ${cls} కోసం ${date} న ${topic}. సమయానికి హాజరవ్వాలి. సందేహాలకు పాఠశాల కార్యాలయం. – జనన్‌వార్త`
              : `Dear Parent: ${topic} on ${date} for ${cls}. Please send your ward on time with required materials. Queries: school office. – Jananvarta`
          }
        ],
        actions: [{ label: actionLabel('Communication centre', 'కమ్యూనికేషన్ కేంద్రం'), href: '/communication' }]
      };

    case 'fee_reminder': {
      const dueEn = f.date ? ` (due by ${f.date})` : '';
      const dueTe = f.date ? ` (గడువు తేదీ: ${f.date})` : '';
      return {
        title: ASSISTANT_INTENT_LABELS.fee_reminder,
        body: te
          ? `${salutationTe}\n\n${who} ఫీజు ${amt} ఇంకా పెండింగ్‌లో ఉందని గుర్తు చేస్తున్నాము${dueTe}.\n\nUPI ద్వారా లేదా పాఠశాల కార్యాలయంలో చెల్లించవచ్చు. ఇప్పటికే చెల్లించి ఉంటే ఈ సందేశాన్ని పట్టించుకోవద్దు. ఏవైనా సందేహాలుంటే అకౌంట్స్ కార్యాలయాన్ని సంప్రదించండి.\n\nఅకౌంట్స్ కార్యాలయం, జనన్‌వార్త`
          : `${salutationEn}\n\nThis is a gentle reminder that the school fee of ${amt} for ${who} is still pending${dueEn}.\n\nYou can pay via UPI or at the school office. If the payment has already been made, please ignore this message. For any queries, contact the accounts office.\n\nAccounts Office, Jananvarta`,
        templates: [
          {
            id: 'whatsapp',
            label: pick('WhatsApp short version', 'వాట్సాప్ చిన్న వెర్షన్'),
            text: te
              ? `గుర్తు చేయడం: ${who} ఫీజు ${amt} పెండింగ్‌లో ఉంది${f.date ? ` (గడువు: ${f.date})` : ''}. UPI లేదా కార్యాలయంలో చెల్లించండి. ఇప్పటికే చెల్లించి ఉంటే పట్టించుకోవద్దు. – జనన్‌వార్త`
              : `Reminder: fee of ${amt} for ${who} is pending${dueEn}. Pay via UPI or the school office. Ignore if already paid. – Jananvarta`
          }
        ],
        actions: [
          { label: actionLabel('Open fee ledger', 'ఫీజు లెడ్జర్ తెరవండి'), href: '/finance?tab=ledger' },
          { label: actionLabel('Automated fee alert rules', 'ఆటోమేటెడ్ ఫీజు అలర్ట్ నియమాలు'), href: '/communication?tab=alerts' }
        ]
      };
    }

    case 'question_paper':
      return {
        title: ASSISTANT_INTENT_LABELS.question_paper,
        body: buildQuestionPaper(cls, topic, te),
        actions: [{ label: actionLabel('Academics · Exams', 'అకాడమిక్స్ · పరీక్షలు'), href: '/academics' }]
      };

    case 'lesson_plan':
      return {
        title: ASSISTANT_INTENT_LABELS.lesson_plan,
        body: buildLessonPlan(cls, topic, f.durationMinutes, te),
        actions: [{ label: actionLabel('Academics · Class recap', 'అకాడమిక్స్ · క్లాస్ రీక్యాప్'), href: '/academics' }]
      };

    case 'revision_checklist':
      return {
        title: ASSISTANT_INTENT_LABELS.revision_checklist,
        body: buildRevisionChecklist(cls, topic, f.days, te),
        actions: [{ label: actionLabel('Academics', 'అకాడమిక్స్'), href: '/academics' }]
      };

    case 'attendance_help':
      return {
        title: ASSISTANT_INTENT_LABELS.attendance_help,
        body: te
          ? 'హాజరు మార్గదర్శకం\n• ఉదయం రోల్-కాల్‌లో హాజరు నమోదు చేయండి (హాజరు → ఈరోజు).\n• గైర్హాజరు అలర్ట్‌ల కోసం సందేశాలు & నోటీసులు → ఆటోమేటెడ్ అలర్ట్‌లు చూడండి.\n• చాలా CBSE పాఠశాలల్లో పరీక్షకు అర్హత కోసం 75% హాజరు నిబంధన ఉంటుంది; తల్లిదండ్రులకు తెలియజేసే ముందు ప్రస్తుత పాఠశాల విధానాన్ని ప్రధానోపాధ్యాయులతో నిర్ధారించండి.\n• సెలవు/వైద్య కారణాన్ని తేదీకి నమోదు చేస్తే నెలవారీ నివేదిక సరిగా ఉంటుంది.'
          : 'Attendance guidance\n• Mark the morning roll-call under Attendance → Today.\n• For absence alerts, check Messages & Notices → Automated alerts.\n• Many CBSE schools use 75% attendance for exam eligibility; confirm the current school policy with the Principal before sharing it with parents.\n• Record the leave or medical reason against the date so the monthly report stays accurate.',
        actions: [{ label: actionLabel('Mark attendance', 'హాజరు నమోదు'), href: '/attendance' }]
      };

    case 'homework_help':
      return {
        title: ASSISTANT_INTENT_LABELS.homework_help,
        body: te
          ? 'గృహపాఠం మార్గదర్శకం\n• అకాడమిక్స్ → హోంవర్క్‌లో విషయం, గడువు తేదీ, చిన్న వివరణతో పోస్ట్ చేయండి.\n• ప్రతి పని నిర్దేశించిన సమయంలో పూర్తయ్యేలా ఉండాలి; విషయాల మధ్య ఒకే పనిని పునరావృతం చేయవద్దు.\n• తల్లిదండ్రులు పేరెంట్ డెస్క్‌లో అసైన్‌మెంట్లు చూడగలరు.\n• గడువు దాటిన విద్యార్థులకు ముందుగానే రిమైండర్ పంపండి.'
          : 'Homework guidance\n• Post homework under Academics → Homework with the subject, due date and a short description.\n• Keep each task achievable in the stated time, and avoid repeating the same task across subjects.\n• Parents can see assignments in the Parent Desk.\n• Send a reminder to students before a deadline passes.',
        actions: [
          { label: actionLabel('Academics · Homework', 'అకాడమిక్స్ · హోంవర్క్'), href: '/academics' },
          { label: actionLabel('Parent Desk', 'పేరెంట్ డెస్క్'), href: '/parent-portal' }
        ]
      };

    case 'fees_help':
      return {
        title: ASSISTANT_INTENT_LABELS.fees_help,
        body: te
          ? 'ఫీజు మార్గదర్శకం\n• ఫీజు బిల్లులు ఫైనాన్స్ → లెడ్జర్‌లో తరగతి & టర్మ్ వారీగా ఉంటాయి.\n• చెల్లింపులు UPI లేదా కార్యాలయంలో నగదుగా; ప్రతి చెల్లింపుకు PDF రసీదు వస్తుంది.\n• పాక్షిక చెల్లింపులు, రాయితీలు నోట్‌తో నమోదు చేయండి.\n• రిమైండర్ పంపే ముందు లెడ్జర్‌లో నిజంగా బకాయి ఉందో చూడండి.'
          : 'Fees guidance\n• Fee bills are raised per class and term under Finance → Ledger.\n• Payments can be made by UPI or cash at the office; a PDF receipt is issued for each payment.\n• Record partial payments and concessions with a note.\n• Check the ledger for genuinely pending dues before sending a reminder.',
        actions: [
          { label: actionLabel('Fee ledger', 'ఫీజు లెడ్జర్'), href: '/finance?tab=ledger' },
          { label: actionLabel('Fee structures', 'ఫీజు నిర్మాణం'), href: '/finance?tab=struct' }
        ]
      };

    case 'campus_help':
      return {
        title: ASSISTANT_INTENT_LABELS.campus_help,
        body: te
          ? 'క్యాంపస్, హాస్టల్ & రవాణా సహాయం\n• హాస్టల్: గది/మంచం కేటాయింపులు, ఔట్‌పాస్ OTP, మెస్ మెనూ — హాస్టల్ & మెస్ విభాగంలో.\n• రవాణా: బస్ మార్గాలు, డ్రైవర్ వివరాలు, ఆలస్య నోటీసులు — క్యాంపస్ సేవలు → రవాణా.\n• గ్రంథాలయం & పత్రాలు: పుస్తకాలు ఇవ్వడం/తిరిగి ఇవ్వడం, సర్టిఫికెట్ అప్‌లోడ్ — క్యాంపస్ సేవలు.\n• అత్యవసర భద్రతా సమస్యలకు ప్రధానోపాధ్యాయుల కార్యాలయాన్ని నేరుగా సంప్రదించండి.'
          : 'Campus, hostel & transport help\n• Hostel: room and bed allocations, outpass OTP and mess menu are under Hostel & Mess.\n• Transport: bus routes, driver details and delay notices are under Campus Services → Transport.\n• Library & documents: issue or return books and upload certificates from Campus Services.\n• For an urgent safety issue, contact the Principal’s office directly.',
        actions: [
          { label: actionLabel('Hostel & mess', 'హాస్టల్ & మెస్'), href: '/hostel' },
          { label: actionLabel('Bus routes', 'బస్ మార్గాలు'), href: '/schoolinfo?tab=transport' }
        ]
      };

    default:
      return {
        title: ASSISTANT_INTENT_LABELS.help,
        body: te
          ? 'నేను తల్లిదండ్రుల సర్క్యులర్లు, ఫీజు రిమైండర్లు, ప్రశ్నపత్రం బ్లూప్రింట్, పాఠ ప్రణాళికలు, పునశ్చరణ జాబితాలు తయారు చేయగలను; హాజరు, హోంవర్క్, ఫీజు, హాస్టల్, రవాణా మార్గదర్శకం కూడా ఇవ్వగలను. ఒక త్వరిత ఎంపికను ఎంచుకోండి లేదా మీకు కావలసినదాన్ని వివరించండి.'
          : 'I can draft parent circulars, fee reminders, question paper blueprints, lesson plans and revision checklists, and give attendance, homework, fee, hostel or transport guidance. Pick a quick intent or describe what you need.',
        actions: []
      };
  }
}

function runDeterministicAssistant(body) {
  const { fields, piiSanitized } = collectAssistantFields(body);
  const intent = resolveAssistantIntent(body.intent, fields.query);
  const lang = resolveLang(body.lang, `${fields.query} ${fields.topic} ${fields.classSubject}`);
  const draft = buildAssistantDraft(intent, fields, lang);
  const riskFlag = detectSafetyFlag(`${fields.query} ${fields.topic}`);
  const auditPrompt = `[${intent}] ${fields.query || fields.topic || fields.classSubject || ASSISTANT_INTENT_LABELS[intent]}`.slice(0, 1000);
  return {
    intent,
    lang,
    title: draft.title,
    body: draft.body,
    templates: draft.templates || [],
    actions: draft.actions || [],
    piiSanitized,
    riskFlag,
    auditPrompt
  };
}

async function writeAuditLog(actor, tenantId, sanitizedPrompt, model, reply, riskFlag) {
  await pool.query(
    `INSERT INTO ai_audit_logs (username, role, sanitized_prompt, model, reply, risk_flag, tenant_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [actor.username || 'anonymous', actor.role, sanitizedPrompt, model, reply, riskFlag, tenantId]
  );
}

app.get('/health', async (req, res) => {
  let dbStatus = 'disconnected';
  try {
    await pool.query('SELECT 1');
    dbStatus = 'connected';
  } catch {}
  const probe = await getBackendProbe();
  const available = probe.ollamaModels.includes(DEFAULT_MODEL) || (probe.llamaUp && DEFAULT_MODEL.startsWith('gpt-oss'));
  res.json({
    status: 'ok',
    service: 'jananvarta-ai-gateway',
    db: dbStatus,
    model: DEFAULT_MODEL,
    backend: probe.llamaUp ? 'llama-server' : probe.ollamaOk ? 'ollama' : 'unreachable',
    llamaServer: probe.llamaUp ? 'connected' : 'offline',
    ollama: probe.ollamaOk ? 'connected' : 'unreachable',
    modelAvailable: available,
    assistantMode: 'deterministic',
    llmEnabled: LLM_ENABLED
  });
});

app.get('/models', requireRole([]), async (req, res) => {
  const { llamaUp, ollamaModels } = await getBackendProbe();

  const list = [
    {
      id: 'gpt-oss:20b',
      label: 'GPT-OSS 20B MoE (Recommended)',
      backend: llamaUp ? 'llama-server (fast GPU)' : 'ollama',
      available: llamaUp || ollamaModels.includes('gpt-oss:20b') || ollamaModels.includes('gpt-oss:20b-16k')
    },
    {
      id: 'qwen3.5:9b-text-16k',
      label: 'Qwen 3.5 9B Text-Only',
      backend: 'ollama',
      available: ollamaModels.includes('qwen3.5:9b-text-16k')
    },
    {
      id: 'qwen3.5:4b',
      label: 'Qwen 3.5 4B (Lightweight)',
      backend: 'ollama',
      available: ollamaModels.includes('qwen3.5:4b')
    }
  ];

  res.json({
    defaultModel: llamaUp ? 'gpt-oss:20b' : DEFAULT_MODEL,
    llamaServer: llamaUp,
    assistantMode: 'deterministic',
    llmEnabled: LLM_ENABLED,
    models: list
  });
});

app.post('/internal/assistant/query', aiLimiter, async (req, res) => {
  if (!WHATSAPP_INTERNAL_SECRET) {
    return res.status(503).json({ error: 'Internal assistant bridge is not configured' });
  }
  if (!hasValidInternalSecret(req)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawTenant = String(body.tenantId || 'TS-WARANGAL-01').trim();
    const tenantId = /^[A-Za-z0-9_-]{1,64}$/.test(rawTenant) ? rawTenant : 'TS-WARANGAL-01';
    const result = runDeterministicAssistant(body);
    await writeAuditLog(
      { username: 'whatsapp-bot', role: 'Staff' },
      tenantId,
      result.auditPrompt,
      'deterministic-whatsapp',
      result.body,
      result.riskFlag
    );
    res.json({
      intent: result.intent,
      title: result.title,
      body: result.body,
      templates: result.templates,
      actions: result.actions,
      mode: 'deterministic',
      piiSanitized: result.piiSanitized,
      riskFlag: result.riskFlag,
      lang: result.lang
    });
  } catch (err) {
    console.error('[ai-gateway] internal assistant query failed:', err.message);
    res.status(500).json({ error: 'Could not prepare the assistant reply.' });
  }
});

app.post('/assistant/query', aiLimiter, requireRole([]), async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const actor = req.user;
    const result = runDeterministicAssistant(body);
    await writeAuditLog(actor, resolveTenantId(req), result.auditPrompt, 'deterministic-router', result.body, result.riskFlag);
    res.json({
      intent: result.intent,
      title: result.title,
      body: result.body,
      templates: result.templates,
      actions: result.actions,
      mode: 'deterministic',
      piiSanitized: result.piiSanitized,
      riskFlag: result.riskFlag,
      lang: result.lang
    });
  } catch (err) {
    console.error('[ai-gateway] assistant query failed:', err.message);
    res.status(500).json({ error: 'Could not prepare the assistant reply. Please try again.' });
  }
});

app.post('/generate', aiLimiter, requireRole([]), async (req, res) => {
  try {
    const { prompt, context, model: requestedModel } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt text is required' });
    }
    const actor = req.user;
    const cleanRole = actor.role === 'Admin' ? 'Principal' : actor.role;
    if (cleanRole === 'Student' || !PROMPT_MAP[cleanRole]) {
      return res.status(403).json({
        error: 'Free-form AI drafting is not available for student accounts. Please use the School Assistant desk for study help.'
      });
    }
    const chosenModel = requestedModel && ALLOWED_MODELS.includes(requestedModel) ? requestedModel : DEFAULT_MODEL;
    const tenantId = resolveTenantId(req);
    const sanitizedPrompt = sanitizePII(prompt.trim());
    const riskFlag = detectSafetyFlag(sanitizedPrompt);
    const sanitizedContext = context ? sanitizePII(String(context)) : '';
    const piiSanitized = sanitizedPrompt !== prompt.trim() || (Boolean(context) && sanitizedContext !== String(context));

    if (!LLM_ENABLED) {
      const result = runDeterministicAssistant({ query: prompt, classSubject: context });
      await writeAuditLog(actor, tenantId, result.auditPrompt, 'deterministic-router', result.body, result.riskFlag);
      return res.json({
        role: cleanRole,
        model: 'deterministic-router',
        backend: 'deterministic',
        mode: 'deterministic',
        intent: result.intent,
        title: result.title,
        piiSanitized: result.piiSanitized || piiSanitized,
        riskFlag: result.riskFlag,
        reply: result.body,
        templates: result.templates,
        actions: result.actions,
        lang: result.lang
      });
    }

    const finalPrompt = sanitizedContext
      ? `User-Provided Notes (unverified):\n${sanitizedContext}\n\nUser Question:\n${sanitizedPrompt}`
      : sanitizedPrompt;
    const systemPrompt = `${PROMPT_MAP[cleanRole]}\n${UNVERIFIED_NOTE_RULE}`;

    let reply = '';
    let usedBackend = 'ollama';
    const isGptOss = chosenModel.startsWith('gpt-oss');
    const llamaUp = isGptOss ? (await getBackendProbe()).llamaUp : false;

    try {
      if (llamaUp) {
        usedBackend = 'llama-server';
        const sysWithEffort = `${systemPrompt}\nReasoning: low`;
        const result = await httpJson(
          LLAMA_HOST,
          LLAMA_PORT,
          '/v1/chat/completions',
          'POST',
          {
            model: chosenModel,
            messages: [
              { role: 'system', content: sysWithEffort },
              { role: 'user', content: finalPrompt }
            ],
            stream: false,
            cache_prompt: true,
            temperature: 0.3,
            max_tokens: 768
          },
          120000
        );
        if (result.status !== 200) {
          throw new Error(`llama-server returned HTTP ${result.status}`);
        }
        reply = stripHarmony(result.json?.choices?.[0]?.message?.content || '');
      } else {
        usedBackend = 'ollama';
        const ollamaModel = isGptOss ? 'gpt-oss:20b-16k' : chosenModel;
        const result = await httpJson(
          OLLAMA_HOST,
          OLLAMA_PORT,
          '/v1/chat/completions',
          'POST',
          {
            model: ollamaModel,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: finalPrompt }
            ],
            stream: false,
            reasoning_effort: isGptOss ? 'low' : 'none',
            temperature: 0.3,
            max_tokens: 768
          },
          120000
        );
        if (result.status !== 200) {
          throw new Error(`Ollama returned HTTP ${result.status}`);
        }
        reply = stripHarmony(result.json?.choices?.[0]?.message?.content || '');
      }
    } catch (engineErr) {
      console.error('[ai-gateway] local engine call failed:', engineErr.message);
      return res.status(502).json({ error: 'Cannot reach local AI engine. Please try again or use the School Assistant desk.' });
    }

    if (!reply) reply = 'No response generated.';

    await writeAuditLog(actor, tenantId, sanitizedPrompt, `${chosenModel} (${usedBackend})`, reply, riskFlag);

    res.json({
      role: cleanRole,
      model: chosenModel,
      backend: usedBackend,
      mode: 'llm',
      piiSanitized,
      riskFlag,
      reply
    });
  } catch (err) {
    console.error('[ai-gateway] generate failed:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/audit', requireRole(['Principal', 'Teacher', 'Staff']), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    const result = await pool.query(
      `SELECT id, username, role, sanitized_prompt AS "sanitizedPrompt", model, reply, risk_flag AS "riskFlag", created_at AS "createdAt"
       FROM ai_audit_logs WHERE COALESCE(tenant_id, 'TS-WARANGAL-01') = $1 ORDER BY id DESC LIMIT 40`,
      [tenantId]
    );
    res.json({ logs: result.rows });
  } catch (err) {
    console.error('[ai-gateway] audit load failed:', err.message);
    res.status(500).json({ error: 'Failed to load AI audit logs' });
  }
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON body' });
  }
  console.error('[ai-gateway] unhandled error:', err && err.message);
  res.status(500).json({ error: 'Internal server error' });
});

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => console.log(`Jananvarta AI Gateway on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

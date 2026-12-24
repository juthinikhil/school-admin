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

app.get('/health', async (req, res) => {
  let dbStatus = 'disconnected';
  try {
    await pool.query('SELECT 1');
    dbStatus = 'connected';
  } catch {}
  const llamaUp = await isLlamaServerHealthy();
  try {
    const tags = await httpJson(OLLAMA_HOST, OLLAMA_PORT, '/api/tags', 'GET', null, 3000);
    const ollamaModels = Array.isArray(tags.json?.models) ? tags.json.models.map((m) => m.name) : [];
    const available = ollamaModels.includes(DEFAULT_MODEL) || (llamaUp && DEFAULT_MODEL.startsWith('gpt-oss'));
    res.json({
      status: 'ok',
      service: 'jananvarta-ai-gateway',
      db: dbStatus,
      model: DEFAULT_MODEL,
      backend: llamaUp ? 'llama-server' : 'ollama',
      llamaServer: llamaUp ? 'connected' : 'offline',
      ollama: 'connected',
      modelAvailable: available
    });
  } catch (err) {
    res.json({
      status: 'ok',
      service: 'jananvarta-ai-gateway',
      db: dbStatus,
      model: DEFAULT_MODEL,
      backend: llamaUp ? 'llama-server' : 'unreachable',
      llamaServer: llamaUp ? 'connected' : 'offline',
      ollama: 'unreachable',
      details: err.message
    });
  }
});

app.get('/models', requireRole([]), async (req, res) => {
  const llamaUp = await isLlamaServerHealthy();
  let ollamaModels = [];
  try {
    const tags = await httpJson(OLLAMA_HOST, OLLAMA_PORT, '/api/tags', 'GET', null, 3000);
    ollamaModels = Array.isArray(tags.json?.models) ? tags.json.models.map((m) => m.name) : [];
  } catch {}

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
    models: list
  });
});

app.post('/generate', aiLimiter, requireRole([]), async (req, res) => {
  try {
    const { prompt, context, model: requestedModel } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt text is required' });
    }
    const chosenModel = requestedModel && ALLOWED_MODELS.includes(requestedModel) ? requestedModel : DEFAULT_MODEL;
    const actor = req.user;
    const cleanRole = PROMPT_MAP[actor.role] ? actor.role : 'Student';
    const systemPrompt = PROMPT_MAP[cleanRole];
    const sanitizedPrompt = sanitizePII(prompt.trim());
    const riskFlag = detectSafetyFlag(sanitizedPrompt);
    const finalPrompt = context ? `Verified School Context:\n${sanitizePII(context)}\n\nUser Question:\n${sanitizedPrompt}` : sanitizedPrompt;

    let reply = '';
    let usedBackend = 'ollama';
    const isGptOss = chosenModel.startsWith('gpt-oss');
    const llamaUp = isGptOss ? await isLlamaServerHealthy() : false;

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

    if (!reply) reply = 'No response generated.';

    const tenantId = resolveTenantId(req);
    await pool.query(
      `INSERT INTO ai_audit_logs (username, role, sanitized_prompt, model, reply, risk_flag, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [actor.username || 'anonymous', cleanRole, sanitizedPrompt, `${chosenModel} (${usedBackend})`, reply, riskFlag, tenantId]
    );

    res.json({
      role: cleanRole,
      model: chosenModel,
      backend: usedBackend,
      piiSanitized: sanitizedPrompt !== prompt.trim(),
      riskFlag,
      reply
    });
  } catch (err) {
    res.status(502).json({ error: 'Cannot reach local AI engine', details: err.message });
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
    res.status(500).json({ error: 'Failed to load AI audit logs', details: err.message });
  }
});

app.use((err, req, res, next) => {
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => console.log(`Jananvarta AI Gateway on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

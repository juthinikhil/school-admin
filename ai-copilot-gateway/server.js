const fs = require('fs');
const express = require('express');
const http = require('http');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const { applyCors, applyObservability, createRateLimiter, resolveTenantId } = require(
  fs.existsSync('./shared/express-base.js') ? './shared/express-base.js' : '../shared/express-base.js'
);

const app = express();
const PORT = process.env.PORT || 5002;
const OLLAMA_HOST = process.env.OLLAMA_HOST || '172.17.0.1';
const OLLAMA_PORT = process.env.OLLAMA_PORT || '11434';
const MODEL = process.env.AI_MODEL || 'qwen3.5:4b';
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://user:password@postgres-database:5432/ai_db';
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'school-os-enterprise-dev-jwt-secret') {
  throw new Error('JWT_SECRET must be set to a strong secret - refusing to start with missing/dev-default secret');
}

const pool = new Pool({ connectionString: DATABASE_URL });

applyCors(app);
applyObservability(app, 'ai-copilot-gateway');
app.use(createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_MAX || 300) }));
const aiLimiter = createRateLimiter({ windowMs: 60_000, max: Number(process.env.RATE_LIMIT_AI_MAX || 60), message: 'AI rate limit reached. Please wait a minute.' });

app.use(express.json());

const PROMPT_MAP = {
  Principal: "You are an institutional administrator copilot for School OS Enterprise (Class 1–10, India). Provide strategic operational plans, risk summaries, and policy drafts.",
  Teacher: "You are a pedagogical teaching copilot for School OS Enterprise. Help design Class 1–10 quizzes, question papers, lesson plans, and grading rubrics.",
  Parent: "You are a supportive school liaison for parents at School OS Enterprise. Translate academic metrics and notices into clear, plain-language guidance.",
  Student: "You are a safe, pedagogical Socratic study tutor for Class 1–10 students. Guide with conceptual hints and reasoning steps; never give direct homework answers.",
  Accountant: "You are a school accounts assistant for School OS Enterprise (currency ₹ INR). Help summarize fee receipts, pending dues, and clear parent payment reminders.",
  Staff: "You are a front-office administration assistant for School OS Enterprise. Help draft clean circulars, library reminders, bus updates, and Bonafide/TC notices."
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
      console.log('AI Audit DB initialized');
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

function callOllama(path, method = 'GET', payload = null) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : null;
    const req = http.request(
      {
        hostname: OLLAMA_HOST,
        port: OLLAMA_PORT,
        path,
        method,
        timeout: 60000,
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
            reject(new Error(`Invalid JSON from Ollama: ${data.slice(0, 200)}`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Ollama request timed out'));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function getOptionalUser(req) {
  try {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return { username: 'anonymous', role: null };
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return { username: 'anonymous', role: null };
  }
}

app.get('/health', async (req, res) => {
  let dbStatus = 'disconnected';
  try {
    await pool.query('SELECT 1');
    dbStatus = 'connected';
  } catch {}
  try {
    const tags = await callOllama('/api/tags', 'GET');
    const available = Array.isArray(tags.json?.models) ? tags.json.models.some((m) => m.name === MODEL) : false;
    res.json({ status: 'ok', service: 'ai-copilot-gateway', db: dbStatus, model: MODEL, ollama: 'connected', modelAvailable: available });
  } catch (err) {
    res.json({ status: 'ok', service: 'ai-copilot-gateway', db: dbStatus, model: MODEL, ollama: 'unreachable', details: err.message });
  }
});

app.post('/generate', aiLimiter, async (req, res) => {
  try {
    const { role, prompt, context } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt text is required' });
    }
    const actor = getOptionalUser(req);
    const cleanRole = PROMPT_MAP[role] ? role : PROMPT_MAP[actor.role] ? actor.role : 'Student';
    const systemPrompt = PROMPT_MAP[cleanRole];
    const sanitizedPrompt = sanitizePII(prompt.trim());
    const riskFlag = detectSafetyFlag(sanitizedPrompt);
    const finalPrompt = context ? `Verified School Context:\n${sanitizePII(context)}\n\nUser Question:\n${sanitizedPrompt}` : sanitizedPrompt;

    const result = await callOllama('/api/generate', 'POST', {
      model: MODEL,
      prompt: finalPrompt,
      system: systemPrompt,
      think: false,
      stream: false,
      options: { temperature: 0.3, num_predict: 512 }
    });

    const tenantId = resolveTenantId(req);
    const reply = result.json?.response || 'No response generated.';
    await pool.query(
      `INSERT INTO ai_audit_logs (username, role, sanitized_prompt, model, reply, risk_flag, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [actor.username || 'anonymous', cleanRole, sanitizedPrompt, MODEL, reply, riskFlag, tenantId]
    );

    res.json({
      role: cleanRole,
      model: MODEL,
      piiSanitized: sanitizedPrompt !== prompt.trim(),
      riskFlag,
      reply
    });
  } catch (err) {
    res.status(502).json({ error: 'Cannot connect to Ollama', details: err.message });
  }
});

app.get('/audit', async (req, res) => {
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
    app.listen(PORT, '0.0.0.0', () => console.log(`AI Gateway on 0.0.0.0:${PORT}`));
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

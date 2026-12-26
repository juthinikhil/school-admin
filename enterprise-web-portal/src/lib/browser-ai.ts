/**
 * Pure-TypeScript, zero-dependency Online Continual-Learning Neural Network.
 *
 * Architecture: 2-layer MLP (5 inputs -> 6 tanh hidden units -> 1 sigmoid output)
 * Optimizer:    Online SGD with binary cross-entropy loss + L2 weight decay
 * Privacy:      Zero-PII numeric features only; no names, phones, emails, or notes stored
 * Persistence:  Per-tenant localStorage (`jananvarta_neural_${tenantId}_${task}_v1`), SSR-safe
 */

export type NeuralTask = 'fee_risk' | 'enquiry_conv' | 'server_sat';
export type AiContext = 'overview' | 'admin' | 'finance' | 'admissions';
export type InsightLevel = 'good' | 'warn' | 'bad';

export interface NeuralWeights {
  /** [HIDDEN_SIZE][INPUT_SIZE] */
  w1: number[][];
  /** [HIDDEN_SIZE] */
  b1: number[];
  /** [HIDDEN_SIZE] */
  w2: number[];
  b2: number;
}

export interface PersistedNeuralModel {
  version: 1;
  weights: NeuralWeights;
  epochs: number;
  samplesSeen: number;
  lastLoss: number;
  lastAcc: number;
  updatedAt: string;
}

export interface NeuralModel extends PersistedNeuralModel {
  task: NeuralTask;
}

export interface TrainSample {
  x: number[];
  y: 0 | 1;
}

export interface TrainResult extends NeuralModel {
  loss: number;
  accuracy: number;
}

export interface AiInsight {
  label: string;
  detail: string;
  score: number;
  level: InsightLevel;
  href?: string;
}

export interface AiModelStat {
  task: NeuralTask;
  epochs: number;
  samplesSeen: number;
  accuracyPct: number;
  loss: number;
}

export interface AiContextAnalysis {
  insights: AiInsight[];
  modelStats: AiModelStat[];
}

export interface AiContextData {
  invoices?: any[] | null;
  enquiries?: any[] | null;
  metrics?: any | null;
  services?: any[] | null;
}

export interface ServerSaturationScore {
  /** Normalized probability 0..1 */
  score: number;
  /** Rounded percentage 0..100 */
  scorePct: number;
  level: InsightLevel;
  features: [number, number, number, number, number];
  downCount: number;
  totalCount: number;
  avgLatencyMs: number;
}

export const INPUT_SIZE = 5;
export const HIDDEN_SIZE = 6;
export const LEARNING_RATE = 0.08;
export const WEIGHT_DECAY = 0.001;
const MODEL_VERSION = 1;
const EPS = 1e-7;

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function sigmoid(z: number): number {
  const cz = clamp(z, -20, 20);
  return 1 / (1 + Math.exp(-cz));
}

function sanitizeTenantId(tenantId?: string): string {
  const cleaned = String(tenantId || 'default')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned || 'default';
}

function storageKey(tenantId: string, task: NeuralTask): string {
  return `jananvarta_neural_${sanitizeTenantId(tenantId)}_${task}_v1`;
}

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function cloneWeights(weights: NeuralWeights): NeuralWeights {
  return {
    w1: weights.w1.map((row) => [...row]),
    b1: [...weights.b1],
    w2: [...weights.w2],
    b2: weights.b2
  };
}

function sanitizeFeatures(features: number[]): number[] {
  const out = new Array<number>(INPUT_SIZE);
  for (let i = 0; i < INPUT_SIZE; i += 1) {
    const raw = Number(features[i]);
    out[i] = Number.isFinite(raw) ? clamp(raw, -2, 2) : 0;
  }
  return out;
}

/**
 * Hand-calibrated day-1 prior weights per task with asymmetric hidden units
 * so predictions are meaningful immediately and backprop breaks symmetry cleanly.
 */
function createPriorWeights(task: NeuralTask): NeuralWeights {
  if (task === 'fee_risk') {
    // Inputs: [amountNorm, isPending, isOverdue, hasPartialOrCredit, termNorm]
    return {
      w1: [
        [0.24, 0.36, 1.05, -0.34, 0.18],
        [0.18, 0.28, 0.9, -0.4, 0.15],
        [-0.14, -0.22, -0.82, 0.3, -0.12],
        [0.32, 0.24, 0.72, -0.24, 0.28],
        [0.14, 0.34, 0.78, -0.44, 0.12],
        [-0.18, -0.16, -0.64, 0.26, -0.2]
      ],
      b1: [-0.48, -0.42, 0.42, -0.52, -0.38, 0.36],
      w2: [0.68, 0.56, -0.54, 0.46, 0.52, -0.4],
      b2: -0.35
    };
  }

  if (task === 'enquiry_conv') {
    // Inputs: [isHomepage, hasEmail, hasNotes, noteLenNorm, isOfferedOrAssessed]
    return {
      w1: [
        [0.2, 0.28, 0.16, 0.12, 0.85],
        [0.16, 0.24, 0.14, 0.1, 0.75],
        [-0.14, -0.22, -0.12, -0.08, -0.68],
        [0.24, 0.22, 0.18, 0.16, 0.58],
        [0.12, 0.34, 0.12, 0.08, 0.66],
        [-0.1, -0.18, -0.14, -0.12, -0.5]
      ],
      b1: [-0.44, -0.38, 0.4, -0.48, -0.36, 0.34],
      w2: [0.64, 0.54, -0.52, 0.42, 0.48, -0.36],
      b2: -0.18
    };
  }

  // 'server_sat': Inputs [cpuPct/100, memPct/100, diskPct/100, avgLatency/500, downRatio]
  return {
    w1: [
      [0.52, 0.5, 0.36, 0.44, 0.92],
      [0.42, 0.46, 0.38, 0.38, 0.82],
      [-0.4, -0.36, -0.28, -0.34, -0.74],
      [0.58, 0.4, 0.3, 0.54, 0.66],
      [0.34, 0.56, 0.46, 0.32, 0.7],
      [-0.3, -0.32, -0.26, -0.28, -0.54]
    ],
    b1: [-0.88, -0.82, 0.78, -0.9, -0.84, 0.68],
    w2: [0.66, 0.58, -0.54, 0.52, 0.56, -0.4],
    b2: -0.2
  };
}

function createDefaultModel(task: NeuralTask): NeuralModel {
  return {
    version: MODEL_VERSION,
    task,
    weights: createPriorWeights(task),
    epochs: 0,
    samplesSeen: 0,
    lastLoss: task === 'server_sat' ? 0.28 : 0.34,
    lastAcc: task === 'server_sat' ? 0.88 : 0.82,
    updatedAt: new Date(0).toISOString()
  };
}

function isFiniteVector(arr: unknown, len: number): arr is number[] {
  return Array.isArray(arr) && arr.length === len && arr.every((v) => typeof v === 'number' && Number.isFinite(v));
}

function isValidWeights(w: unknown): w is NeuralWeights {
  if (!w || typeof w !== 'object') return false;
  const cand = w as Record<string, unknown>;
  if (!Array.isArray(cand.w1) || cand.w1.length !== HIDDEN_SIZE) return false;
  if (!cand.w1.every((row) => isFiniteVector(row, INPUT_SIZE))) return false;
  if (!isFiniteVector(cand.b1, HIDDEN_SIZE)) return false;
  if (!isFiniteVector(cand.w2, HIDDEN_SIZE)) return false;
  if (typeof cand.b2 !== 'number' || !Number.isFinite(cand.b2)) return false;
  return true;
}

export function loadNeuralModel(tenantId: string, task: NeuralTask): NeuralModel {
  if (!hasLocalStorage()) return createDefaultModel(task);
  try {
    const raw = window.localStorage.getItem(storageKey(tenantId, task));
    if (!raw) return createDefaultModel(task);
    const parsed = JSON.parse(raw) as Partial<PersistedNeuralModel> | null;
    if (!parsed || parsed.version !== MODEL_VERSION || !isValidWeights(parsed.weights)) {
      return createDefaultModel(task);
    }
    return {
      version: MODEL_VERSION,
      task,
      weights: cloneWeights(parsed.weights),
      epochs: Number.isFinite(parsed.epochs) && Number(parsed.epochs) >= 0 ? Math.floor(Number(parsed.epochs)) : 0,
      samplesSeen:
        Number.isFinite(parsed.samplesSeen) && Number(parsed.samplesSeen) >= 0
          ? Math.floor(Number(parsed.samplesSeen))
          : 0,
      lastLoss: Number.isFinite(parsed.lastLoss) ? clamp(Number(parsed.lastLoss), 0, 10) : 0.34,
      lastAcc: Number.isFinite(parsed.lastAcc) ? clamp(Number(parsed.lastAcc), 0, 1) : 0.82,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString()
    };
  } catch {
    return createDefaultModel(task);
  }
}

export function saveNeuralModel(tenantId: string, task: NeuralTask, model: NeuralModel | PersistedNeuralModel): void {
  if (!hasLocalStorage()) return;
  if (!isValidWeights(model.weights)) return;
  try {
    const payload: PersistedNeuralModel = {
      version: MODEL_VERSION,
      weights: cloneWeights(model.weights),
      epochs: Number.isFinite(model.epochs) ? Math.max(0, Math.floor(model.epochs)) : 0,
      samplesSeen: Number.isFinite(model.samplesSeen) ? Math.max(0, Math.floor(model.samplesSeen)) : 0,
      lastLoss: Number.isFinite(model.lastLoss) ? Number(clamp(model.lastLoss, 0, 10).toFixed(4)) : 0,
      lastAcc: Number.isFinite(model.lastAcc) ? Number(clamp(model.lastAcc, 0, 1).toFixed(4)) : 0,
      updatedAt: new Date().toISOString()
    };
    window.localStorage.setItem(storageKey(tenantId, task), JSON.stringify(payload));
  } catch {
    // Ignore quota or privacy-mode storage errors cleanly
  }
}

export function resetNeuralModel(tenantId: string, task: NeuralTask): NeuralModel {
  const fresh = createDefaultModel(task);
  fresh.updatedAt = new Date().toISOString();
  if (hasLocalStorage()) {
    try {
      window.localStorage.removeItem(storageKey(tenantId, task));
    } catch {
      // Ignore storage access errors
    }
  }
  return fresh;
}

function forwardPass(weights: NeuralWeights, x: number[]): { h: number[]; yHat: number } {
  const h = new Array<number>(HIDDEN_SIZE);
  let outZ = weights.b2;
  for (let j = 0; j < HIDDEN_SIZE; j += 1) {
    let sum = weights.b1[j];
    const row = weights.w1[j];
    for (let i = 0; i < INPUT_SIZE; i += 1) {
      sum += row[i] * x[i];
    }
    const act = Math.tanh(sum);
    h[j] = act;
    outZ += weights.w2[j] * act;
  }
  return { h, yHat: sigmoid(outZ) };
}

export function predictNeural(model: NeuralModel | PersistedNeuralModel, features: number[]): number {
  const x = sanitizeFeatures(features);
  const { yHat } = forwardPass(model.weights, x);
  return clamp(yHat, 0, 1);
}

function evaluateMetrics(weights: NeuralWeights, samples: TrainSample[]): { loss: number; accuracy: number } {
  if (!samples.length) return { loss: 0, accuracy: 0 };
  let totalLoss = 0;
  let correct = 0;
  for (let s = 0; s < samples.length; s += 1) {
    const sample = samples[s];
    const { yHat } = forwardPass(weights, sample.x);
    const p = clamp(yHat, EPS, 1 - EPS);
    totalLoss += -(sample.y * Math.log(p) + (1 - sample.y) * Math.log(1 - p));
    if ((p >= 0.5 ? 1 : 0) === sample.y) correct += 1;
  }
  return {
    loss: Number((totalLoss / samples.length).toFixed(4)),
    accuracy: Number((correct / samples.length).toFixed(4))
  };
}

/** Deterministic index order per epoch so online SGD avoids class-clustering oscillation. */
function buildEpochOrder(length: number, seed: number): number[] {
  const idx = new Array<number>(length);
  for (let i = 0; i < length; i += 1) idx[i] = i;
  let state = (seed * 1664525 + 1013904223) >>> 0;
  for (let i = length - 1; i > 0; i -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = idx[i];
    idx[i] = idx[j];
    idx[j] = tmp;
  }
  return idx;
}

export function trainIncremental(model: NeuralModel, samples: TrainSample[], epochs = 4): TrainResult {
  const cleanSamples: TrainSample[] = [];
  for (let i = 0; i < samples.length; i += 1) {
    const raw = samples[i];
    if (!raw || (raw.y !== 0 && raw.y !== 1)) continue;
    cleanSamples.push({ x: sanitizeFeatures(raw.x), y: raw.y });
  }

  if (!cleanSamples.length) {
    return {
      ...model,
      weights: cloneWeights(model.weights),
      loss: model.lastLoss,
      accuracy: model.lastAcc
    };
  }

  const safeEpochs = Math.max(1, Math.min(32, Math.floor(Number.isFinite(epochs) ? epochs : 4)));
  const w = cloneWeights(model.weights);

  // Guard against overly huge single-tick batch dominance while keeping small datasets responsive
  const stepScale = cleanSamples.length > 250 ? 250 / cleanSamples.length : 1;
  const lr = LEARNING_RATE * Math.max(0.35, stepScale);

  for (let ep = 0; ep < safeEpochs; ep += 1) {
    const order = buildEpochOrder(cleanSamples.length, model.epochs + ep + 1);
    for (let k = 0; k < order.length; k += 1) {
      const sample = cleanSamples[order[k]];
      const { h, yHat } = forwardPass(w, sample.x);
      // Derivative of BCE(sigmoid(z), y) w.r.t. z
      const dz = clamp(yHat - sample.y, -2, 2);

      for (let j = 0; j < HIDDEN_SIZE; j += 1) {
        const w2Old = w.w2[j];
        const da = clamp(dz * w2Old * (1 - h[j] * h[j]), -5, 5);

        w.w2[j] -= lr * (dz * h[j] + WEIGHT_DECAY * w2Old);
        w.b1[j] -= lr * da;

        const row = w.w1[j];
        for (let i = 0; i < INPUT_SIZE; i += 1) {
          row[i] -= lr * (da * sample.x[i] + WEIGHT_DECAY * row[i]);
        }
      }
      w.b2 -= lr * dz;
    }
  }

  const metrics = evaluateMetrics(w, cleanSamples);
  const nextEpochs = model.epochs + safeEpochs;
  const nextSamplesSeen = model.samplesSeen + cleanSamples.length * safeEpochs;
  const updatedAt = new Date().toISOString();

  return {
    version: MODEL_VERSION,
    task: model.task,
    weights: w,
    epochs: nextEpochs,
    samplesSeen: nextSamplesSeen,
    lastLoss: metrics.loss,
    lastAcc: metrics.accuracy,
    loss: metrics.loss,
    accuracy: metrics.accuracy,
    updatedAt
  };
}

function termToNorm(term: unknown): number {
  const s = String(term || '').toLowerCase();
  if (/term\s*1|q1|admission/.test(s)) return 0.25;
  if (/term\s*2|q2/.test(s)) return 0.55;
  if (/term\s*3|q3/.test(s)) return 0.85;
  if (/board|annual|exam|final|term\s*4|q4/.test(s)) return 0.95;
  if (/transport|lab|bus|hostel|mess/.test(s)) return 0.45;
  return 0.5;
}

/**
 * Extracts strictly numeric, Zero-PII features for a fee invoice:
 * [amountNorm, isPending, isOverdue, hasPartialOrCredit, termNorm]
 */
export function extractFeeFeatures(inv: any): [number, number, number, number, number] {
  const amount = Math.max(0, Number(inv?.amount || 0));
  const status = String(inv?.status || '').toLowerCase();
  const isPending = status === 'pending' || status === 'partial' ? 1 : 0;
  const isOverdue = status === 'overdue' ? 1 : 0;
  const hasPartialOrCredit =
    status.includes('partial') ||
    (Number(inv?.paidAmount || inv?.partialAmount || 0) > 0 && status !== 'paid') ||
    Number(inv?.discountAmount || inv?.creditApplied || 0) > 0 ||
    Boolean(inv?.creditNoteId || inv?.concessionNote)
      ? 1
      : 0;
  return [clamp(amount / 25000, 0, 1), isPending, isOverdue, hasPartialOrCredit, termToNorm(inv?.term)];
}

/** Builds labeled samples strictly from settled (Paid -> 0) and defaulted (Overdue -> 1) invoices. */
export function extractFeeSamples(invoices: any[] | null | undefined): TrainSample[] {
  if (!Array.isArray(invoices) || !invoices.length) return [];
  const samples: TrainSample[] = [];
  for (let i = 0; i < invoices.length; i += 1) {
    const inv = invoices[i];
    if (!inv) continue;
    const status = String(inv.status || '').toLowerCase();
    if (status === 'paid') {
      samples.push({ x: extractFeeFeatures(inv), y: 0 });
    } else if (status === 'overdue') {
      samples.push({ x: extractFeeFeatures(inv), y: 1 });
    }
  }
  return samples;
}

/**
 * Extracts strictly numeric, Zero-PII features for an admissions enquiry:
 * [isHomepage, hasEmail, hasNotes, noteLenNorm, isOfferedOrAssessed]
 * Never copies or stores email strings or note text.
 */
export function extractEnquiryFeatures(enq: any): [number, number, number, number, number] {
  const source = String(enq?.source || enq?.channel || '').toLowerCase();
  const isHomepage = /home|web|online|portal|landing|site/.test(source) ? 1 : 0;
  const hasEmail = String(enq?.guardianEmail || enq?.email || '').trim().length > 0 ? 1 : 0;
  const noteLen = String(enq?.notes || '').trim().length;
  const hasNotes = noteLen > 0 ? 1 : 0;
  const noteLenNorm = clamp(noteLen / 120, 0, 1);
  const stage = String(enq?.stage || '').toLowerCase();
  const isOfferedOrAssessed =
    /offered|assessment|assessed|enrolled/.test(stage) || Number(enq?.testScore || 0) > 0 ? 1 : 0;
  return [isHomepage, hasEmail, hasNotes, noteLenNorm, isOfferedOrAssessed];
}

/** Builds labeled samples from Enrolled (-> 1) and Declined / Waitlisted (-> 0) enquiries. */
export function extractEnquirySamples(enquiries: any[] | null | undefined): TrainSample[] {
  if (!Array.isArray(enquiries) || !enquiries.length) return [];
  const samples: TrainSample[] = [];
  for (let i = 0; i < enquiries.length; i += 1) {
    const enq = enquiries[i];
    if (!enq) continue;
    const stage = String(enq.stage || '').toLowerCase();
    if (stage === 'enrolled') {
      samples.push({ x: extractEnquiryFeatures(enq), y: 1 });
    } else if (stage === 'declined' || stage === 'waitlisted') {
      samples.push({ x: extractEnquiryFeatures(enq), y: 0 });
    }
  }
  return samples;
}

/**
 * Extracts strictly numeric infrastructure features:
 * [cpuPct/100, memPct/100, diskPct/100, avgLatency/500, downRatio]
 */
export function extractServerFeatures(
  metrics?: any | null,
  services?: any[] | null
): { features: [number, number, number, number, number]; downCount: number; totalCount: number; avgLatencyMs: number } {
  const cpuPct = clamp(Number(metrics?.cpu?.pct ?? metrics?.cpuPct ?? 0), 0, 100);
  const memPct = clamp(Number(metrics?.memory?.pct ?? metrics?.memPct ?? 0), 0, 100);
  const diskPct = clamp(Number(metrics?.disk?.pct ?? metrics?.diskPct ?? 0), 0, 100);

  const list = Array.isArray(services) ? services : [];
  const totalCount = list.length;
  let downCount = 0;
  let latencySum = 0;
  for (let i = 0; i < list.length; i += 1) {
    const svc = list[i];
    if (!svc || svc.ok === false) downCount += 1;
    const lat = Number(svc?.latencyMs ?? 0);
    if (Number.isFinite(lat) && lat > 0) latencySum += lat;
  }
  const avgLatencyMs =
    totalCount > 0 ? Math.round(latencySum / totalCount) : Math.max(0, Math.round(Number(metrics?.db?.latencyMs ?? 0)));
  const downRatio = totalCount > 0 ? downCount / totalCount : metrics?.db?.connected === false ? 1 : 0;

  return {
    features: [
      clamp(cpuPct / 100, 0, 1),
      clamp(memPct / 100, 0, 1),
      clamp(diskPct / 100, 0, 1),
      clamp(avgLatencyMs / 500, 0, 1),
      clamp(downRatio, 0, 1)
    ],
    downCount,
    totalCount,
    avgLatencyMs
  };
}

export function extractServerSamples(metrics?: any | null, services?: any[] | null): TrainSample[] {
  const hasSignals = Boolean(metrics) || (Array.isArray(services) && services.length > 0);
  if (!hasSignals) return [];
  const { features, downCount, totalCount, avgLatencyMs } = extractServerFeatures(metrics, services);
  const cpuPct = features[0] * 100;
  const memPct = features[1] * 100;
  const diskPct = features[2] * 100;
  const downRatio = totalCount > 0 ? downCount / totalCount : features[4];

  if (downRatio >= 0.2 || cpuPct >= 85 || memPct >= 90 || diskPct >= 90 || avgLatencyMs >= 400) {
    return [{ x: features, y: 1 }];
  }
  if (downRatio === 0 && cpuPct <= 60 && memPct <= 72 && diskPct <= 78 && avgLatencyMs <= 200) {
    return [{ x: features, y: 0 }];
  }
  return [];
}

function riskLevel(scorePct: number): InsightLevel {
  if (scorePct >= 62) return 'bad';
  if (scorePct >= 34) return 'warn';
  return 'good';
}

function convLevel(scorePct: number): InsightLevel {
  if (scorePct >= 60) return 'good';
  if (scorePct >= 38) return 'warn';
  return 'bad';
}

export function scoreServerSaturation(
  metrics?: any | null,
  services?: any[] | null,
  model?: NeuralModel | PersistedNeuralModel
): ServerSaturationScore {
  const { features, downCount, totalCount, avgLatencyMs } = extractServerFeatures(metrics, services);
  const activeModel = model || createDefaultModel('server_sat');
  const score = predictNeural(activeModel, features);
  const scorePct = Math.round(score * 100);
  return {
    score,
    scorePct,
    level: riskLevel(scorePct),
    features,
    downCount,
    totalCount,
    avgLatencyMs
  };
}

export function getTasksForContext(context: AiContext): NeuralTask[] {
  if (context === 'finance') return ['fee_risk'];
  if (context === 'admissions') return ['enquiry_conv'];
  if (context === 'admin') return ['server_sat'];
  return ['fee_risk', 'enquiry_conv', 'server_sat'];
}

export function extractSamplesForTask(task: NeuralTask, data: AiContextData): TrainSample[] {
  if (task === 'fee_risk') return extractFeeSamples(data.invoices);
  if (task === 'enquiry_conv') return extractEnquirySamples(data.enquiries);
  return extractServerSamples(data.metrics, data.services);
}

/**
 * Generates a Zero-PII numeric fingerprint of the current context inputs so the UI
 * only auto-trains once per distinct snapshot of data.
 */
export function computeDataFingerprint(context: AiContext, tenantId: string, data: AiContextData): string {
  const invs = Array.isArray(data.invoices) ? data.invoices : [];
  let invPaid = 0;
  let invPending = 0;
  let invOverdue = 0;
  let invAmt = 0;
  for (let i = 0; i < invs.length; i += 1) {
    const st = String(invs[i]?.status || '').toLowerCase();
    if (st === 'paid') invPaid += 1;
    else if (st === 'overdue') invOverdue += 1;
    else if (st === 'pending' || st === 'partial') invPending += 1;
    invAmt += Math.round(Number(invs[i]?.amount || 0));
  }

  const enqs = Array.isArray(data.enquiries) ? data.enquiries : [];
  let enqEnrolled = 0;
  let enqClosed = 0;
  let enqActive = 0;
  let enqOffered = 0;
  for (let i = 0; i < enqs.length; i += 1) {
    const st = String(enqs[i]?.stage || '').toLowerCase();
    if (st === 'enrolled') enqEnrolled += 1;
    else if (st === 'declined' || st === 'waitlisted') enqClosed += 1;
    else {
      enqActive += 1;
      if (/offered|assessment|assessed/.test(st)) enqOffered += 1;
    }
  }

  const srv = extractServerFeatures(data.metrics, data.services);
  const srvKey = [
    Math.round(srv.features[0] * 20),
    Math.round(srv.features[1] * 20),
    Math.round(srv.features[2] * 20),
    Math.round(srv.avgLatencyMs / 25),
    srv.downCount,
    srv.totalCount
  ].join(':');

  return `${context}|${sanitizeTenantId(tenantId)}|I:${invs.length}:${invPaid}:${invPending}:${invOverdue}:${invAmt}|E:${enqs.length}:${enqEnrolled}:${enqClosed}:${enqActive}:${enqOffered}|S:${srvKey}`;
}

function toStat(model: NeuralModel): AiModelStat {
  return {
    task: model.task,
    epochs: model.epochs,
    samplesSeen: model.samplesSeen,
    accuracyPct: Math.round(clamp(model.lastAcc, 0, 1) * 100),
    loss: Number(clamp(model.lastLoss, 0, 10).toFixed(3))
  };
}

function formatInrCompact(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '₹0';
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${Math.round(amount / 1000)}k`;
  return `₹${Math.round(amount)}`;
}

function buildFinanceInsights(invoices: any[], model: NeuralModel): AiInsight[] {
  const pending = invoices.filter((i) => {
    const s = String(i?.status || '').toLowerCase();
    return s === 'pending' || s === 'partial';
  });
  const overdue = invoices.filter((i) => String(i?.status || '').toLowerCase() === 'overdue');
  const paidCount = invoices.filter((i) => String(i?.status || '').toLowerCase() === 'paid').length;

  const pendingRiskScores = pending.map((i) => predictNeural(model, extractFeeFeatures(i)));
  const avgPendingRiskPct = pendingRiskScores.length
    ? Math.round((pendingRiskScores.reduce((a, b) => a + b, 0) / pendingRiskScores.length) * 100)
    : Math.round(predictNeural(model, [0.55, 1, 0, 0, 0.55]) * 100);

  const highRiskCount = pendingRiskScores.filter((s) => s >= 0.5).length;
  const pendingAmt = pending.reduce((sum, i) => sum + Math.max(0, Number(i?.amount || 0)), 0);
  const highRiskAmt = pending.reduce((sum, i, idx) => {
    return sum + (pendingRiskScores[idx] >= 0.5 ? Math.max(0, Number(i?.amount || 0)) : 0);
  }, 0);
  const exposurePct = pendingAmt > 0 ? Math.round((highRiskAmt / pendingAmt) * 100) : 0;

  const totalOpen = pending.length + overdue.length;
  const overdueSharePct = totalOpen > 0 ? Math.round((overdue.length / totalOpen) * 100) : 0;
  const sampleCount = paidCount + overdue.length;

  return [
    {
      label: 'Pending Default Risk',
      detail: pending.length
        ? `${pending.length} pending receipts scored (${highRiskCount} above 50% threshold)`
        : 'Baseline prior calibrated for term tuition receipts',
      score: avgPendingRiskPct,
      level: riskLevel(avgPendingRiskPct),
      href: '/finance?tab=ledger'
    },
    {
      label: 'At-Risk Fee Exposure',
      detail: pendingAmt
        ? `${formatInrCompact(highRiskAmt)} of ${formatInrCompact(pendingAmt)} pending sits in watch tier`
        : 'No pending dues currently exposed',
      score: exposurePct,
      level: riskLevel(exposurePct),
      href: '/finance?tab=ledger'
    },
    {
      label: 'Overdue Pressure',
      detail: invoices.length
        ? `${overdue.length} overdue vs ${paidCount} paid (${sampleCount} labeled rows)`
        : 'Awaiting invoice history for pressure scoring',
      score: overdueSharePct,
      level: riskLevel(overdueSharePct),
      href: '/finance?tab=payments'
    }
  ];
}

function buildAdmissionsInsights(enquiries: any[], model: NeuralModel): AiInsight[] {
  const active = enquiries.filter((e) => {
    const s = String(e?.stage || '').toLowerCase();
    return s !== 'enrolled' && s !== 'declined' && s !== 'waitlisted';
  });
  const enrolledCount = enquiries.filter((e) => String(e?.stage || '').toLowerCase() === 'enrolled').length;
  const closedCount = enquiries.filter((e) => /declined|waitlisted/i.test(String(e?.stage || ''))).length;

  const scores = active.map((e) => predictNeural(model, extractEnquiryFeatures(e)));
  const avgConvPct = scores.length
    ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100)
    : Math.round(predictNeural(model, [1, 1, 1, 0.4, 0]) * 100);

  const highIntentCount = scores.filter((s) => s >= 0.6).length;
  const highIntentPct = scores.length ? Math.round((highIntentCount / scores.length) * 100) : 0;

  let completeCount = 0;
  let assessedCount = 0;
  for (let i = 0; i < active.length; i += 1) {
    const f = extractEnquiryFeatures(active[i]);
    if (f[1] === 1 && f[2] === 1) completeCount += 1;
    if (f[4] === 1) assessedCount += 1;
  }
  const completePct = active.length ? Math.round((completeCount / active.length) * 100) : 0;
  const stageMomentumPct = active.length ? Math.round((assessedCount / active.length) * 100) : 0;

  return [
    {
      label: 'Conversion Outlook',
      detail: active.length
        ? `${active.length} active enquiries scored · ${enrolledCount} enrolled, ${closedCount} closed`
        : 'Baseline prior for incoming enquiries',
      score: avgConvPct,
      level: convLevel(avgConvPct),
      href: '/admissions?tab=pipeline'
    },
    {
      label: 'High-Intent Share',
      detail: active.length
        ? `${highIntentCount} active enquiries score ≥60% likely to enroll`
        : 'No active enquiries in pipeline yet',
      score: highIntentPct,
      level: convLevel(highIntentPct),
      href: '/admissions?tab=pipeline'
    },
    {
      label: 'Intake Completeness',
      detail: active.length
        ? `${completePct}% have contact & note signals · ${stageMomentumPct}% assessed/offered`
        : 'Load enquiries to score intake completeness',
      score: Math.round((completePct + stageMomentumPct) / 2),
      level: convLevel(Math.round((completePct + stageMomentumPct) / 2)),
      href: '/admissions?tab=assessments'
    }
  ];
}

function buildAdminInsights(metrics: any | null, services: any[], model: NeuralModel): AiInsight[] {
  const sat = scoreServerSaturation(metrics, services, model);
  const availPct = sat.totalCount > 0 ? Math.round(((sat.totalCount - sat.downCount) / sat.totalCount) * 100) : metrics ? 100 : 0;
  const availLevel: InsightLevel = availPct >= 95 ? 'good' : availPct >= 80 ? 'warn' : 'bad';

  const cpuPct = Math.round(sat.features[0] * 100);
  const memPct = Math.round(sat.features[1] * 100);
  const diskPct = Math.round(sat.features[2] * 100);
  const peakPct = Math.max(cpuPct, memPct, diskPct);

  return [
    {
      label: 'Saturation Risk',
      detail:
        sat.totalCount > 0 || metrics
          ? `CPU ${cpuPct}% · RAM ${memPct}% · Disk ${diskPct}% · ${sat.avgLatencyMs}ms avg`
          : 'Waiting for host metrics & service probes',
      score: sat.scorePct,
      level: sat.level,
      href: '/admin?tab=system'
    },
    {
      label: 'Service Availability',
      detail: sat.totalCount
        ? `${sat.totalCount - sat.downCount}/${sat.totalCount} endpoints healthy (${sat.downCount} down)`
        : 'No service health probes supplied yet',
      score: availPct,
      level: availLevel,
      href: '/admin?tab=system'
    },
    {
      label: 'Peak Resource Load',
      detail: metrics
        ? `Highest host utilization is ${peakPct}% across CPU, memory, and disk`
        : 'Attach live /api/auth/system-metrics telemetry for peak load tracking',
      score: peakPct,
      level: riskLevel(peakPct),
      href: '/admin?tab=system'
    }
  ];
}

export function analyzeContext(context: AiContext, tenantId: string, data: AiContextData = {}): AiContextAnalysis {
  const invoices = Array.isArray(data.invoices) ? data.invoices : [];
  const enquiries = Array.isArray(data.enquiries) ? data.enquiries : [];
  const metrics = data.metrics ?? null;
  const services = Array.isArray(data.services) ? data.services : [];

  if (context === 'finance') {
    const feeModel = loadNeuralModel(tenantId, 'fee_risk');
    return {
      insights: buildFinanceInsights(invoices, feeModel),
      modelStats: [toStat(feeModel)]
    };
  }

  if (context === 'admissions') {
    const enqModel = loadNeuralModel(tenantId, 'enquiry_conv');
    return {
      insights: buildAdmissionsInsights(enquiries, enqModel),
      modelStats: [toStat(enqModel)]
    };
  }

  if (context === 'admin') {
    const srvModel = loadNeuralModel(tenantId, 'server_sat');
    return {
      insights: buildAdminInsights(metrics, services, srvModel),
      modelStats: [toStat(srvModel)]
    };
  }

  // 'overview': synthesize all 3 domain neural models into 3 crisp cards
  const feeModel = loadNeuralModel(tenantId, 'fee_risk');
  const enqModel = loadNeuralModel(tenantId, 'enquiry_conv');
  const srvModel = loadNeuralModel(tenantId, 'server_sat');

  const feeInsight = buildFinanceInsights(invoices, feeModel)[0];
  const enqInsight = buildAdmissionsInsights(enquiries, enqModel)[0];
  const srvInsight = buildAdminInsights(metrics, services, srvModel)[0];

  return {
    insights: [
      { ...feeInsight, label: 'Fee Default Risk', href: '/finance' },
      { ...enqInsight, label: 'Admissions Conversion', href: '/admissions' },
      { ...srvInsight, label: 'Cloud Saturation Risk', href: '/admin?tab=system' }
    ],
    modelStats: [toStat(feeModel), toStat(enqModel), toStat(srvModel)]
  };
}

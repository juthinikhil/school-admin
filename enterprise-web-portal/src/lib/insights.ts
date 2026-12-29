/**
 * Deterministic, rule-based campus insights.
 *
 * Every score is a fixed, explainable rule over aggregate fields. There are no
 * learned weights, no training loop, no localStorage state, and no accuracy
 * estimates. Only numbers and fixed copy leave this module: names, emails,
 * phone numbers, and free-text notes are never read into output strings.
 */

export type AiContext = 'overview' | 'admin' | 'finance' | 'admissions';
export type InsightLevel = 'good' | 'warn' | 'bad';
export type InsightDomain = 'fees' | 'admissions' | 'infrastructure';

export interface AiInsight {
  label: string;
  detail: string;
  /** 0–100 */
  score: number;
  level: InsightLevel;
  href?: string;
}

export interface AiContextAnalysis {
  insights: AiInsight[];
}

export interface AiContextData {
  invoices?: any[] | null;
  enquiries?: any[] | null;
  metrics?: any | null;
  services?: any[] | null;
}

export interface ServerFeatures {
  cpuPct: number;
  memPct: number;
  diskPct: number;
  avgLatencyMs: number;
  downCount: number;
  totalCount: number;
  downRatio: number;
}

export interface ServerSaturationScore {
  /** 0–100 */
  scorePct: number;
  level: InsightLevel;
  features: ServerFeatures;
}

const HIGH_RISK_INVOICE_PCT = 50;
const HIGH_INTENT_PCT = 60;

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function riskLevel(scorePct: number): InsightLevel {
  if (scorePct >= 62) return 'bad';
  if (scorePct >= 34) return 'warn';
  return 'good';
}

function conversionLevel(scorePct: number): InsightLevel {
  if (scorePct >= 60) return 'good';
  if (scorePct >= 38) return 'warn';
  return 'bad';
}

function formatInrCompact(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '₹0';
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${Math.round(amount / 1000)}k`;
  return `₹${Math.round(amount)}`;
}

/** Fee invoice default risk (0–100): overdue and partial status raise it, large amounts add a little, credits lower it. */
export function scoreInvoiceRisk(inv: any): number {
  const status = String(inv?.status || '').toLowerCase();
  const amount = Math.max(0, Number(inv?.amount || 0));
  let pct = 20;
  if (status === 'overdue') pct += 45;
  if (status === 'partial') pct += 15;
  if (amount >= 25000) pct += 10;
  else if (amount >= 10000) pct += 5;
  if (Number(inv?.discountAmount || inv?.creditApplied || 0) > 0 || inv?.creditNoteId || inv?.concessionNote) {
    pct -= 5;
  }
  return clampPct(pct);
}

function isAdvancedStage(enq: any): boolean {
  const stage = String(enq?.stage || '').toLowerCase();
  return /offered|assessment|assessed|enrolled/.test(stage) || Number(enq?.testScore || 0) > 0;
}

/** Enquiry conversion likelihood (0–100) from stage, source, contact and note completeness. */
export function scoreEnquiryConversion(enq: any): number {
  const source = String(enq?.source || enq?.channel || '').toLowerCase();
  let pct = 30;
  if (/home|web|online|portal|landing|site/.test(source)) pct += 10;
  if (String(enq?.guardianEmail || enq?.email || '').trim()) pct += 10;
  if (String(enq?.notes || '').trim()) pct += 10;
  if (isAdvancedStage(enq)) pct += 25;
  return clampPct(pct);
}

/** Aggregate host and service signals. Reads numbers and up/down flags only. */
export function extractServerFeatures(metrics?: any | null, services?: any[] | null): ServerFeatures {
  const cpuPct = clampPct(Number(metrics?.cpu?.pct ?? metrics?.cpuPct ?? 0));
  const memPct = clampPct(Number(metrics?.memory?.pct ?? metrics?.memPct ?? 0));
  const diskPct = clampPct(Number(metrics?.disk?.pct ?? metrics?.diskPct ?? 0));

  const list = Array.isArray(services) ? services : [];
  const totalCount = list.length;
  let downCount = 0;
  let latencySum = 0;
  for (const svc of list) {
    if (!svc || svc.ok === false) downCount += 1;
    const lat = Number(svc?.latencyMs ?? 0);
    if (Number.isFinite(lat) && lat > 0) latencySum += lat;
  }
  const avgLatencyMs =
    totalCount > 0
      ? Math.round(latencySum / totalCount)
      : Math.max(0, Math.round(Number(metrics?.db?.latencyMs ?? 0)) || 0);
  const downRatio = totalCount > 0 ? downCount / totalCount : metrics?.db?.connected === false ? 1 : 0;

  return { cpuPct, memPct, diskPct, avgLatencyMs, downCount, totalCount, downRatio };
}

/** Saturation score (0–100) built from additive threshold points, capped at 100. */
export function scoreServerSaturation(metrics?: any | null, services?: any[] | null): ServerSaturationScore {
  const features = extractServerFeatures(metrics, services);
  let points = 0;
  points += features.cpuPct >= 85 ? 35 : features.cpuPct >= 60 ? 15 : 0;
  points += features.memPct >= 90 ? 35 : features.memPct >= 72 ? 15 : 0;
  points += features.diskPct >= 90 ? 30 : features.diskPct >= 78 ? 12 : 0;
  points += features.avgLatencyMs >= 400 ? 20 : features.avgLatencyMs >= 200 ? 8 : 0;
  points += features.downRatio >= 0.2 ? 40 : features.downCount > 0 ? 15 : 0;
  const scorePct = clampPct(points);
  return { scorePct, level: riskLevel(scorePct), features };
}

export function getTasksForContext(context: AiContext): InsightDomain[] {
  if (context === 'finance') return ['fees'];
  if (context === 'admissions') return ['admissions'];
  if (context === 'admin') return ['infrastructure'];
  return ['fees', 'admissions', 'infrastructure'];
}

function buildFeeInsights(invoices: any[]): AiInsight[] {
  const pending = invoices.filter((i) => {
    const s = String(i?.status || '').toLowerCase();
    return s === 'pending' || s === 'partial';
  });
  const overdue = invoices.filter((i) => String(i?.status || '').toLowerCase() === 'overdue');
  const paidCount = invoices.filter((i) => String(i?.status || '').toLowerCase() === 'paid').length;

  const risks = pending.map((i) => scoreInvoiceRisk(i));
  const avgRiskPct = risks.length ? clampPct(risks.reduce((a, b) => a + b, 0) / risks.length) : 0;
  const highRiskCount = risks.filter((r) => r >= HIGH_RISK_INVOICE_PCT).length;

  const pendingAmt = pending.reduce((sum, i) => sum + Math.max(0, Number(i?.amount || 0)), 0);
  const highRiskAmt = pending.reduce(
    (sum, i, idx) => sum + (risks[idx] >= HIGH_RISK_INVOICE_PCT ? Math.max(0, Number(i?.amount || 0)) : 0),
    0
  );
  const exposurePct = pendingAmt > 0 ? clampPct((highRiskAmt / pendingAmt) * 100) : 0;

  const totalOpen = pending.length + overdue.length;
  const overduePct = totalOpen > 0 ? clampPct((overdue.length / totalOpen) * 100) : 0;

  return [
    {
      label: 'Pending Default Risk',
      detail: pending.length
        ? `${pending.length} pending receipts scored (${highRiskCount} above the 50% threshold)`
        : 'No pending receipts in view',
      score: avgRiskPct,
      level: riskLevel(avgRiskPct),
      href: '/finance?tab=ledger'
    },
    {
      label: 'At-Risk Fee Exposure',
      detail: pendingAmt
        ? `${formatInrCompact(highRiskAmt)} of ${formatInrCompact(pendingAmt)} pending sits in the watch tier`
        : 'No pending dues currently exposed',
      score: exposurePct,
      level: riskLevel(exposurePct),
      href: '/finance?tab=ledger'
    },
    {
      label: 'Overdue Pressure',
      detail: invoices.length
        ? `${overdue.length} overdue vs ${paidCount} paid across ${invoices.length} invoices`
        : 'Awaiting invoice history for pressure scoring',
      score: overduePct,
      level: riskLevel(overduePct),
      href: '/finance?tab=payments'
    }
  ];
}

function buildAdmissionsInsights(enquiries: any[]): AiInsight[] {
  const active = enquiries.filter((e) => {
    const s = String(e?.stage || '').toLowerCase();
    return s !== 'enrolled' && s !== 'declined' && s !== 'waitlisted';
  });
  const enrolledCount = enquiries.filter((e) => String(e?.stage || '').toLowerCase() === 'enrolled').length;
  const closedCount = enquiries.filter((e) => /declined|waitlisted/i.test(String(e?.stage || ''))).length;

  const scores = active.map((e) => scoreEnquiryConversion(e));
  const avgConvPct = scores.length ? clampPct(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const highIntentCount = scores.filter((s) => s >= HIGH_INTENT_PCT).length;
  const highIntentPct = scores.length ? clampPct((highIntentCount / scores.length) * 100) : 0;

  let completeCount = 0;
  let advancedCount = 0;
  for (const e of active) {
    const hasContact = String(e?.guardianEmail || e?.email || '').trim().length > 0;
    const hasNotes = String(e?.notes || '').trim().length > 0;
    if (hasContact && hasNotes) completeCount += 1;
    if (isAdvancedStage(e)) advancedCount += 1;
  }
  const completePct = active.length ? clampPct((completeCount / active.length) * 100) : 0;
  const momentumPct = active.length ? clampPct((advancedCount / active.length) * 100) : 0;
  const intakePct = clampPct((completePct + momentumPct) / 2);

  return [
    {
      label: 'Conversion Outlook',
      detail: active.length
        ? `${active.length} active enquiries scored · ${enrolledCount} enrolled, ${closedCount} closed`
        : 'No active enquiries in the pipeline yet',
      score: avgConvPct,
      level: conversionLevel(avgConvPct),
      href: '/admissions?tab=pipeline'
    },
    {
      label: 'High-Intent Share',
      detail: active.length
        ? `${highIntentCount} active enquiries score ≥60% likely to enroll`
        : 'No active enquiries in the pipeline yet',
      score: highIntentPct,
      level: conversionLevel(highIntentPct),
      href: '/admissions?tab=pipeline'
    },
    {
      label: 'Intake Completeness',
      detail: active.length
        ? `${completePct}% have contact & note details · ${momentumPct}% assessed or offered`
        : 'Load enquiries to score intake completeness',
      score: intakePct,
      level: conversionLevel(intakePct),
      href: '/admissions?tab=assessments'
    }
  ];
}

function buildInfrastructureInsights(metrics: any | null, services: any[]): AiInsight[] {
  const sat = scoreServerSaturation(metrics, services);
  const f = sat.features;
  const availPct =
    f.totalCount > 0
      ? clampPct(((f.totalCount - f.downCount) / f.totalCount) * 100)
      : metrics
        ? 100
        : 0;
  const availLevel: InsightLevel = availPct >= 95 ? 'good' : availPct >= 80 ? 'warn' : 'bad';
  const peakPct = Math.max(f.cpuPct, f.memPct, f.diskPct);

  return [
    {
      label: 'Saturation Risk',
      detail:
        f.totalCount > 0 || metrics
          ? `CPU ${f.cpuPct}% · RAM ${f.memPct}% · Disk ${f.diskPct}% · ${f.avgLatencyMs}ms avg`
          : 'Waiting for host metrics & service probes',
      score: sat.scorePct,
      level: sat.level,
      href: '/admin?tab=system'
    },
    {
      label: 'Service Availability',
      detail: f.totalCount
        ? `${f.totalCount - f.downCount}/${f.totalCount} endpoints healthy (${f.downCount} down)`
        : 'No service health probes supplied yet',
      score: availPct,
      level: availLevel,
      href: '/admin?tab=system'
    },
    {
      label: 'Peak Resource Load',
      detail: metrics
        ? `Highest host utilization is ${peakPct}% across CPU, memory, and disk`
        : 'Attach live system telemetry for peak load tracking',
      score: peakPct,
      level: riskLevel(peakPct),
      href: '/admin?tab=system'
    }
  ];
}

export function analyzeContext(context: AiContext, data: AiContextData = {}): AiContextAnalysis {
  const invoices = Array.isArray(data.invoices) ? data.invoices : [];
  const enquiries = Array.isArray(data.enquiries) ? data.enquiries : [];
  const services = Array.isArray(data.services) ? data.services : [];
  const metrics = data.metrics ?? null;

  if (context === 'finance') {
    return { insights: buildFeeInsights(invoices) };
  }

  if (context === 'admissions') {
    return { insights: buildAdmissionsInsights(enquiries) };
  }

  if (context === 'admin') {
    return { insights: buildInfrastructureInsights(metrics, services) };
  }

  const feeInsight = buildFeeInsights(invoices)[0];
  const enqInsight = buildAdmissionsInsights(enquiries)[0];
  const srvInsight = buildInfrastructureInsights(metrics, services)[0];

  return {
    insights: [
      { ...feeInsight, label: 'Fee Default Risk', href: '/finance' },
      { ...enqInsight, label: 'Admissions Conversion', href: '/admissions' },
      { ...srvInsight, label: 'Cloud Saturation Risk', href: '/admin?tab=system' }
    ]
  };
}

import { parseTrafficGeolocation, type TrafficGeolocation } from './trafficGeolocation';
export interface TrafficMetrics { requests: number; bytes: number; avgTimeMs: number }
export interface TrafficPanel<T> { limit: number; reachedLimit: boolean; items: T[] }
export interface TrafficSnapshot {
  geolocation?: TrafficGeolocation;
  schemaVersion: 1;
  generationId: string;
  generatedAt: string;
  windowStart: string;
  windowEnd: string;
  collectionStartedAt: string;
  dataThrough: string | null;
  timezone: 'Asia/Shanghai';
  source: { inputBytes: number; inputFiles: number; rejectedRecords: number; goaccessVersion: string; excludedPaths: string[]; mediaLogged: false };
  summary: { requests: number; visitors: number; bytes: number; errorRequests: number };
  panels: {
    days: TrafficPanel<TrafficMetrics & { date: string; visitors: number }>;
    ips: TrafficPanel<TrafficMetrics & { ip: string; visitors: number }>;
    paths: TrafficPanel<TrafficMetrics & { path: string; visitors: number }>;
    statuses: TrafficPanel<TrafficMetrics & { status: number }>;
    errors: TrafficPanel<TrafficMetrics & { path: string }>;
  };
}

export const trafficReasons = ['disk-space', 'input-limit', 'output-limit', 'workspace-limit', 'rotation', 'invalid-input', 'goaccess', 'timeout', 'memory', 'interrupted', 'io', 'unsupported-runtime', 'overlap'] as const;
export interface TrafficStatus {
  schemaVersion: 1; generationId: string; attemptedAt: string;
  outcome: 'success' | 'failed' | 'skipped'; reason: typeof trafficReasons[number] | null;
}
export interface TrafficDiagnostics {
  availability: 'disabled' | 'missing' | 'ready' | 'invalid' | 'unavailable';
  stale: boolean; snapshot: TrafficSnapshot | null; lastAttempt: TrafficStatus | null;
}

type RecordValue = Record<string, unknown>;
function check(value: unknown): asserts value { if (!value) throw new Error('Invalid traffic snapshot'); }
function record(value: unknown): RecordValue { check(value && typeof value === 'object' && !Array.isArray(value)); return value as RecordValue; }
function count(value: unknown): number { check(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0); return value; }
function text(value: unknown, max = 4096): string { check(typeof value === 'string' && value.length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value)); return value; }
function instant(value: unknown): string { const s = text(value, 40); check(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(s) && Number.isFinite(Date.parse(s))); return s; }
function id(value: unknown): string { const s = text(value, 80); check(/^[\w-]+$/.test(s)); return s; }
function metrics(value: unknown): TrafficMetrics {
  const v = record(value); check(typeof v.avgTimeMs === 'number' && Number.isFinite(v.avgTimeMs) && v.avgTimeMs >= 0);
  return { requests: count(v.requests), bytes: count(v.bytes), avgTimeMs: v.avgTimeMs };
}
function safePath(value: unknown): string {
  const s = text(value); check(s.startsWith('/'));
  let decoded = s;
  for (let i = 0; i < 4; i++) {
    check(!/[?#\u0000-\u001f\u007f]/.test(decoded));
    if (!/%[a-f\d]{2}/i.test(decoded)) return s;
    try { decoded = decodeURIComponent(decoded); } catch { check(false); }
  }
  check(!/%[a-f\d]{2}/i.test(decoded) && !/[?#\u0000-\u001f\u007f]/.test(decoded)); return s;
}
function ip(value: unknown): string {
  const s = text(value, 45);
  if (s.includes(':')) {
    check(/^[a-f\d:.]+$/i.test(s));
    try { check(new URL(`http://[${s}]/`).hostname.startsWith('[')); } catch { check(false); }
  } else { const parts = s.split('.'); check(parts.length === 4 && parts.every(p => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255)); }
  return s;
}
function panel<T>(value: unknown, row: (v: RecordValue) => T, max = 1000): TrafficPanel<T> {
  const v = record(value); const limit = count(v.limit);
  check(limit >= 1 && limit <= max && typeof v.reachedLimit === 'boolean' && Array.isArray(v.items) && v.items.length <= limit);
  return { limit, reachedLimit: v.reachedLimit, items: v.items.map(item => row(record(item))) };
}

// Reconstruct a whitelist rather than returning arbitrary fields from the producer.
export function parseTrafficSnapshot(value: unknown): TrafficSnapshot {
  const v = record(value); check(v.schemaVersion === 1 && v.timezone === 'Asia/Shanghai');
  const source = record(v.source); const summary = record(v.summary); const panels = record(v.panels);
  check(source.mediaLogged === false && Array.isArray(source.excludedPaths) && source.excludedPaths.length === 1 && source.excludedPaths[0] === '/api/traffic-diagnostics');
  const version = text(source.goaccessVersion, 24); check(/^\d+\.\d+(\.\d+)?$/.test(version));
  const result: TrafficSnapshot = {
    schemaVersion: 1, generationId: id(v.generationId), generatedAt: instant(v.generatedAt), windowStart: instant(v.windowStart), windowEnd: instant(v.windowEnd), collectionStartedAt: instant(v.collectionStartedAt), dataThrough: v.dataThrough === null ? null : instant(v.dataThrough), timezone: 'Asia/Shanghai',
    source: { inputBytes: count(source.inputBytes), inputFiles: count(source.inputFiles), rejectedRecords: count(source.rejectedRecords), goaccessVersion: version, excludedPaths: ['/api/traffic-diagnostics'], mediaLogged: false },
    summary: { requests: count(summary.requests), visitors: count(summary.visitors), bytes: count(summary.bytes), errorRequests: count(summary.errorRequests) },
    panels: {
      days: panel(panels.days, r => { const date = text(r.date, 10); check(/^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date); return { ...metrics(r), date, visitors: count(r.visitors) }; }, 7),
      ips: panel(panels.ips, r => ({ ...metrics(r), ip: ip(r.ip), visitors: count(r.visitors) })),
      paths: panel(panels.paths, r => ({ ...metrics(r), path: safePath(r.path), visitors: count(r.visitors) })),
      statuses: panel(panels.statuses, r => { const status = count(r.status); check(status >= 100 && status <= 599); return { ...metrics(r), status }; }),
      errors: panel(panels.errors, r => ({ ...metrics(r), path: safePath(r.path) })),
    },
  };
  const start = Date.parse(result.windowStart), end = Date.parse(result.windowEnd), collected = Date.parse(result.collectionStartedAt);
  check(start <= end && end <= Date.parse(result.generatedAt) && collected <= end);
  const localEnd = new Date(end + 8 * 60 * 60 * 1000);
  check(start === Date.UTC(localEnd.getUTCFullYear(), localEnd.getUTCMonth(), localEnd.getUTCDate() - 6) - 8 * 60 * 60 * 1000);
  check(result.summary.requests === 0 ? result.dataThrough === null : result.dataThrough !== null && Date.parse(result.dataThrough) >= Math.max(start, collected) && Date.parse(result.dataThrough) <= end);
  check(result.summary.visitors <= result.summary.requests && result.summary.errorRequests <= result.summary.requests && result.source.inputBytes <= 32 * 1024 * 1024);
  for (const name of ['days', 'ips', 'paths', 'statuses', 'errors'] as const) {
    const p = result.panels[name]; const keys = new Set<string>();
    let requests = 0, bytes = 0;
    for (const row of p.items) {
      const r = row as TrafficMetrics & { date?: string; ip?: string; path?: string; status?: number; visitors?: number };
      const key = String(r.date ?? r.ip ?? r.path ?? r.status);
      check(!keys.has(key)); keys.add(key);
      check(row.requests > 0 && row.requests <= result.summary.requests && row.bytes <= result.summary.bytes);
      if (r.visitors !== undefined) check(r.visitors <= row.requests);
      if (r.date) {
        const day = Date.parse(`${r.date}T00:00:00+08:00`);
        check(day >= start && day <= end && day + 24 * 60 * 60 * 1000 > collected);
      }
      requests += row.requests; bytes += row.bytes;
    }
    const total = name === 'errors' ? result.summary.errorRequests : result.summary.requests;
    check(requests <= total && bytes <= result.summary.bytes);
    if (!p.reachedLimit) check(requests === total && (name === 'errors' || bytes === result.summary.bytes));
    if (result.summary.requests === 0) check(p.items.length === 0 && result.summary.bytes === 0);
  }
  if (v.geolocation !== undefined) result.geolocation = parseTrafficGeolocation(v.geolocation, result);
  return result;
}

export function parseTrafficStatus(value: unknown): TrafficStatus {
  const v = record(value); check(v.schemaVersion === 1 && ['success', 'failed', 'skipped'].includes(v.outcome as string));
  check(v.reason === null || trafficReasons.includes(v.reason as typeof trafficReasons[number]));
  check(v.outcome === 'success' ? v.reason === null : v.reason !== null);
  return { schemaVersion: 1, generationId: id(v.generationId), attemptedAt: instant(v.attemptedAt), outcome: v.outcome as TrafficStatus['outcome'], reason: v.reason as TrafficStatus['reason'] };
}

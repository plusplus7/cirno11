import type { TrafficSnapshot, TrafficPanel } from './trafficDiagnostics';

export interface TrafficLocation {
  kind: 'known' | 'unknown' | 'non-public';
  countryCode: string | null; country: string | null;
  province: string | null; city: string | null;
  precision: 'country' | 'province' | 'city' | null;
}
export interface TrafficRegion { location: TrafficLocation; requests: number; bytes: number }
export interface TrafficGeoDataset {
  id: string;
  ipv4: { sha256: string; bytes: number; builtAt: string };
  ipv6: { sha256: string; bytes: number; builtAt: string };
}
export interface TrafficGeolocation {
  schemaVersion: 1; generationId: string; provider: 'ip2region';
  availability: 'ready' | 'disabled' | 'unavailable';
  reason: 'not-configured' | 'missing-database' | 'invalid-database' | null;
  dataset: TrafficGeoDataset | null;
  locatedRequests: number | null; unknownRequests: number | null;
  ips: { ip: string; location: TrafficLocation }[] | null;
  regions: TrafficPanel<TrafficRegion> | null;
  paths: { path: string; locatedRequests: number; unknownRequests: number; regions: TrafficPanel<TrafficRegion> }[] | null;
}
type Row = Record<string, unknown>;
function check(v: unknown): asserts v { if (!v) throw new Error('Invalid traffic snapshot'); }
function record(v: unknown): Row { check(v && typeof v === 'object' && !Array.isArray(v)); return v as Row; }
function count(v: unknown): number { check(typeof v === 'number' && Number.isSafeInteger(v) && v >= 0); return v; }
function text(v: unknown, max = 128): string { check(typeof v === 'string' && [...v].length > 0 && [...v].length <= max && !/[\u0000-\u001f\u007f]/.test(v)); return v; }
function location(value: unknown): TrafficLocation {
  const v = record(value); check(['known', 'unknown', 'non-public'].includes(v.kind as string));
  const result: TrafficLocation = { kind: v.kind as TrafficLocation['kind'], countryCode: null, country: null, province: null, city: null, precision: null };
  if (v.kind !== 'known') { for (const k of ['countryCode', 'country', 'province', 'city', 'precision']) check(v[k] === null); return result; }
  result.countryCode = text(v.countryCode, 2); check(/^[A-Z]{2}$/.test(result.countryCode));
  result.country = text(v.country); result.province = v.province === null ? null : text(v.province); result.city = v.city === null ? null : text(v.city);
  check(['country', 'province', 'city'].includes(v.precision as string)); result.precision = v.precision as TrafficLocation['precision'];
  check(result.precision === 'city' ? result.city !== null : result.city === null);
  check(result.precision === 'province' ? result.province !== null : result.precision !== 'country' || result.province === null);
  return result;
}
function regions(value: unknown, limit: number, located: number, unknown: number, totalBytes: number): TrafficPanel<TrafficRegion> {
  const v = record(value); check(v.limit === limit && typeof v.reachedLimit === 'boolean' && Array.isArray(v.items) && v.items.length <= limit);
  const keys = new Set<string>(); let requests = 0, bytes = 0;
  const items = v.items.map(raw => {
    const r = record(raw), loc = location(r.location); check(loc.kind === 'known');
    const key = JSON.stringify([loc.countryCode, loc.province, loc.city, loc.precision]); check(!keys.has(key)); keys.add(key);
    const result = { location: loc, requests: count(r.requests), bytes: count(r.bytes) };
    check(result.requests > 0); requests += result.requests; bytes += result.bytes; return result;
  });
  check(requests <= located && bytes <= totalBytes);
  if (v.reachedLimit) check(items.length === limit && requests < located);
  else check(requests === located && (unknown > 0 || bytes === totalBytes));
  return { limit, reachedLimit: v.reachedLimit, items };
}
export function parseTrafficGeolocation(value: unknown, base: TrafficSnapshot): TrafficGeolocation {
  const v = record(value); check(v.schemaVersion === 1 && v.generationId === base.generationId && v.provider === 'ip2region');
  check(['ready', 'disabled', 'unavailable'].includes(v.availability as string));
  const result: TrafficGeolocation = { schemaVersion: 1, generationId: base.generationId, provider: 'ip2region', availability: v.availability as TrafficGeolocation['availability'], reason: null, dataset: null, locatedRequests: null, unknownRequests: null, ips: null, regions: null, paths: null };
  if (v.availability !== 'ready') {
    check(v.availability === 'disabled' ? v.reason === 'not-configured' : ['missing-database', 'invalid-database'].includes(v.reason as string));
    for (const k of ['dataset', 'locatedRequests', 'unknownRequests', 'ips', 'regions', 'paths']) check(v[k] === null);
    result.reason = v.reason as TrafficGeolocation['reason']; return result;
  }
  check(v.reason === null); const d = record(v.dataset), datasetId = text(d.id, 80); check(/^[\w-]+$/.test(datasetId));
  function file(raw: unknown): TrafficGeoDataset['ipv4'] {
    const f = record(raw), sha256 = text(f.sha256, 64), bytes = count(f.bytes), builtAt = text(f.builtAt, 40);
    check(/^[a-f0-9]{64}$/.test(sha256) && bytes > 0 && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(builtAt) && Number.isFinite(Date.parse(builtAt)) && new Date(`${builtAt.slice(0, 10)}T00:00:00Z`).toISOString().slice(0, 10) === builtAt.slice(0, 10) && Date.parse(builtAt) <= Date.parse(base.generatedAt));
    return { sha256, bytes, builtAt };
  }
  result.dataset = { id: datasetId, ipv4: file(d.ipv4), ipv6: file(d.ipv6) };
  check(result.dataset.ipv4.bytes + result.dataset.ipv6.bytes <= 64 * 1024 * 1024);
  result.locatedRequests = count(v.locatedRequests); result.unknownRequests = count(v.unknownRequests);
  check(result.locatedRequests + result.unknownRequests === base.summary.requests);
  check(Array.isArray(v.ips) && v.ips.length === base.panels.ips.items.length);
  const ips = new Set(base.panels.ips.items.map(r => r.ip));
  result.ips = v.ips.map(raw => { const r = record(raw); check(typeof r.ip === 'string' && ips.delete(r.ip)); return { ip: r.ip, location: location(r.location) }; });
  result.regions = regions(v.regions, base.panels.paths.limit, result.locatedRequests, result.unknownRequests, base.summary.bytes);
  check(Array.isArray(v.paths) && v.paths.length === base.panels.paths.items.length);
  const paths = new Map(base.panels.paths.items.map(r => [r.path, r]));
  result.paths = v.paths.map(raw => {
    const r = record(raw); check(typeof r.path === 'string'); const p = paths.get(r.path); check(p); paths.delete(r.path);
    const locatedRequests = count(r.locatedRequests), unknownRequests = count(r.unknownRequests); check(locatedRequests + unknownRequests === p.requests);
    return { path: r.path, locatedRequests, unknownRequests, regions: regions(r.regions, 3, locatedRequests, unknownRequests, p.bytes) };
  });
  const ipMetrics = new Map(base.panels.ips.items.map(r => [r.ip, r.requests]));
  function coverage(known: number, missing: number, full: boolean) {
    check(known <= result.locatedRequests! && missing <= result.unknownRequests!);
    if (full) check(known === result.locatedRequests && missing === result.unknownRequests);
  }
  let ipKnown = 0, ipUnknown = 0;
  for (const r of result.ips) { if (r.location.kind === 'known') ipKnown += ipMetrics.get(r.ip)!; else ipUnknown += ipMetrics.get(r.ip)!; }
  coverage(ipKnown, ipUnknown, !base.panels.ips.reachedLimit);
  coverage(result.paths.reduce((n, r) => n + r.locatedRequests, 0), result.paths.reduce((n, r) => n + r.unknownRequests, 0), !base.panels.paths.reachedLimit);
  return result;
}

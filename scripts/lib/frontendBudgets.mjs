import { gzipSync } from 'node:zlib';

const assetName = (asset) => (typeof asset === 'string' ? asset : asset.name);
const executable = (name) => /\.(js|css)$/.test(name);
const empty = () => ({ js: { raw: 0, gzip: 0 }, css: { raw: 0, gzip: 0 }, files: [] });
const size = (body) => ({
  raw: Buffer.byteLength(body),
  gzip: gzipSync(body, { level: 9 }).length,
});
const add = (target, body) => {
  const bytes = size(body);
  target.raw += bytes.raw;
  target.gzip += bytes.gzip;
};

/** Consume Rspack's emitted graph, not filenames guessed from source imports. */
export async function buildInventory(stats, read, html = {}) {
  if (stats.children) {
    if (stats.children.length !== 1) throw new Error('Expected one browser compilation');
    stats = stats.children[0];
  }
  if (!stats.entrypoints || !stats.chunks?.length)
    throw new Error('Missing emitted dependency graph');
  const chunks = new Map(stats.chunks.map((chunk) => [chunk.id, chunk]));
  const entries = {},
    initial = new Set(),
    reachable = new Set();
  const sum = async (files) => {
    const result = empty();
    result.files = [...new Set(files.filter(executable))].sort();
    for (const file of result.files)
      add(result[file.endsWith('.js') ? 'js' : 'css'], await read(file));
    return result;
  };
  const visit = (id) => {
    if (reachable.has(id)) return;
    const chunk = chunks.get(id);
    if (!chunk) throw new Error(`Missing chunk ${id}`);
    reachable.add(id);
    for (const child of chunk.children || []) visit(child);
  };
  for (const [name, entry] of Object.entries(stats.entrypoints)) {
    const files = entry.assets.map(assetName);
    files.forEach((file) => initial.add(file));
    for (const id of entry.chunks) visit(id);
    const result = await sum(files);
    for (const match of (html[name] || '').matchAll(
      /<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/gi,
    )) {
      if (match[1] === 'script' && /\bsrc\s*=/.test(match[2])) continue;
      if (match[1] === 'script' && /\btype\s*=\s*["']application\/ld\+json/.test(match[2]))
        continue;
      if (match[3].trim()) add(result[match[1] === 'script' ? 'js' : 'css'], match[3]);
    }
    entries[name] = result;
  }
  const asyncFiles = [...reachable]
    .flatMap((id) => chunks.get(id).files)
    .filter((file) => !initial.has(file));
  return { schema: 1, entries, async: await sum(asyncFiles) };
}

const asyncCaps = { js: { raw: 550000, gzip: 150000 }, css: { raw: 60000, gzip: 16000 } };

export function compareInventories(baseline, candidate, { current = false } = {}) {
  const violations = [];
  const compare = (name, b, c) => {
    for (const type of ['js', 'css'])
      for (const encoding of ['raw', 'gzip']) {
        const before = b?.[type]?.[encoding],
          after = c?.[type]?.[encoding];
        const allowance = current ? (encoding === 'raw' ? 2048 : 1024) : 0;
        const limit = Math.min(
          before + allowance,
          current && name === 'async' ? asyncCaps[type][encoding] : Infinity,
        );
        if (!Number.isFinite(before) || !Number.isFinite(after) || after < 0 || after > limit)
          violations.push({ name, type, encoding, before, after });
      }
  };
  const names = new Set([...Object.keys(baseline.entries), ...Object.keys(candidate.entries)]);
  if (!names.size) violations.push({ name: 'missing entries' });
  for (const name of names) compare(name, baseline.entries[name], candidate.entries[name]);
  compare('async', baseline.async, candidate.async);
  for (const [name, row] of Object.entries(candidate.entries))
    if (row.js.raw > 270000) violations.push({ name, absoluteInitialJS: row.js.raw });
  return { pass: !violations.length, violations };
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b),
    mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
export const frontendScenarioNames = [
  'home',
  'archive',
  'covered-article',
  'photos',
  'lab',
  'admin-login',
  'admin-workspace',
  'admin-photos',
];
export const requiredTimings = (name, profile) => [
  'ready',
  ...(name === 'home' ? ['lcp'] : []),
  ...(/article$/.test(name) ? ['readable', 'enhanced'] : []),
  ...(name.startsWith('carriage-') && profile === 'desktop' ? ['firstFrame', 'fullRoom'] : []),
];
export function compareSamples(baseline, candidate, scenarios, { current = false } = {}) {
  const violations = [],
    comparisons = [];
  let needsRepeat = false;
  if (!scenarios.length) violations.push({ reason: 'empty scenario matrix' });
  for (const scenario of scenarios) {
    const [name, profile, cache] = scenario.split('/');
    if (
      !frontendScenarioNames.includes(name) ||
      !['desktop', 'mobile'].includes(profile) ||
      !['cold', 'warm'].includes(cache)
    ) {
      violations.push({ scenario, reason: 'unknown scenario' });
      continue;
    }
    const b = baseline.filter((row) => row.scenario === scenario),
      c = candidate.filter((row) => row.scenario === scenario);
    const rounds = [...new Set([...b, ...c].map((row) => row.round))].sort();
    const valid = (rows) =>
      rounds.length > 0 &&
      rounds.every((round) => {
        const set = rows.filter((row) => row.round === round);
        return set.length >= 5 && new Set(set.map((row) => row.attempt)).size === set.length;
      }) &&
      rows.every(
        (row) =>
          Number.isInteger(row.attempt) &&
          row.attempt >= 0 &&
          row.complete === true &&
          row.integrity === true &&
          Array.isArray(row.failures) &&
          !row.failures.length &&
          ['criticalBytes', 'settledBytes', 'cls'].every(
            (k) => Number.isFinite(row[k]) && row[k] >= 0,
          ) &&
          Object.keys(row.timings || {}).length &&
          Object.values(row.timings).every((n) => Number.isFinite(n) && n > 0),
      );
    if (!valid(b) || !valid(c) || !['[0]', '[0,1,2]'].includes(JSON.stringify(rounds))) {
      violations.push({ scenario, reason: 'incomplete or failed samples' });
      continue;
    }
    const keys = requiredTimings(name, profile);
    if (
      name.startsWith('carriage-') &&
      profile === 'desktop' &&
      [...b, ...c].some((row) => !Number.isFinite(row.criticalDependencyBytes))
    )
      violations.push({ scenario, reason: 'missing complete room critical dependency bytes' });
    for (const key of keys) {
      if ([...b, ...c].some((row) => !Number.isFinite(row.timings[key]))) {
        violations.push({ scenario, key, reason: 'missing marker' });
        continue;
      }
      const before = median(b.map((row) => row.timings[key])),
        after = median(c.map((row) => row.timings[key]));
      const tailWorse = (round) => {
        const beforeMax = Math.max(
          ...b.filter((row) => row.round === round).map((row) => row.timings[key]),
        );
        const afterMax = Math.max(
          ...c.filter((row) => row.round === round).map((row) => row.timings[key]),
        );
        return afterMax > beforeMax + (current ? Math.max(100, beforeMax * 0.1) : 0);
      };
      const medianWorse = after > before + (current ? Math.max(50, before * 0.05) : 0);
      comparisons.push({ scenario, key, before, after });
      if (medianWorse) violations.push({ scenario, key, reason: 'median regression' });
      if (tailWorse(0) && rounds.length === 1) needsRepeat = true;
      if (rounds.length === 3 && tailWorse(1) && tailWorse(2))
        violations.push({ scenario, key, reason: 'repeatable tail regression' });
      if (medianWorse && rounds.length === 1) needsRepeat = true;
      const readinessCap =
        cache === 'warm'
          ? 1500
          : name === 'covered-article'
            ? 4000
            : name === 'home' && profile === 'mobile'
              ? 3500
              : 3000;
      if (current && after > readinessCap)
        violations.push({ scenario, key, reason: 'absolute readiness budget' });
    }
    // Readiness timestamps sample partial progress; only completed bodies establish transfer growth.
    for (const key of ['settledBytes']) {
      for (const row of c) {
        const before = b.find((r) => r.round === row.round && r.attempt === row.attempt);
        if (!before || row[key] > before[key] + (current ? 1024 : 0))
          violations.push({
            scenario,
            key,
            round: row.round,
            attempt: row.attempt,
            reason: 'matched transfer regression',
          });
      }
    }
    if (profile === 'desktop' && cache === 'cold') {
      if (
        name === 'home' &&
        (median(c.map((row) => row.timings.lcp)) > 2500 ||
          c.some((row) => (row.wholePageObservedBytes ?? row.settledBytes) > 600000))
      )
        violations.push({ scenario, reason: 'absolute home budget' });
      if (
        name.startsWith('carriage-') &&
        (median(c.map((row) => row.timings.firstFrame)) > 3500 ||
          median(c.map((row) => row.timings.fullRoom)) > 12000 ||
          c.some((row) => row.criticalDependencyBytes > 1800000))
      )
        violations.push({ scenario, reason: 'absolute room budget' });
    }
    const clsWorse = (round) =>
      Math.max(...c.filter((row) => row.round === round).map((row) => row.cls)) >
      Math.max(...b.filter((row) => row.round === round).map((row) => row.cls)) +
        (current ? 0.01 : 0);
    if (
      (name === 'home' || name.startsWith('carriage-')) &&
      Math.max(...c.map((row) => row.cls)) > 0.1
    )
      violations.push({ scenario, reason: 'absolute CLS' });
    if (clsWorse(0) && rounds.length === 1) needsRepeat = true;
    if (rounds.length === 3 && clsWorse(1) && clsWorse(2))
      violations.push({ scenario, reason: 'repeatable CLS regression' });
  }
  return { pass: !violations.length && !needsRepeat, needsRepeat, violations, comparisons };
}

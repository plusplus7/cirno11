import { expect, it } from 'vitest';
import { gzipSync } from 'node:zlib';
import {
  buildInventory,
  compareInventories,
  compareSamples,
} from '../scripts/lib/frontendBudgets.mjs';

const graph = {
  entrypoints: { index: { chunks: [1], assets: [{ name: 'main.js' }, { name: 'base.css' }] } },
  chunks: [
    { id: 1, files: ['main.js', 'base.css'], children: [2, 3] },
    { id: 2, files: ['shared.js'], children: [3] },
    { id: 3, files: ['admin.js', 'admin.css'], children: [] },
  ],
};
const bodies = {
  'main.js': 'hello',
  'base.css': 'body{}',
  'shared.js': 'share',
  'admin.js': 'admin',
  'admin.css': '.admin{}',
};
const inventory = () =>
  buildInventory(graph, (name) => Buffer.from(bodies[name]), {
    index: '<script>ready()</script><style>html{}</style>',
  });

it('counts shared dependencies once, including inline code, with reproducible gzip bytes', async () => {
  const result = await inventory();
  expect(result.entries.index.js.raw).toBe(12);
  expect(result.entries.index.js.gzip).toBe(gzipSync('hello').length + gzipSync('ready()').length);
  expect(result.entries.index.css.raw).toBe(12);
  expect(result.async.js.raw).toBe(10);
  expect(result.async.css.raw).toBe(8);
  expect(result.async.files).toEqual(['admin.css', 'admin.js', 'shared.js']);
});

it('ignores chunk filenames but rejects moving growth between initial and asynchronous assets', async () => {
  const baseline = await inventory();
  const renamed = await buildInventory(
    {
      entrypoints: { index: { chunks: [9], assets: ['renamed.js'] } },
      chunks: [{ id: 9, files: ['renamed.js'], children: [] }],
    },
    () => Buffer.from('hello'),
  );
  expect(renamed.entries.index.js.raw).toBe(5);
  expect(compareInventories(baseline, baseline).pass).toBe(true);
  const candidate = structuredClone(baseline);
  candidate.entries.index.js.raw--;
  candidate.async.js.raw++;
  expect(compareInventories(baseline, candidate).pass).toBe(false);
  const css = structuredClone(baseline);
  css.entries.index.css.gzip++;
  expect(compareInventories(baseline, css).pass).toBe(false);
});

const samples = () =>
  Array.from({ length: 5 }, (_, i) => ({
    scenario: 'home/desktop/cold',
    round: 0,
    attempt: i,
    timings: { ready: 100, lcp: 100 + i },
    criticalBytes: 1000,
    settledBytes: 2000,
    cls: 0,
    complete: true,
    integrity: true,
    failures: [],
  }));

it('rejects missing samples, missing images, failed requests and a single route becoming slower', () => {
  const baseline = samples();
  expect(compareSamples(baseline, baseline, ['home/desktop/cold']).pass).toBe(true);
  expect(compareSamples(baseline, baseline.slice(1), ['home/desktop/cold']).pass).toBe(false);
  for (const mutation of [
    (r) => (r.complete = false),
    (r) => r.failures.push('image'),
    (r) => (r.timings.lcp += 1),
    (r) => r.settledBytes++,
  ]) {
    const candidate = samples();
    candidate.forEach(mutation);
    expect(compareSamples(baseline, candidate, ['home/desktop/cold']).pass).toBe(false);
  }
  expect(compareSamples(baseline, baseline, ['missing']).pass).toBe(false);
});

it('requires complete alternating repeats for an initial tail regression and retains failed attempts', () => {
  const baseline = samples(),
    candidate = samples();
  candidate[4].timings.lcp++;
  expect(compareSamples(baseline, candidate, ['home/desktop/cold']).pass).toBe(false);
  expect(compareSamples(baseline, candidate, ['home/desktop/cold']).needsRepeat).toBe(true);
  const b = [],
    c = [];
  for (let round = 0; round < 3; round++) {
    b.push(...samples().map((s) => ({ ...s, round })));
    c.push(...samples().map((s) => ({ ...s, round })));
  }
  c[4].timings.lcp++;
  expect(compareSamples(b, c, ['home/desktop/cold']).pass).toBe(true);
  c[0].failures = ['failed attempt retained'];
  expect(compareSamples(b, c, ['home/desktop/cold']).pass).toBe(false);
});

it('does not let one baseline outlier subsidize transfer growth on other matched samples', () => {
  const b = samples(),
    c = samples();
  b[4].settledBytes = 5000;
  c[4].settledBytes = 5000;
  c.slice(0, 4).forEach((row) => (row.settledBytes = 4000));
  expect(compareSamples(b, c, ['home/desktop/cold']).pass).toBe(false);
});

it('requires scenario-specific markers and retains absolute budgets even for identical builds', () => {
  const rows = samples();
  rows.forEach((row) => delete row.timings.lcp);
  expect(compareSamples(rows, rows, ['home/desktop/cold']).pass).toBe(false);
  const slow = samples();
  slow.forEach((row) => (row.timings.lcp = 10000));
  expect(compareSamples(slow, slow, ['home/desktop/cold']).pass).toBe(false);
  const heavy = samples();
  heavy.forEach((row) => (row.settledBytes = 600001));
  expect(compareSamples(heavy, heavy, ['home/desktop/cold']).pass).toBe(false);
});

it('rejects repeats outside the declared rounds and non-integer attempt identifiers', () => {
  const rows = [0, 3, 4].flatMap((round) => samples().map((row) => ({ ...row, round })));
  expect(compareSamples(rows, rows, ['home/desktop/cold']).pass).toBe(false);
  const invalid = samples().map((row) => ({ ...row, attempt: String(row.attempt) }));
  expect(compareSamples(invalid, invalid, ['home/desktop/cold']).pass).toBe(false);
});

it('uses complete frontend transfer rather than partial progress at differing readiness times', () => {
  const baseline = samples();
  const candidate = samples();
  candidate.forEach((row) => {
    row.criticalBytes += 100;
    row.settledBytes -= 100;
  });
  expect(compareSamples(baseline, candidate, ['home/desktop/cold']).pass).toBe(true);
  candidate.forEach((row) => (row.settledBytes = 2001));
  expect(compareSamples(baseline, candidate, ['home/desktop/cold']).pass).toBe(false);
});

it('retains the original absolute CLS scope while checking article CLS regression', () => {
  const article = (round = 0, cls = 1) =>
    samples().map((row) => ({
      ...row,
      scenario: 'covered-article/desktop/cold',
      timings: { ready: 100, readable: 80, enhanced: 90 },
      round,
      cls,
    }));
  expect(compareSamples(article(), article(), ['covered-article/desktop/cold']).pass).toBe(true);
  const baseline = [0, 1, 2].flatMap((round) => article(round));
  const candidate = [0, 1, 2].flatMap((round) => article(round, 1.1));
  expect(
    compareSamples(baseline, candidate, ['covered-article/desktop/cold']).violations,
  ).toContainEqual({
    scenario: 'covered-article/desktop/cold',
    reason: 'repeatable CLS regression',
  });
  const home = samples().map((row) => ({ ...row, cls: 1 }));
  expect(compareSamples(home, home, ['home/desktop/cold']).pass).toBe(false);
});

it('applies bounded current-version ranges while retaining strict historical comparisons', async () => {
  const b = await inventory();
  const c = structuredClone(b);
  c.async.js.gzip += 512;
  expect(compareInventories(b, c).pass).toBe(false);
  expect(compareInventories(b, c, { current: true }).pass).toBe(true);
  b.async.js.gzip = 150000;
  c.async.js.gzip = 150001;
  expect(compareInventories(b, c, { current: true }).pass).toBe(false);
  const before = samples();
  const after = samples();
  after.forEach((row) => {
    row.timings.lcp += 45;
    row.settledBytes += 1024;
  });
  expect(compareSamples(before, after, ['home/desktop/cold'], { current: true }).pass).toBe(true);
  after[0].settledBytes++;
  expect(compareSamples(before, after, ['home/desktop/cold'], { current: true }).pass).toBe(false);
});

it('requires repeats for an out-of-range current-build tail and still checks absolute readiness', () => {
  const before = samples();
  const after = samples();
  after[4].timings.lcp = 215;
  expect(compareSamples(before, after, ['home/desktop/cold'], { current: true })).toMatchObject({
    pass: false,
    needsRepeat: true,
  });
  const slow = samples().map((row) => ({
    ...row,
    scenario: 'archive/mobile/warm',
    timings: { ready: 1501 },
  }));
  expect(
    compareSamples(slow, slow, ['archive/mobile/warm'], { current: true }).violations,
  ).toContainEqual({
    scenario: 'archive/mobile/warm',
    key: 'ready',
    reason: 'absolute readiness budget',
  });
});

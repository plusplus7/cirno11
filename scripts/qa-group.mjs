import fs from 'node:fs/promises';
import path from 'node:path';
import { runCommands } from './lib/qaRunner.mjs';
import { createFrontendOrigin } from './lib/frontendOrigin.mjs';

const node = (file, ...args) => ({ program: process.execPath, args: [file, ...args] });
const npm = (...args) => ({ program: 'npm', args });
const browserScripts = (names) => names.map((name) => node(`scripts/${name}.mjs`));
const groups = {
  base: [npm('run', 'format:check'), npm('run', 'check'), npm('test')],
  static: [npm('run', 'build:static'), npm('run', 'qa:preview-release')],
  public: browserScripts(['qa-article-outline', 'qa-cover-layout', 'qa-home-carriage']),
  experiments: browserScripts([
    'qa-carriage',
    'qa-carriage-content',
    'qa-carriage-curated',
    'qa-carriage-wall-map',
    'qa-carriage-map-registration',
    'qa-carriage-motion',
    'qa-carriage-scenery',
    'qa-carriage-app',
    'qa-loading-policy',
    'qa-loading-lifecycle',
    'qa-loading-recovery',
    'qa-reading-radio',
    'qa-reading-radio-failures',
  ]),
  guestbook: [
    npm(
      'exec',
      'vitest',
      'run',
      'tests/guestbookCore.test.ts',
      'tests/guestbookApi.test.ts',
      'tests/guestbookRuntime.test.ts',
      'tests/guestbookBackup.test.ts',
      'tests/guestbookAdmin.test.ts',
      'tests/guestbookView.test.tsx',
      'tests/guestbookButtons.test.tsx',
    ),
    npm('run', 'qa:guestbook'),
  ],
  ops: [
    {
      program: 'python3',
      args: ['-m', 'unittest', 'discover', '-s', 'scripts/ops', '-p', 'test_*.py'],
    },
  ],
};
const group = process.argv[2];
if (!groups[group]) throw new Error(`Choose QA group: ${Object.keys(groups).join(', ')}`);
const report = { group, startedAt: new Date().toISOString(), status: 'not-run', results: [] };
let origin;
try {
  const env = { ...process.env };
  if (['public', 'experiments'].includes(group) && env.QA_FROZEN_BUILD) {
    origin = await createFrontendOrigin({
      build: env.QA_FROZEN_BUILD,
      cache: env.QA_FIXTURE_CACHE || 'output/performance/20261107/private-fixtures',
    });
    env.QA_BASE_URL = origin.origin;
    env.QA_PROXY_URL = origin.origin;
  }
  if (['public', 'experiments'].includes(group)) {
    if (!env.QA_BASE_URL)
      throw new Error('QA_BASE_URL is required; start a full-content SPA preview first');
    const response = await fetch(env.QA_BASE_URL, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('QA_BASE_URL is not serving a ready preview');
  }
  if (group === 'guestbook') {
    if (!process.env.GUESTBOOK_SIMULATION_URL)
      throw new Error(
        'GUESTBOOK_SIMULATION_URL is required; start the documented local Turnstile simulation',
      );
    await fs.access('dist/data/manifest.json');
  }
  const result = await runCommands(groups[group], { env });
  Object.assign(report, result, { status: result.code === 0 ? 'passed' : 'failed' });
  process.exitCode = result.code;
} catch (error) {
  report.error = error.message;
  process.exitCode = 2;
  console.error(`NOT RUN: ${error.message}`);
} finally {
  if (origin) {
    report.fixtureMisses = [...origin.misses];
    report.browserBackground = [...origin.browserBackground];
    if (origin.misses.size) {
      report.status = 'failed';
      process.exitCode = 2;
    }
    await origin.close();
  }
  report.finishedAt = new Date().toISOString();
  const directory = path.resolve('output/qa-groups');
  await fs.mkdir(directory, { recursive: true });
  const file = path.join(directory, `${group}-${Date.now()}.json`);
  await fs.writeFile(file, JSON.stringify(report, null, 2));
  console.log(`QA report: ${file}`);
}

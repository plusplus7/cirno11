import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { serveStatic } from './lib/loopback-static.mjs';

const proof = process.env.STORYBOOK_QA_PROOF;
if (proof && !['axe', 'runtime'].includes(proof)) throw new Error('Unknown STORYBOOK_QA_PROOF');
const root = resolve('output/storybook');
const artifacts = resolve(root, proof ? `proof-${proof}` : 'checks');
const build = resolve(proof ? artifacts : root, 'static');
await rm(artifacts, { recursive: true, force: true });
await mkdir(artifacts, { recursive: true });
const runFile = resolve(artifacts, 'run.json');
const result = { status: 'running', phase: 'build', proof: proof ?? null };
let server;
let child;
let interrupted;
await writeFile(runFile, JSON.stringify(result, null, 2));

function command(binary, args, { cwd, env = process.env } = {}) {
  return new Promise((resolve, reject) => {
    if (interrupted) {
      reject(new Error(`Interrupted by ${interrupted}`));
      return;
    }
    child = spawn(process.execPath, [binary, ...args], { stdio: 'inherit', cwd, env });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      child = undefined;
      if (code === 0) resolve();
      else reject(new Error(`${binary} exited with ${signal ?? code}`));
    });
  });
}

function stop(signal) {
  interrupted = signal;
  child?.kill(signal);
}
process.once('SIGINT', () => stop('SIGINT'));
process.once('SIGTERM', () => stop('SIGTERM'));

try {
  await command(
    'node_modules/storybook/dist/bin/dispatcher.js',
    ['build', '--config-dir', '.', '--output-dir', build],
    { cwd: resolve('.storybook') },
  );
  result.phase = 'browser';
  server = await serveStatic(build);
  const index = await fetch(`${server.origin}/index.json`, { signal: AbortSignal.timeout(5000) });
  if (!index.ok) throw new Error(`Storybook index HTTP ${index.status}`);
  await command(
    '.storybook/node_modules/@playwright/test/cli.js',
    ['test', '--config', 'storybook/playwright.config.mjs'],
    {
      env: {
        ...process.env,
        STORYBOOK_QA_ORIGIN: server.origin,
        STORYBOOK_QA_REPORT_DIR: artifacts,
      },
    },
  );
  result.status = 'passed';
} catch (error) {
  result.status = 'failed';
  result.error = error.message;
  console.error(error);
  process.exitCode = 1;
} finally {
  await server?.close();
  await writeFile(runFile, JSON.stringify(result, null, 2));
}

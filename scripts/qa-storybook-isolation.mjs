import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { serveStatic } from './lib/loopback-static.mjs';

const artifacts = 'output/storybook/isolation';
const args = process.argv.slice(2);
const artifactOnly = args[0] === '--artifact-only';
if (artifactOnly) args.shift();
const [release = 'dist', graphPath = `${artifacts}/app-graph.json`] = args;
const require = createRequire(
  artifactOnly ? new URL('../.storybook/package.json', import.meta.url) : import.meta.url,
);
const { chromium, expect } = require('@playwright/test');
const sbTools =
  /(?:^|[/\\])(?:\.?storybook(?:-[^/\\]+)?|@storybook|axe-core|playwright(?:-core)?|@playwright)(?:[/\\]|$)|\.stories\.[jt]sx?/i;
const unusedControls =
  /(?:^|[/\\])client[/\\]ui[/\\](?:(?:Button|Input|Modal)\.(?:tsx|css)|control-tokens\.css)\b/i;
const sbAssets =
  /^(?:(?:iframe\.html|index\.json|mocker-runtime-injected\.js)$|(?:\.?storybook(?:-static)?|sb-(?:addons|common-assets|manager)|playwright-report|test-results)\/)|(?:\.iframe\.bundle\.js(?:\.map)?|[.-]stories\.[a-f\d]+\.css(?:\.map)?)$/i;
const sbMarkers =
  /__STORYBOOK_(?:PREVIEW|ADDONS|STORY_STORE)__|TextField preview fixture|--ui-control-panel\s*:/;
const deferred = {
  owner: /(?:^|[/\\])client[/\\]admin[/\\]|(?:^|[/\\])styles[/\\]admin\.css/,
  carriage: /(?:^|[/\\])client[/\\]carriage[/\\]/,
  radio: /(?:^|[/\\])client[/\\]reading-radio[/\\]/,
};
const report = {
  status: 'failed',
  node: process.version,
  release,
  graphPath,
  artifactOnly,
  routes: {},
};
await mkdir(artifacts, { recursive: true });

function productionDependencies(tree) {
  return Object.entries(tree.dependencies ?? {}).flatMap(([name, child]) => [
    name,
    ...productionDependencies(child),
  ]);
}

function modules(chunk) {
  return (chunk.modules ?? []).flatMap((module) => [
    module.name ?? module.identifier ?? '',
    ...modules(module),
    ...modules({ modules: module.children }),
  ]);
}

let server;
let browser;
try {
  if (!artifactOnly) {
    const { verifyRelease } = await import('../src/server/publish/publishService.ts');
    await verifyRelease(release);
  }
  const installTree = JSON.parse(
    execFileSync(
      process.execPath,
      [process.env.npm_execpath, 'ls', '--omit=dev', '--all', '--json', '--package-lock-only'],
      { encoding: 'utf8' },
    ),
  );
  const packages = [...new Set(productionDependencies(installTree))].sort();
  assert.ok(
    packages.includes('react') && packages.includes('@rsbuild/core'),
    'Expected real production dependency tree',
  );
  assert.deepEqual(
    packages.filter((name) => sbTools.test(name)),
    [],
  );
  report.productionPackageCount = packages.length;

  const files = (await readdir(release, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) =>
      resolve(entry.parentPath, entry.name)
        .slice(resolve(release).length + 1)
        .replaceAll('\\', '/'),
    )
    .sort();
  assert.ok(files.includes('index.html') && files.includes('blog/index.html'));
  assert.deepEqual(
    files.filter((file) => sbAssets.test(file)),
    [],
  );
  const textAssets = files.filter((file) => /\.(js|css|map|html)$/.test(file));
  for (const file of textAssets) {
    const content = await readFile(resolve(release, file), 'utf8');
    assert.ok(!sbMarkers.test(content), `Storybook/test bytes in ${file}`);
  }
  report.releaseAssetCount = files.length;
  report.scannedTextAssets = textAssets.length;

  const graph = JSON.parse(await readFile(graphPath, 'utf8'));
  assert.ok(
    graph.chunks.some((chunk) => chunk.initial && modules(chunk).length > 0),
    'Production graph must include emitted modules',
  );
  assert.deepEqual(
    graph.chunks.flatMap(modules).filter((name) => sbTools.test(name) || unusedControls.test(name)),
    [],
  );
  const missingFromStartup = Object.fromEntries(
    Object.entries(deferred).map(([feature, pattern]) => {
      const chunks = graph.chunks.filter((chunk) =>
        modules(chunk).some((name) => pattern.test(name)),
      );
      assert.ok(chunks.length > 0, `Expected emitted chunks for ${feature}`);
      assert.ok(
        chunks.every((chunk) => !chunk.initial),
        `${feature} entered the initial bundle`,
      );
      return [feature, [...new Set(chunks.flatMap(({ files }) => files))].sort()];
    }),
  );
  report.deferredAssets = missingFromStartup;
  const initial = graph.entrypoints.index.assets.map(({ name }) => name);
  const initialJs = initial.filter((name) => name.endsWith('.js'));
  assert.ok(initialJs.length > 0, 'Expected JavaScript in the application entry');
  report.initialJsBytes = (
    await Promise.all(initialJs.map((name) => stat(resolve(release, name))))
  ).reduce((total, file) => total + file.size, 0);
  assert.ok(report.initialJsBytes <= 270_000, 'Public initial JavaScript budget');

  server = await serveStatic(release);
  browser = await chromium.launch();
  report.browser = browser.version();
  for (const [path, heading] of [
    ['/', '我是加七'],
    ['/blog/', '文章'],
  ]) {
    const requests = new Set();
    const errors = [];
    const responses = [];
    const context = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' });
    let hashes = [];
    try {
      await context.route('**/*', (route) => {
        return new URL(route.request().url()).origin === server.origin
          ? route.continue()
          : route.abort();
      });
      const page = await context.newPage();
      page.on('request', (request) => requests.add(new URL(request.url()).pathname.slice(1)));
      page.on('requestfailed', (request) =>
        errors.push(`Failed request: ${new URL(request.url()).pathname}`),
      );
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('response', (response) => {
        const { pathname, search } = new URL(response.url());
        if (!response.ok()) errors.push(`HTTP ${response.status()}: ${pathname}`);
        else {
          responses.push(
            response.body().then((body) => ({
              path: pathname + search,
              sha256: createHash('sha256').update(body).digest('hex'),
            })),
          );
        }
      });
      assert.ok((await page.goto(`${server.origin}${path}`))?.ok(), `Public route ${path}`);
      await expect(
        page.locator('#root').getByRole('heading', { name: heading, exact: true }),
      ).toBeVisible();
      await page.waitForLoadState('networkidle');
      hashes = (await Promise.all(responses)).sort((a, b) => a.path.localeCompare(b.path));
      assert.deepEqual(errors, []);
      for (const name of initial)
        assert.ok(requests.has(name), `Missing app entry request for ${name}`);
      const prohibited = new Set(Object.values(missingFromStartup).flat());
      assert.deepEqual(
        [...requests].filter((name) => prohibited.has(name) || sbAssets.test(name)),
        [],
      );
    } finally {
      report.routes[path] = { assets: [...requests].sort(), hashes, errors };
      await context.close();
    }
  }
  report.status = 'passed';
} catch (error) {
  report.error = error.stack;
  throw error;
} finally {
  await browser?.close();
  await server?.close();
  await writeFile(`${artifacts}/result.json`, JSON.stringify(report, null, 2));
}
console.log(
  `Production isolation passed (${report.initialJsBytes} initial JS bytes). Report: ${artifacts}/result.json`,
);

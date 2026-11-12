/** Controlled production loading benchmark. No application mocking or byte substitution. */
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { createLoadingObserverScript } from './lib/loadingObserver.mjs';
import {
  redactURL as safeURL,
  applyResponse,
  finalizeBody,
  assessHomeVisuals,
  finalizePublicBody,
} from './lib/loadingMetrics.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.join('=') || true];
  }),
);
if (!Number.isInteger(Number(args.samples || 5)) || Number(args.samples || 5) < 1)
  throw new Error('samples must be a positive integer');
const publicMode = Boolean(args.public);
if (publicMode && args.prepare) throw new Error('--public does not use fixture preparation');
const build = path.resolve(args.build || 'dist');
const out = path.resolve(args.out || 'output/performance/20261107/candidate-controlled');
const cache = path.resolve(args.cache || 'output/performance/20261107/private-fixtures');
const production = new URL(args.origin || 'https://plusplus7.com');
const samples = Number(args.samples || 5);
const timeout = Number(args.timeout || 240000);
const profile = publicMode
  ? {
      mode: 'public-unthrottled',
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      latency: 0,
      downloadThroughput: null,
      uploadThroughput: null,
      cpu: 1,
      region: args.region || 'not independently verified',
      network:
        args.network ||
        'runner system routing; access technology unknown; no browser proxy or emulation',
    }
  : {
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      latency: 150,
      downloadThroughput: 200000,
      uploadThroughput: 93750,
      cpu: 4,
    };
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
async function fingerprint(dir, base = dir) {
  const rows = [];
  for (const entry of (await fs.readdir(dir, { withFileTypes: true })).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) rows.push(...(await fingerprint(file, base)));
    else if (entry.isFile()) {
      const bytes = await fs.readFile(file);
      rows.push({ path: path.relative(base, file), bytes: bytes.length, sha256: hash(bytes) });
    }
  }
  return rows;
}

await fs.mkdir(out, { recursive: true });
if (!publicMode) await fs.mkdir(cache, { recursive: true, mode: 0o700 });
const cert = path.join(cache, 'fixture-cert.pem'),
  key = path.join(cache, 'fixture-key.pem');
if (!publicMode)
  try {
    await fs.access(cert);
  } catch {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        key,
        '-out',
        cert,
        '-days',
        '30',
        '-subj',
        '/CN=localhost',
      ],
      { stdio: 'ignore' },
    );
    await fs.chmod(key, 0o600);
  }
if (!publicMode) {
  const buildFiles = await fingerprint(build);
  await fs.writeFile(
    path.join(out, 'build-fingerprint.json'),
    JSON.stringify({ sha256: hash(JSON.stringify(buildFiles)), files: buildFiles }, null, 2),
  );
}
let preparing = Boolean(args.prepare);
const misses = new Set();
const mime = (p) =>
  ({
    '.html': 'text/html; charset=utf-8',
    '.json': 'application/json',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.avif': 'image/avif',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
  })[path.extname(p)] || 'application/octet-stream';
async function fixture(url) {
  const id = hash(url),
    bodyPath = path.join(cache, `${id}.body`),
    metaPath = path.join(cache, `${id}.json`);
  try {
    const body = await fs.readFile(bodyPath),
      meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
    if (hash(body) !== meta.sha256 || body.length !== meta.bytes)
      throw new Error('Fixture integrity mismatch');
    return { body, ...meta };
  } catch (error) {
    if (error.message === 'Fixture integrity mismatch') throw error;
  }
  if (!preparing) {
    misses.add(safeURL(url));
    throw new Error('Missing fixed fixture');
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`Fixture HTTP ${response.status}: ${safeURL(url)}`);
  const body = Buffer.from(await response.arrayBuffer());
  const meta = {
    url: safeURL(url),
    sha256: hash(body),
    bytes: body.length,
    type: response.headers.get('content-type') || mime(new URL(url).pathname),
  };
  await fs.writeFile(bodyPath, body, { mode: 0o600 });
  await fs.writeFile(metaPath, JSON.stringify(meta), { mode: 0o600 });
  return { body, ...meta };
}
async function respond(req, res, secure = false) {
  try {
    const u = new URL(
      req.url.startsWith('http')
        ? req.url
        : `${secure ? 'https' : 'http'}://${req.headers.host}${req.url}`,
    );
    let body,
      type,
      immutable = false;
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') {
      const requested = path.resolve(build, `.${decodeURIComponent(u.pathname)}`);
      if (!requested.startsWith(build + path.sep) && requested !== build)
        throw new Error('Path outside build');
      let target = requested;
      try {
        if ((await fs.stat(target)).isDirectory()) target = path.join(target, 'index.html');
        body = await fs.readFile(target);
      } catch {
        if (u.pathname.startsWith('/media/')) {
          const f = await fixture(new URL(u.pathname + u.search, production).href);
          body = f.body;
          type = f.type;
        } else if (!path.extname(u.pathname)) {
          target = path.join(build, 'index.html');
          body = await fs.readFile(target);
        } else {
          res.writeHead(404);
          res.end('Missing build asset');
          return;
        }
      }
      type ||= mime(target);
      immutable = /\/(static|generated)\//.test(u.pathname);
    } else {
      const f = await fixture(u.href);
      body = f.body;
      type = f.type;
      immutable = true;
    }
    const headers = {
      'Content-Type': type,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      Vary: 'Accept-Encoding',
    };
    if (
      /javascript|json|text\/|svg/.test(type) &&
      /gzip/.test(req.headers['accept-encoding'] || '')
    ) {
      body = gzipSync(body);
      headers['Content-Encoding'] = 'gzip';
    }
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(body);
  } catch (error) {
    res.writeHead(502);
    res.end('Fixture unavailable');
    if (preparing) process.stderr.write(`${error.message}\n`);
  }
}
let tlsServer, proxy, origin, browser;
if (publicMode) {
  if (production.protocol !== 'https:' || production.username || production.password)
    throw new Error('Public mode requires credential-free HTTPS origin');
  origin = production.origin;
  browser = await chromium.launch({ headless: true });
} else {
  tlsServer = https.createServer(
    { key: await fs.readFile(key), cert: await fs.readFile(cert) },
    (q, s) => respond(q, s, true),
  );
  proxy = http.createServer((q, s) => respond(q, s));
  proxy.on('connect', (req, socket, head) => {
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head.length) socket.unshift(head);
    tlsServer.emit('connection', socket);
  });
  await new Promise((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${proxy.address().port}`;
  browser = await chromium.launch({
    headless: true,
    proxy: { server: origin, bypass: '<-loopback>' },
    args: ['--ignore-certificate-errors'],
  });
}
const publicMetadata = [];
async function metadata(file) {
  if (!publicMode) return JSON.parse(await fs.readFile(path.join(build, file), 'utf8'));
  const response = await fetch(new URL(file + '', origin + '/'), {
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw new Error(`Public metadata HTTP ${response.status}: ${file}`);
  const body = await response.text();
  publicMetadata.push({ path: file, bytes: Buffer.byteLength(body), sha256: hash(body) });
  return JSON.parse(body);
}
const buildManifest = await metadata('data/manifest.json');
const expectedHomePhotoCount = buildManifest.home.photoIds.length;
const expectedPreparedCoverCount = buildManifest.home.recentPostSlugs.filter(
  (slug) => buildManifest.posts.find((post) => post.slug === slug)?.coverImage,
).length;
const expectedScene = await metadata('data/carriage-scene.json');
const expectedMapPoints = await metadata('data/carriage.json');
if (publicMode)
  await fs.writeFile(
    path.join(out, 'public-metadata-fingerprint.json'),
    JSON.stringify(
      {
        origin,
        release: args.release || null,
        date: new Date().toISOString(),
        files: publicMetadata,
        posts: buildManifest.posts.length,
        photos: buildManifest.photos.length,
        objects: expectedScene.objects.length,
        mapPoints: expectedMapPoints.length,
      },
      null,
      2,
    ),
  );
const observed = createLoadingObserverScript({
  expectedObjectCount: expectedScene.objects.length,
  expectedMapPointIds: expectedMapPoints.map((point) => point.id),
});
async function context(throttled = !publicMode) {
  const ctx = await browser.newContext({
    viewport: profile.viewport,
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: !publicMode,
  });
  await ctx.addInitScript({ content: observed });
  const page = await ctx.newPage();
  page.setDefaultTimeout(timeout);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  if (throttled) {
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: profile.latency,
      downloadThroughput: profile.downloadThroughput,
      uploadThroughput: profile.uploadThroughput,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  return { ctx, page, cdp };
}
async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout });
  await page.waitForTimeout(1000);
  await page.waitForLoadState('networkidle', { timeout });
}
if (preparing) {
  const { ctx, page } = await context(false);
  for (const route of ['/', '/lab/carriage']) {
    await page.goto(origin + route, { waitUntil: 'domcontentloaded', timeout });
    await settle(page);
    if (route.includes('carriage'))
      await page.waitForFunction(() => window.__loading.allRoom !== null, { timeout });
  }
  await ctx.close();
  preparing = false;
  await fs.writeFile(
    path.join(out, 'fixture-preparation.json'),
    JSON.stringify(
      {
        date: new Date().toISOString(),
        build,
        origin: safeURL(production.href),
        note: 'Original response body bytes captured without query or cookies in metadata. No measurement performed during preparation.',
      },
      null,
      2,
    ),
  );
}
const results = [];
if (publicMode && args.resume) {
  for (let i = 1; i <= samples; i++)
    for (const [prefix, kind] of [
      ['home-cold', 'home'],
      ['home-warm', 'warm-home'],
      ['direct-cold', 'direct'],
      ['direct-warm', 'warm-direct'],
      ['spa-cold', 'spa'],
    ]) {
      const label = `${prefix}-${i}`,
        file = path.join(out, `${label}.json`);
      try {
        results.push(JSON.parse(await fs.readFile(file, 'utf8')));
        continue;
      } catch {}
      try {
        const diagnostic = JSON.parse(
            await fs.readFile(path.join(out, `${label}-failure.json`), 'utf8'),
          ),
          state = diagnostic.state || {},
          activation = state.activation || 0;
        let capturedRequests = [...requests.values()].map(finalizeBody);
        if (publicMode) capturedRequests = await publicBodies(page, capturedRequests);
        const failed = {
          label,
          kind,
          failedAttempt: true,
          failure: {
            name: 'TimeoutError',
            message: 'Original public attempt timed out; original diagnostic preserved',
            deadlineMs: 240000,
            networkAccountingUnavailable: true,
          },
          collectionHorizon: 'failure-partial',
          ...state,
          firstFrameMs: state.firstFrame == null ? null : state.firstFrame - activation,
          allRoomMs: state.allRoom == null ? null : state.allRoom - activation,
          encodedBodyBytes: null,
          criticalEncodedBodyBytes: null,
          requests: [],
          diagnostic,
        };
        results.push(failed);
        await fs.writeFile(file, JSON.stringify(failed, null, 2));
      } catch {}
    }
}

function network(cdp) {
  const requests = new Map();
  cdp.on('Network.requestWillBeSent', (e) => {
    if (!/^https?:/.test(e.request.url)) return;
    requests.set(e.requestId, {
      url: safeURL(e.request.url),
      type: e.type,
      start: e.timestamp,
      initiator: e.initiator.type,
      initiatorURL: safeURL(e.initiator.url || e.initiator.stack?.callFrames?.[0]?.url || ''),
      encodedBodyBytes: 0,
      decodedBodyBytes: 0,
      cache: false,
    });
  });
  cdp.on('Network.responseReceivedExtraInfo', (e) => {
    const r = requests.get(e.requestId);
    if (r) {
      r.networkStatus = e.statusCode;
      if (e.statusCode === 304) {
        r.revalidated = true;
        r.cache = true;
      }
    }
  });
  cdp.on('Network.responseReceived', (e) => {
    const r = requests.get(e.requestId);
    if (r) applyResponse(r, e.response);
  });
  cdp.on('Network.dataReceived', (e) => {
    const r = requests.get(e.requestId);
    if (r) {
      r.encodedBodyBytes += e.encodedDataLength;
      r.decodedBodyBytes += e.dataLength;
    }
  });
  cdp.on('Network.requestServedFromCache', (e) => {
    const r = requests.get(e.requestId);
    if (r) r.cache = true;
  });
  cdp.on('Network.loadingFinished', (e) => {
    const r = requests.get(e.requestId);
    if (r) {
      r.finish = e.timestamp;
      r.finishedEncodedDataLength = e.encodedDataLength;
    }
  });
  cdp.on('Network.loadingFailed', (e) => {
    const r = requests.get(e.requestId);
    if (r) r.failed = e.errorText;
  });
  return requests;
}
async function publicBodies(page, rows) {
  const timings = await page
    .evaluate(() =>
      [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
        .filter((e) => e.encodedBodySize > 0)
        .map((e) => {
          const u = new URL(e.name);
          return { url: u.origin + u.pathname, bytes: e.encodedBodySize };
        }),
    )
    .catch(() => []);
  return rows.map((row) => finalizePublicBody(row, timings));
}
async function capture(label, ctx, page, cdp, kind) {
  const requests = network(cdp);
  let activation;
  try {
    if (kind === 'spa') {
      await page.goto(origin, { waitUntil: 'domcontentloaded', timeout });
      const link = page.locator('a[href="/lab/carriage"]').first();
      await link.waitFor({ state: 'visible' });
      // Activate the real link without hover/focus dwell or an idle wait; click time is captured in-page.
      const box = await link.boundingBox();
      if (!box) throw new Error('Entry has no painted bounds');
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    } else if (kind.startsWith('warm'))
      await page.reload({ waitUntil: 'domcontentloaded', timeout });
    else
      await page.goto(origin + (kind === 'direct' ? '/lab/carriage' : ''), {
        waitUntil: 'domcontentloaded',
        timeout,
      });
    if (kind === 'direct' || kind === 'spa' || kind === 'warm-direct') {
      await page.waitForFunction(
        () =>
          window.__loading.allRoom !== null ||
          Boolean(
            document.querySelector(
              '.object-unavailable,.art-unavailable,.carriage-image-missing,.carriage-opening-error',
            ),
          ),
        null,
        { timeout },
      );
      if (await page.evaluate(() => window.__loading.allRoom === null))
        throw new Error('Initial artwork unavailable before full-room readiness');
    }

    if (kind !== 'spa') await settle(page);
    let homeVisual = null;
    if (kind === 'home' || kind === 'warm-home') {
      const evidence = await page.evaluate(async () => ({
        covers: [...document.querySelectorAll('.page-home .article-cover')].map((el) => ({
          width: el.getBoundingClientRect().width,
          height: el.getBoundingClientRect().height,
          cssAspectRatio: getComputedStyle(el).aspectRatio,
        })),
        photos: await Promise.all(
          [...document.querySelectorAll('.home-photo-strip img')].map(async (el) => ({
            complete: el.complete,
            naturalWidth: el.naturalWidth,
            naturalHeight: el.naturalHeight,
            decoded:
              el.complete && el.naturalWidth > 0
                ? await el.decode().then(
                    () => true,
                    () => false,
                  )
                : false,
          })),
        ),
      }));
      homeVisual = {
        ...evidence,
        expectedPhotoCount: expectedHomePhotoCount,
        expectedPreparedCoverCount,
        ...assessHomeVisuals({
          ...evidence,
          expectedPhotoCount: expectedHomePhotoCount,
          expectedPreparedCoverCount,
        }),
      };
    }
    const state = await page.evaluate(() => ({
      ...window.__loading,
      timeOrigin: performance.timeOrigin,
    }));
    activation = state.activation || 0;
    let raw = [...requests.values()].map(finalizeBody);
    if (publicMode) raw = await publicBodies(page, raw);
    // CDP monotonic timestamps are reconciled against navigationStart below, never epoch timestamps.
    const metrics = await cdp.send('Performance.getMetrics');
    const nav = metrics.metrics.find((m) => m.name === 'NavigationStart')?.value;
    const critical = raw.filter(
      (r) =>
        !/(scenery-(snow|sea)|blink)/.test(r.url) &&
        (!nav || r.start <= nav + (state.allRoom || 0) / 1000),
    );
    const result = {
      label,
      kind,
      collectionHorizon: kind === 'spa' ? 'full-initial-room-readiness' : 'settled-network-idle',
      homeVisual,
      ...state,
      firstFrameMs: state.firstFrame === null ? null : state.firstFrame - activation,
      allRoomMs: state.allRoom === null ? null : state.allRoom - activation,
      encodedBodyBytes: raw.reduce((n, r) => n + r.encodedBodyBytes, 0),
      criticalEncodedBodyBytes: critical.reduce((n, r) => n + r.encodedBodyBytes, 0),
      requests: raw,
    };
    results.push(result);
    await fs.writeFile(path.join(out, `${label}.json`), JSON.stringify(result, null, 2));
    console.log(
      `${label}: body=${result.encodedBodyBytes} LCP=${Math.round(state.lcp)} frame=${Math.round(result.firstFrameMs)} all=${Math.round(result.allRoomMs)}`,
    );
    cdp.removeAllListeners();
    return result;
  } catch (error) {
    let diagnostic;
    try {
      diagnostic = await page.evaluate(() => ({
        url: location.pathname,
        state: window.__loading,
        objects: document.querySelectorAll('.carriage-object').length,
        unavailable: document.querySelectorAll(
          '.object-unavailable,.art-unavailable,.carriage-image-missing',
        ).length,
        openingError: Boolean(document.querySelector('.carriage-opening-error')),
        unavailableLabels: [...document.querySelectorAll('.object-unavailable')].map((el) =>
          el.getAttribute('aria-label'),
        ),
      }));
    } catch {
      diagnostic = { state: {} };
    }
    try {
      await page.screenshot({ path: path.join(out, `${label}-failure.png`), timeout: 10000 });
    } catch {}
    const state = diagnostic.state || {},
      activation = state.activation || 0;
    let capturedRequests = [...requests.values()].map(finalizeBody);
    if (publicMode) capturedRequests = await publicBodies(page, capturedRequests);
    const failed = {
      label,
      kind,
      failedAttempt: true,
      failure: {
        name: error.name,
        message: String(error.message).replace(/https?:\/\/[^\s"'<>]+/g, (url) => safeURL(url)),
        deadlineMs: timeout,
      },
      collectionHorizon: 'failure-partial',
      ...state,
      firstFrameMs: state.firstFrame == null ? null : state.firstFrame - activation,
      allRoomMs: state.allRoom == null ? null : state.allRoom - activation,
      requests: capturedRequests,
      diagnostic,
    };
    failed.encodedBodyBytes = failed.requests.reduce((n, r) => n + r.encodedBodyBytes, 0);
    results.push(failed);
    await fs.writeFile(path.join(out, `${label}.json`), JSON.stringify(failed, null, 2));
    console.log(
      `${label}: FAILED ${failed.failure.message.split('\n')[0]} body-partial=${failed.encodedBodyBytes} frame=${failed.firstFrameMs} all=${failed.allRoomMs}`,
    );
    cdp.removeAllListeners();
    if (!publicMode) throw error;
    return failed;
  }
}
try {
  for (let i = 1; i <= samples; i++) {
    for (const kind of String(args.paths || 'home,direct,spa').split(',')) {
      const { ctx, page, cdp } = await context();
      await cdp.send('Performance.enable');
      const coldLabel = `${kind}-cold-${i}`,
        prior = results.find((r) => r.label === coldLabel);
      if (!prior) await capture(coldLabel, ctx, page, cdp, kind);
      if (kind === 'home' && !results.some((r) => r.label === `home-warm-${i}`)) {
        if (prior) await page.goto(origin, { waitUntil: 'domcontentloaded', timeout });
        await capture(`home-warm-${i}`, ctx, page, cdp, 'warm-home');
      }
      if (kind === 'direct' && !results.some((r) => r.label === `direct-warm-${i}`)) {
        if (prior)
          await page.goto(origin + '/lab/carriage', { waitUntil: 'domcontentloaded', timeout });
        await capture(`direct-warm-${i}`, ctx, page, cdp, 'warm-direct');
      }
      await ctx.close();
    }
  }
  const median = (a) => {
    const v = a.filter(Number.isFinite).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)] ?? null;
  };
  const group = (k) => results.filter((r) => r.kind === k);
  const summary = {
    schema: 1,
    date: new Date().toISOString(),
    chrome: browser.version(),
    mode: publicMode ? 'public' : 'controlled',
    origin: publicMode ? origin : undefined,
    release: args.release || undefined,
    build: publicMode ? undefined : build,
    profile,
    samples,
    caseDeadlineMs: timeout,
    fixtureMisses: publicMode ? undefined : [...misses],
    homeLCPMedianMs: median(group('home').map((r) => r.lcp)),
    directFirstFrameMedianMs: median(group('direct').map((r) => r.firstFrameMs)),
    spaFirstFrameMedianMs: median(group('spa').map((r) => r.firstFrameMs)),
    directAllRoomMedianMs: median(group('direct').map((r) => r.allRoomMs)),
    homeMaxBodyBytes: Math.max(...group('home').map((r) => r.encodedBodyBytes)),
    roomMaxCriticalBodyBytes: Math.max(...group('direct').map((r) => r.criticalEncodedBodyBytes)),
    maxCLS: Math.max(...results.map((r) => r.cls)),
  };
  summary.attemptedFiveSampleSet =
    samples === 5 &&
    ['home', 'direct', 'spa', 'warm-home', 'warm-direct'].every((kind) => group(kind).length === 5);
  summary.completeFiveSampleSet =
    summary.attemptedFiveSampleSet && results.every((r) => !r.failedAttempt);
  summary.attemptCounts = Object.fromEntries(
    ['home', 'direct', 'spa', 'warm-home', 'warm-direct'].map((kind) => [
      kind,
      {
        attempted: group(kind).length,
        successful: group(kind).filter((r) => !r.failedAttempt).length,
      },
    ]),
  );
  summary.failedAttempts = results
    .filter((r) => r.failedAttempt)
    .map((r) => ({ label: r.label, ...r.failure }));
  summary.metricMarkerCounts = {
    homeLCP: group('home').filter((r) => Number.isFinite(r.lcp)).length,
    directFirstFrame: group('direct').filter((r) => Number.isFinite(r.firstFrameMs)).length,
    spaFirstFrame: group('spa').filter((r) => Number.isFinite(r.firstFrameMs)).length,
    directAllRoom: group('direct').filter((r) => Number.isFinite(r.allRoomMs)).length,
  };
  summary.failedRequests = results.flatMap((r) =>
    r.requests
      .filter((q) => q.status >= 400 || (q.failed && q.failed !== 'net::ERR_ABORTED'))
      .map((q) => ({ label: r.label, url: q.url, status: q.status, failed: q.failed })),
  );
  summary.gates = {
    noFailedAttempts: !summary.failedAttempts.length,
    homeVisual: results
      .filter((r) => r.kind === 'home' || r.kind === 'warm-home')
      .every((r) => r.homeVisual?.pass),
    fiveSamples: summary.completeFiveSampleSet,
    noFailedRequests: !summary.failedRequests.length,
    homeBytes: Number.isFinite(summary.homeMaxBodyBytes) && summary.homeMaxBodyBytes <= 600000,
    roomBytes:
      Number.isFinite(summary.roomMaxCriticalBodyBytes) &&
      summary.roomMaxCriticalBodyBytes <= 1800000,
    homeLCP: Number.isFinite(summary.homeLCPMedianMs) && summary.homeLCPMedianMs <= 2500,
    directFrame:
      Number.isFinite(summary.directFirstFrameMedianMs) && summary.directFirstFrameMedianMs <= 3500,
    spaFrame:
      Number.isFinite(summary.spaFirstFrameMedianMs) && summary.spaFirstFrameMedianMs <= 3500,
    allRoom:
      Number.isFinite(summary.directAllRoomMedianMs) && summary.directAllRoomMedianMs <= 12000,
    cls: summary.maxCLS <= 0.1,
    noMissingFixtures: !misses.size,
  };
  if (publicMode) {
    for (const gate of ['homeLCP', 'directFrame', 'spaFrame', 'allRoom', 'noMissingFixtures'])
      delete summary.gates[gate];
    summary.timingGatePolicy =
      'Observational public timings only; controlled timing gates are not applied.';
    summary.unresolvedEncodedBodies = results.flatMap((r) =>
      r.requests
        .filter(
          (q) =>
            !q.cache &&
            q.finish &&
            q.decodedBodyBytes > 0 &&
            (q.encodedBodyBytes === 0 || q.bodyAccountingExact === false),
        )
        .map((q) => ({ label: r.label, url: q.url })),
    );
    summary.gates.completeByteAccounting =
      !summary.unresolvedEncodedBodies.length &&
      !summary.failedAttempts.some((r) => r.networkAccountingUnavailable);
    summary.protocols = [
      ...new Set(results.flatMap((r) => r.requests.map((q) => q.protocol).filter(Boolean))),
    ];
  }
  await fs.writeFile(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await browser.close();
  if (proxy) {
    proxy.closeAllConnections();
    await new Promise((r) => proxy.close(r));
    tlsServer.close();
  }
}

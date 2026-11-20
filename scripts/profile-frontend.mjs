import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from '@playwright/test';
import { createFrontendOrigin } from './lib/frontendOrigin.mjs';
import { installArticleReadinessObserver } from './lib/articleReadinessObserver.mjs';
import { articleBodyReady, expectedImagesVisible } from './lib/articleReadiness.mjs';
import { frontendScenarioNames } from './lib/frontendBudgets.mjs';
import { frontendCollection, isFrontendDependency } from './lib/frontendCollection.mjs';
import { frozenContent, fingerprintDirectory } from './lib/frontendContent.mjs';
import { createLoadingObserverScript } from './lib/loadingObserver.mjs';
import {
  applyResponse,
  finalizeBody,
  redactURL,
  assessHomeVisuals,
} from './lib/loadingMetrics.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...parts] = arg.replace(/^--/, '').split('=');
    return [key, parts.join('=') || true];
  }),
);
if (!args.build || !args.out)
  throw new Error('Required: --build=<production-build> --out=<new-private-output>');
const out = path.resolve(args.out),
  build = path.resolve(args.build);
const variants = args.candidate
  ? { baseline: build, candidate: path.resolve(args.candidate) }
  : { baseline: build };
const samples = Number(args.samples || 5),
  round = Number(args.round || 0);
if (!Number.isInteger(samples) || samples < 1 || !Number.isInteger(round) || round < 0 || round > 2)
  throw new Error('Invalid sample or round count');
// Never overwrite earlier attempts, including failures.
await fs.mkdir(out, { recursive: false });
for (const directory of args.candidate
  ? [path.join(out, 'baseline'), path.join(out, 'candidate')]
  : [])
  await fs.mkdir(directory);
const server = await createFrontendOrigin({
  build,
  cache: args.cache || 'output/performance/20261107/private-fixtures',
  prepare: Boolean(args.prepare),
});
const browser = await chromium.launch({
  headless: true,
  proxy: { server: server.origin, bypass: '<-loopback>' },
  args: ['--ignore-certificate-errors'],
});
const manifest = server.manifest;
const read = async (file) => JSON.parse(await fs.readFile(path.join(build, file), 'utf8'));
const scene = await read('data/carriage-scene.json'),
  points = await read('data/carriage.json');
const articles = await Promise.all(
  manifest.posts.map(async (p) => ({
    ...p,
    payload: await read(`data/posts/${encodeURIComponent(p.slug)}.json`),
  })),
);
const longest = [...articles].sort((a, b) => b.payload.html.length - a.payload.html.length)[0];
const covered = articles.find((p) => p.coverImage) || longest;
const lab = manifest.labTools.find((tool) => tool.kind === 'page');
if (!longest || !articles.some((p) => p.coverImage) || !lab || !manifest.photos.length)
  throw new Error('Frozen workload needs long/covered articles, a Markdown Lab page and photos');
const scenarios = [
  { name: 'home', route: '/', selector: '.page-home' },
  { name: 'archive', route: '/blog', selector: '.archive-toolbar' },
  ...[longest, covered].map((post, i) => ({
    name: i ? 'covered-article' : 'long-article',
    route: `/blog/${encodeURIComponent(post.slug)}`,
    post,
    selector: 'article.article',
  })),
  { name: 'photos', route: '/photos', selector: '.photo-grid' },
  { name: 'lab', route: '/lab', selector: '.lab-experiments, .tool-grid' },
  ...(lab
    ? [
        {
          name: 'lab-page',
          labId: lab.id,
          route: `/lab/${encodeURIComponent(lab.id)}`,
          selector: '.article-body',
        },
      ]
    : []),
  { name: 'about', route: '/about', selector: '.about-card' },
  { name: 'guestbook', route: '/guestbook', selector: '.guest-empty' },
  { name: 'carriage-direct', route: '/lab/carriage', room: true },
  { name: 'carriage-spa', route: '/', room: true, spa: true },
  { name: 'radio', route: '/lab/reading-radio', selector: '.radio-current-title' },
  { name: 'admin-login', route: '/plusplus7_admin_portal', selector: '.login-card button' },
  {
    name: 'admin-workspace',
    route: '/plusplus7_admin_portal',
    selector: '.post-editor textarea',
    auth: true,
  },
  {
    name: 'admin-photos',
    route: '/plusplus7_admin_portal',
    selector: '.media-panel',
    auth: true,
    photos: true,
  },
].filter((scenario) => frontendScenarioNames.includes(scenario.name));
const profiles = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  mobile: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
};
const results = [];
let variant = 'baseline';
const variantOut = () => (args.candidate ? path.join(out, variant) : out);
const checksum = (body) => crypto.createHash('sha256').update(body).digest('hex');
const measurementFiles = [
  new URL(import.meta.url),
  ...[
    'articleReadiness',
    'articleReadinessObserver',
    'frontendBudgets',
    'frontendCollection',
    'frontendOrigin',
    'frontendContent',
    'loadingMetrics',
    'loadingObserver',
  ].map((name) => new URL(`./lib/${name}.mjs`, import.meta.url)),
];
const metadata = {
  mode: args.prepare ? 'preparation' : 'controlled',
  collectionScope: 'frontend-loading-v1',
  node: process.version,
  chrome: browser.version(),
  round,
  samples,
  build,
  profiles,
  pairId: crypto.randomUUID(),
  paired: Boolean(args.candidate),
  network: args.prepare
    ? { latency: 0, download: null, upload: null, cpu: 1 }
    : { latency: 150, download: 200000, upload: 93750, cpu: 4 },
  scenarios: scenarios.map(({ post, ...s }) => ({ ...s, slug: post?.slug })),
  scriptHash: checksum(
    Buffer.concat(await Promise.all(measurementFiles.map((file) => fs.readFile(file)))),
  ),
  contentHash: (await frozenContent(build)).sha256,
  fixtureHash: (
    await fingerprintDirectory(
      args.cache || 'output/performance/20261107/private-fixtures',
      (file) => /\.(body|json)$/.test(file),
    )
  ).sha256,
};
const buildHashes = {};
for (const [name, variantBuild] of Object.entries(variants)) {
  buildHashes[name] = (await fingerprintDirectory(variantBuild)).sha256;
  if ((await frozenContent(variantBuild)).sha256 !== metadata.contentHash)
    throw new Error('Candidate data/media differ from frozen baseline workload');
  await fs.writeFile(
    path.join(args.candidate ? path.join(out, name) : out, 'environment.json'),
    JSON.stringify(
      { ...metadata, build: variantBuild, buildHash: buildHashes[name], variant: name },
      null,
      2,
    ),
  );
}

function network(cdp) {
  const rows = new Map();
  cdp.on('Network.requestWillBeSent', (e) => {
    if (/^https?:/.test(e.request.url))
      rows.set(e.requestId, {
        id: e.requestId,
        url: redactURL(e.request.url),
        type: e.type,
        start: e.timestamp,
        encodedBodyBytes: 0,
        decodedBodyBytes: 0,
        cache: false,
      });
  });
  cdp.on('Network.responseReceived', (e) => {
    const r = rows.get(e.requestId);
    if (r) {
      applyResponse(r, e.response);
      r.mimeType = e.response.mimeType;
    }
  });
  cdp.on('Network.requestServedFromCache', (e) => {
    const r = rows.get(e.requestId);
    if (r) r.cache = true;
  });
  cdp.on('Network.dataReceived', (e) => {
    const r = rows.get(e.requestId);
    if (r) {
      r.encodedBodyBytes += e.encodedDataLength;
      r.decodedBodyBytes += e.dataLength;
    }
  });
  cdp.on('Network.loadingFinished', (e) => {
    const r = rows.get(e.requestId);
    if (r) r.finish = e.timestamp;
  });
  cdp.on('Network.loadingFailed', (e) => {
    const r = rows.get(e.requestId);
    if (r) r.failed = e.errorText;
  });
  return () => [...rows.values()].map(finalizeBody);
}
async function ready(page, scenario, mobile) {
  if (scenario.photos) {
    await page.locator('.post-editor textarea').first().waitFor({ state: 'visible' });
    await page.getByRole('tab', { name: '摄影', exact: true }).click();
  }
  if (scenario.room) {
    if (mobile)
      await page.getByRole('button', { name: '关闭提示，继续体验', exact: true }).waitFor();
    else await page.waitForFunction(() => window.__loading.allRoom !== null);
  } else {
    // Locator retries back off to 500 ms, which quantizes fast warm-route measurements.
    await page.waitForFunction(
      (selector) => {
        const element = document.querySelector(selector);
        if (!element || getComputedStyle(element).visibility !== 'visible') return false;
        const { width, height } = element.getBoundingClientRect();
        return width > 0 && height > 0;
      },
      scenario.selector,
      { polling: 'raf' },
    );
  }
  if (scenario.auth) {
    await page.waitForFunction(
      ({ photos, count }) =>
        document.querySelectorAll(
          photos ? '.media-panel .metadata-row' : '.post-list-panel .admin-list-item',
        ).length === count,
      { photos: Boolean(scenario.photos), count: scenario.photos ? manifest.photos.length : 1 },
    );
  }
  if (scenario.post) {
    await page.waitForFunction(
      ({ code, html }) =>
        (0, eval)('(' + code + ')')(html, '#root article.article .article-body') &&
        !document.querySelector('[data-prerendered-article]'),
      { code: articleBodyReady.toString(), html: scenario.post.payload.html },
    );
  }
  const expectedImages =
    scenario.name === 'photos'
      ? [{ selector: '.photo-card img', count: manifest.photos.length }]
      : scenario.name === 'lab'
        ? [
            {
              selector: '.lab-experiment img, .tool-card img',
              count: manifest.labTools.filter((t) => t.enabled).length,
            },
          ]
        : scenario.name === 'lab-page'
          ? [{ selector: '.lab-detail-image', count: 1 }]
          : scenario.name === 'radio'
            ? [
                {
                  selector: '.radio-photo-window img',
                  count: manifest.photos.some((p) => p.published) ? 1 : 0,
                },
              ]
            : [];
  if (
    expectedImages.length &&
    !(await page.evaluate(({ code, selectors }) => (0, eval)('(' + code + ')')(selectors), {
      code: expectedImagesVisible.toString(),
      selectors: expectedImages,
    }))
  )
    throw new Error('Expected primary image hidden or missing');
  if (scenario.name === 'radio' && manifest.photos.some((p) => p.published)) {
    await page.locator('.radio-photo-window img').waitFor({ state: 'visible' });
    await page.locator('.radio-photo-window img').evaluate((image) => image.decode());
  }
  if (scenario.name === 'lab-page') {
    const tool = manifest.labTools.find((tool) => tool.id === scenario.labId);
    await page.waitForFunction(
      ({ code, html }) => (0, eval)('(' + code + ')')(html, '.lab-detail-page .article-body'),
      { code: articleBodyReady.toString(), html: tool.html },
    );
  }
  // LCP/article-cover imagery remains required; other image completeness has separate functional evidence.
  if (scenario.name === 'home' || scenario.post) {
    await page.waitForFunction(() =>
      [...document.images].every((el) => {
        const r = el.getBoundingClientRect(),
          s = getComputedStyle(el);
        return (
          r.width <= 0 ||
          r.height <= 0 ||
          r.top >= innerHeight ||
          r.bottom <= 0 ||
          s.visibility === 'hidden' ||
          (el.complete && el.naturalWidth > 0)
        );
      }),
    );
    await page.evaluate(async () => {
      await Promise.all(
        [...document.images]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.width > 0 &&
              r.height > 0 &&
              r.top < innerHeight &&
              r.bottom > 0 &&
              getComputedStyle(el).visibility !== 'hidden'
            );
          })
          .map((el) => el.decode()),
      );
    });
  }
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}
async function capture(ctx, page, scenario, profileName, attempt, warm = false) {
  const name = `${scenario.name}/${profileName}/${warm ? 'warm' : 'cold'}`,
    mobile = profileName === 'mobile';
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  if (!args.prepare) {
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: 200000,
      uploadThroughput: 93750,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  const rows = network(cdp),
    errors = [];
  const onError = (e) =>
    errors.push(String(e.message).replace(/https?:\/\/[^\s"'<>]+/g, redactURL));
  page.on('pageerror', onError);
  const result = {
    variant,
    scenario: name,
    attempt,
    round,
    timings: {},
    criticalBytes: 0,
    settledBytes: 0,
    cls: 0,
    complete: false,
    failures: errors,
  };
  const file = `${scenario.name}-${profileName}-${warm ? 'warm' : 'cold'}-${attempt}`;
  try {
    if (warm) await page.reload({ waitUntil: 'domcontentloaded' });
    else await page.goto(server.origin + scenario.route, { waitUntil: 'domcontentloaded' });
    if (scenario.spa) {
      const link = page.locator('a[href="/lab/carriage"]').first();
      await link.waitFor({ state: 'visible' });
      const box = await link.boundingBox();
      await page.evaluate(() => {
        window.__refactor.activation = performance.now();
      });
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    }
    await ready(page, scenario, mobile);
    const state = await page.evaluate(() => ({
      ...window.__loading,
      ...window.__refactor,
      now: performance.now(),
    }));
    const activation = state.activation || 0;
    result.timings.ready = state.now - activation;
    if (scenario.room && !mobile) {
      result.timings.firstFrame = state.firstFrame - activation;
      result.timings.fullRoom = state.allRoom - activation;
    }
    if (scenario.post) {
      result.timings.readable = state.readable;
      result.timings.enhanced = state.enhanced;
    }
    const atReadiness = rows(),
      criticalIds = new Set(atReadiness.map((row) => row.id));
    result.criticalBytes = frontendCollection(atReadiness).bytes;
    // Keep the existing Home thumbnail integrity guard; these are small prepared previews, not originals.
    if (scenario.name === 'home')
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.home-photo-strip img')].every(
          (image) => image.complete && image.naturalWidth > 0,
        ),
      );
    const deadline = Date.now() + 15000;
    let previous = '',
      quietSince = Date.now();
    while (true) {
      const current = frontendCollection(rows());
      if (current.active || current.signature !== previous) {
        quietSince = Date.now();
        previous = current.signature;
      }
      if (!current.active && Date.now() - quietSince >= 500) break;
      if (Date.now() > deadline)
        throw new Error('Frontend dependencies did not finish within the collection deadline');
      await page.waitForTimeout(100);
    }
    const final = await page.evaluate(async () => {
      const images = [...document.images].filter((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.top < innerHeight &&
          r.bottom > 0 &&
          s.visibility !== 'hidden'
        );
      });
      return {
        ...window.__loading,
        images: await Promise.all(
          images.map(async (el) => ({
            src: el.currentSrc,
            complete: el.complete,
            decoded:
              el.complete && el.naturalWidth > 0
                ? await el.decode().then(
                    () => true,
                    () => false,
                  )
                : false,
            naturalWidth: el.naturalWidth,
            naturalHeight: el.naturalHeight,
          })),
        ),
        body: document.querySelector('.article-body')?.innerHTML,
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
      };
    });
    result.cls = final.cls;
    if (scenario.name === 'home') {
      result.timings.lcp = final.lcp;
      result.homeVisual = assessHomeVisuals({
        ...final,
        expectedPhotoCount: manifest.home.photoIds.length,
        expectedPreparedCoverCount: manifest.home.recentPostSlugs.filter(
          (slug) => manifest.posts.find((p) => p.slug === slug)?.coverImage,
        ).length,
      });
      if (!result.homeVisual.pass) errors.push('home layout/decoding mismatch');
    }
    if ((scenario.name === 'home' || scenario.post) && final.images.some((image) => !image.decoded))
      errors.push('required first-screen image decode failed');
    const integrity = await page
      .evaluate(
        ({ name, post, model, labId }) => {
          const count = (selector) => document.querySelectorAll(selector).length;
          const require = (ok, message) => {
            if (!ok) throw new Error(message);
          };
          const links = (selector) =>
            [...document.querySelectorAll(selector)].map((el) => el.getAttribute('href'));
          const canonical = (body, omitCopies = false) => {
            const text = (root) => {
              const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
              let result = '',
                node;
              while ((node = walker.nextNode()))
                if (!omitCopies || !node.parentElement?.closest('.code-copy-button'))
                  result += node.textContent;
              return result;
            };
            return JSON.stringify({
              text: text(body),
              structure: [
                ...body.querySelectorAll('h1,h2,h3,h4,h5,h6,img,a,pre,code,table,tr,td,th'),
              ]
                .filter((node) => !omitCopies || !node.closest('.code-copy-button'))
                .map((node) => [
                  node.tagName,
                  node.getAttribute('id'),
                  node.getAttribute('src'),
                  node.getAttribute('href'),
                  node.tagName === 'IMG' ? '' : text(node),
                ]),
            });
          };
          if (post) {
            const expected = document.createElement('template');
            expected.innerHTML = post.payload.html;
            const actual = document.querySelector('#root article.article .article-body');
            require(actual &&
              count('#root article.article .article-body') ===
                1, 'missing/duplicate interactive article');
            require(canonical(actual, true) ===
              canonical(
                expected.content,
              ), 'article text/media/structure differs from frozen payload');
            require(document.querySelector('article.article h1')?.textContent ===
              post.title, 'article title mismatch');
          }
          if (name === 'home')
            require(JSON.stringify(links('.home-writing-layout .post-title-link')) ===
              JSON.stringify(
                model.home.recentPostSlugs.map((slug) => '/blog/' + slug),
              ), 'home writing identities differ');
          if (name === 'archive')
            require(JSON.stringify(links('.post-list .post-title-link')) ===
              JSON.stringify(
                model.posts.map((p) => '/blog/' + p.slug),
              ), 'archive identities differ');
          const verifyImage = (image, decode) => {
            if (!image) return false;
            const rect = image.getBoundingClientRect();
            if (!rect.width || !rect.height) return false;
            for (let node = image; node; node = node.parentElement) {
              const style = getComputedStyle(node);
              if (
                style.display === 'none' ||
                style.visibility === 'hidden' ||
                Number(style.opacity) === 0
              )
                return false;
            }
            return !decode || (image.complete && image.naturalWidth > 0);
          };
          if (name === 'photos') {
            require([...document.querySelectorAll('.photo-card img')].every((image) =>
              verifyImage(image, false),
            ), 'expected gallery image hidden');
            const currentGallery = Boolean(document.querySelector('.photo-card-caption'));
            const actual = [...document.querySelectorAll('.photo-card img')].map((image) => {
              const card = image.closest('.photo-card');
              return currentGallery
                ? [
                    card.querySelector('a').id,
                    card.querySelector('strong').textContent,
                    image.getAttribute('src'),
                  ]
                : [image.alt, image.getAttribute('src')];
            });
            const expected = model.photos
              .filter((photo) => photo.published)
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((photo) =>
                currentGallery
                  ? [`photo-${photo.id}`, photo.title, photo.thumbnailUrl || photo.imageUrl]
                  : [photo.title, photo.thumbnailUrl || photo.imageUrl],
              );
            require(currentGallery
              ? JSON.stringify(actual.sort()) === JSON.stringify(expected.sort())
              : JSON.stringify(actual) ===
                  JSON.stringify(expected), 'photo identities/sources differ');
          }
          if (name === 'lab') {
            const actual = links('.lab-experiment, .tool-card');
            const expected = model.labTools
              .filter((tool) => tool.enabled)
              .map((tool) =>
                tool.kind === 'external'
                  ? tool.url
                  : tool.kind === 'internal'
                    ? tool.route
                    : '/lab/' + encodeURIComponent(tool.id),
              );
            require(JSON.stringify(actual) ===
              JSON.stringify(expected), 'Lab identities/destinations differ');
          }
          if (name === 'lab-page') {
            const tool = model.labTools.find((tool) => tool.id === labId),
              expected = document.createElement('template');
            expected.innerHTML = tool.html;
            require(canonical(document.querySelector('.lab-detail-page .article-body')) ===
              canonical(expected.content), 'Lab page body differs');
          }
          if (name === 'about') {
            require(document.querySelector('.about-card h2')?.textContent ===
              model.about.heading, 'about heading missing');
            require(document.querySelector('.about-card > p')?.textContent ===
              model.about.intro, 'about introduction missing');
            require(JSON.stringify(
              [...document.querySelectorAll('.resume-list dt,.resume-list dd')].map(
                (el) => el.textContent,
              ),
            ) ===
              JSON.stringify(
                model.about.sections.flatMap((section) => [section.term, section.description]),
              ), 'about sections differ');
          }
          if (name === 'radio') {
            require(count('.radio-catalog button') ===
              model.posts.length +
                model.photos.filter((p) => p.published).length, 'radio catalog incomplete');
            require(count('.radio-itinerary li') > 0 &&
              count('.radio-reading-actions button') >= 4, 'radio controls unavailable');
            const photo = [...model.photos]
              .filter((p) => p.published)
              .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))[0];
            require(!photo ||
              verifyImage(
                document.querySelector('.radio-photo-window img'),
                true,
              ), 'current radio photo hidden, missing or undecoded');
            require(!photo ||
              document.querySelector('.radio-current-title')?.textContent ===
                photo.title, 'radio current item mismatch');
          }
          if (name === 'admin-login')
            require(Boolean(document.querySelector('.login-card input[type=password]')) &&
              !document.querySelector('.login-card button').disabled, 'login controls unavailable');
          if (name === 'admin-workspace')
            require(count('.post-editor input') >= 4 &&
              count('.post-list-panel .admin-list-item') === 1 &&
              !document.querySelector('.post-editor button')
                .disabled, 'owner data/editor incomplete');
          if (name === 'admin-photos')
            require(count('.media-panel .metadata-row') === model.photos.length &&
              Boolean(
                document.querySelector('.media-panel input[type=file]'),
              ), 'owner photos incomplete');
          return true;
        },
        { name: scenario.name, post: scenario.post, model: manifest, labId: scenario.labId },
      )
      .catch((error) => {
        errors.push(error.message);
        return false;
      });
    result.integrity = integrity;
    result.images = final.images.map(({ src, ...image }) => ({ ...image, src: redactURL(src) }));
    result.requests = rows();
    result.settledBytes = frontendCollection(result.requests).bytes;
    result.wholePageObservedBytes = result.requests.reduce((n, r) => n + r.encodedBodyBytes, 0);
    result.excludedObservedBytes = result.wholePageObservedBytes - result.settledBytes;
    result.transferScope = 'frontend-dependencies';
    result.backgroundFailures = [];
    result.criticalDependencyBytes = result.requests
      .filter((row) => criticalIds.has(row.id) && !/(scenery-(snow|sea)|blink)/.test(row.url))
      .reduce((n, r) => n + r.encodedBodyBytes, 0);
    for (const row of result.requests) {
      if (row.status >= 400 || row.failed) {
        const message = `${row.status || row.failed} ${row.url}`;
        if (isFrontendDependency(row) || result.images.some((image) => image.src === row.url))
          errors.push(message);
        else result.backgroundFailures.push(message);
      }
    }
    result.complete = errors.length === 0;
    if (attempt === 0) await page.screenshot({ path: path.join(variantOut(), `${file}.png`) });
  } catch (error) {
    errors.push(String(error.message).replace(/https?:\/\/[^\s"'<>]+/g, redactURL));
    result.requests = rows();
    await page
      .screenshot({ path: path.join(variantOut(), `${file}-failure.png`), timeout: 10000 })
      .catch(() => {});
  } finally {
    page.off('pageerror', onError);
    await cdp.detach();
  }
  results.push(result);
  await fs.writeFile(path.join(variantOut(), `${file}.json`), JSON.stringify(result, null, 2));
  console.log(
    `${variant} ${name} #${attempt}: ${result.complete ? 'OK' : 'FAILED'} ${JSON.stringify(result.timings)} bytes=${result.settledBytes}${errors.length ? ' ' + errors.join('; ').slice(0, 250) : ''}`,
  );
}
try {
  for (const [profileName, profile] of Object.entries(profiles)) {
    if (args.profile && args.profile !== profileName) continue;
    for (const scenario of scenarios) {
      if (args.paths && !String(args.paths).split(',').includes(scenario.name)) continue;
      for (let attempt = 0; attempt < samples; attempt++) {
        const ordered = Object.entries(variants);
        if ((attempt + round) % 2 === 1) ordered.reverse();
        for (const [name, variantBuild] of ordered) {
          variant = name;
          server.selectBuild(variantBuild);
          server.reset();
          if (scenario.auth) server.authenticate();
          const ctx = await browser.newContext({ ...profile, ignoreHTTPSErrors: true });
          await ctx.addInitScript({
            content: createLoadingObserverScript({
              expectedObjectCount: scene.objects.length,
              expectedMapPointIds: points.map((p) => p.id),
            }),
          });
          await ctx.addInitScript(installArticleReadinessObserver, {
            checkerSource: articleBodyReady.toString(),
            html: scenario.post?.payload.html,
          });
          const page = await ctx.newPage();
          page.setDefaultTimeout(60000);
          await capture(ctx, page, scenario, profileName, attempt);
          // SPA cold activation is distinct; warm reload targets the resulting direct address.
          await capture(ctx, page, { ...scenario, spa: false }, profileName, attempt, true);
          await ctx.close();
        }
      }
    }
  }
} finally {
  for (const name of Object.keys(variants))
    await fs.writeFile(
      path.join(args.candidate ? path.join(out, name) : out, 'samples.json'),
      JSON.stringify(
        results.filter((row) => row.variant === name),
        null,
        2,
      ),
    );
  await fs.writeFile(
    path.join(out, 'fixture-misses.json'),
    JSON.stringify([...server.misses], null, 2),
  );
  await fs.writeFile(
    path.join(out, 'browser-background.json'),
    JSON.stringify([...server.browserBackground], null, 2),
  );
  await browser.close();
  await server.close();
}
if (results.some((row) => !row.complete) || server.misses.size) process.exitCode = 1;
if (!args.prepare) {
  const fixtureHash = (
    await fingerprintDirectory(
      args.cache || 'output/performance/20261107/private-fixtures',
      (file) => /\.(body|json)$/.test(file),
    )
  ).sha256;
  for (const [name, root] of Object.entries(variants))
    if (
      (await fingerprintDirectory(root)).sha256 !== buildHashes[name] ||
      fixtureHash !== metadata.fixtureHash
    )
      throw new Error('Frozen build or media fixtures changed during measurement');
  for (const name of Object.keys(variants)) {
    const file = path.join(args.candidate ? path.join(out, name) : out, 'environment.json');
    const env = JSON.parse(await fs.readFile(file, 'utf8'));
    await fs.writeFile(file, JSON.stringify({ ...env, frozenVerified: true }, null, 2));
  }
}

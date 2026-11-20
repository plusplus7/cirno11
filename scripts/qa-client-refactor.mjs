import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { createFrontendOrigin } from './lib/frontendOrigin.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, '').split('=');
    return [key, value.join('=') || true];
  }),
);
const out = path.resolve(args.out || 'output/client-refactor');
await fs.mkdir(out, { recursive: true });
const server = await createFrontendOrigin({
  build: args.build || 'dist',
  cache: args.cache || 'output/performance/20261107/private-fixtures',
});
const browser = await chromium.launch({
  headless: true,
  proxy: { server: server.origin, bypass: '<-loopback>' },
  args: ['--ignore-certificate-errors'],
});
const data = server.manifest,
  post = data.posts[0];
const styleProperties = [
  'display',
  'position',
  'width',
  'height',
  'max-width',
  'min-width',
  'padding',
  'margin',
  'font-family',
  'font-size',
  'font-weight',
  'line-height',
  'letter-spacing',
  'color',
  'background-color',
  'border-top',
  'border-radius',
  'grid-template-columns',
  'gap',
  'overflow',
  'overflow-x',
  'outline-style',
  'box-shadow',
  'align-items',
  'flex-direction',
];
const cases = [
  ['home', '/'],
  ['archive', '/blog'],
  ['article', '/blog/' + encodeURIComponent(post.slug)],
  ['photos', '/photos'],
  ['lab', '/lab'],
  ['about', '/about'],
  ['guestbook', '/guestbook'],
  ['login', '/plusplus7_admin_portal'],
  ['owner', '/plusplus7_admin_portal'],
  ['owner-photos', '/plusplus7_admin_portal'],
  ['owner-guestbook', '/plusplus7_admin_portal'],
];
const snapshots = [],
  differences = [];
let interactionPass = false;
async function settle(page) {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(450);
}
async function open(page, name, route) {
  server.reset();
  if (name.startsWith('owner')) server.authenticate();
  await page.goto(server.origin + route, { waitUntil: 'domcontentloaded' });
  await settle(page);
  if (name === 'owner-photos') {
    await page.getByRole('tab', { name: '摄影', exact: true }).click();
    await settle(page);
  }
  if (name === 'owner-guestbook') {
    await page.getByRole('tab', { name: '留言管理', exact: true }).click();
    await settle(page);
  }
}
async function snapshot(page) {
  return page.evaluate(
    (properties) =>
      [...document.querySelectorAll('#root *')]
        .filter(
          (el) =>
            !['SCRIPT', 'STYLE', 'SVG', 'PATH'].includes(el.tagName) &&
            el.getBoundingClientRect().width > 0 &&
            el.getBoundingClientRect().height > 0,
        )
        .map((el) => {
          const s = getComputedStyle(el);
          return {
            tag: el.tagName,
            cls: el.className,
            style: Object.fromEntries(properties.map((key) => [key, s.getPropertyValue(key)])),
          };
        }),
    styleProperties,
  );
}
try {
  for (const width of args['interactions-only']
    ? []
    : args.widths
      ? String(args.widths).split(',').map(Number)
      : [1440, 768, 390])
    for (const zoom of [1, 2]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        ignoreHTTPSErrors: true,
        reducedMotion: 'reduce',
      });
      await context.addInitScript((zoom) => {
        document.addEventListener('DOMContentLoaded', () => {
          document.documentElement.style.zoom = String(zoom);
        });
      }, zoom);
      const page = await context.newPage();
      page.setDefaultTimeout(90000);
      for (const [name, route] of cases) {
        const record = { name, width, zoom };
        if (args.baseline) {
          server.selectBuild(args.baseline);
          await open(page, name, route);
          record.baseline = await snapshot(page);
        }
        server.selectBuild(args.build || 'dist');
        await open(page, name, route);
        record.candidate = await snapshot(page);
        if (args.baseline && JSON.stringify(record.baseline) !== JSON.stringify(record.candidate)) {
          const delta = [];
          const count = Math.max(record.baseline.length, record.candidate.length);
          for (let i = 0; i < count; i++)
            if (JSON.stringify(record.baseline[i]) !== JSON.stringify(record.candidate[i]))
              delta.push({ index: i, before: record.baseline[i], after: record.candidate[i] });
          differences.push({
            name,
            width,
            zoom,
            beforeCount: record.baseline.length,
            afterCount: record.candidate.length,
            delta: delta.slice(0, 40),
          });
        }
        await page.screenshot({ path: path.join(out, `${name}-${width}-zoom${zoom}.png`) });
        snapshots.push({ name, width, zoom, elements: record.candidate.length });
        console.log(`styles ${name} ${width} zoom${zoom}: ${record.candidate.length} elements`);
      }
      await context.close();
    }
  server.selectBuild(args.build || 'dist');
  const publicContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ignoreHTTPSErrors: true,
    reducedMotion: 'reduce',
  });
  const publicPage = await publicContext.newPage();
  publicPage.setDefaultTimeout(15000);
  let pendingArticle;
  await publicPage.route('**/data/posts/**', (route) => {
    pendingArticle = route;
  });
  await publicPage.goto(server.origin + '/blog/' + encodeURIComponent(post.slug), {
    waitUntil: 'domcontentloaded',
  });
  await expect(publicPage.locator('[data-prerendered-article] .article-body')).not.toBeEmpty();
  await expect(publicPage.locator('#root article.article .article-body')).toHaveCount(0);
  await expect.poll(() => Boolean(pendingArticle)).toBe(true);
  await pendingArticle.continue();
  await expect(publicPage.locator('[data-prerendered-article]')).toHaveCount(0);
  await expect(publicPage.locator('#root article.article .article-body')).toHaveCount(1);
  await publicPage.unroute('**/data/posts/**');
  await publicPage.goto(server.origin + '/blog');
  await publicPage.evaluate(() => {
    window.__qaDocument = 'same';
  });
  await publicPage.locator('.post-list .post-title-link').first().click();
  await expect(publicPage).toHaveURL(new RegExp('/blog/'));
  if ((await publicPage.evaluate(() => window.__qaDocument)) !== 'same')
    throw new Error('Ordinary internal link reloaded the document');
  await publicPage.goBack();
  await expect(publicPage.locator('.archive-toolbar')).toBeVisible();
  await publicPage.goForward();
  await expect(publicPage.locator('#root article.article .article-body')).toHaveCount(1);
  const archiveLink = publicPage.locator('.site-nav a[href="/blog"]');
  const popup = publicContext.waitForEvent('page');
  await archiveLink.click({ modifiers: ['ControlOrMeta'] });
  const opened = await popup;
  await expect(opened).toHaveURL(/\/blog$/);
  await opened.close();
  await publicPage.route('**/data/posts/**', (route) => route.abort());
  await publicPage.goto(server.origin + '/blog/' + encodeURIComponent(post.slug), {
    waitUntil: 'domcontentloaded',
  });
  await publicPage.waitForTimeout(500);
  await expect(publicPage.locator('[data-prerendered-article] .article-body')).not.toBeEmpty();
  await expect(publicPage.locator('#root article.article .article-body')).toHaveCount(0);
  await publicPage.unroute('**/data/posts/**');
  await publicPage.goto(server.origin + '/blog');
  await publicPage.getByRole('button', { name: '搜索文章', exact: true }).click();
  await publicPage.getByLabel('搜索标题、标签和正文').fill('Kailash');
  await publicPage.getByRole('button', { name: '搜索', exact: true }).click();
  await expect(publicPage).toHaveURL(/q=Kailash/);
  await expect(publicPage.getByLabel('搜索标题、标签和正文')).toHaveValue('Kailash');
  await publicPage.getByRole('button', { name: '清除', exact: true }).click();
  await expect(publicPage).not.toHaveURL(/q=/);
  await publicPage.goBack();
  await expect(publicPage.getByLabel('搜索标题、标签和正文')).toHaveValue('Kailash');
  await publicPage.goto(server.origin + '/photos');
  await expect(publicPage.locator('.photo-card')).toHaveCount(data.photos.length);
  await publicPage.locator('.photo-card-button').first().click();
  await expect(publicPage.getByRole('dialog')).toBeVisible();
  await publicPage.getByRole('button', { name: '关闭照片', exact: true }).click();
  await expect(publicPage.getByRole('dialog')).toHaveCount(0);
  await publicPage.goto(server.origin + '/lab/nonexistent-refactor-probe');
  await expect(
    publicPage.getByRole('heading', { name: '页面不在杂物间', exact: true }),
  ).toBeVisible();
  await publicPage.goto(server.origin + '/lab');
  await publicPage.evaluate(() => (window.__qaDocument = 'old-lab-document'));
  const game = publicPage.locator('a[href*="mysterious_space"]').first();
  await game.click();
  await publicPage.waitForLoadState('domcontentloaded');
  await expect(publicPage).toHaveURL(/mysterious_space/);
  if ((await publicPage.evaluate(() => window.__qaDocument)) === 'old-lab-document')
    throw new Error('Standalone game was intercepted by SPA');
  await publicContext.close();
  console.log(
    'article static handoff/failure, one readable body, SPA, Back/Forward and native modified-link behavior passed',
  );
  server.authenticate();
  const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      ignoreHTTPSErrors: true,
      reducedMotion: 'reduce',
    }),
    page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('dialog', (dialog) => dialog.accept());
  await page.route('**/api/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (request.method() === 'GET') return route.continue();
    if (url.pathname === '/api/photos/azure') {
      const value = request.postDataJSON();
      if (value.url.includes('reject'))
        return route.fulfill({
          status: 400,
          json: {
            ok: false,
            error: { code: 'PHOTO_SOURCE_INVALID', message: 'fixture source rejected' },
          },
        });
      return route.fulfill({
        json: {
          ok: true,
          data: {
            id: value.id || 'azure-refactor-probe',
            imageUrl: value.url,
            thumbnailUrl: data.photos[0].thumbnailUrl,
            thumbnailPath: 'fixture.webp',
            expiresAt: '2030-01-01T00:00:00Z',
            sourceLabel: 'refactor.blob.core.windows.net/photos/probe.jpg',
            reusedThumbnail: Boolean(value.id),
          },
        },
      });
    }
    if (url.pathname === '/api/preview/markdown') {
      const body = request.postDataJSON().markdown;
      return route.fulfill({
        json: {
          ok: true,
          data: {
            html: `<p>${body.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</p>`,
          },
        },
      });
    }
    if (
      request.method() === 'PUT' &&
      ['/api/photos', '/api/lab', '/api/friend-links'].includes(url.pathname)
    ) {
      const data = request.postDataJSON();
      const headers =
        url.pathname === '/api/lab'
          ? {
              'Lab-Revision': `"${createHash('sha256').update(JSON.stringify(data)).digest('hex')}"`,
            }
          : undefined;
      return route.fulfill({ headers, json: { ok: true, data } });
    }
    if (url.pathname === '/api/posts' || url.pathname.startsWith('/api/posts/'))
      return route.fulfill({ json: { ok: true, data: request.postDataJSON() } });
    return route.continue();
  });
  const metadataUrl = /\/api\/(?:about|publish)$/;
  let releaseMetadata;
  const metadataHeld = new Promise((resolve) => {
    releaseMetadata = resolve;
  });
  await page.route(metadataUrl, async (route) => {
    await metadataHeld;
    if (new URL(route.request().url()).pathname === '/api/about') {
      return route.fulfill({
        status: 503,
        json: {
          ok: false,
          error: { code: 'FIXTURE_UNAVAILABLE', message: 'Fixture about failed' },
        },
      });
    }
    return route.continue();
  });
  try {
    await Promise.all([
      page.waitForRequest('**/api/about'),
      page.waitForRequest('**/api/publish'),
      page.goto(server.origin + '/plusplus7_admin_portal'),
    ]);
    await expect(page.locator('.post-editor')).toBeVisible();
    await expect(page.locator('.load-post').first()).toContainText('Frozen owner draft');
  } finally {
    releaseMetadata();
  }
  await expect(page.locator('.admin-operation-error')).toContainText('Fixture about failed');
  await expect(page.locator('.load-post').first()).toContainText('Frozen owner draft');
  await page.unroute(metadataUrl);
  const title = page.locator('.post-editor').getByLabel('标题', { exact: true });
  await title.fill('Refactor retained draft');
  const body = page.locator('.post-editor .markdown-input');
  await body.fill('Refactor preview probe');
  await expect(page.locator('.preview')).toContainText('Refactor preview probe');
  page.removeAllListeners('dialog');
  const cancelled = page.waitForEvent('dialog');
  const selecting = page.locator('.load-post').first().click();
  const warning = await cancelled;
  if (!warning.message().includes('尚未保存')) throw new Error('Missing unsaved draft warning');
  await warning.dismiss();
  await selecting;
  await expect(title).toHaveValue('Refactor retained draft');
  const accepted = page.waitForEvent('dialog');
  const reselecting = page.locator('.load-post').first().click();
  await (await accepted).accept();
  await reselecting;
  await expect(title).toHaveValue('Frozen owner draft');
  await title.fill('Refactor retained draft');
  await body.fill('Refactor preview probe');
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('tab', { name: '摄影', exact: true }).click();
  await page.getByLabel('照片标题', { exact: true }).fill('Photo field probe');
  await expect(page.getByLabel('照片标题', { exact: true })).toHaveValue('Photo field probe');
  await page.route('https://refactor.blob.core.windows.net/**', (route) =>
    route.fulfill({
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1ioAAAAASUVORK5CYII=',
        'base64',
      ),
      contentType: 'image/png',
    }),
  );
  await page.getByRole('button', { name: 'Azure SAS', exact: true }).click();
  await page.getByLabel('照片标题', { exact: true }).fill('Azure refactor probe');
  const azure = page.locator('.media-panel textarea[aria-describedby="azure-photo-help"]');
  const sas =
    'https://refactor.blob.core.windows.net/photos/probe.jpg?sr=b&sp=r&spr=https&se=2030-01-01T00:00:00Z&sig=';
  await azure.fill(sas + 'reject');
  await page.getByRole('button', { name: '添加 Azure 照片', exact: true }).click();
  await expect(page.locator('.media-panel [role=alert]')).toContainText('fixture source rejected');
  await azure.fill(sas + 'fixture');
  await page.getByRole('button', { name: '添加 Azure 照片', exact: true }).click();
  const azureRow = page
    .locator('.media-panel .metadata-row')
    .filter({ hasText: 'Azure refactor probe' });
  await expect(azureRow).toHaveCount(1);
  await expect(page.locator('.media-panel .metadata-row')).toHaveCount(data.photos.length + 1);
  await azureRow.getByRole('button', { name: '编辑', exact: true }).click();
  await azure.fill(sas + 'rotated');
  await page.getByRole('button', { name: '保存 Azure 链接', exact: true }).click();
  await expect(azureRow).toHaveCount(1);
  await expect(page.locator('.media-panel .metadata-row')).toHaveCount(data.photos.length + 1);
  await azureRow.getByRole('button', { name: '删除', exact: true }).click();
  await expect(azureRow).toHaveCount(0);
  await expect(page.locator('.media-panel .metadata-row')).toHaveCount(data.photos.length);
  await page.getByRole('tab', { name: '文章', exact: true }).click();
  await expect(title).toHaveValue('Refactor retained draft');
  await expect(body).toHaveValue('Refactor preview probe');
  await page.getByRole('button', { name: '隐藏文章库', exact: true }).click();
  await expect(page.locator('.post-list-panel')).toHaveCount(0);
  await page.getByRole('button', { name: /显示文章库/ }).click();
  await expect(page.locator('.post-list-panel')).toBeVisible();
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '草稿已保存' })).toBeVisible();
  await page.getByRole('tab', { name: '杂物间', exact: true }).click();
  await page.getByLabel('名称', { exact: true }).fill('Lab field probe');
  await expect(page.getByLabel('名称', { exact: true })).toHaveValue('Lab field probe');
  await page.getByLabel('图片 URL', { exact: true }).fill(data.photos[0].thumbnailUrl);
  await page.getByPlaceholder('显示在标题下方的简短说明').fill('Refactor Lab description');
  await page.getByLabel('外部 URL', { exact: true }).fill('https://example.com/refactor');
  await page.getByRole('button', { name: '新增入口', exact: true }).click();
  const labRow = page.locator('.lab-manager .metadata-row').filter({ hasText: 'Lab field probe' });
  await expect(labRow).toHaveCount(1);
  await labRow.getByRole('button', { name: '编辑', exact: true }).click();
  await page.getByLabel('名称', { exact: true }).fill('Lab edited probe');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  const editedLab = page
    .locator('.lab-manager .metadata-row')
    .filter({ hasText: 'Lab edited probe' });
  await expect(editedLab).toHaveCount(1);
  await editedLab.getByRole('button', { name: '删除', exact: true }).click();
  await expect(editedLab).toHaveCount(0);
  await page.getByRole('tab', { name: '旅行地图', exact: true }).click();
  await page.getByRole('button', { name: '新增内容地点', exact: true }).click();
  const place = page.getByPlaceholder('如：云南·德钦·雨崩村');
  await place.fill('Unsaved map probe');
  await page.getByRole('tab', { name: '杂物间', exact: true }).click();
  await page.getByRole('tab', { name: '旅行地图', exact: true }).click();
  await expect(place).toHaveValue('Unsaved map probe');
  await page.getByRole('tab', { name: '友情链接', exact: true }).click();
  await page.getByLabel('显示名', { exact: true }).fill('Friend field probe');
  await expect(page.getByLabel('显示名', { exact: true })).toHaveValue('Friend field probe');
  await page.getByLabel('头像图标 URL', { exact: true }).fill(data.photos[0].thumbnailUrl);
  await page.getByLabel('链接 URL', { exact: true }).fill('https://example.com/refactor');
  await page.getByRole('button', { name: '新增友链', exact: true }).click();
  const friend = page
    .locator('.friend-link-manager .metadata-row')
    .filter({ hasText: 'Friend field probe' });
  await expect(friend).toHaveCount(1);
  await friend.getByRole('button', { name: '删除', exact: true }).click();
  await expect(friend).toHaveCount(0);
  let publishReads = 0;
  await page.route('**/api/publish', (route) =>
    route.fulfill({ json: { ok: true, data: { state: 'pending', id: 'fixture-publish' } } }),
  );
  await page.route('**/api/releases', (route) =>
    route.fulfill({
      json: {
        ok: true,
        data: {
          job: {
            state: publishReads++ ? 'succeeded' : 'pending',
            id: 'fixture-publish',
            log: 'Fixture release verified',
          },
          releases: [],
        },
      },
    }),
  );
  await page.getByRole('tab', { name: '发布', exact: true }).click();
  await page.getByRole('button', { name: '开始构建公开站点', exact: true }).click();
  await expect(page.locator('.status-pill')).toContainText('成功');
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
  server.authenticate();
  await page.goto(server.origin + '/plusplus7_admin_portal');
  await expect(page.locator('.post-editor')).toBeVisible();
  await page.route('**/api/guestbook-admin/**', (route) =>
    route.fulfill({
      status: 401,
      json: { ok: false, error: { code: 'UNAUTHENTICATED', message: 'fixture session expired' } },
    }),
  );
  await page.getByRole('tab', { name: '留言管理', exact: true }).click();
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
  await context.close();
  interactionPass = true;
  console.log(
    'owner controlled fields, preview, draft/Tab retention, library toggle, save and logout passed',
  );
} finally {
  await fs.writeFile(
    path.join(out, 'style-differences.json'),
    JSON.stringify(differences, null, 2),
  );
  await fs.writeFile(
    path.join(out, 'summary.json'),
    JSON.stringify(
      {
        snapshots,
        interactionPass,
        completeStyleMatrix: snapshots.length === cases.length * 6,
        differenceCases: differences.length,
        fixtureMisses: [...server.misses],
      },
      null,
      2,
    ),
  );
  await browser.close();
  await server.close();
}
if (differences.length || server.misses.size) process.exitCode = 1;

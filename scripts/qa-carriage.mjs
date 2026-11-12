import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const captureRoot = process.env.QA_SCREENSHOT_DIR || 'output/carriage/screenshots';
const base = process.env.QA_BASE_URL || 'http://localhost:3000';
const browser = await launchQaBrowser(chromium, undefined, { channel: 'chrome', headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
const snapshot = JSON.parse(
  await fs.readFile(process.env.QA_SNAPSHOT || 'src/client/generated/site-data.json', 'utf8'),
);
await page.route('**/data/posts/*.json', async (route) => {
  const slug = decodeURIComponent(
    new URL(route.request().url()).pathname
      .split('/')
      .at(-1)
      .replace(/\.json$/, ''),
  );
  const post = snapshot.posts.find((p) => p.slug === slug);
  if (process.env.QA_TRACE) console.log('Article fixture', slug, Boolean(post));
  if (!post) return route.fulfill({ status: 404, body: 'missing' });
  await route.fulfill({
    json: {
      ...post,
      html:
        '<h2 id="memory">验收正文</h2><p>这是一段用于离线浏览器验收的文章内容。</p><pre>' +
        'longTechnicalToken'.repeat(100) +
        '</pre><table><tr><td>' +
        'table data '.repeat(100) +
        '</td></tr></table>',
      headings: [{ id: 'memory', text: '验收正文', level: 2 }],
    },
  });
});
// Public thumbnails downloaded to ignored output are optional visual fixtures, not production assets.
for (const photo of snapshot.photos) {
  const file = `output/carriage/preview-media/${photo.id}.webp`;
  if (
    await fs
      .stat(file)
      .then(() => true)
      .catch(() => false)
  ) {
    for (const url of [photo.thumbnailUrl, photo.imageUrl].filter(Boolean)) {
      await page.route(url.startsWith('/') ? `**${url}` : url, (route) =>
        route.fulfill({ path: file, contentType: 'image/webp' }),
      );
    }
  }
}
for (const item of snapshot.labTools) {
  const file = `output/carriage/preview-media/lab-${item.id}.webp`;
  if (
    await fs
      .stat(file)
      .then(() => true)
      .catch(() => false)
  )
    await page.route(item.imageUrl, (route) =>
      route.fulfill({ path: file, contentType: 'image/webp' }),
    );
}
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const requests = [];
page.on('request', (req) => requests.push(req.url()));
if (process.env.QA_TRACE) {
  page.on('requestfailed', (req) =>
    console.log('Request failed', new URL(req.url()).pathname, req.failure()?.errorText),
  );
  page.on('response', (response) => {
    if (response.status() >= 400 || new URL(response.url()).pathname.startsWith('/data/posts/'))
      console.log('Response', response.status(), new URL(response.url()).pathname);
  });
}
await fs.mkdir(captureRoot, { recursive: true });
try {
  await page.goto(`${base}/lab/carriage`);
  await expect(page.locator('[data-object-id=desk-kailash]')).toBeVisible();
  await page.screenshot({
    path: `${captureRoot}/scene.png`,
    fullPage: true,
  });
  await page.locator('.carriage-landscape').evaluate((e) => {
    for (const animation of e.getAnimations()) animation.currentTime = 59000;
  });
  expect(
    await page
      .locator('.carriage-landscape img')
      .last()
      .evaluate(
        (e) =>
          e.getBoundingClientRect().right >=
          e.closest('.carriage-window').getBoundingClientRect().right,
      ),
  ).toBe(true);
  await page.mouse.move(100, 300);
  await page.locator('[data-object-id=desk-kailash]').click();
  await expect(page.getByRole('heading', { name: '书柜', exact: true })).toBeVisible();
  await expect(page.locator('.carriage')).toHaveAttribute('data-paused', 'true');
  const spines = page.locator('.carriage-book');
  if (await spines.count()) {
    await expect(page.locator('.carriage-reader header h2')).toBeVisible();
    await expect(page.locator('.carriage-reader .article-body')).toContainText('验收正文');
    const older = snapshot.posts.at(-1);
    const oldPath = `**/data/posts/${encodeURIComponent(older.slug)}.json`;
    let failOlder = true;
    const oldPayload = {
      ...older,
      html: '<p>重试后取出的正文</p>',
      headings: [],
    };
    await page.route(oldPath, (r) =>
      r.fulfill(failOlder ? { status: 503, body: 'unavailable' } : { json: oldPayload }),
    );
    await spines.last().click();
    await expect(page.locator('.carriage-reader [role="alert"]')).toBeVisible();
    failOlder = false;
    await page.getByRole('button', { name: '重试', exact: true }).click();
    await expect(page.locator('.carriage-reader .article-body')).toContainText('重试后取出的正文');
    await page.unroute(oldPath);
    await spines.first().click();
    await expect(page.locator('.carriage-reader .article-body')).toContainText('验收正文');
    let release, arrived;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    const incoming = new Promise((resolve) => {
      arrived = resolve;
    });
    await page.route(oldPath, async (r) => {
      arrived();
      await held;
      await r.fulfill({
        json: { ...oldPayload, html: '<p>STALE_RESPONSE</p>' },
      });
    });
    await spines.last().click();
    await incoming;
    await spines.first().click();
    await expect(page.locator('.carriage-reader .article-body')).toContainText('验收正文');
    const oldResponse = page.waitForResponse((r) =>
      decodeURIComponent(new URL(r.url()).pathname).endsWith(`/${older.slug}.json`),
    );
    release();
    await oldResponse;
    await expect(page.locator('.carriage-reader .article-body')).not.toContainText(
      'STALE_RESPONSE',
    );
    await page.unroute(oldPath);
    const titles = await spines.allTextContents();
    await spines.last().click();
    await expect(page.locator('.carriage-reader header h2')).toHaveText(titles.at(-1).trim());
  }
  await page.screenshot({
    path: `${captureRoot}/bookshelf.png`,
    fullPage: true,
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-object-id=desk-kailash]')).toBeFocused();
  await page.getByRole('button', { name: '摄影册', exact: true }).click();
  await expect(page.getByRole('heading', { name: '摄影册', exact: true })).toBeVisible();
  const photos = page.locator('.carriage-photo');
  if (await photos.count()) await expect(photos.first().locator('img')).toBeVisible();
  await page.screenshot({
    path: `${captureRoot}/photos.png`,
    fullPage: true,
  });
  if (await photos.count()) {
    await photos.first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.screenshot({
      path: `${captureRoot}/photo-large.png`,
      fullPage: true,
    });
    await page.keyboard.press('Escape');
    await expect(photos.first()).toBeFocused();
  }
  const wall = page.locator('.carriage-photo-spread');
  if ((await photos.count()) > 3) {
    await wall.evaluate((e) => {
      e.scrollTop = e.scrollHeight;
    });
    const position = await wall.evaluate((e) => e.scrollTop);
    expect(position).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '摄影册', exact: true }).click();
    expect(await wall.evaluate((e) => e.scrollTop)).toBe(position);
  }
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '游戏与实验', exact: true }).click();
  await expect(page.getByRole('heading', { name: '卡带盒', exact: true })).toBeVisible();
  await page.screenshot({
    path: `${captureRoot}/games.png`,
    fullPage: true,
  });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '墙上的世界地图', exact: true }).click();
  await expect(page.getByRole('heading', { name: '沿途的记忆', exact: true })).toBeVisible();
  await expect(page.getByText('正在摊开地图…')).not.toBeVisible();
  if (snapshot.posts.some((p) => p.slug === '202609.kailash'))
    await expect(page.locator('.carriage-map-point').first()).toBeVisible();
  else await expect(page.getByText('暂时没有标注地点。', { exact: false })).toBeVisible();
  await page.screenshot({
    path: `${captureRoot}/map.png`,
    fullPage: true,
  });
  const points = page.locator('.carriage-map-point');
  if (await points.count()) {
    const hit = await points.first().evaluate((button) => {
      const rect = button.querySelector('.carriage-map-dot').getBoundingClientRect();
      for (let y = rect.top + 1; y < rect.bottom; y++)
        for (let x = rect.left + 1; x < rect.right; x++)
          if (button.contains(document.elementFromPoint(x, y))) return { x, y };
      throw new Error('First map point has no pointer-accessible visible dot');
    });
    await page.mouse.click(hit.x, hit.y);
    await expect(page.locator('.carriage-targets')).toBeVisible();
    const articleTarget = page
      .locator('.carriage-targets button')
      .filter({ has: page.locator('small', { hasText: '文章' }) })
      .first();
    if (await articleTarget.count()) {
      await articleTarget.click();
      await expect(page.locator('.carriage-map-reader .article-body')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(articleTarget).toBeFocused();
    }
    const mapPhoto = page
      .locator('.carriage-targets button')
      .filter({ has: page.locator('small', { hasText: '照片' }) })
      .first();
    if (await mapPhoto.count()) {
      await mapPhoto.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(mapPhoto).toBeFocused();
    }
  }
  await page.keyboard.press('Escape');
  await page.locator('.carriage').evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.carriage')).toHaveAttribute('data-paused', 'true');
  await page.locator('.carriage').evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.carriage')).toHaveAttribute('data-paused', 'false');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(
    await page.locator('.carriage-sway').evaluate((e) => getComputedStyle(e).animationName),
  ).toBe('none');
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(page.getByRole('button', { name: '墙上的世界地图', exact: true })).toBeVisible();
    await page.screenshot({ path: `${captureRoot}/scene-${width}.png`, fullPage: true });
  }
  await page.locator('[data-object-id=desk-kailash]').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '书柜', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-object-id=desk-kailash]')).toBeFocused();
  await context.close();
  const failedContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const failedPage = await failedContext.newPage();
  await failedPage.route('**/async/**', (route) => route.abort());
  await failedPage.goto(`${base}/lab/carriage`);
  await expect(failedPage.getByRole('heading', { name: '车厢暂时未能打开' })).toBeVisible();
  await expect(failedPage.getByRole('link', { name: '前往旧博客' })).toBeVisible();
  await failedPage.unroute('**/async/**');
  await failedPage.getByRole('button', { name: '重试', exact: true }).click();
  await expect(failedPage.locator('[data-object-id=desk-kailash]')).toBeVisible();
  await failedContext.close();
  const artContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const artPage = await artContext.newPage();
  await artPage.route('**/*carriage-interior*', (route) => route.abort());
  await artPage.goto(`${base}/lab/carriage`);
  await expect(artPage.locator('.art-unavailable')).toBeVisible();
  await expect(artPage.locator('[data-object-id=desk-kailash]')).toBeVisible();
  await artContext.close();
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    userAgent: 'iPhone',
  });
  const mp = await mobile.newPage();
  const mobileRequests = [];
  mp.on('request', (r) => mobileRequests.push(r.url()));
  await mp.goto(`${base}/lab/carriage`);
  await expect(mp.getByRole('link', { name: '前往旧博客' })).toBeVisible();
  await expect(mp.getByRole('button', { name: '关闭提示，继续体验' })).toBeVisible();
  await mp.screenshot({
    path: `${captureRoot}/mobile-notice.png`,
    fullPage: true,
  });
  expect(
    mobileRequests.some((url) => /carriage-interior|carriage-scenery|carriage-world/.test(url)),
  ).toBe(false);
  await mp.getByRole('link', { name: '前往旧博客' }).click();
  await expect(mp).toHaveURL(/\/blog\/?$/);
  expect(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const continued = await mobile.newPage();
  await continued.goto(`${base}/lab/carriage`);
  await continued.getByRole('button', { name: '关闭提示，继续体验' }).click();
  await expect(continued.locator('[data-object-id=desk-kailash]')).toBeVisible();
  await mobile.close();
  const sceneScripts = requests.filter((url) => /\/async\/.*\.js/.test(url));
  expect(sceneScripts.length).toBeGreaterThan(0);
  const ordinary = await browser.newPage();
  const ordinaryRequests = [];
  ordinary.on('request', (r) => ordinaryRequests.push(r.url()));
  for (const route of [
    '/',
    '/blog',
    '/photos',
    '/lab',
    '/about',
    ...(snapshot.posts.length ? [`/blog/${encodeURIComponent(snapshot.posts[0].slug)}`] : []),
  ]) {
    // Route/UI isolation does not depend on remote original-photo download completion.
    await ordinary.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await expect(ordinary.locator('#root .public-app')).toBeVisible();
    await expect(ordinary.locator('h1').first()).toBeVisible();
  }
  expect(
    ordinaryRequests.some((url) =>
      /carriage-interior|carriage-scenery|carriage-world|\/data\/carriage/.test(url),
    ),
  ).toBe(false);
  expect(ordinaryRequests.filter((url) => sceneScripts.includes(url))).toEqual([]);
  expect(errors).toEqual([]);
  console.log(
    JSON.stringify(
      {
        result: 'passed',
        desktop: true,
        mobileNotice: true,
        ordinaryRoutes: true,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

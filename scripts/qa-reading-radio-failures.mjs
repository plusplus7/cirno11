import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const base = process.env.QA_BASE_URL || 'http://127.0.0.1:4177';
const data = JSON.parse(await fs.readFile('dist/data/manifest.json', 'utf8'));
const scene = JSON.parse(await fs.readFile('dist/data/carriage-scene.json', 'utf8'));
const b = await launchQaBrowser(chromium, undefined, { channel: 'chrome' });
try {
  // Published photos without a thumbnail must not fetch their original on entry.
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const photo = {
    ...data.photos[0],
    thumbnailUrl: undefined,
    imageUrl: 'https://example.com/original-must-wait.jpg',
  };
  let original = 0;
  await p.route('**/data/manifest.json', (r) =>
    r.fulfill({
      json: {
        ...data,
        photos: [photo],
        home: { ...data.home, photoIds: [photo.id], stats: { ...data.home.stats, photos: 1 } },
      },
    }),
  );
  await p.route('**/data/carriage-scene.json', (r) =>
    r.fulfill({ status: 503, body: 'unavailable' }),
  );
  await p.route(photo.imageUrl, (r) => {
    original++;
    return r.abort();
  });
  await p.goto(base + '/lab/reading-radio/');
  await expect(p.locator('.radio-current-title')).toBeVisible();
  await p.waitForTimeout(250);
  expect(original).toBe(0);
  await expect(p.getByRole('button', { name: '查看原片', exact: true })).toBeVisible();
  await p.close();
  const short = await b.newPage({ viewport: { width: 1440, height: 600 } });
  await short.goto(base + '/lab/reading-radio/');
  await expect(short.locator('.radio-footer')).toBeInViewport({ ratio: 1 });
  await short.close();
  const mobile = await b.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.goto(base + '/lab/reading-radio/');
  await expect(mobile.locator('.radio-current-title')).toBeVisible();
  expect((await mobile.locator('.radio-sheet').boundingBox()).y).toBeLessThan(650);
  await mobile.close();
  const errors = await b.newPage();
  await errors.addInitScript(() => {
    localStorage.setItem('plusplus7.reading-radio.pocket.v1', '{');
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async () => {
          throw Error('denied');
        },
      },
    });
  });
  await errors.route('**/data/manifest.json', (r) =>
    r.fulfill({ status: 503, body: 'unavailable' }),
  );
  await errors.goto(base + '/lab/reading-radio/');
  await expect(errors.getByRole('button', { name: '重新接收', exact: true })).toBeVisible();
  await errors.unroute('**/data/manifest.json');
  await errors.getByRole('button', { name: '重新接收', exact: true }).click();
  await expect(errors.locator('.radio-current-title')).toBeVisible();
  await expect(errors.getByRole('status')).toContainText('无效');
  await errors.getByRole('button', { name: '分享这段旅程', exact: true }).click();
  await expect(errors.getByRole('status')).toContainText('手动复制');
  await expect(errors.getByLabel('旅程链接')).toHaveValue(/item=photo/);
  await errors.getByRole('button', { name: '拆开世界', exact: true }).click();
  await errors.route('**/data/posts/**', (r) => r.fulfill({ status: 503, body: 'unavailable' }));
  const trigger = errors.getByRole('button', { name: '阅读全文', exact: true });
  await trigger.click();
  await expect(errors.getByRole('button', { name: '重试读取', exact: true })).toBeVisible();
  await errors.unroute('**/data/posts/**');
  await errors.getByRole('button', { name: '重试读取', exact: true }).click();
  await expect(errors.locator('.radio-reader .article-body')).not.toBeEmpty();
  await errors.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await errors.close();
  const denied = await b.newPage();
  await denied.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw Error('blocked');
    };
    Storage.prototype.setItem = () => {
      throw Error('blocked');
    };
  });
  await denied.goto(base + '/lab/reading-radio/');
  await expect(denied.locator('.radio-current-title')).toBeVisible();
  await denied.getByRole('button', { name: '放进口袋', exact: true }).click();
  await expect(denied.getByRole('button', { name: '移出口袋', exact: true })).toBeVisible();
  await expect(denied.getByRole('status')).toContainText('本次浏览');
  await denied.close();
  const originalPage = await b.newPage();
  let originalCount = 0;
  const actual = data.photos[0];
  const display = scene.objects.find(
    (o) => o.asset === 'photo' && o.action.id === actual.id,
  ).photoSource;
  const bytes = await fs.readFile('dist' + display);
  await originalPage.route(
    (url) => url.href === actual.imageUrl,
    (r) => {
      originalCount++;
      return r.fulfill({ body: bytes, contentType: 'image/webp' });
    },
  );
  await originalPage.goto(
    base +
      '/lab/reading-radio/?channel=far&minutes=all&item=' +
      encodeURIComponent('photo:' + actual.id),
  );
  await expect(originalPage.locator('.radio-current-title')).toHaveText(actual.title);
  expect(originalCount).toBe(0);
  const openPhoto = originalPage.getByRole('button', { name: '查看原片', exact: true });
  await openPhoto.click();
  await expect(originalPage.getByRole('dialog')).toBeVisible();
  await expect
    .poll(() =>
      originalPage
        .locator('.radio-reader figure img')
        .evaluate((i) => i.complete && i.naturalWidth > 0),
    )
    .toBe(true);
  expect(originalCount).toBe(1);
  await originalPage.keyboard.press('Escape');
  await expect(openPhoto).toBeFocused();
  await originalPage.close();
  const empty = await b.newPage();
  await empty.route('**/data/manifest.json', (r) =>
    r.fulfill({
      json: {
        ...data,
        posts: [],
        photos: [],
        home: {
          ...data.home,
          recentPostSlugs: [],
          photoIds: [],
          rediscoverySlug: undefined,
          stats: { ...data.home.stats, posts: 0, photos: 0, tags: 0 },
        },
      },
    }),
  );
  await empty.goto(base + '/lab/reading-radio/');
  await expect(empty.getByText('这个频段还很安静。')).toBeVisible();
  await expect(empty.getByRole('link', { name: '回到文章归档', exact: true })).toHaveAttribute(
    'href',
    '/blog',
  );
  await empty.close();
  const paths = [];
  const home = await b.newPage();
  home.on('request', (r) => paths.push(new URL(r.url()).pathname));
  await home.goto(base + '/');
  await expect(home.getByRole('heading', { name: '我是加七', exact: true })).toBeVisible();
  await home.waitForTimeout(300);
  const chunks = await fs.readdir('dist/static/js/async');
  const radioChunks = [];
  for (const name of chunks.filter((n) => n.endsWith('.js')))
    if ((await fs.readFile('dist/static/js/async/' + name, 'utf8')).includes('reading-radio-mode'))
      radioChunks.push(name);
  expect(
    paths.some(
      (path) => path.includes('/data/posts/') || radioChunks.some((chunk) => path.endsWith(chunk)),
    ),
  ).toBe(false);
  await home.close();
  console.log(
    'no-original-before-intent, short-viewport and immediate narrow-screen content passed',
  );
} finally {
  await b.close();
}

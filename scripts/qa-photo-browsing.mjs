import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { startArchivePreview } from './lib/archiveBrowserPreview.mjs';

const output = path.resolve('output/archive-browsing/photos');
const location = '新西兰·南岛 Aoraki/Mt Cook';
const photos = [
  ['1794326066250-a4be427d-380', 'The Footstool 脚凳峰', '2026-10-31', location],
  ['1794325964341-3b42672d-af0', '库克山 日照金山', '2026-10-31', location],
  ['1785488133451-2dd3635c-20e', '纳木那尼峰', '2026-07-31', '西藏·阿里'],
  ['1785487874588-100c266d-9c0', '纳木那尼峰', '2026-07-31', '西藏·阿里'],
  ['1785487817063-bef5dcc0-1d4', '帕羊镇', '2026-07-31', '西藏·日喀则'],
  ['1778412619474-8bec4ba9a7c98', '神女峰', '2025-10-25', '云南·雨崩村'],
  ['1778087823724-bcc1bef78f39c', 'Aiguille du Midi 南针锋', '2024-10-02', '法国·霞慕尼'],
].map(([id, title, date, location], index) => ({
  id: index === 3 ? '同名 / A&B + 2' : id,
  title,
  date,
  location,
  thumbnailUrl: `/qa-thumb/${id}.webp`,
  imageUrl: `/qa-original/${id}.webp`,
  exif: index === 1 ? 'Canon EOS R5 · 100 mm · f/8 · 1/250 s · ISO 100' : undefined,
  published: true,
  tags: [],
}));
const href = (photo) => `/photos?photo=${encodeURIComponent(photo.id)}`;
const preview = await startArchivePreview();
const browser = await chromium.launch();
const { home } = JSON.parse(await fs.readFile('src/client/generated/site-data.json', 'utf8'));
const checks = {};
const metrics = [];
await fs.mkdir(output, { recursive: true });
async function run(name, action, fixture = photos) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.addInitScript(
      (data) => {
        window.archiveBrowserFixture = data;
      },
      {
        photos: fixture,
        home: { ...home, photoIds: fixture.slice(0, 3).map((photo) => photo.id) },
      },
    );
    await context.route('**/qa-*/*.webp', (route) =>
      route.fulfill({
        path: path.join(
          'src/client/assets/curated',
          'photo-' + new URL(route.request().url()).pathname.split('/').pop(),
        ),
      }),
    );
    const page = await context.newPage();
    await action(page, context);
    checks[name] = 'passed';
  } catch (error) {
    checks[name] = error.message;
    console.error(name, error.message);
  } finally {
    await context.close();
  }
}
function card(page, photo) {
  return page.locator(`.photo-card a[href="${href(photo)}"]`);
}
const dialog = (page) => page.getByRole('dialog');
async function expectPhoto(page, photo) {
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page)).toHaveAccessibleName(photo.title);
  await expect(dialog(page).locator('img')).toHaveAttribute('src', photo.imageUrl);
  await expect(dialog(page)).toContainText(photo.location);
  await expect(dialog(page)).toContainText(photo.date.replaceAll('-', '.'));
}
try {
  await run('home share, reload, browser Back and dialog close', async (page, context) => {
    await page.goto(preview.origin);
    const photo = photos[1];
    const link = page.locator('.home-photo-strip a').filter({ hasText: photo.title });
    await expect(link).toHaveAttribute('href', href(photo));
    const [tab] = await Promise.all([
      context.waitForEvent('page'),
      link.click({ button: 'middle' }),
    ]);
    await expectPhoto(tab, photo);
    await tab.keyboard.press('Escape');
    await expect(card(tab, photo)).toBeFocused();
    await expect(tab).toHaveURL(preview.origin + '/photos');
    await tab.close();
    await link.click();
    await expectPhoto(page, photo);
    await expect(dialog(page).locator('.photo-modal-exif')).toHaveText(photo.exif);
    await page.reload();
    await expectPhoto(page, photo);
    await page.goBack();
    await expect(link).toBeVisible();
    await link.click();
    await dialog(page).getByRole('button').click();
    await expect(card(page, photo)).toBeFocused();
    await expect(card(page, photo)).toBeInViewport();
    await expect(page).toHaveURL(preview.origin + '/photos');
    await page.goBack();
    await expect(link).toBeVisible();
  });
  await run('keyboard focus and same-title history', async (page) => {
    await page.goto(preview.origin + '/photos');
    const photo = photos[3];
    const link = card(page, photo);
    await expect(link).toHaveCount(1);
    await link.scrollIntoViewIfNeeded();
    await link.focus();
    const scroll = await page.evaluate(() => scrollY);
    await page.keyboard.press('Enter');
    await expectPhoto(page, photo);
    await expect(dialog(page).locator('.photo-modal-exif')).toHaveCount(0);
    const close = dialog(page).getByRole('button');
    await expect(close).toBeFocused();
    for (const key of ['Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      await expect(close).toBeFocused();
    }
    await page.goBack();
    await expect(link).toBeFocused();
    expect(Math.abs((await page.evaluate(() => scrollY)) - scroll)).toBeLessThan(2);
    await page.goForward();
    await expectPhoto(page, photo);
    await page.keyboard.press('Escape');
    await expect(link).toBeFocused();
    expect(await link.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
    const other = photos[2];
    await card(page, other).click();
    await expectPhoto(page, other);
    await page.reload();
    await expectPhoto(page, other);
    await page.keyboard.press('Escape');
    await expect(card(page, other)).toBeFocused();
    await expect(page).toHaveURL(preview.origin + '/photos');
  });
  await run('direct open while loading and after image failure', async (page) => {
    const photo = photos.at(-1);
    let release;
    const hold = new Promise((resolve) => {
      release = resolve;
    });
    await page.route('**' + photo.imageUrl, async (route) => {
      await hold;
      await route.abort();
    });
    try {
      await page.goto(preview.origin + href(photo), { waitUntil: 'domcontentloaded' });
      await expectPhoto(page, photo);
      await page.keyboard.press('Escape');
      await expect(card(page, photo)).toBeFocused();
      await expect(card(page, photo)).toBeInViewport();
    } finally {
      release();
    }
    await card(page, photo).click();
    await expectPhoto(page, photo);
    await expect
      .poll(() =>
        dialog(page)
          .locator('img')
          .evaluate((img) => img.complete && img.naturalWidth === 0),
      )
      .toBe(true);
    await dialog(page).getByRole('button').click();
    await expect(card(page, photo)).toBeFocused();
  });
  await run(
    'invalid or private ID',
    async (page) => {
      const originals = [];
      page.on('request', (request) => {
        if (request.url().includes('/qa-original/')) originals.push(request.url());
      });
      for (const id of ['', 'missing', 'private']) {
        await page.goto(preview.origin + '/photos?photo=' + id);
        await expect(page.locator('.photo-card')).toHaveCount(photos.length);
        await expect(dialog(page)).toHaveCount(0);
      }
      expect(originals).toEqual([]);
    },
    [...photos, { ...photos[0], id: 'private', published: false }],
  );
  await run(
    'thumbnail error fallback and missing thumbnail',
    async (page) => {
      const [noThumbnail, fallback, missing] = photos;
      for (const url of [fallback.thumbnailUrl, missing.thumbnailUrl, missing.imageUrl]) {
        await page.route('**' + url, (route) => route.abort());
      }
      await page.goto(preview.origin + '/photos');
      for (const photo of [noThumbnail, fallback]) {
        const image = card(page, photo).locator('img');
        await image.scrollIntoViewIfNeeded();
        await expect(image).toHaveAttribute('src', photo.imageUrl);
        await image.evaluate((image) => image.decode());
      }
      await card(page, missing).scrollIntoViewIfNeeded();
      await expect(card(page, missing)).toContainText('图片暂不可用');
      await expect(card(page, missing)).toHaveAccessibleName(
        `图片暂不可用 ${missing.title} ${missing.location}`,
      );
    },
    [{ ...photos[0], thumbnailUrl: undefined }, ...photos.slice(1)],
  );
  await run(
    'mixed date formats share their written capture day in source order',
    async (page) => {
      await page.goto(preview.origin + '/photos');
      const groups = page.locator('.photo-group');
      await expect(groups.locator('time')).toHaveText(['2026.10.04', '2026.10.01', '2026.09.30']);
      expect(
        await groups.locator('time').evaluateAll((times) => times.map((time) => time.dateTime)),
      ).toEqual(['2026-10-04', '2026-10-01', '2026-09-30']);
      expect(
        await groups
          .nth(1)
          .locator('a')
          .evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
      ).toEqual(photos.slice(1, 6).map(href));
      await card(page, photos[5]).click();
      await expect(dialog(page)).toContainText('2026.10.01');
    },
    [
      '2026-9-30',
      '2026-10-01T00:20:00+14:00',
      '2026/10/01',
      '2026-10-1',
      '2026-10-01T23:59:00-07:00',
      'Thu, 1 Oct 2026 23:15:00 -0700',
      '2026-10-04',
    ].map((date, index) => ({ ...photos[index], date })),
  );
  await run('date groups and intrinsic image layout', async (page) => {
    await page.goto(preview.origin + '/photos');
    const groups = page.locator('.photo-group');
    await expect(groups).toHaveCount(4);
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.evaluate(() => window.scrollTo(0, 0));
      for (const group of await groups.all()) {
        const images = group.locator('img');
        for (const img of await images.all()) {
          await img.scrollIntoViewIfNeeded();
          await img.evaluate((image) => image.decode());
        }
      }
      const boxes = await groups.evaluateAll((sections) =>
        sections.map((group) =>
          [...group.querySelectorAll('img')].map((image) => {
            const { width, height, x, y } = image.getBoundingClientRect();
            return { width, height, x, y, ratio: image.naturalWidth / image.naturalHeight };
          }),
        ),
      );
      const [[first, second], mixed, [single], [portrait]] = boxes;
      if (width === 1440) {
        expect(first.width).toBeGreaterThanOrEqual(420);
        expect(second.width).toBeGreaterThanOrEqual(420);
        expect(second.y).toBe(first.y);
        expect(single.width).toBeGreaterThanOrEqual(640);
      }
      for (const images of boxes)
        for (const image of images)
          expect(Math.abs(image.width / image.height - image.ratio)).toBeLessThan(0.01);
      if (width === 390)
        for (const images of boxes)
          for (let index = 1; index < images.length; index++)
            expect(images[index].y).toBeGreaterThan(images[index - 1].y + images[index - 1].height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await expect(groups.first().getByText(location, { exact: true })).toHaveCount(1);
      await expect(
        groups.first().locator('.photo-card').getByText(location, { exact: true }),
      ).toHaveCount(0);
      await expect(groups.nth(1).locator('.photo-card-caption')).toHaveText(
        photos.slice(2, 5).map((photo) => photo.title + photo.location),
      );
      expect(mixed.length).toBe(3);
      expect(portrait.height).toBeGreaterThan(portrait.width);
      for (const [index, name] of ['pair', 'mixed', 'single', 'portrait'].entries()) {
        await groups.nth(index).screenshot({ path: path.join(output, `${name}-${width}.png`) });
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(output, `gallery-${width}.png`) });
      metrics.push({
        width,
        pair: [first.width, second.width],
        single: single.width,
        portrait: [portrait.width, portrait.height],
      });
    }
  });
  await run(
    'empty archive',
    async (page) => {
      await page.goto(preview.origin + '/photos?photo=missing');
      await expect(page.getByText('摄影栏目已就绪')).toBeVisible();
      await expect(dialog(page)).toHaveCount(0);
    },
    [],
  );
} finally {
  await browser.close();
  await preview.close();
}
await fs.writeFile(path.join(output, 'results.json'), JSON.stringify({ checks, metrics }, null, 2));
if (Object.values(checks).some((result) => result !== 'passed'))
  throw Error('Photography browser checks failed');
console.log({ checks, metrics });

import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { chromium, expect } from '@playwright/test';

const root = path.resolve(process.env.QA_EXIF_BUILD || 'dist');
const captures = path.resolve('output/photo-exif-persisted');
await fs.mkdir(captures, { recursive: true });
const manifest = JSON.parse(await fs.readFile(path.join(root, 'data/manifest.json'), 'utf8'));
const selected = manifest.photos.find((photo) => photo.exif);
if (!selected) throw new Error('Build a preview containing persisted EXIF before this check');
const index = manifest.photos.findIndex((photo) => photo.id === selected.id);
const image = await sharp({
  create: { width: 1200, height: 800, channels: 3, background: '#687e86' },
})
  .jpeg()
  .toBuffer();
const app = express();
app.use(express.static(root));
app.use((_req, res) => res.sendFile(path.join(root, 'index.html')));
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const sourceFetches = [],
    scripts = [];
  await page.route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const original =
      url.hostname.endsWith('.blob.core.windows.net') || url.pathname.startsWith('/media/');
    if (original && request.resourceType() === 'fetch') {
      sourceFetches.push(url.pathname);
      return route.abort();
    }
    if (original && request.resourceType() === 'image')
      return route.fulfill({ contentType: 'image/jpeg', body: image });
    return route.continue();
  });
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
  });
  const open = () => page.locator('.photo-card-button').nth(index).click();
  const close = () => page.getByRole('button', { name: 'Close photo', exact: true }).click();
  const caption = page.locator('.photo-modal-exif');
  await page.goto(base + '/photos');
  await expect(page.locator('.photo-card-button').first()).toBeVisible();
  const listingScripts = [...scripts];
  const galleryScripts = listingScripts.filter((url) => url.includes('/async/'));
  expect(galleryScripts.length).toBeGreaterThan(0);
  const failedPage = await browser.newPage();
  let failChunk;
  const heldChunk = new Promise((resolve) => {
    failChunk = resolve;
  });
  try {
    await failedPage.route(`${base}${galleryScripts[0]}`, async (route) => {
      await heldChunk;
      await route.abort();
    });
    await failedPage.goto(`${base}/photos`, { waitUntil: 'domcontentloaded' });
    await expect(failedPage.getByRole('status')).toContainText('正在加载摄影');
    await expect(failedPage.locator('.site-header')).toBeVisible();
    failChunk();
    await expect(failedPage.getByRole('alert')).toContainText('摄影暂时未能打开');
    await expect(failedPage.locator('.site-header')).toBeVisible();
    await failedPage.unroute(`${base}${galleryScripts[0]}`);
    await failedPage.getByRole('button', { name: '重试', exact: true }).click();
    await expect(failedPage.locator('.photo-card-button').first()).toBeVisible();
  } finally {
    failChunk();
    await failedPage.close();
  }

  await open();
  await expect(caption).toHaveText(selected.exif);
  await close();
  await open();
  await expect(caption).toHaveText(selected.exif);
  await page.reload();
  await open();
  await expect(caption).toHaveText(selected.exif);
  expect(sourceFetches).toEqual([]);
  expect(scripts.filter((url) => !listingScripts.includes(url))).toEqual([]);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const zoom of [1, 2]) {
      await page.addStyleTag({ content: `html { font-size: ${16 * zoom}px !important }` });
      await expect(caption).toBeVisible();
      const metrics = await caption.evaluate((el) => ({
        font: parseFloat(getComputedStyle(el).fontSize),
        title: parseFloat(getComputedStyle(el.previousElementSibling).fontSize),
        bottom: el.getBoundingClientRect().bottom,
        overflow: document.documentElement.scrollWidth > innerWidth,
      }));
      expect(metrics.font).toBeLessThan(metrics.title);
      expect(metrics.overflow).toBe(false);
      expect(metrics.bottom).toBeLessThanOrEqual(900);
      await page.screenshot({ path: `${captures}/caption-${width}-${zoom}.png` });
    }
  }
  await close();
  const emptyIndex = manifest.photos.findIndex((photo) => !photo.exif);
  if (emptyIndex >= 0) {
    await page.locator('.photo-card-button').nth(emptyIndex).click();
    await expect(caption).toHaveCount(0);
    await close();
    await open();
    await expect(caption).toHaveText(selected.exif);
  }
  expect(sourceFetches).toEqual([]);
  await fs.writeFile(
    `${captures}/result.json`,
    JSON.stringify(
      {
        selected: { id: selected.id, exif: selected.exif },
        sourceFetches,
        listingScripts,
        allScripts: scripts,
        fixtures: 'original image display is mocked; all metadata fetches are blocked',
      },
      null,
      2,
    ),
  );
  console.log(
    'Persisted EXIF passed: reload/reopen/switch with zero original metadata fetches; four layout captures',
  );
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

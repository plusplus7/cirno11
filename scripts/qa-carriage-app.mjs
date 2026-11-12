import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect as baseExpect } from '@playwright/test';
import fs from 'node:fs/promises';
const qaTimeout = Number(process.env.QA_EXPECT_TIMEOUT_MS || 5000);
const expect = baseExpect.configure({ timeout: qaTimeout });

const base = process.env.QA_BASE_URL || 'http://localhost:4100';
const out = 'output/carriage/curation/20261106-fullscreen/browser';
await fs.mkdir(out, { recursive: true });
const browser = await launchQaBrowser(chromium, undefined, { channel: 'chrome', headless: true });
const page = await browser.newPage();
if (process.env.QA_EXPECT_TIMEOUT_MS) {
  const createPage = browser.newPage.bind(browser);
  browser.newPage = async (options) => {
    const page = await createPage(options);
    page.setDefaultTimeout(qaTimeout);
    return page;
  };
  for (const context of browser.contexts()) context.setDefaultTimeout(qaTimeout);
}
try {
  await page.goto(base + '/lab/carriage/');
  await expect(page.locator('.carriage-object').first()).toBeVisible();
  const empty = await browser.newPage();
  await empty.route('**/data/carriage-scene.json', (r) =>
    r.fulfill({
      json: {
        version: 1,
        canvas: { width: 1670, height: 941 },
        sourceRevision: 'qa-empty',
        objects: [],
      },
    }),
  );
  await empty.goto(base + '/lab/carriage/');
  await expect(empty.getByRole('link', { name: '前往旧博客', exact: true })).toBeVisible();
  await empty.close();
  const delayed = await browser.newPage();
  let release;
  await delayed.route(
    '**/data/carriage-scene.json',
    (route) =>
      new Promise((resolve) => {
        release = async () => {
          await route.fulfill({
            json: {
              version: 1,
              canvas: { width: 1670, height: 941 },
              sourceRevision: 'qa-delay',
              objects: [],
            },
          });
          resolve();
        };
      }),
  );
  try {
    await delayed.goto(base + '/lab/carriage/', { waitUntil: 'domcontentloaded' });
    await expect(delayed.getByText('正在整理桌上的收藏…', { exact: false })).toBeVisible();
    await expect(delayed.getByRole('link', { name: '前往旧博客', exact: true })).toBeVisible();
  } finally {
    if (release) await release();
    await delayed.close();
  }
  for (const [width, height] of [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [1024, 768],
    [2560, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    const app = await page.locator('.carriage-app').boundingBox();
    expect(app.x).toBe(0);
    expect(app.y).toBe(0);
    expect(app.width).toBe(width);
    expect(app.height).toBe(height);
    const sizes = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }));
    expect(sizes.width).toBeLessThanOrEqual(width + 1);
    expect(sizes.height).toBeLessThanOrEqual(height + 1);
    await page.mouse.wheel(0, 900);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    const board = await page.locator('.carriage-artboard').boundingBox();
    expect(board.x).toBeGreaterThanOrEqual(-1);
    expect(board.y).toBeGreaterThanOrEqual(-1);
    expect(board.x + board.width).toBeLessThanOrEqual(width + 1);
    expect(board.y + board.height).toBeLessThanOrEqual(height + 1);
    await page.screenshot({ path: `${out}/scene-${width}x${height}.png` });
  }
  await expect(
    page.locator('.carriage-header,.carriage-intro,.carriage-shortcuts,.carriage-scene-footer'),
  ).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  const journal = page.locator('[data-object-id=desk-kailash]');
  await expect(journal).toHaveAttribute('data-surface', 'table');
  expect(
    await journal.locator('.carriage-object-plane').evaluate((e) => getComputedStyle(e).transform),
  ).not.toBe('none');
  await expect(journal.locator('.carriage-object-contact-shadow')).toBeAttached();
  await journal.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.carriage-reader .article-body')).toBeVisible();
  expect(
    await page.locator('.carriage-reader').evaluate((e) => e.scrollHeight > e.clientHeight),
  ).toBe(true);
  await page.locator('.carriage-reader').evaluate((e) => (e.scrollTop = 500));
  expect(await page.locator('.carriage-reader').evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(journal).toBeFocused();
  await page.getByRole('button', { name: '摄影册', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.carriage-photo-spread')).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '游戏与实验', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.carriage-cartridges')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '墙上的世界地图', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.carriage-map .carriage-atlas')).toBeVisible();
  await page.keyboard.press('Escape');
  const exit = page.getByRole('button', { name: '回到博客', exact: true });
  await expect(exit).toHaveAttribute('data-object-id', 'return-blog');
  await exit.focus();
  await expect(exit.locator('.carriage-object-label')).toHaveCSS('opacity', '1');
  const tooltip = await exit.locator('.carriage-object-label').boundingBox();
  expect(tooltip.y).toBeGreaterThanOrEqual(0);
  expect(tooltip.x + tooltip.width).toBeLessThanOrEqual(1440);
  await page.keyboard.press('Enter');
  await page.waitForURL((url) => url.pathname === '/');
  await expect(page.getByRole('heading', { name: '我是加七', exact: true })).toBeVisible();
  await expect(page.locator('.carriage-app')).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.classList.contains('carriage-mode')),
  ).toBe(false);
  await page.mouse.wheel(0, 700);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  console.log(
    JSON.stringify({
      fullscreen: true,
      noDocumentScroll: true,
      aspectRatios: 5,
      internalReaderScroll: true,
      physicalExit: true,
      ordinaryScrollRestored: true,
      tableSurface: true,
      antiqueMap: true,
    }),
  );
} finally {
  await browser.close();
}

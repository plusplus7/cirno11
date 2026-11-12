import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const base = process.env.QA_BASE_URL || 'http://localhost:4100';
const output = process.env.QA_SCREENSHOT_DIR || 'output/carriage/scenery';
await fs.mkdir(output, { recursive: true });
const browser = await launchQaBrowser(chromium, undefined, { channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
try {
  await page.goto(`${base}/lab/carriage/`);
  const outlines = page.locator('.carriage-object-outline');
  await expect(outlines).toHaveCount(0);
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.carriage-artboard img')].every(
      (i) => i.complete && i.naturalWidth,
    ),
  );
  await page.locator('.carriage-artboard').evaluate((e) =>
    e.getAnimations({ subtree: true }).forEach((a) => {
      a.pause();
      a.currentTime = 0;
    }),
  );
  const photos = page.locator('.carriage-object[data-tier=wall]').first();
  const label = photos.locator('.carriage-object-label');
  await expect(label).toHaveCSS('opacity', '0');
  const wallBox = await photos.boundingBox();
  await page.mouse.move(wallBox.x + wallBox.width / 2, wallBox.y + wallBox.height / 2);
  await photos.hover();
  await expect(label).toHaveCSS('opacity', '1');
  await page.screenshot({ path: `${output}/hover-label.png` });
  await page.mouse.move(20, 20);
  await expect(label).toHaveCSS('opacity', '0');
  await photos.focus();
  await expect(label).toHaveCSS('opacity', '1');
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog.carriage-photo-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page
    .locator('.carriage')
    .evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  const seek = async (time) => {
    await page.locator('.carriage-scenery-snow,.carriage-scenery-sea').evaluateAll(
      (images, t) =>
        images.forEach((e) =>
          e.getAnimations().forEach((a) => {
            a.currentTime = t;
          }),
        ),
      time,
    );
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
  };
  await expect(page.locator('.carriage-scenery-sea')).toBeAttached({ timeout: 45000 });
  await page
    .locator('.carriage-scenery-snow,.carriage-scenery-sea')
    .evaluateAll((es) => es.forEach((e) => e.getAnimations().forEach((a) => a.pause())));
  await expect(page.locator('.carriage-landscape-panel')).toHaveCount(1);
  await expect(page.locator('.carriage-landscape')).toHaveCSS('animation-direction', 'alternate');
  await expect(page.locator('.carriage-landscape-panel')).toHaveCSS('transform', 'none');
  expect(
    await page
      .locator('.carriage-landscape-panel')
      .first()
      .locator('img')
      .evaluateAll((images) => new Set(images.map((i) => i.src)).size),
  ).toBe(3);
  for (const [name, time, selector] of [
    ['lake', 1000, '.carriage-scenery-lake'],
    ['snow', 35000, '.carriage-scenery-snow'],
    ['sea', 70000, '.carriage-scenery-sea'],
  ]) {
    await seek(time);
    await expect(page.locator(selector).first()).toHaveCSS('opacity', '1');
    await page.screenshot({ path: `${output}/${name}.png` });
  }
  // The opaque lake base covers every transition and loop boundary.
  for (const time of [0, 27000, 56000, 88000, 90000]) {
    await seek(time);
    await expect(page.locator('.carriage-scenery-lake').first()).toHaveCSS('opacity', '1');
  }
  // Single unmirrored panorama: full window coverage and continuous eased turnaround.
  const landscape = page.locator('.carriage-landscape');
  for (const t of [0, 30000, 59990, 60000, 60010, 90000, 120000]) {
    await landscape.evaluate(
      (e, t) =>
        e.getAnimations().forEach((a) => {
          a.currentTime = t;
        }),
      t,
    );
    const bounds = await landscape.boundingBox();
    const win = await page.locator('.carriage-window').boundingBox();
    expect(bounds.x).toBeLessThanOrEqual(win.x + 1);
    expect(bounds.x + bounds.width).toBeGreaterThanOrEqual(win.x + win.width - 1);
    await page.screenshot({ path: `${output}/pan-${t}.png` });
  }
  await seek(56000);
  await page.screenshot({ path: `${output}/transition.png` });
  const pole = page.locator('.carriage-telegraph');
  await pole.evaluate((e) =>
    e.getAnimations().forEach((a) => {
      a.currentTime = 6200;
    }),
  );
  const windowBox = await page.locator('.carriage-window').boundingBox();
  const poleBox = await pole.locator('svg').boundingBox();
  expect(poleBox.width / windowBox.width).toBeGreaterThanOrEqual(0.13);
  expect(poleBox.x).toBeGreaterThan(windowBox.x);
  expect(poleBox.x).toBeLessThan(windowBox.x + windowBox.width);
  await page.screenshot({ path: `${output}/passing-pole.png` });
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: 1200 });
    await page.screenshot({ path: `${output}/scene-${width}.png` });
    await expect(outlines).toHaveCount(0);
  }
  // Real pointer activation, in addition to keyboard access.
  const book = page.locator('[data-object-id=desk-kailash]');
  const bookBox = await book.boundingBox();
  // Enter with the pointer first, as a visitor does; hover pauses the slow sway.
  await page.mouse.move(bookBox.x + bookBox.width / 2, bookBox.y + bookBox.height / 2);
  await book.click();
  for (const e of await page
    .locator('.carriage-telegraph,.carriage-scenery-snow,.carriage-scenery-sea')
    .all())
    await expect(e).toHaveCSS('animation-play-state', 'paused');
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.carriage')).toHaveAttribute('data-paused', 'true');
  await expect(pole).toHaveCSS('animation-play-state', 'paused');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(pole).toHaveCSS('display', 'none');
  for (const selector of ['.carriage-scenery-snow', '.carriage-scenery-sea']) {
    await expect(page.locator(selector).first()).toHaveCSS('opacity', '0');
    await expect(page.locator(selector).first()).toHaveCSS('animation-name', 'none');
  }
  const failed = await browser.newPage();
  await failed.route('**/*carriage-interior*', (route) => route.abort());
  await failed.goto(`${base}/lab/carriage/`);
  await expect(failed.locator('.art-unavailable')).toBeVisible();
  for (const text of await failed.locator('.carriage-object-label').all())
    await expect(text).toHaveCSS('opacity', '1');
  await failed.close();
  console.log(
    JSON.stringify({
      outlines: 0,
      contextualLabels: true,
      keyboardAndPointer: true,
      scenery: ['lake', 'snow', 'sea'],
      passingPoles: true,
      pauseAndReducedMotion: true,
      artworkFailureLabels: true,
    }),
  );
} finally {
  await browser.close();
}

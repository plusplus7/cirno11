import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const base = process.env.QA_BASE_URL || 'http://localhost:4100';
const output = process.env.QA_SCREENSHOT_DIR || 'output/carriage/motion';
await fs.mkdir(output, { recursive: true });
const browser = await launchQaBrowser(chromium, undefined, { channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
try {
  await page.goto(`${base}/lab/carriage/`);
  await expect(page.locator('.carriage-character-blink')).toBeAttached();
  await expect(page.locator('.carriage-character-hair')).toBeAttached();
  await expect(page.locator('.carriage-ride')).toBeVisible();
  await page.waitForFunction(() =>
    Array.from(
      document.querySelectorAll(
        '.carriage-interior,.carriage-character-blink,.carriage-character-hair',
      ),
    ).every((image) => image.complete && image.naturalWidth > 0),
  );
  await page.locator('.carriage-artboard').evaluate((e) => {
    for (const a of e.getAnimations({ subtree: true })) {
      a.pause();
      a.currentTime = 0;
    }
  });
  const seek = async (selector, time) => {
    await page.locator(selector).evaluate((e, t) => {
      for (const a of e.getAnimations()) a.currentTime = t;
    }, time);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  };
  const portrait = async (name) => {
    const rect = await page.locator('.carriage-artboard').boundingBox();
    await page.screenshot({
      path: `${output}/${name}.png`,
      clip: {
        x: rect.x + rect.width * 0.52,
        y: rect.y + rect.height * 0.16,
        width: rect.width * 0.21,
        height: rect.height * 0.4,
      },
    });
  };
  await seek('.carriage-character-blink', 1500);
  expect(
    await page
      .locator('.carriage-character-blink')
      .evaluate((e) => Number(getComputedStyle(e).opacity)),
  ).toBe(0);
  await portrait('eyes-open');
  await seek('.carriage-character-blink', 3950);
  expect(
    await page
      .locator('.carriage-character-blink')
      .evaluate((e) => Number(getComputedStyle(e).opacity)),
  ).toBeGreaterThan(0.95);
  await portrait('blink');
  await seek('.carriage-character-blink', 4500);
  expect(
    await page
      .locator('.carriage-character-blink')
      .evaluate((e) => Number(getComputedStyle(e).opacity)),
  ).toBe(0);
  await seek('.carriage-character-hair', 5952);
  expect(
    await page.locator('.carriage-character-hair').evaluate((e) => getComputedStyle(e).transform),
  ).not.toBe('matrix(1, 0, 0, 1, 0, 0)');
  await portrait('tuft-movement');
  await seek('.carriage-ride', 1000);
  const before = {
    image: await page.locator('.carriage-interior').boundingBox(),
    target: await page.locator('[data-object-id=desk-kailash]').boundingBox(),
    header: await page.locator('.carriage-app').boundingBox(),
  };
  await seek('.carriage-ride', 5824);
  const after = {
    image: await page.locator('.carriage-interior').boundingBox(),
    target: await page.locator('[data-object-id=desk-kailash]').boundingBox(),
    header: await page.locator('.carriage-app').boundingBox(),
  };
  const delta = after.image.y - before.image.y;
  expect(Math.abs(delta)).toBeGreaterThan(0.4);
  expect(Math.abs(delta)).toBeLessThan(3.5);
  expect(after.target.y - before.target.y).toBeCloseTo(delta, 2);
  expect(after.header.y).toBe(before.header.y);
  await seek('.carriage-ride', 12224);
  expect((await page.locator('.carriage-interior').boundingBox()).y).toBeCloseTo(after.image.y, 2);
  await seek('.carriage-ride', 6200);
  expect((await page.locator('.carriage-interior').boundingBox()).y).toBeCloseTo(before.image.y, 2);
  await page.locator('[data-object-id=desk-kailash]').focus();
  await page.keyboard.press('Enter');
  for (const selector of [
    '.carriage-ride',
    '.carriage-character-blink',
    '.carriage-character-hair',
  ])
    expect(
      await page.locator(selector).evaluate((e) => getComputedStyle(e).animationPlayState),
    ).toBe('paused');
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.carriage')).toHaveAttribute('data-paused', 'true');
  for (const selector of [
    '.carriage-ride',
    '.carriage-character-blink',
    '.carriage-character-hair',
  ])
    expect(
      await page.locator(selector).evaluate((e) => getComputedStyle(e).animationPlayState),
    ).toBe('paused');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const selector of [
    '.carriage-ride',
    '.carriage-character-blink',
    '.carriage-character-hair',
  ])
    expect(await page.locator(selector).evaluate((e) => getComputedStyle(e).animationName)).toBe(
      'none',
    );
  expect(
    await page.locator('.carriage-character-blink').evaluate((e) => getComputedStyle(e).opacity),
  ).toBe('0');
  console.log(
    JSON.stringify(
      {
        blink: true,
        tufts: true,
        railCadence: true,
        alignedTargets: true,
        stableReading: true,
        pausedAndReduced: true,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

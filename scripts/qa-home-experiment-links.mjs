import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const base = process.env.QA_BASE_URL || 'http://127.0.0.1:4177';
const output = 'output/home-experiment-links';
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const requests = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    const group = page.locator('.experiment-links');
    const nav = page.getByRole('navigation', { name: '归档入口' });
    await expect(group).toHaveAttribute('data-running', 'false');
    await group.scrollIntoViewIfNeeded();
    await expect(group).toHaveAttribute('data-running', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const about = nav.locator('a[href="/about"]');
    await about.focus();
    await page.keyboard.press('Tab');
    const carriage = nav.getByRole('link', { name: '旅行车厢 · 实验', exact: true });
    const radio = nav.getByRole('link', { name: '沿途阅读电台 · 实验', exact: true });
    await expect(carriage).toBeFocused();
    await expect(carriage.locator('.experiment-label')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(radio).toBeFocused();
    await expect(radio.locator('.experiment-label')).toBeVisible();
    for (const link of [carriage, radio]) {
      await link.focus();
      const box = await link.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(await link.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
    }
    const before = await group.evaluate((el) =>
      [...el.querySelectorAll('.icon-motion')].map((node) => ({
        transform: getComputedStyle(node).transform,
        opacity: getComputedStyle(node).opacity,
      })),
    );
    await page.waitForTimeout(350);
    const after = await group.evaluate((el) =>
      [...el.querySelectorAll('.icon-motion')].map((node) => ({
        transform: getComputedStyle(node).transform,
        opacity: getComputedStyle(node).opacity,
      })),
    );
    expect(after[0].transform).not.toBe(before[0].transform);
    expect(after[3].opacity).not.toBe(before[3].opacity);
    expect(
      requests.some((url) =>
        /\/data\/carriage|carriage-interior|carriage-scenery|carriage-scene/.test(url),
      ),
    ).toBe(false);
    await page.screenshot({ path: `${output}/navigation-${width}.png` });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(group).toHaveAttribute('data-running', 'false');
    expect(
      await group.evaluate((el) =>
        el.getAnimations({ subtree: true }).every((animation) => animation.playState === 'paused'),
      ),
    ).toBe(true);
    await group.scrollIntoViewIfNeeded();
    await expect(group).toHaveAttribute('data-running', 'true');
    // Controlled document-hidden event exercises the visibility gate without freezing the test driver.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(group).toHaveAttribute('data-running', 'false');
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(group).toHaveAttribute('data-running', 'true');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await group.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    await page.screenshot({ path: `${output}/reduced-motion-${width}.png` });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }
  for (const [name, route] of [
    ['旅行车厢 · 实验', '/lab/carriage'],
    ['沿途阅读电台 · 实验', '/lab/reading-radio'],
  ]) {
    const link = page
      .getByRole('navigation', { name: '归档入口' })
      .getByRole('link', { name, exact: true });
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`${base}${route}`);
    if (route === '/lab/carriage') await expect(page.locator('.carriage-app')).toBeVisible();
    else await expect(page.locator('.reading-radio')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('navigation', { name: '归档入口' })).toBeVisible();
  }
  const result = {
    passed: true,
    widths: [1440, 390],
    motionSampled: true,
    reducedMotion: true,
    offscreenPaused: true,
    controlledHiddenEventPaused: true,
    keyboardNavigationAndBack: true,
    noExperimentArtworkBeforeEntry: true,
  };
  await fs.writeFile(`${output}/result.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}

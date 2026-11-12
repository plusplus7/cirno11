import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const base = process.env.QA_BASE_URL || 'http://localhost:4101';
const out = 'output/carriage/map-registration';
await fs.mkdir(out, { recursive: true });
const browser = await launchQaBrowser(chromium, undefined, { channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
    reducedMotion: 'reduce',
  });
  // Real local public content metadata and configured map/scene; no source content is rewritten.
  for (const [route, file] of [
    ['carriage', 'config/carriage-placements.json'],
    ['carriage-scene', 'config/carriage-scene.json'],
  ]) {
    const json = JSON.parse(await fs.readFile(file, 'utf8'));
    await page.route(`**/data/${route}.json`, (r) => r.fulfill({ json }));
  }
  await page.goto(`${base}/lab/carriage`);
  const wall = page.getByRole('button', { name: '墙上的世界地图', exact: true });
  await expect(wall).toBeVisible();
  await page.locator('.carriage-wall-pin[data-point-id="seattle"]').hover();
  await expect(wall.locator('.carriage-object-label')).toHaveText('美国·西雅图');
  await wall.click();
  const map = page.locator('.carriage-map');
  await expect(map).toBeVisible();
  let maxError = 0;
  for (const width of [800, 1024, 1440, 1920])
    for (const zoom of [0.8, 1, 1.25, 1.5]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.locator('body').evaluate((el, value) => {
        el.style.zoom = String(value);
      }, zoom);
      const errors = await map.evaluate((el) => {
        const atlas = el.querySelector('svg').getBoundingClientRect();
        return [...el.querySelectorAll('.carriage-map-point')].map((pin) => {
          const rect = pin.querySelector('.carriage-map-dot').getBoundingClientRect();
          return Math.hypot(
            rect.x + rect.width / 2 - (atlas.x + (atlas.width * parseFloat(pin.style.left)) / 100),
            rect.y + rect.height / 2 - (atlas.y + (atlas.height * parseFloat(pin.style.top)) / 100),
          );
        });
      });
      for (const error of errors) {
        expect(error).toBeLessThan(1);
        maxError = Math.max(maxError, error);
      }
      const tagPoint = page.locator('.carriage-map-point[data-point-id="meili"]');
      await tagPoint.focus();
      await page.keyboard.press('Shift');
      await expect(tagPoint.getByRole('tooltip')).toBeVisible();
      const clipped = await tagPoint.getByRole('tooltip').evaluate((el) => {
        const tag = el.getBoundingClientRect();
        const pane = el.closest('.carriage-map-workspace').getBoundingClientRect();
        return (
          tag.left < Math.max(0, pane.left) - 1 ||
          tag.right > Math.min(innerWidth, pane.right) + 1 ||
          tag.top < Math.max(0, pane.top) - 1 ||
          tag.bottom > Math.min(innerHeight, pane.bottom) + 1
        );
      });
      expect(clipped, `tooltip bounds at ${width}px / zoom ${zoom}`).toBe(false);
    }
  await page.locator('body').evaluate((el) => {
    el.style.zoom = '1';
  });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.evaluate(() => document.activeElement?.blur());
  const yunnan = page.locator('.carriage-map-point[data-point-id="meili"]');
  const tooltip = yunnan.getByRole('tooltip');
  await yunnan.hover();
  await expect(tooltip).toHaveText('云南·德钦·飞来寺观景台 / 云南·德钦·雨崩村');
  await expect(tooltip).toBeVisible();
  await tooltip.hover();
  await expect(tooltip).toBeVisible();
  await page.screenshot({ path: `${out}/hover.png` });
  await page.mouse.move(2, 2);
  await expect(tooltip).toBeHidden();
  await yunnan.focus();
  await page.keyboard.press('Shift');
  await expect(tooltip).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
  await expect(map).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(tooltip).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(yunnan).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.carriage-targets button')).toHaveCount(2);
  await page.screenshot({ path: `${out}/focus.png` });
  // Force the narrow-map clipping case independently of the production grid width.
  await page.setViewportSize({ width: 800, height: 900 });
  await page.locator('body').evaluate((el) => {
    el.style.zoom = '1.5';
  });
  await map.evaluate((el) => {
    el.style.width = '182px';
  });
  await page.locator('.carriage-map-workspace').evaluate((el) => {
    const pin = el.querySelector('[data-point-id="meili"]');
    el.scrollTop = Math.max(0, pin.offsetTop - 12);
  });
  await expect
    .poll(() =>
      tooltip.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const pane = el.closest('.carriage-map-workspace').getBoundingClientRect();
        return (
          rect.left >= Math.max(0, pane.left) - 1 &&
          rect.right <= Math.min(innerWidth, pane.right) + 1 &&
          rect.top >= Math.max(0, pane.top) - 1 &&
          rect.bottom <= Math.min(innerHeight, pane.bottom) + 1
        );
      }),
    )
    .toBe(true);
  await expect(tooltip).toBeVisible();
  await page.screenshot({ path: `${out}/narrow.png` });
  console.log(
    JSON.stringify({
      viewports: 4,
      layoutZooms: 4,
      maxError,
      tooltipBounds: true,
      narrowMap: true,
      wallLabel: true,
      groupedLocations: true,
      hoverPersistence: true,
      keyboard: true,
      escapeDismissal: true,
      selectionPreserved: true,
    }),
  );
} finally {
  await browser.close();
}

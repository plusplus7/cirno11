import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect as baseExpect } from '@playwright/test';
import fs from 'node:fs/promises';
// Public-network functional waits are separate from the controlled performance gates.
const qaTimeout = Number(process.env.QA_EXPECT_TIMEOUT_MS || 5000);
const expect = baseExpect.configure({ timeout: qaTimeout });

const base = process.env.QA_BASE_URL || 'http://localhost:4100';
const out = 'output/carriage/curation/20261106-wall-map/browser';
await fs.mkdir(out, { recursive: true });
const points = JSON.parse(await fs.readFile('dist/data/carriage.json', 'utf8'));
const scene = JSON.parse(await fs.readFile('config/carriage-scene.json', 'utf8'));
const fixture = {
  id: 'trip-ui-test',
  longitude: -58.38,
  latitude: -34.6,
  targets: [],
  visits: [{ id: 'ui-test', title: '测试独立出行', date: '2024-02-29' }],
};
const browser = await launchQaBrowser(chromium, undefined, { channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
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
  await page.route('**/data/carriage.json', (r) => r.fulfill({ json: [...points, fixture] }));
  await page.goto(base + '/lab/carriage/');
  const wall = page.getByRole('button', { name: '墙上的世界地图', exact: true });
  await expect(wall).toBeVisible();
  await expect(page.locator('.carriage-wall-pin')).toHaveCount(points.length + 1);
  await expect(page.locator('.carriage-object[data-tier=wall]')).toHaveCount(10);
  const photos = scene.objects.filter((o) => o.tier === 'wall');
  expect(new Set(photos.map((p) => p.y)).size).toBeGreaterThanOrEqual(8);
  expect(new Set(photos.map((p) => p.rotation)).size).toBeGreaterThanOrEqual(6);
  await wall.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.carriage-map-workspace')).toBeVisible();
  await page.getByRole('button', { name: '测试独立出行 · 2024-02-29', exact: true }).click();
  await expect(page.locator('.carriage-visit strong')).toHaveText('测试独立出行');
  await expect(page.locator('.carriage-visit time')).toHaveText('2024-02-29');
  await expect(page.locator('.carriage-targets button')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Focused map-point Escape first dismisses its tooltip, then closes the map.
  await expect(
    page.getByRole('button', { name: '测试独立出行 · 2024-02-29', exact: true }),
  ).toHaveClass(/tooltip-dismissed/);
  await page.keyboard.press('Escape');
  await expect(wall).toBeFocused();
  await page.unroute('**/data/carriage.json');
  await page.reload();
  await expect(page.locator('.carriage-wall-pin')).toHaveCount(points.length);
  await page
    .locator('.carriage')
    .evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.mouse.move(20, 20);
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: 1200 });
    await page.screenshot({ path: `${out}/scene-${width}.png`, fullPage: true });
  }
  const failed = await browser.newPage();
  await failed.route('**/data/carriage.json', (r) =>
    r.fulfill({ status: 503, body: 'unavailable' }),
  );
  await failed.goto(base + '/lab/carriage/');
  await failed.getByRole('button', { name: '墙上的世界地图', exact: true }).focus();
  await failed.keyboard.press('Enter');
  await expect(failed.getByText('地图点位未能加载。')).toBeVisible();
  await failed.unroute('**/data/carriage.json');
  await failed.getByRole('button', { name: '重试', exact: true }).click();
  await expect(failed.locator('.carriage-map-point').first()).toBeVisible();
  await failed.close();
  const malformed = await browser.newPage();
  await malformed.route('**/data/carriage.json', (r) =>
    r.fulfill({ json: { message: 'malformed map payload' } }),
  );
  await malformed.goto(base + '/lab/carriage/');
  await expect(malformed.locator('.carriage')).toBeVisible();
  await malformed.getByRole('button', { name: '墙上的世界地图', exact: true }).focus();
  await malformed.keyboard.press('Enter');
  await expect(malformed.getByText('地图点位未能加载。')).toBeVisible();
  await malformed.unroute('**/data/carriage.json');
  await malformed.getByRole('button', { name: '重试', exact: true }).click();
  await expect(malformed.locator('.carriage-map-point').first()).toBeVisible();
  await malformed.close();
  console.log(
    JSON.stringify({
      wallMap: true,
      redPins: points.length + 1,
      standaloneTrip: true,
      noInventedContent: true,
      scatteredPhotos: 10,
      mapRetry: true,
    }),
  );
} finally {
  await browser.close();
}

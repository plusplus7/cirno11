import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect as baseExpect } from '@playwright/test';
import fs from 'node:fs/promises';
// Public-network functional waits are separate from the controlled performance gates.
const qaTimeout = Number(process.env.QA_EXPECT_TIMEOUT_MS || 5000);
const expect = baseExpect.configure({ timeout: qaTimeout });

const base = process.env.QA_BASE_URL || 'http://localhost:4100';
const out = process.env.QA_SCREENSHOT_DIR || 'output/carriage/curation/20261106-first/browser';
await fs.mkdir(out, { recursive: true });
const scene = JSON.parse(
  await fs
    .readFile('dist/data/carriage-scene.json', 'utf8')
    .catch(() => fs.readFile('config/carriage-scene.json', 'utf8')),
);
const data = JSON.parse(await fs.readFile('dist/data/manifest.json', 'utf8'));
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
  await page.goto(base + '/lab/carriage/');
  await expect(page.locator('.carriage-object')).toHaveCount(scene.objects.length);
  await expect(page.locator('.carriage-hotspot')).toHaveCount(0);
  await expect(page.locator('.carriage-object[data-tier="table"]')).toHaveCount(2);
  await expect(page.locator('.carriage-object[data-tier="shelf"]')).toHaveCount(3);
  await expect(page.locator('.carriage-object[data-tier="wall"]')).toHaveCount(10);
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.carriage-object svg image')].every((i) => i.href.baseVal),
  );
  // Confirm the actual photo assets decode, rather than counting blank picture frames.
  const loaded = await page
    .locator('.carriage-object[data-asset="photo"] image')
    .evaluateAll(async (imgs) =>
      Promise.all(
        imgs.map(
          (e) =>
            new Promise((resolve) => {
              const i = new Image();
              i.onload = () => resolve(i.naturalWidth > 0);
              i.onerror = () => resolve(false);
              i.src = e.href.baseVal;
            }),
        ),
      ),
    );
  expect(loaded.every(Boolean)).toBe(true);
  expect(loaded).toHaveLength(11);
  await page.locator('.carriage-artboard').evaluate((e) =>
    e.getAnimations({ subtree: true }).forEach((a) => {
      a.pause();
      a.currentTime = 0;
    }),
  );
  for (const outline of await page.locator('.carriage-object-contour').all())
    await expect(outline).toHaveCSS('opacity', '0');
  const journal = page.locator('[data-object-id="desk-kailash"]');
  const spot = await journal.locator('.carriage-object-hit').evaluate((path) => {
    const b = path.getBBox();
    for (let y = 0.2; y < 0.9; y += 0.1)
      for (let x = 0.2; x < 0.9; x += 0.1) {
        const p = new DOMPoint(b.x + b.width * x, b.y + b.height * y);
        if (path.isPointInFill(p)) {
          const s = p.matrixTransform(path.getScreenCTM());
          return { x: s.x, y: s.y };
        }
      }
    throw Error('No opaque hit point');
  });
  await page.mouse.move(spot.x, spot.y);
  await expect(journal.locator('.carriage-object-contour')).toHaveCSS('opacity', '1');
  await expect(journal.locator('.carriage-object-label')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: out + '/hover-journal.png', fullPage: true });
  await page.mouse.click(spot.x, spot.y);
  await expect(page.locator('.carriage-reader > header h2')).toHaveText(
    data.posts.find((p) => p.slug === '202609.kailash').title,
  );
  await page.keyboard.press('Escape');
  await expect(journal).toBeFocused();
  for (const o of scene.objects.filter((o) => o.action.kind === 'post')) {
    const button = page.locator(`[data-object-id="${o.id}"]`);
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.carriage-reader > header h2')).toHaveText(
      data.posts.find((p) => p.slug === o.action.slug).title,
    );
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
  }
  for (const o of scene.objects.filter((o) => o.action.kind === 'photo')) {
    const button = page.locator(`[data-object-id="${o.id}"]`);
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('dialog')).toBeVisible();
    await expect(page.locator('dialog strong')).toHaveText(
      data.photos.find((p) => p.id === o.action.id).title,
    );
    await page.getByRole('button', { name: '关闭照片', exact: true }).click();
    await expect(button).toBeFocused();
  }
  let archiveCount = 0;
  for (const o of scene.objects.filter(
    (o) => o.action.kind === 'collection' && o.action.content === 'posts',
  )) {
    const button = page.locator(`[data-object-id="${o.id}"]`);
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.carriage-book')).toHaveCount(o.action.targets.length);
    archiveCount += o.action.targets.length;
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
  }
  expect(archiveCount).toBe(data.posts.length - 4);
  const archive = scene.objects.find(
    (o) => o.action.kind === 'collection' && o.action.targets.length > 1,
  );
  const archiveButton = page.locator(`[data-object-id="${archive.id}"]`);
  await archiveButton.focus();
  await page.keyboard.press('Enter');
  const selected = await page.locator('.carriage-book').nth(1).textContent();
  await page.locator('.carriage-book').nth(1).click();
  await page.keyboard.press('Escape');
  await archiveButton.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.carriage-reader > header h2')).toHaveText(selected);
  await page.keyboard.press('Escape');
  await page
    .locator('.carriage')
    .evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.mouse.move(20, 20);
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: 1200 });
    await page.screenshot({ path: `${out}/scene-${width}.png`, fullPage: true });
  }
  // Hover/focus are cosmetic only; reduced motion retains direct content access.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.carriage-ride')).toHaveCSS('animation-name', 'none');
  const failed = await browser.newPage();
  await failed.route('**/data/carriage-scene.json', (r) =>
    r.fulfill({ status: 503, body: 'unavailable' }),
  );
  await failed.goto(base + '/lab/carriage/');
  await expect(failed.getByRole('button', { name: '重试布置', exact: true })).toBeVisible();
  await expect(failed.getByRole('link', { name: '查看文章', exact: true })).toBeVisible();
  await failed.unroute('**/data/carriage-scene.json');
  await failed.getByRole('button', { name: '重试布置', exact: true }).click();
  await expect(failed.locator('.carriage-object')).toHaveCount(scene.objects.length);
  await failed.close();
  console.log(
    JSON.stringify({
      objects: scene.objects.length,
      table: 2,
      shelf: 3,
      wallPhotos: 10,
      realPhotosDecoded: 11,
      archivePosts: archiveCount,
      exactTargets: true,
      hoverAndKeyboard: true,
      manifestRecovery: true,
    }),
  );
} finally {
  await browser.close();
}

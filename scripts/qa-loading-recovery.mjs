import { qaSettings, launchQaBrowser } from './lib/browserQa.mjs';
import fs from 'node:fs/promises';
import { chromium, expect as baseExpect } from '@playwright/test';
// Public-network functional waits are separate from the controlled performance gates.
const { origin: base, timeout: qaTimeout } = qaSettings();
const expect = baseExpect.configure({ timeout: qaTimeout });

const browser = await launchQaBrowser(chromium, qaTimeout);

try {
  for (const asset of ['**/carriage-scenery.*', '**/carriage-interior*']) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.route(asset, (r) => r.abort());
    await p.goto(base + '/lab/carriage/');
    await expect(p.locator('[data-object-id=return-blog]')).toBeVisible({
      timeout: Math.max(8000, qaTimeout),
    });
    await expect(p.getByRole('button', { name: '重试画面', exact: true })).toBeVisible();
    await p.waitForTimeout(700);
    await expect(p.locator('.carriage')).toHaveAttribute('data-initial-ready', 'false');
    await p.unroute(asset);
    await p.getByRole('button', { name: '重试画面', exact: true }).click();
    await expect(p.locator('.carriage-interior')).toBeVisible({
      timeout: Math.max(5000, qaTimeout),
    });
    await expect(p.locator('.carriage')).toHaveAttribute('data-initial-ready', 'true', {
      timeout: Math.max(10000, qaTimeout),
    });
    await p.close();
  }
  const props = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await props.route('**/console.*.webp', (r) => r.abort());
  await props.goto(base + '/lab/carriage/');
  await expect(props.locator('[data-asset=console]')).toHaveClass(/object-unavailable/);
  await expect(props.locator('.carriage')).toHaveAttribute('data-initial-ready', 'false');
  await expect(props.locator('[data-object-id=return-blog]')).toBeVisible();
  const retryProps = props.getByRole('button', { name: '重试收藏图片', exact: true });
  await expect(retryProps).toBeVisible();
  await props.unroute('**/console.*.webp');
  await retryProps.click();
  await expect(props.locator('.carriage')).toHaveAttribute('data-initial-ready', 'true', {
    timeout: Math.max(10000, qaTimeout),
  });
  await expect(props.locator('.object-unavailable')).toHaveCount(0);
  await expect(props.locator('.carriage-object')).toHaveCount(25);
  await props.close();
  const manifest = JSON.parse(await fs.readFile('dist/data/manifest.json', 'utf8'));
  const config = JSON.parse(await fs.readFile('dist/data/carriage-scene.json', 'utf8'));
  const photoObject = config.objects.find((o) => o.asset === 'photo' && o.photoSource);
  const photo = manifest.photos.find((p) => p.id === photoObject.action.id);
  const fallback = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await fallback.route('**' + new URL(photoObject.photoSource, base).pathname, (r) => r.abort());
  const fallbackBytes = await fs.readFile('dist' + new URL(photoObject.photoSource, base).pathname);
  await fallback.route('**' + new URL(photo.thumbnailUrl, base).pathname, (r) =>
    r.fulfill({ body: fallbackBytes, contentType: 'image/webp' }),
  );
  await fallback.goto(base + '/lab/carriage/');
  await expect(fallback.locator(`[data-object-id="${photoObject.id}"] image`)).toHaveAttribute(
    'href',
    photo.thumbnailUrl,
  );
  await expect(fallback.locator('.carriage')).toHaveAttribute('data-initial-ready', 'true', {
    timeout: Math.max(10000, qaTimeout),
  });
  await expect(fallback.locator('.object-unavailable')).toHaveCount(0);
  await fallback.close();
  const slow = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  let release;
  const pending = new Promise((r) => (release = r));
  await slow.route('**/data/carriage.json', async (r) => {
    await pending;
    await r.continue();
  });
  await slow.goto(base + '/lab/carriage/');
  await slow.locator('[data-object-id=return-blog]').waitFor();
  await slow.waitForTimeout(700);
  await expect(slow.locator('.carriage')).toHaveAttribute('data-initial-ready', 'false');
  expect(await slow.locator('.carriage-wall-pin').count()).toBe(0);
  release();
  await expect(slow.locator('.carriage')).toHaveAttribute('data-initial-ready', 'true', {
    timeout: Math.max(10000, qaTimeout),
  });
  const expectedPoints = JSON.parse(await fs.readFile('dist/data/carriage.json', 'utf8'));
  await expect(slow.locator('.carriage-wall-pin')).toHaveCount(expectedPoints.length);
  expect(
    (
      await slow
        .locator('.carriage-wall-pin')
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-point-id')))
    ).sort(),
  ).toEqual(expectedPoints.map((point) => point.id).sort());
  await slow.close();
  console.log(
    'failed lake retains controls and retry; pending map cannot satisfy initial readiness passed',
  );
} finally {
  await browser.close();
}

import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
const base = process.env.QA_BASE_URL || 'http://localhost:4100';
const mediaTimeout = Number(process.env.QA_MEDIA_TIMEOUT || 60000);
const source = process.env.QA_PUBLIC_SNAPSHOT || 'output/carriage/public-snapshot';
const captures = process.env.QA_SCREENSHOT_DIR || 'output/carriage/revision';
const manifest = JSON.parse(await fs.readFile(path.join(source, 'manifest.json'), 'utf8'));
let totalImages = 0;
for (const post of manifest.posts) {
  const name = `${encodeURIComponent(post.slug)}.json`;
  const original = JSON.parse(await fs.readFile(path.join(source, 'posts', name), 'utf8'));
  const local = JSON.parse(await fs.readFile(path.join('dist/data/posts', name), 'utf8'));
  expect(local.html).toBe(original.html);
  totalImages += (original.html.match(/<img\b/g) || []).length;
}
expect(totalImages).toBeGreaterThan(0);
const slug = process.env.QA_IMAGE_ARTICLE || '202609.kailash';
const original = JSON.parse(
  await fs.readFile(path.join(source, 'posts', `${encodeURIComponent(slug)}.json`), 'utf8'),
);
const browser = await launchQaBrowser(chromium, undefined, { channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await fs.mkdir(captures, { recursive: true });
// Keep network diagnostics useful without printing media query credentials.
const mediaFailures = [];
const publicIdentity = (raw) => {
  const url = new URL(raw);
  return `${url.origin}${url.pathname}`;
};
page.on('requestfailed', (request) => {
  if (request.resourceType() === 'image')
    mediaFailures.push({
      source: publicIdentity(request.url()),
      failure: request.failure()?.errorText,
    });
});
page.on('response', (response) => {
  if (response.request().resourceType() === 'image' && response.status() >= 400)
    mediaFailures.push({ source: publicIdentity(response.url()), status: response.status() });
});
try {
  await page.goto(`${base}/lab/carriage/`);
  await expect(page.locator('[data-object-id=desk-kailash]')).toBeVisible();
  await page.screenshot({
    path: `${captures}/scene-red-wolf.png`,
    fullPage: true,
  });
  await page.locator('[data-object-id=desk-kailash]').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: original.title, exact: true }).click();
  await expect(page.locator('.carriage-reader .article-body')).toBeVisible();
  const expected = await page.evaluate(
    (html) =>
      Array.from(new DOMParser().parseFromString(html, 'text/html').querySelectorAll('img')).map(
        (image) => image.getAttribute('src'),
      ),
    original.html,
  );
  await expect(page.locator('.carriage-reader .article-body img')).toHaveCount(expected.length);
  expect(
    await page
      .locator('.carriage-reader .article-body img')
      .evaluateAll((images) => images.map((image) => image.getAttribute('src'))),
  ).toEqual(expected);
  await page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('.carriage-reader .article-body img')).every(
        (image) => image.complete && image.naturalWidth > 0,
      ),
    {},
    { timeout: mediaTimeout },
  );
  await page.screenshot({
    path: `${captures}/article-images-bookshelf.png`,
    fullPage: true,
  });
  await page.goto(`${base}/blog/${encodeURIComponent(slug)}/`);
  await expect(page.locator('.article-body img')).toHaveCount(expected.length);
  expect(
    await page
      .locator('.article-body img')
      .evaluateAll((images) => images.map((image) => image.getAttribute('src'))),
  ).toEqual(expected);
  await page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('.article-body img')).every(
        (image) => image.complete && image.naturalWidth > 0,
      ),
    {},
    { timeout: mediaTimeout },
  );
  await page.screenshot({
    path: `${captures}/article-images-canonical.png`,
    fullPage: true,
  });
  console.log(
    JSON.stringify(
      {
        articlesPreserved: manifest.posts.length,
        totalInlineImagesPreserved: totalImages,
        imageBearingArticle: slug,
        loadedImagesPerView: expected.length,
        bodyMocked: false,
      },
      null,
      2,
    ),
  );
} catch (error) {
  const images = await page.locator('.article-body img').evaluateAll((images) =>
    images.map((image) => {
      const url = new URL(image.currentSrc || image.src);
      return {
        source: `${url.origin}${url.pathname}`,
        complete: image.complete,
        width: image.naturalWidth,
      };
    }),
  );
  console.error(JSON.stringify({ images, mediaFailures }, null, 2));
  throw error;
} finally {
  await browser.close();
}

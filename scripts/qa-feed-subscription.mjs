import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';

// Inspect a real built release, using only a temporary loopback static server.
const root = path.resolve(process.env.QA_FEED_BUILD || 'dist');
const captures = process.env.QA_SCREENSHOT_DIR || 'output/feed-subscription';
const manifest = JSON.parse(await fs.readFile(path.join(root, 'data/manifest.json'), 'utf8'));
const app = express();
app.use(express.static(root));
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve, reject) => {
  server.once('listening', resolve);
  server.once('error', reject);
});
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true });
  await fs.mkdir(captures, { recursive: true });
  const page = await browser.newPage();
  const response = await page.request.get(`${base}/atom.xml`);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/(?:application|text)\/(?:atom\+)?xml/);
  const xml = await response.text();
  const feed = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('Invalid Atom XML');
    return {
      namespace: doc.documentElement.namespaceURI,
      self: doc.querySelector('feed > link[rel="self"]')?.getAttribute('href'),
      author: doc.querySelector('feed > author > name')?.textContent,
      titles: [...doc.querySelectorAll('entry > title')].map((el) => el.textContent),
    };
  }, xml);
  expect(feed.namespace).toBe('http://www.w3.org/2005/Atom');
  expect(feed.author).toBe('加七');
  expect(feed.titles).toEqual(
    [...manifest.posts]
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
      .map((post) => post.title),
  );
  expect(feed.self).toMatch(/^https?:\/\/.+\/atom\.xml$/);
  const articleRoute = `/blog/${encodeURIComponent(manifest.posts[0].slug)}`;
  const routes = ['/', '/blog', articleRoute];
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [index, route] of routes.entries()) {
      // Verify discovery in the response itself, independently of hydration.
      const document = await page.request.get(`${base}${route}`);
      expect(document.status()).toBe(200);
      const raw = await document.text();
      expect((raw.match(/type="application\/atom\+xml"/g) || []).length).toBe(1);
      await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
      const feedLink = page
        .locator('.site-footer')
        .getByRole('link', { name: 'RSS 订阅', exact: true });
      await expect(feedLink).toHaveAttribute('href', '/atom.xml');
      await expect(page.locator('head link[type="application/atom+xml"]')).toHaveAttribute(
        'href',
        feed.self,
      );
      const headerFeed = page.locator('.site-nav a[href="/atom.xml"]');
      await expect(headerFeed).toHaveText('RSS 订阅');
      await expect(page.locator('.site-nav a[href="/about"] + a')).toHaveAttribute(
        'href',
        '/atom.xml',
      );
      await page.locator('.site-nav a[href="/about"]').focus();
      await page.keyboard.press('Tab');
      await expect(headerFeed).toBeFocused();
      expect(await headerFeed.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
      await page
        .locator('.site-header')
        .screenshot({ path: `${captures}/header-${width}-${index}.png` });
      await page.locator('.site-footer a').first().focus();
      await page.keyboard.press('Tab');
      await expect(feedLink).toBeFocused();
      expect((await page.locator('.site-footer > span').allTextContents()).slice(-2)).toEqual([
        'ECS & Azure',
        'RSS 订阅',
      ]);
      await expect(page.locator('.site-footer')).not.toContainText('将订阅地址添加到阅读器');
      const focus = await feedLink.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          visible: el.matches(':focus-visible'),
          outline: style.outlineStyle,
          height: el.getBoundingClientRect().height,
        };
      });
      expect(focus.visible).toBe(true);
      expect(focus.outline).not.toBe('none');
      expect(focus.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page
        .locator('.site-footer')
        .screenshot({ path: `${captures}/footer-${width}-${index}.png` });
    }
  }
  await page.goto(base);
  await page.locator('.site-footer').getByRole('link', { name: 'RSS 订阅', exact: true }).waitFor();
  await page.evaluate(() => {
    window.__feedQaMarker = true;
  });
  await page.locator('.site-nav a[href="/blog"]').click();
  await expect(page).toHaveURL(`${base}/blog`);
  expect(await page.evaluate(() => window.__feedQaMarker)).toBe(true);
  await page.locator(`.content-stage a[href="${articleRoute}"]`).first().click();
  await expect(page).toHaveURL(`${base}${articleRoute}`);
  expect(await page.evaluate(() => window.__feedQaMarker)).toBe(true);
  await expect(page.locator('head link[rel="alternate"][type="application/atom+xml"]')).toHaveCount(
    1,
  );
  await expect(page.locator('head link[type="application/atom+xml"]')).toHaveAttribute(
    'href',
    feed.self,
  );
  const navigation = page.waitForNavigation({ waitUntil: 'domcontentloaded' });
  await page.locator('.site-footer').getByRole('link', { name: 'RSS 订阅', exact: true }).click();
  const nativeResponse = await navigation;
  expect(nativeResponse.status()).toBe(200);
  expect(nativeResponse.headers()['content-type']).toMatch(/xml/);
  await expect(page).toHaveURL(`${base}/atom.xml`);
  expect(await page.evaluate(() => window.__feedQaMarker)).toBeUndefined();
  await page.goto(base);
  const headerNavigation = page.waitForNavigation({ waitUntil: 'domcontentloaded' });
  await page.locator('.site-nav a[href="/atom.xml"]').click();
  const headerResponse = await headerNavigation;
  expect(headerResponse.status()).toBe(200);
  expect(headerResponse.headers()['content-type']).toMatch(/xml/);
  await expect(page).toHaveURL(`${base}/atom.xml`);
  const result = {
    passed: true,
    articles: feed.titles.length,
    canonicalFeed: feed.self,
    widths: [1440, 390],
    screenshots: 12,
    headerNativeNavigation: true,
    staticDiscovery: true,
    spaDiscovery: true,
    nativeFeedNavigation: true,
  };
  await fs.writeFile(`${captures}/result.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser?.close();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

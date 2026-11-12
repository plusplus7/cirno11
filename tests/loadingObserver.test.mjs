import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium } from 'playwright';
import { createLoadingObserverScript } from '../scripts/lib/loadingObserver.mjs';
let browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});
const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
async function fixture(expectedMapPointIds, { background = false } = {}) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript({
    content: createLoadingObserverScript({ expectedObjectCount: 25, expectedMapPointIds }),
  });
  let mapRoute, backgroundRoute;
  await page.route('http://loading.test/paper.png', (route) => {
    backgroundRoute = route;
  });
  await page.route('http://loading.test/data/carriage.json', (route) => {
    mapRoute = route;
  });
  await page.route('http://loading.test/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<div class="carriage-artboard" ${background ? 'style="background-image:url(/paper.png)"' : ''}><img class="carriage-interior" src="${pixel}"><img class="carriage-scenery-lake" src="${pixel}">${'<button class="carriage-object"></button>'.repeat(25)}<svg id="pins"></svg></div><script>window.mapRequest=fetch('/data/carriage.json')</script>`,
    }),
  );
  await page.goto('http://loading.test/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__loading.firstFrame !== null);
  await page.waitForTimeout(150);
  return { context, page, map: () => mapRoute, background: () => backgroundRoute };
}
describe('independent full-room map readiness', () => {
  it('does not report25 objects ready while map fetch is held and wall pins are absent', async () => {
    const { context, page, map } = await fixture(['one', 'two']);
    try {
      expect(await page.locator('.carriage-object').count()).toBe(25);
      expect(await page.evaluate(() => window.__loading.allRoom)).toBeNull();
      await map().fulfill({
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'one' }, { id: 'two' }]),
      });
      await page.waitForTimeout(100);
      expect(await page.evaluate(() => window.__loading.allRoom)).toBeNull();
      await page.evaluate(() => {
        document.querySelector('#pins').innerHTML =
          '<circle class="carriage-wall-pin" data-point-id="one"/><circle class="carriage-wall-pin" data-point-id="two"/>';
      });
      await page.waitForFunction(() => window.__loading.allRoom !== null);
    } finally {
      await context.close();
    }
  });
  it('requires a successful completed map response even when the expected pin set is empty', async () => {
    const { context, page, map } = await fixture([]);
    try {
      expect(await page.evaluate(() => window.__loading.allRoom)).toBeNull();
      await map().fulfill({ contentType: 'application/json', body: '[]' });
      await page.waitForFunction(() => window.__loading.allRoom !== null);
    } finally {
      await context.close();
    }
  });
  it('waits for visible CSS background decoding after map and all25 objects are ready', async () => {
    const { context, page, map, background } = await fixture([], { background: true });
    try {
      await map().fulfill({ contentType: 'application/json', body: '[]' });
      await page.waitForTimeout(100);
      expect(await page.evaluate(() => window.__loading.allRoom)).toBeNull();
      await background().fulfill({
        contentType: 'image/png',
        body: Buffer.from(pixel.split(',')[1], 'base64'),
      });
      await page.waitForFunction(() => window.__loading.allRoom !== null);
    } finally {
      await context.close();
    }
  });

  it.each([
    { status: 500, body: '[]' },
    { status: 200, body: '{broken' },
    { status: 200, body: '{}' },
  ])('rejects failed or malformed completed empty-map response $status/$body', async (response) => {
    const { context, page, map } = await fixture([]);
    try {
      await map().fulfill({ contentType: 'application/json', ...response });
      await page.waitForFunction(() => window.__loading.mapResponse.complete);
      await page.waitForTimeout(100);
      expect(await page.evaluate(() => window.__loading.mapReady)).toBe(false);
      expect(await page.evaluate(() => window.__loading.allRoom)).toBeNull();
    } finally {
      await context.close();
    }
  });
});

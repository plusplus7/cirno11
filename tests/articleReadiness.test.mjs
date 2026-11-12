import { it, expect } from 'vitest';
import { chromium } from '@playwright/test';
import { articleBodyReady } from '../scripts/lib/articleReadiness.mjs';
it('requires complete visible article content before marking it readable', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const html =
      '<p>First paragraph</p><p>Final paragraph</p><img src="data:image/svg+xml,%3Csvg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\"/%3E" width="10" height="10">';
    await page.setContent('<article><h1>Title</h1><div class="body">' + html + '</div></article>');
    const ready = () =>
      page.evaluate(({ code, html }) => (0, eval)('(' + code + ')')(html, '.body'), {
        code: articleBodyReady.toString(),
        html,
      });
    expect(await ready()).toBe(true);
    await page.addStyleTag({ content: '.body{display:none}' });
    expect(await ready()).toBe(false);
    await page.locator('style').evaluate((el) => el.remove());
    await page.locator('.body img').evaluate((el) => (el.style.display = 'none'));
    expect(await ready()).toBe(false);
    await page.locator('.body').evaluate((el) => (el.innerHTML = '<p>First paragraph</p>'));
    expect(await ready()).toBe(false);
  } finally {
    await browser.close();
  }
});

it('rejects hidden expected gallery and radio images while retaining below-fold lazy image layout', async () => {
  const { expectedImagesVisible } = await import('../scripts/lib/articleReadiness.mjs');
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(
      '<div style="margin-top:2000px"><img class="photo" width="100" height="100"></div>',
    );
    const check = () =>
      page.evaluate(
        (code) => (0, eval)('(' + code + ')')([{ selector: '.photo', count: 1 }]),
        expectedImagesVisible.toString(),
      );
    expect(await check()).toBe(true);
    await page.locator('.photo').evaluate((el) => (el.style.display = 'none'));
    expect(await check()).toBe(false);
    await page.locator('.photo').evaluate((el) => el.remove());
    expect(await check()).toBe(false);
  } finally {
    await browser.close();
  }
});

it('does not download expected article images while checking incomplete actual content', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    let requests = 0;
    await page.route('https://fixture.test/unexpected-image', (route) => {
      requests++;
      return route.fulfill({ status: 204 });
    });
    await page.setContent('<div class="body"><p>partial</p></div>');
    await page.evaluate(({ code, html }) => (0, eval)('(' + code + ')')(html, '.body'), {
      code: articleBodyReady.toString(),
      html: '<p>complete</p><img src="https://fixture.test/unexpected-image">',
    });
    await page.waitForTimeout(150);
    expect(requests).toBe(0);
  } finally {
    await browser.close();
  }
});

it('parses expected markup once per cached article and ignores generated copy-button text without cloning the live DOM', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(
      '<div class="body"><pre><code>all</code><button class="code-copy-button">Copy</button></pre></div>',
    );
    const result = await page.evaluate((code) => {
      const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      let parses = 0;
      Object.defineProperty(Element.prototype, 'innerHTML', {
        ...descriptor,
        set(value) {
          if (this.tagName === 'TEMPLATE') parses++;
          descriptor.set.call(this, value);
        },
      });
      const check = (0, eval)('(' + code + ')'),
        cache = {};
      const results = [
        check('<pre><code>all</code></pre>', '.body', cache),
        check('<pre><code>all</code></pre>', '.body', cache),
      ];
      return { results, parses, copies: document.querySelectorAll('.code-copy-button').length };
    }, articleBodyReady.toString());
    expect(result).toEqual({ results: [true, true], parses: 1, copies: 1 });
  } finally {
    await browser.close();
  }
});

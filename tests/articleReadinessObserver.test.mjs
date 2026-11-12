import { it, expect } from 'vitest';
import { chromium } from '@playwright/test';
import { articleBodyReady } from '../scripts/lib/articleReadiness.mjs';
import { installArticleReadinessObserver } from '../scripts/lib/articleReadinessObserver.mjs';
const checkerSource = `function(html,selector,cache){window.__checks=(window.__checks||0)+1;return (${articleBodyReady.toString()})(html,selector,cache);}`;
it('ignores unrelated metadata/navigation mutations and disconnects after both complete-body markers', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(
      '<head><title>Before</title></head><body><nav></nav><article data-prerendered-article><div class="article-body"><p>first</p></div></article><div id="root"></div></body>',
    );
    await page.evaluate(installArticleReadinessObserver, {
      checkerSource,
      html: '<p>first</p><p>last</p>',
    });
    await page.evaluate(() => {
      window.__checks = 0;
      document.title = 'After';
      document.querySelector('nav').setAttribute('aria-label', 'new');
    });
    await page.waitForTimeout(30);
    expect(await page.evaluate(() => window.__checks)).toBe(0);
    await page
      .locator('[data-prerendered-article] .article-body')
      .evaluate((el) => el.insertAdjacentHTML('beforeend', '<p>last</p>'));
    await page.waitForFunction(() => window.__refactor.readable !== null);
    expect(await page.evaluate(() => window.__refactor.enhanced)).toBe(null);
    await page.evaluate(() => {
      document.querySelector('#root').innerHTML =
        '<article class="article"><div class="article-body"><p>first</p><p>last</p></div></article>';
      document.querySelector('[data-prerendered-article]').remove();
    });
    await page.waitForFunction(() => window.__refactor.enhanced !== null);
    await page.evaluate(() => {
      window.__checks = 0;
      document.querySelector('.article-body p').setAttribute('title', 'unrelated');
    });
    await page.waitForTimeout(30);
    expect(await page.evaluate(() => window.__checks)).toBe(0);
  } finally {
    await browser.close();
  }
});
it('observes stylesheet and ancestor visibility changes without a delayed marker window', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(
      '<style>.article-body{display:none}</style><article data-prerendered-article><div class="article-body"><p>all</p></div></article>',
    );
    await page.evaluate(installArticleReadinessObserver, { checkerSource, html: '<p>all</p>' });
    expect(await page.evaluate(() => window.__refactor?.readable)).toBe(null);
    await page.locator('style').evaluate((el) => (el.textContent = '.article-body{display:block}'));
    await page.waitForFunction(() => window.__refactor.readable !== null);
  } finally {
    await browser.close();
  }
});

it('marks complete text readable when a removed head container held the hiding stylesheet', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(
      '<article data-prerendered-article><div class="article-body"><p>all</p></div></article>',
    );
    await page.evaluate(() => {
      const holder = document.createElement('div');
      holder.id = 'styles';
      holder.innerHTML = '<style>.article-body{display:none}</style>';
      document.head.append(holder);
    });
    await page.evaluate(installArticleReadinessObserver, { checkerSource, html: '<p>all</p>' });
    expect(await page.evaluate(() => window.__refactor.readable)).toBe(null);
    await page.evaluate(() => document.querySelector('#styles').remove());
    await page.waitForTimeout(30);
    expect(await page.evaluate(() => window.__refactor.readable)).not.toBe(null);
  } finally {
    await browser.close();
  }
});

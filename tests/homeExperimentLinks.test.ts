import { afterAll, beforeAll, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Home } from '../src/client/public/pages/Home';

let browser: Browser;
let page: Page;
beforeAll(async () => {
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();
});
afterAll(async () => {
  await browser?.close();
});

it('replaces long experimental sentences with named icon links after the archive links', async () => {
  await page.setContent(renderToStaticMarkup(createElement(Home, { navigate: () => {} })));
  const navigation = page.getByRole('navigation', { name: '归档入口' });
  expect(
    await navigation
      .locator('a')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
  ).toEqual(['/blog', '/photos', '/about', '/lab/carriage', '/lab/reading-radio']);
  const carriage = navigation.getByRole('link', { name: '旅行车厢 · 实验', exact: true });
  const radio = navigation.getByRole('link', { name: '沿途阅读电台 · 实验', exact: true });
  expect(await carriage.locator('svg[aria-hidden="true"]').count()).toBe(1);
  expect(await radio.locator('svg[aria-hidden="true"]').count()).toBe(1);
  expect(await page.locator('body').textContent()).not.toContain('换个地方，翻翻我的收藏');
  expect(await page.locator('body').textContent()).not.toContain('为自己调一段旅程');
  expect(await page.getByRole('link', { name: '进入加七的旅行车厢' }).count()).toBe(1);
});

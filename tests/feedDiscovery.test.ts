import { beforeAll, afterAll, it, expect } from 'vitest';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { injectRouteDocument } from '../src/shared/routeDocuments';
import { PublicShell, SiteFooter } from '../src/client/public/layout/PublicShell';

let browser: Browser;
let page: Page;
beforeAll(async () => {
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();
});
afterAll(async () => {
  await browser?.close();
});

it.each(['/', '/blog', '/blog/a'])(
  'exposes one canonical Atom declaration before JavaScript at %s',
  async (route) => {
    const html = injectRouteDocument(
      '<html><head><title>Old</title><link href="/old.xml" type="application/atom+xml" rel="alternate"></head><body><div id="root"></div></body></html>',
      {
        route,
        title: 'Title',
        description: 'Description',
        baseUrl: 'https://example.com',
        canonical: `https://example.com${route}`,
      },
    );
    await page.setContent(html);
    const links = page.locator('head link[rel="alternate"][type="application/atom+xml"]');
    expect(await links.count()).toBe(1);
    expect(await links.getAttribute('href')).toBe('https://example.com/atom.xml');
    expect(await links.getAttribute('title')).toBeTruthy();
    expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
      `https://example.com${route}`,
    );
  },
);

it('adds discovery when absent and escapes configured URL attributes', async () => {
  const html = injectRouteDocument('<html><head></head><body></body></html>', {
    title: 'T',
    description: 'D',
    route: '/',
    canonical: 'https://example.com/',
    baseUrl: 'https://example.com/path?x="&y=1',
  });
  await page.setContent(html);
  const link = page.locator('link[type="application/atom+xml"]');
  expect(await link.count()).toBe(1);
  expect(await link.getAttribute('href')).toBe('https://example.com/path?x="&y=1/atom.xml');
});

it('places the native feed link after hosting credits without reader instructions', async () => {
  await page.setContent(renderToStaticMarkup(createElement(SiteFooter)));
  const link = page.getByRole('link', { name: 'RSS 订阅', exact: true });
  expect(await link.count()).toBe(1);
  expect(await link.getAttribute('href')).toBe('/atom.xml');
  const items = await page.locator('footer > span').allTextContents();
  expect(items.slice(-3)).toEqual(['Designer & Author: plusplus7', 'ECS & Azure', 'RSS 订阅']);
  expect(await page.locator('footer').textContent()).not.toContain('将订阅地址添加到阅读器');
});

it('places header subscription immediately after About while retaining the footer', async () => {
  await page.setContent(
    renderToStaticMarkup(
      createElement(PublicShell, { path: '/', navigate: () => {}, children: 'Content' }),
    ),
  );
  const links = page.locator('.site-nav a');
  expect(await links.allTextContents()).toEqual([
    '留言',
    '文章',
    '摄影',
    '杂物间',
    '关于',
    'RSS 订阅',
  ]);
  expect(await links.last().getAttribute('href')).toBe('/atom.xml');
  expect(await page.locator('footer a[href="/atom.xml"]').count()).toBe(1);
});

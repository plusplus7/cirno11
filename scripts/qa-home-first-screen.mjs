import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import { startArchivePreview } from './lib/archiveBrowserPreview.mjs';

const title = '新西兰南岛六日：从风暴峡湾到库克山的星空';
const post = {
  title,
  slug: 'new-zealand',
  date: '2026-11-01',
  tags: ['旅行'],
  excerpt: '从峡湾到雪山。',
  readingMinutes: 30,
  wordCount: 8908,
  relatedSlugs: [],
};
const output = 'output/archive-browsing/home';
await fs.mkdir(output, { recursive: true });
const preview = await startArchivePreview();
const browser = await chromium.launch();
try {
  for (const [mode, width, height] of [
    ['sample', 390, 844],
    ['sample', 768, 900],
    ['sample', 1440, 900],
    ['long', 320, 700],
    ['large-type', 390, 844],
    ['empty', 390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    const posts =
      mode === 'empty' ? [] : [{ ...post, title: mode === 'long' ? title.repeat(5) : title }];
    await page.addInitScript((posts) => {
      window.archiveBrowserFixture = {
        posts,
        photos: [],
        labTools: [],
        home: {
          recentPostSlugs: posts.map((p) => p.slug),
          photoIds: [],
          labToolIds: [],
          latestUpdate: posts[0]?.date,
          stats: { posts: posts.length, photos: 0, labTools: 0, tags: posts.length },
          heroImage: { src: '/qa/hero.jpg', width: 1672, height: 941, sources: [], sizes: '100vw' },
        },
      };
    }, posts);
    await page.route('**/qa/hero.jpg', (route) =>
      route.fulfill({
        path: 'src/client/assets/home-window-fox-lap-preview.jpg',
        contentType: 'image/jpeg',
      }),
    );
    await page.goto(preview.origin);
    if (mode === 'large-type') await page.addStyleTag({ content: 'html { font-size: 200% }' });
    await expect(page.locator('.page-home .eyebrow')).toHaveCount(0);
    await expect(page.locator('.home-module').first()).toHaveCSS('border-top-width', '0px');
    const hero = page.getByRole('link', { name: '进入加七的旅行车厢' });
    await expect(hero).toHaveAttribute('href', '/lab/carriage');
    const image = hero.locator('picture img');
    await image.evaluate((img) => img.decode());
    const box = await image.boundingBox();
    expect(Math.abs(box.width / box.height - 1672 / 941)).toBeLessThan(0.02);
    const lead = page.locator('.home-lead-story .post-title-link');
    if (posts.length) {
      await expect(lead).toHaveText(posts[0].title);
      const bounds = await lead.boundingBox();
      if (width === 390 && mode === 'sample') {
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        console.log('390×844', { hero: box, title: bounds });
        expect(
          bounds.y + bounds.height,
          'complete latest title in opening viewport',
        ).toBeLessThanOrEqual(height);
        expect(await page.evaluate(() => scrollY)).toBe(0);
      }
      const textBounds = await lead.evaluate((link) => {
        const range = document.createRange();
        range.selectNodeContents(link);
        return [...range.getClientRects()].map((rect) => ({
          left: rect.left,
          right: rect.right,
          bottom: rect.bottom,
        }));
      });
      expect(textBounds.length).toBeGreaterThan(0);
      for (const rect of textBounds) {
        expect(rect.left).toBeGreaterThanOrEqual(0);
        expect(rect.right).toBeLessThanOrEqual(width + 1);
      }
      if (mode === 'long' || mode === 'large-type') {
        expect(textBounds.length).toBeGreaterThan(1);
        await lead.focus();
        await expect(lead).toBeFocused();
      }
    } else await expect(page.getByText('还没有公开文章')).toBeVisible();
    const expectedCounts = [String(posts.length), String(posts.length), '0', '0'];
    if (posts.length) expectedCounts.push('2026.11.01');
    await expect(page.locator('.home-stats dd')).toHaveText(expectedCounts);
    if (width <= 390) {
      const archive = page.getByRole('navigation', { name: '归档入口' });
      const gap = await archive.evaluate((nav) => {
        const stats = document.querySelector('.home-stats');
        return nav.getBoundingClientRect().top - stats.getBoundingClientRect().bottom;
      });
      expect(Math.abs(gap)).toBeLessThan(100);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `${output}/${mode}-${width}.png` });
    await page.close();
  }
} finally {
  await browser.close();
  await preview.close();
}

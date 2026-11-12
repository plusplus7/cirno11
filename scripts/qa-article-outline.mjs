import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const browser = await launchQaBrowser(chromium, undefined);
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  reducedMotion: process.env.QA_REDUCED_MOTION || 'reduce',
});
const base = process.env.QA_BASE_URL || 'http://localhost:3000';
await mkdir('output/article-outline', { recursive: true });
try {
  await page.goto(`${base}/blog/clawclamp_tech_paper`);
  const outline = page.locator('.article-outline');
  await expect(outline).toBeVisible();
  for (const width of [1440, 1100]) {
    await page.setViewportSize({ width, height: 1000 });
    const body = await page.locator('.article-reading-layout .article-body').boundingBox();
    expect(Math.abs(body.x + body.width / 2 - width / 2)).toBeLessThan(2);
    const box = await outline.boundingBox();
    expect(box.x).toBeLessThanOrEqual(24);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.mouse.move(900, 500);
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect
    .poll(async () => (await outline.boundingBox()).x + (await outline.boundingBox()).width)
    .toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'output/article-outline/reading.png' });
  await page.mouse.move(4, 300);
  await expect.poll(async () => (await outline.boundingBox()).x).toBeGreaterThanOrEqual(0);
  await page.mouse.move(100, 300);
  await expect(outline).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await page.screenshot({ path: 'output/article-outline/outline.png' });
  await page.mouse.move(900, 500);
  await expect
    .poll(async () => (await outline.boundingBox()).x + (await outline.boundingBox()).width)
    .toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: '展开文章目录', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await outline.boundingBox()).x).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Tab');
  expect(await outline.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.locator('.article-body :focus')).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(outline).toBeHidden();
  await page.locator('.article-outline-mobile summary').click();
  await expect(page.locator('.article-outline-mobile ol')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'output/article-outline/mobile.png' });
  console.log('Article centered at 1440/1100px; scroll/edge hover/keyboard/mobile outline passed.');
} finally {
  await browser.close();
}

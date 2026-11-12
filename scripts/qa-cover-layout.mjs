import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect } from '@playwright/test';
const browser = await launchQaBrowser(chromium, undefined);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(process.env.QA_BASE_URL || 'http://localhost:4100/', {
    waitUntil: 'domcontentloaded',
  });
  const cover = page.locator('.home-lead-story .article-cover');
  await cover.waitFor();
  const box = await cover.boundingBox();
  expect(Math.abs(box.height - (box.width * 9) / 16)).toBeLessThan(2);
  await expect(page.locator('.home-photo-strip img')).toHaveCount(3);
  console.log({ coverWidth: box.width, coverHeight: box.height, photos: 3 });
} finally {
  await browser.close();
}

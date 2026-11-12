import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const base = process.env.QA_BASE_URL || 'http://127.0.0.1:4177';
const out = 'output/reading-radio';
await fs.mkdir(out, { recursive: true });
const browser = await launchQaBrowser(chromium, undefined, { channel: 'chrome' });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(base + '/lab/reading-radio/');
  await expect(p.getByRole('heading', { name: '沿途阅读电台', exact: true })).toBeVisible();
  await expect(p.locator('.radio-current-title')).toBeVisible();
  await p.screenshot({ path: out + '/arrival.png', animations: 'disabled' });
  await expect(p.getByRole('button', { name: '去远方', exact: true })).toBeVisible();
  await p.getByRole('button', { name: '去远方', exact: true }).click();
  await expect(p).toHaveURL(/channel=far/);
  await p.getByRole('button', { name: '5分钟', exact: true }).click();
  await expect(p).toHaveURL(/minutes=5/);
  await p.getByRole('button', { name: '换一段旅程', exact: true }).click();
  await expect(p).toHaveURL(/edition=1/);
  await p.goBack();
  await expect(p).toHaveURL(/edition=0/);
  await p.reload();
  await expect(p.getByRole('button', { name: '去远方', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await p.getByRole('slider', { name: '调谐频道' }).focus();
  await p.keyboard.press('ArrowRight');
  await expect(p.getByRole('button', { name: '拆开世界', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await p.screenshot({ path: out + '/desktop.png', animations: 'disabled' });
  await p.getByRole('button', { name: '放进口袋', exact: true }).click();
  await expect(p.getByRole('button', { name: '移出口袋', exact: true })).toBeVisible();
  await p.reload();
  await expect(p.getByRole('button', { name: '移出口袋', exact: true })).toBeVisible();
  const open = p.getByRole('button', { name: '阅读全文', exact: true });
  await open.click();
  await expect(p.getByRole('dialog')).toBeVisible();
  await expect(p.locator('.radio-reader .article-body')).not.toBeEmpty();
  await p.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await p.getByText('全部内容', { exact: false }).first().click();
  await p.getByRole('searchbox', { name: '搜索全部内容' }).fill('冈仁波齐');
  await expect(p.locator('.radio-catalog button').first()).toBeVisible();
  const link = p.getByRole('button', { name: '分享这段旅程', exact: true });
  await link.click();
  await expect(p.getByLabel('旅程链接')).toBeVisible();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.screenshot({ path: out + '/mobile.png', fullPage: true, animations: 'disabled' });
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await p.getByRole('link', { name: '返回博客', exact: false }).click();
  await expect(p.getByRole('heading', { name: '我是加七', exact: true })).toBeVisible();
  expect(
    await p.evaluate(() => document.documentElement.classList.contains('reading-radio-mode')),
  ).toBe(false);
  await p.close();
  console.log(
    'reading-radio route/tuning/time/edition/history/pocket/reader/catalogue/share/mobile passed',
  );
} finally {
  await browser.close();
}

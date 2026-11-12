import { qaSettings, launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect as baseExpect } from '@playwright/test';
// Public-network functional waits are separate from the controlled performance gates.
const { origin: base, timeout: qaTimeout } = qaSettings();
const expect = baseExpect.configure({ timeout: qaTimeout });

import fs from 'node:fs/promises';
const output = 'output/carriage/home-entry';
await fs.mkdir(output, { recursive: true });
const browser = await launchQaBrowser(chromium, qaTimeout);
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const requests = [];
page.on('request', (request) => requests.push(request.url()));

try {
  await page.goto(base);
  const link = page.getByRole('link', { name: '进入加七的旅行车厢', exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/lab/carriage');
  const hint = link.locator('.home-carriage-invitation');
  await expect(hint).toHaveCSS('opacity', '0');
  expect(requests.some((u) => /carriage-interior|\/data\/carriage/.test(u))).toBe(false);
  await link.hover();
  await expect(hint).toHaveCSS('opacity', '1');
  await page.mouse.move(0, 0);
  await link.focus();
  await expect(hint).toHaveCSS('opacity', '1');
  await expect(link.locator('.home-carriage-motion')).toHaveAttribute('data-ready', 'true');
  const pano = link.locator('.home-window-pan');
  const blink = link.locator('.home-wolf-blink');
  await expect(pano).toHaveCSS('animation-direction', 'alternate');
  // At the real rendered desktop size, motion must be apparent in the first two seconds.
  const movement = await pano.evaluate((e) => {
    const a = e.getAnimations()[0];
    a.pause();
    a.currentTime = 0;
    const first = new DOMMatrix(getComputedStyle(e).transform).m41;
    a.currentTime = 2000;
    const last = new DOMMatrix(getComputedStyle(e).transform).m41;
    return Math.abs(last - first) * (e.ownerSVGElement.getBoundingClientRect().width / 1672);
  });
  expect(movement).toBeGreaterThanOrEqual(18);
  await expect(hint).toHaveCSS('font-family', /Songti|STSong|Noto Serif/);

  await expect(link.locator('picture')).toBeVisible();
  await expect(link.locator('.carriage-telegraph,.carriage-sway,.carriage-ride')).toHaveCount(0);
  // Source-registered landmarks: glass must move; wolf/metal/window rail must remain original.
  const edge = await link.locator('#home-carriage-window path').evaluate((path) => ({
    chin: path.isPointInFill(new DOMPoint(1210, 362)),
    glassBelowChin: path.isPointInFill(new DOMPoint(1222, 420)),
    lowerRail: path.isPointInFill(new DOMPoint(1100, 536)),
    glassBesideTuft: path.isPointInFill(new DOMPoint(1215, 195)),
    glassBesideForehead: path.isPointInFill(new DOMPoint(1220, 260)),
  }));
  expect(edge).toEqual({
    chin: false,
    glassBelowChin: true,
    lowerRail: false,
    glassBesideTuft: true,
    glassBesideForehead: true,
  });
  const box = await link.boundingBox();
  for (const [name, time] of [
    ['start', 0],
    ['middle', 6000],
    ['turnaround', 18000],
    ['return', 30000],
  ]) {
    await pano.evaluate(
      (e, t) =>
        e.getAnimations().forEach((a) => {
          a.pause();
          a.currentTime = t;
        }),
      time,
    );
    await blink.evaluate((e) =>
      e.getAnimations().forEach((a) => {
        a.pause();
        a.currentTime = 0;
      }),
    );
    await page.screenshot({ path: `${output}/${name}.png` });
    const next = await link.boundingBox();
    expect(next.x).toBeCloseTo(box.x);
    expect(next.y).toBeCloseTo(box.y);
  }
  await blink.evaluate((e) =>
    e.getAnimations().forEach((a) => {
      a.currentTime = 3950;
    }),
  );
  await expect(blink).toHaveCSS('opacity', '1');
  await page.screenshot({ path: `${output}/blink.png` });
  // Home has only the standalone invitation, not the interactive room or its private owner chunks.
  expect(
    requests.some((u) =>
      /carriage-(blink-natural|scene\.json)|\/data\/carriage|\/(tickets|journal|album|console)\.[a-f0-9]+\.webp/.test(
        u,
      ),
    ),
  ).toBe(false);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(link.locator('.home-carriage-motion')).toHaveAttribute('data-paused', 'true');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(link.locator('.home-carriage-motion')).toHaveAttribute('data-paused', 'true');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(link.locator('.home-carriage-motion')).toHaveAttribute('data-paused', 'false');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(pano).toHaveCSS('animation-name', 'none');
  await expect(blink).toHaveCSS('opacity', '0');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/lab\/carriage/);
  await expect(page.locator('.carriage-artboard')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: '我是加七', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'userAgent', { get: () => 'iPhone Mobile' }),
  );
  await page.screenshot({ path: `${output}/mobile.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'userAgent', { get: () => 'iPhone Mobile' }),
  );
  const mobileLink = page.getByRole('link', { name: '进入加七的旅行车厢', exact: true });
  await mobileLink.click();
  await expect(
    page.getByText('这节车厢暂时更适合电脑浏览。手机上可以先去旧博客，舒服地读文章和看照片。'),
  ).toBeVisible();
  const failed = await browser.newPage();
  await failed.route('**/home-window-pan*', (r) => r.abort());
  await failed.goto(base);
  const fallback = failed.getByRole('link', { name: '进入加七的旅行车厢', exact: true });
  await expect(fallback).toBeVisible();
  await expect(fallback.locator('.home-carriage-motion')).toHaveAttribute('data-ready', 'false');
  await expect(fallback.locator('picture img')).toBeVisible();
  await fallback.click();
  await expect(failed).toHaveURL(/\/lab\/carriage/);
  await failed.close();
  console.log(
    'home animation/link/hover/focus/navigation/back/mobile/reduced motion/isolation passed',
  );
} finally {
  await browser.close();
}

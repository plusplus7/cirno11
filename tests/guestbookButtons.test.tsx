import { afterAll, beforeAll, expect, it } from 'vitest';
import { chromium, type Browser } from '@playwright/test';
import { readStyles } from './fixtures/styles';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import GuestbookAdmin from '../src/client/guestbook/GuestbookAdmin';
let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});
it('gives owner controls a visible hover, keyboard focus and distinct disabled state', async () => {
  const page = await browser.newPage();
  try {
    const css =
      readStyles('src/client/styles/app.css') + '\n' + readStyles('src/client/styles/admin.css');
    await page.setContent(
      `<style>${css}</style><main class="admin-app">${renderToStaticMarkup(createElement(GuestbookAdmin, { onSessionExpired: () => {} }))}</main>`,
    );
    const button = page.getByRole('button', { name: '刷新', exact: true });
    const initial = await button.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        background: s.backgroundColor,
        border: s.borderColor,
        cursor: s.cursor,
        radius: parseFloat(s.borderRadius),
        height: el.getBoundingClientRect().height,
      };
    });
    expect(initial.cursor).toBe('pointer');
    expect(initial.radius).toBeGreaterThanOrEqual(12);
    expect(initial.height).toBeGreaterThanOrEqual(44);
    await button.hover();
    await page.waitForFunction((before) => {
      const s = getComputedStyle(document.querySelector('.guest-admin button')!);
      return s.backgroundColor !== before.background && s.borderColor !== before.border;
    }, initial);
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
    expect(await button.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(
      await button.evaluate((el) => {
        const s = getComputedStyle(el);
        return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2;
      }),
    ).toBe(true);
    const disabled = page.getByRole('button', { name: '恢复匿名提交', exact: true });
    expect(await disabled.evaluate((el) => getComputedStyle(el).cursor)).toBe('not-allowed');
    const before = await disabled.evaluate((el) => getComputedStyle(el).backgroundColor);
    await disabled.hover({ force: true });
    expect(await disabled.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(before);
  } finally {
    await page.close();
  }
});

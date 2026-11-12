import { afterAll, beforeAll, expect, it } from 'vitest';
import { chromium, type Browser } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AntiqueAtlas } from '../src/client/carriage/AntiqueAtlas';
import { MapPoint } from '../src/client/carriage/MapPoint';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});
const css = readFileSync(new URL('../src/client/carriage/carriage.css', import.meta.url), 'utf8');

it('keeps a pin registered to the SVG at different viewport sizes and layout zoom levels', async () => {
  const page = await browser.newPage();
  try {
    // The real map CSS and atlas sit beside a long content legend, as in the workspace.
    const pin = renderToStaticMarkup(
      createElement(MapPoint, {
        point: { id: 'fixture', longitude: 90, latitude: 0, label: '测试地点', targets: [] },
        contentTitle: 'Fixture',
        selected: false,
        activate: () => {},
      }),
    );
    await page.setContent(
      `<style>${css}</style><div class="carriage-map-workspace"><div class="carriage-map">${renderToStaticMarkup(createElement(AntiqueAtlas))}${pin}</div><aside style="height:1000px">Long legend</aside></div>`,
    );
    for (const width of [800, 1440, 1920])
      for (const zoom of [0.8, 1, 1.25, 1.5]) {
        await page.setViewportSize({ width, height: 900 });
        await page.locator('body').evaluate((el, value) => {
          el.style.zoom = String(value);
        }, zoom);
        const error = await page.locator('.carriage-map').evaluate((el) => {
          const atlas = el.querySelector('svg')!.getBoundingClientRect();
          const pin = el.querySelector('.carriage-map-dot')!.getBoundingClientRect();
          return Math.hypot(
            pin.x + pin.width / 2 - (atlas.x + atlas.width * 0.75),
            pin.y + pin.height / 2 - (atlas.y + atlas.height * 0.5),
          );
        });
        expect(error, `registration at width ${width}, zoom ${zoom}`).toBeLessThan(1);
      }
  } finally {
    await page.close();
  }
});

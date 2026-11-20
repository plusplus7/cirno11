import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { chromium, expect } from '@playwright/test';

const app = express();
app.get('/api/caeloris/routes', (_req, res) => res.json({ data: [] }));
app.use((_req, res, next) => {
  res.setHeader('Content-Security-Policy', "script-src 'self'");
  next();
});
app.use(express.static('public'));
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(origin + '/lab/caeloris/');
  await expect(page.locator('#empty-library')).toBeVisible();
  await page.evaluate(() => {
    const addControl = maplibregl.Map.prototype.addControl;
    maplibregl.Map.prototype.addControl = function (...args) {
      window.qaMap = this;
      return addControl.apply(this, args);
    };
  });
  const forbidden = [];
  await page.route('**/*', (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (
      url.protocol === 'blob:' ||
      url.protocol === 'data:' ||
      (req.method() === 'GET' &&
        url.origin === origin &&
        url.pathname.startsWith('/lab/caeloris/') &&
        !url.search)
    )
      return route.continue();
    forbidden.push([req.method(), req.url()]);
    return route.abort();
  });
  await page.getByRole('button', { name: '打开本地轨迹' }).click();
  await page.locator('#local-files').setInputFiles({
    name: 'private-test.gpx',
    mimeType: 'application/gpx+xml',
    buffer: Buffer.from(
      '<gpx><trk><name>Private test hike</name><trkseg><trkpt lat="10.22" lon="23.55"><ele>100</ele><time>2026-05-01T03:00:00Z</time></trkpt><trkpt lat="10.28" lon="23.61"><ele>220</ele><time>2026-05-01T03:15:00Z</time></trkpt></trkseg></trk></gpx>',
    ),
  });
  await page.locator('#local-crs').selectOption('WGS84');
  await page.getByRole('button', { name: '在本机打开' }).click();
  await expect(page.locator('#route-title')).toHaveText('Private test hike');
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const map = window.qaMap;
          return (
            !!map?.getLayer('hike-line') &&
            map.queryRenderedFeatures({ layers: ['hike-line'] }).length > 0
          );
        }),
      { timeout: 12000 },
    )
    .toBe(true);
  await page.locator('#routes button').click();
  await page.locator('#profile').focus();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: '星图', exact: true }).click();
  await expect(page.locator('#sky-time-value')).toContainText('11:15:00');
  await page.locator('#sky-time').fill('300');
  await expect(page.locator('#sky-time-value')).toContainText('00:05:00');
  assert.deepEqual(forbidden, []);
  assert.deepEqual(errors, []);
  await page.unroute('**/*');
  await page.reload();
  await expect(page.locator('#empty-library')).toBeVisible();
  await expect(page.locator('#routes')).not.toContainText('Private test hike');
  console.log(
    'Verified browser-only import, route selection, sky time, network isolation and reload cleanup.',
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

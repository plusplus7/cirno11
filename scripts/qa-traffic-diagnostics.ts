import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { trafficFixture, trafficStatusFixture } from '../tests/fixtures/traffic';
import { trafficGeoFixture, unavailableGeoFixture } from '../tests/fixtures/trafficGeolocation';
import type { TrafficDiagnostics } from '../src/shared/trafficDiagnostics';

const base = process.env.QA_BASE_URL || 'http://localhost:4198';
const output = 'output/traffic-diagnostics';
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.clock.install({ time: new Date('2026-11-08T13:00:00Z') });
  const snapshot = trafficFixture();
  snapshot.panels.ips.reachedLimit = true;
  snapshot.panels.paths.items[0].path = '/<img src=x onerror=window.trafficXss=1>';
  let data: TrafficDiagnostics = {
    availability: 'ready',
    stale: true,
    snapshot,
    lastAttempt: trafficStatusFixture(),
  };
  let trafficReads = 0;
  let unauthorized = false;
  let failRead = false;
  let delay = false;
  const methods: string[] = [];
  await page.route('**/api/**', async (route) => {
    const key = new URL(route.request().url()).pathname.slice(5);
    let result: unknown;
    if (key === 'traffic-diagnostics') {
      trafficReads++;
      methods.push(route.request().method());
      if (delay) await new Promise((resolve) => setTimeout(resolve, 350));
      if (unauthorized)
        return route.fulfill({
          status: 401,
          json: {
            ok: false,
            error: { code: 'UNAUTHENTICATED', message: 'Authentication required' },
          },
        });
      if (failRead) return route.abort();
      result = data;
    } else if (key === 'session' || key === 'login')
      result = { authenticated: true, csrfToken: 'fixture' };
    else if (key === 'logout') result = { authenticated: false };
    else if (key === 'about') result = { body: '' };
    else if (key === 'publish') result = { state: 'idle' };
    else if (key === 'releases') result = { job: { state: 'idle' }, releases: [] };
    else if (key === 'carriage-map') result = { revision: 'fixture', placements: [], trips: [] };
    else if (key === 'preview/markdown') result = { html: '' };
    else result = [];
    await route.fulfill({ json: { ok: true, data: result } });
  });
  const publicScripts: Promise<string>[] = [];
  const collectScript = (response: import('@playwright/test').Response) => {
    if (response.request().resourceType() === 'script')
      publicScripts.push(response.text().catch(() => ''));
  };
  page.on('response', collectScript);
  await page.goto(base, { waitUntil: 'networkidle' });
  assert.equal(trafficReads, 0);
  assert.equal(
    (await Promise.all(publicScripts)).some((script) => script.includes('最近成功报表')),
    false,
    'public scripts contain the diagnostic UI',
  );
  page.off('response', collectScript);
  await page.goto(`${base}/plusplus7_admin_portal`);
  await page.getByRole('tab', { name: '访问诊断', exact: true }).click();
  const panel = page.getByRole('region', { name: '访问诊断', exact: true });
  await expect(panel.getByText('2001:db8::1234', { exact: true })).toBeVisible();
  await expect(panel.getByText('IP 不等于人数。', { exact: false })).toBeVisible();
  await expect(panel.getByText('已陈旧', { exact: false })).toBeVisible();
  assert.equal(
    await page.evaluate(() => (window as unknown as { trafficXss?: number }).trafficXss),
    undefined,
  );
  const ipRows = panel.getByRole('region', { name: '来源 IP 排名表格' }).locator('tbody tr');
  await expect(ipRows.first()).toContainText('2001:db8::1234');
  assert.equal(trafficReads, 1);
  await page.screenshot({ path: `${output}/desktop.png`, fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${output}/mobile.png`, fullPage: true });
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.right > innerWidth + 1 && !el.closest('.traffic-table-scroll');
      })
      .slice(0, 12)
      .map((el) => ({
        tag: el.tagName,
        className: el.className,
        width: el.getBoundingClientRect().width,
      })),
  );
  if (overflow.length) console.log('overflow diagnostics', overflow);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
    'page-level horizontal overflow',
  );
  await panel.getByRole('region', { name: '来源 IP 排名表格' }).focus();
  await page.screenshot({ path: `${output}/mobile.png`, fullPage: true });
  const refresh = panel.getByRole('button', { name: '重新读取报表' });
  await expect(panel.getByText('此报表尚未生成地理信息', { exact: false })).toBeVisible();
  await page.waitForLoadState('networkidle');
  const geographyRequests: string[] = [];
  const recordGeographyRequest = (request: import('@playwright/test').Request) =>
    geographyRequests.push(request.url());
  page.on('request', recordGeographyRequest);
  const geo = trafficGeoFixture();
  data = { availability: 'ready', stale: false, snapshot: geo, lastAttempt: null };
  await refresh.click();
  const regions = panel.getByRole('region', { name: '来源地区排行表格' });
  await expect(regions).toContainText('66.7%');
  await expect(panel.getByRole('region', { name: '热门请求路径表格' })).toContainText(
    '2 次 · 100%',
  );
  await expect(panel.getByText('已知地区请求：2；未知请求：1', { exact: false })).toBeVisible();
  await expect(panel.getByText('ip2region-fixture', { exact: false })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: `${output}/geo-desktop.png`, fullPage: true });
  const fullIpv6 = '2001:4860:4860:0000:0000:0000:0000:8888';
  const longPath = `/blog/${'long-path-'.repeat(70)}`;
  const longCity = `${'非常长的地名'.repeat(12)}<img src=x onerror=window.trafficGeoXss=1>`;
  geo.panels.ips.items[1].ip = fullIpv6;
  geo.geolocation.ips[1].ip = fullIpv6;
  geo.panels.paths.items[0].path = longPath;
  geo.geolocation.paths[0].path = longPath;
  geo.geolocation.ips[0].location.city = longCity;
  geo.geolocation.regions.items[0].location.city = longCity;
  geo.geolocation.paths[0].regions.items[0].location.city = longCity;
  await refresh.click();
  await page.setViewportSize({ width: 390, height: 844 });
  const geoIpTable = panel.getByRole('region', { name: '来源 IP 排名表格' });
  await expect(geoIpTable.getByText(fullIpv6, { exact: true })).toBeVisible();
  await expect(
    panel.getByRole('region', { name: '热门请求路径表格' }).getByText(longPath, { exact: true }),
  ).toBeVisible();
  await expect(
    geoIpTable.getByText(`美国 / California / ${longCity}`, { exact: true }),
  ).toBeVisible();
  assert.equal(
    await page.evaluate(() => (window as unknown as { trafficGeoXss?: number }).trafficGeoXss),
    undefined,
  );
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
    'geography introduces page-level horizontal overflow',
  );
  await geoIpTable.focus();
  await expect(geoIpTable).toBeFocused();
  const leftBefore = await geoIpTable.evaluate((element) => element.scrollLeft);
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => geoIpTable.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(leftBefore);
  await page.screenshot({ path: `${output}/geo-mobile.png`, fullPage: true });
  const source = panel.getByRole('link', { name: 'ip2region', exact: true });
  assert.equal(new URL((await source.getAttribute('href'))!).search, '');
  await source.focus();
  await expect(source).toBeFocused();
  for (const availability of ['disabled', 'unavailable'] as const) {
    data = {
      availability: 'ready',
      stale: false,
      snapshot: unavailableGeoFixture(availability),
      lastAttempt: null,
    };
    await refresh.click();
    await expect(
      panel.getByText(availability === 'disabled' ? '地理信息未启用' : '地理信息暂不可用', {
        exact: false,
      }),
    ).toBeVisible();
    await expect(panel.getByText('未知请求：', { exact: false })).toHaveCount(0);
    await expect(panel.getByRole('region', { name: '来源地区排行表格' })).toHaveCount(0);
  }
  page.off('request', recordGeographyRequest);
  assert.ok(
    geographyRequests.length >= 4 &&
      geographyRequests.every((url) => new URL(url).origin === new URL(base).origin),
    'viewing geography makes an external request',
  );
  data = { availability: 'ready', stale: true, snapshot, lastAttempt: trafficStatusFixture() };
  await refresh.click();
  const readsBeforeRefresh = trafficReads;
  delay = true;
  await refresh.click();
  await expect(refresh).toBeDisabled();
  await expect(refresh).toBeEnabled();
  delay = false;
  assert.equal(trafficReads, readsBeforeRefresh + 1);
  failRead = true;
  await refresh.click();
  await expect(panel.getByRole('alert').filter({ hasText: '报表加载失败' })).toBeVisible();
  await expect(panel.getByText('203.0.113.7', { exact: true })).toBeVisible();
  failRead = false;

  for (const [availability, label] of [
    ['missing', '报表尚未生成'],
    ['invalid', '报表读取失败'],
    ['disabled', '访问诊断尚未启用'],
  ] as const) {
    data = { availability, stale: false, snapshot: null, lastAttempt: null };
    await refresh.click();
    await expect(panel.getByRole('heading', { name: label, exact: true })).toBeVisible();
    await expect(panel.getByText('203.0.113.7', { exact: true })).toHaveCount(0);
  }
  const empty = trafficFixture();
  empty.summary = { requests: 0, visitors: 0, bytes: 0, errorRequests: 0 };
  empty.dataThrough = null;
  for (const part of Object.values(empty.panels)) part.items = [];
  data = { availability: 'ready', stale: false, snapshot: empty, lastAttempt: null };
  await refresh.click();
  await expect(panel.getByText('统计完成，此时间范围内没有匹配请求')).toBeVisible();
  data = { availability: 'ready', stale: false, snapshot: trafficFixture(), lastAttempt: null };
  await refresh.click();
  await expect(panel.getByText('最近成功报表', { exact: true })).toBeVisible();
  const readsBeforeClock = trafficReads;
  await page.clock.fastForward(61 * 60 * 1000);
  await expect(panel.getByText('已陈旧', { exact: false })).toBeVisible();
  assert.equal(
    trafficReads,
    readsBeforeClock,
    'aging a report must not trigger analysis or network reads',
  );
  data = { availability: 'ready', stale: false, snapshot: trafficGeoFixture(), lastAttempt: null };
  await refresh.click();
  await expect(panel.getByText('ip2region-fixture', { exact: false })).toBeVisible();
  unauthorized = true;
  await refresh.click();
  await expect(page.getByLabel('管理密码')).toBeVisible();
  await expect(page.getByText('ip2region-fixture', { exact: false })).toHaveCount(0);
  await expect(page.getByText('2001:4860:4860::8888', { exact: true })).toHaveCount(0);
  unauthorized = false;
  data = { availability: 'ready', stale: false, snapshot: trafficGeoFixture(), lastAttempt: null };
  await page.getByLabel('管理密码').fill('fixture');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByText('2001:4860:4860::8888', { exact: true })).toBeVisible();
  delay = true;
  const inFlight = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/traffic-diagnostics',
  );
  await page.getByRole('button', { name: '重新读取报表' }).click();
  await page.getByRole('button', { name: '退出登录' }).click();
  await expect(page.getByLabel('管理密码')).toBeVisible();
  await inFlight;
  await expect(page.getByText('2001:4860:4860::8888', { exact: true })).toHaveCount(0);
  await expect(page.getByText('ip2region-fixture', { exact: false })).toHaveCount(0);
  assert.ok(methods.length >= 8 && methods.every((method) => method === 'GET'));
  console.log(
    'traffic UI: public isolation, private lazy reads, geography/legacy/unavailable, correct shares, escaped locations/paths, desktop/390px internal keyboard scroll, no external lookups and session cleanup passed (synthetic fixtures only)',
  );
} finally {
  await browser.close();
}

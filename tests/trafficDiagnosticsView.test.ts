import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { TrafficReport } from '../src/client/TrafficDiagnostics';
import { trafficFixture, trafficStatusFixture } from './fixtures/traffic';
import { trafficGeoFixture, unavailableGeoFixture } from './fixtures/trafficGeolocation';
import type { TrafficDiagnostics } from '../src/shared/trafficDiagnostics';

afterEach(() => vi.restoreAllMocks());

it('marks a report stale from its timestamp even if its last read was fresh', () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-08T14:01:00Z'));
  const html = renderToStaticMarkup(
    createElement(TrafficReport, {
      data: { availability: 'ready', stale: false, snapshot: trafficFixture(), lastAttempt: null },
    }),
  );
  expect(html).toContain('已陈旧');
});

it('renders full addresses and request metrics with coverage, limits and safe text', () => {
  const snapshot = trafficFixture();
  snapshot.panels.ips.reachedLimit = true;
  snapshot.panels.paths.items[0].path = '/<img src=x onerror=alert(1)>';
  const html = renderToStaticMarkup(
    createElement(TrafficReport, {
      data: { availability: 'ready', stale: true, snapshot, lastAttempt: trafficStatusFixture() },
    }),
  );
  for (const label of [
    '2001:db8::1234',
    '203.0.113.7',
    '已陈旧',
    '最近 7 天',
    '北京时间',
    '记录的响应字节',
    'IP 不等于人数',
    '可能有更多',
    '媒体',
    '缓存',
    '站主',
    '毫秒',
    '内存',
  ])
    expect(html).toContain(label);
  expect(html).toContain('&lt;img');
  expect(html).not.toContain('<img src=x');
  expect(html).toContain('scope="col"');
});

it.each([
  ['disabled', '尚未启用'],
  ['missing', '尚未生成'],
  ['invalid', '报表读取失败'],
  ['unavailable', '报表读取失败'],
] as const)('shows an explicit %s state without fabricated zero totals', (availability, label) => {
  const data: TrafficDiagnostics = {
    availability,
    stale: false,
    snapshot: null,
    lastAttempt: null,
  };
  const html = renderToStaticMarkup(createElement(TrafficReport, { data }));
  expect(html).toContain(label);
  expect(html).not.toContain('记录的响应字节');
});

it('distinguishes a successful empty dataset from a missing report', () => {
  const snapshot = trafficFixture();
  snapshot.summary.requests = 0;
  const html = renderToStaticMarkup(
    createElement(TrafficReport, {
      data: { availability: 'ready', stale: false, snapshot, lastAttempt: null },
    }),
  );
  expect(html).toContain('统计完成，此时间范围内没有匹配请求');
  expect(html).not.toContain('<h3>报表尚未生成</h3>');
});

function geographyHtml(snapshot: ReturnType<typeof trafficGeoFixture>) {
  return renderToStaticMarkup(
    createElement(TrafficReport, {
      data: { availability: 'ready', stale: false, snapshot, lastAttempt: null },
    }),
  );
}

it('shows IP locations, path top three and a global ranking with full request denominators', () => {
  const html = geographyHtml(trafficGeoFixture());
  for (const label of [
    '归属地区',
    '主要来源地区 Top 3',
    '来源地区排行',
    '美国 / California / Mountain View',
    '未知地区',
    '66.7%',
    '100%',
    '未知请求：1',
    'ip2region-fixture',
    'ip2region',
    '网络出口',
    'VPN',
    '不能定位个人或住宅',
  ])
    expect(html).toContain(label);
  const pathTable = html.slice(
    html.indexOf('<caption class="sr-only">热门请求路径'),
    html.indexOf('<caption class="sr-only">HTTP 状态分布'),
  );
  expect(pathTable).toContain('2 次 · 100%');
  expect(pathTable).toContain('未知请求：0');
  expect(html).toContain('占全部请求');
  expect(html).toContain('占该路径全部请求');
  expect(html).toContain('class="traffic-geo-heading">归属地区');
});

it('uses all path requests including unknowns rather than normalizing top three to 100 percent', () => {
  const fixture = trafficGeoFixture();
  fixture.geolocation.paths[0].locatedRequests = 1;
  fixture.geolocation.paths[0].unknownRequests = 1;
  fixture.geolocation.paths[0].regions.items[0].requests = 1;
  expect(geographyHtml(fixture)).toContain('1 次 · 50%');
});

it('explains legacy and unavailable geography without claiming a successful unknown count', () => {
  expect(geographyHtml(trafficFixture())).toContain('此报表尚未生成地理信息');
  for (const availability of ['disabled', 'unavailable'] as const) {
    const html = geographyHtml(unavailableGeoFixture(availability));
    expect(html).toContain(availability === 'disabled' ? '地理信息未启用' : '地理信息暂不可用');
    expect(html).not.toContain('未知请求：');
    expect(html).toContain('2001:db8::1234');
    expect(html).not.toContain('scope="col">归属地区');
  }
});

it('labels country/province precision and non-public addresses without inventing cities', () => {
  const fixture = trafficGeoFixture();
  fixture.geolocation.ips[0].location = {
    kind: 'known',
    countryCode: 'US',
    country: '美国',
    province: null,
    city: null,
    precision: 'country',
  };
  fixture.geolocation.ips[1].location = {
    kind: 'non-public',
    countryCode: null,
    country: null,
    province: null,
    city: null,
    precision: null,
  };
  let html = geographyHtml(fixture);
  expect(html).toContain('仅国家');
  expect(html).toContain('非公网地址');
  fixture.geolocation.ips[0].location.province = 'California';
  fixture.geolocation.ips[0].location.precision = 'province';
  html = geographyHtml(fixture);
  expect(html).toContain('仅省级');
});

it('escapes provider location strings and explains truncated region lists', () => {
  const fixture = trafficGeoFixture();
  fixture.geolocation.ips[0].location.city = '<img src=x onerror=alert(1)>';
  fixture.geolocation.regions.reachedLimit = true;
  fixture.geolocation.paths[0].regions.reachedLimit = true;
  const html = geographyHtml(fixture);
  expect(html).toContain('&lt;img');
  expect(html).not.toContain('<img src=x');
  expect(html).toContain('其余已知地区未列出');
  expect(html).toContain('200 项');
});

it('renders an enabled empty geography report without invalid percentages', () => {
  const fixture = trafficGeoFixture();
  fixture.summary = { requests: 0, visitors: 0, bytes: 0, errorRequests: 0 };
  for (const panel of Object.values(fixture.panels) as { items: unknown[] }[]) panel.items = [];
  Object.assign(fixture.geolocation, {
    locatedRequests: 0,
    unknownRequests: 0,
    ips: [],
    paths: [],
    regions: { limit: 200, reachedLimit: false, items: [] },
  });
  const html = geographyHtml(fixture);
  expect(html).toContain('未知请求：0');
  expect(html).not.toMatch(/NaN|Infinity/);
  expect(html).toContain('此面板暂无已知地区');
});

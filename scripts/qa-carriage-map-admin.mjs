import { launchQaBrowser } from './lib/browserQa.mjs';
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const root = 'output/carriage/map-admin';
await fs.mkdir(root, { recursive: true });
const browser = await launchQaBrowser(chromium, undefined, { headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
let saved = {
  revision: 'first',
  placements: [
    { id: 'lake', longitude: 80, latitude: 30, targets: [{ kind: 'post', slug: 'sample' }] },
  ],
  trips: [],
};
let writes = 0;
let rejectSave = false;
let delaySave = false;
await page.route('**/api/**', async (route) => {
  const key = new URL(route.request().url()).pathname.slice(5);
  let data;
  if (key === 'session') data = { authenticated: true, csrfToken: 'fixture' };
  else if (key === 'carriage-map') {
    if (route.request().method() === 'PUT') {
      if (delaySave) await new Promise((r) => setTimeout(r, 800));
      if (rejectSave)
        return route.fulfill({
          status: 409,
          json: {
            ok: false,
            error: { code: 'CONFLICT', message: '地图已被修改，请重新加载后再保存。' },
          },
        });
      saved = { ...route.request().postDataJSON(), revision: `saved-${++writes}` };
    }
    data = saved;
  } else if (key === 'posts')
    data = [
      {
        frontmatter: {
          slug: 'sample',
          title: '测试文章',
          published: true,
          date: '2026-01-01',
          tags: [],
        },
        body: 'test',
      },
    ];
  else if (key === 'photos')
    data = [
      { id: 'photo1', title: '测试摄影', date: '2026-01-01', published: true, url: '/photo.jpg' },
    ];
  else if (key === 'about') data = { body: '' };
  else if (key === 'publish') data = { state: 'idle' };
  else if (key === 'releases') data = { job: { state: 'idle' }, releases: [] };
  else data = [];
  await route.fulfill({ json: { ok: true, data } });
});
// Static Python preview has no SPA fallback; serve the real built shell for this admin route.
await page.route('**/plusplus7_admin_portal', (route) =>
  route.fulfill({ contentType: 'text/html', path: 'dist/index.html' }),
);
await page.goto(`${process.env.QA_BASE_URL || 'http://localhost:4100'}/plusplus7_admin_portal`);
await page.getByRole('tab', { name: '旅行地图', exact: true }).click({ timeout: 5000 });
await page.getByRole('button', { name: 'lake', exact: true }).click();
await page.getByLabel('经度', { exact: true }).fill('82.5');
await page.getByLabel('摄影：测试摄影').check();
delaySave = true;
await page.getByRole('button', { name: '保存地图', exact: true }).click();
assert.equal(await page.getByLabel('经度', { exact: true }).isDisabled(), true);
assert.equal(
  await page.getByRole('button', { name: '新增内容地点', exact: true }).isDisabled(),
  true,
);
await page.getByText('地图已保存，发布站点后生效。', { exact: true }).waitFor();
delaySave = false;
assert.equal(saved.placements[0].longitude, 82.5);
assert.equal(saved.placements[0].targets.length, 2);
await page.getByRole('button', { name: '新增出行记录', exact: true }).click();
await page.getByLabel('名称', { exact: true }).fill('海边散步');
await page.getByLabel('经度', { exact: true }).fill('120');
await page.getByLabel('纬度', { exact: true }).fill('30');
await page.getByLabel('日期', { exact: true }).fill('2026-11-06');
await page.getByLabel('公开此出行记录').check();
await page.getByRole('button', { name: '保存地图', exact: true }).click();
await page.waitForFunction(() =>
  document.querySelector('[role="status"]')?.textContent.includes('地图已保存'),
);
await page.reload();
await page.getByRole('tab', { name: '旅行地图', exact: true }).click();
await page.getByRole('button', { name: '海边散步', exact: true }).click();
assert.equal(await page.getByLabel('经度', { exact: true }).inputValue(), '120');
assert.deepEqual(saved.trips[0].targets, []);
await page.getByLabel('纬度', { exact: true }).fill('200');
await page.getByRole('button', { name: '保存地图', exact: true }).click();
assert.equal(saved.trips[0].latitude, 30);
await page.getByLabel('纬度', { exact: true }).fill('31');
rejectSave = true;
await page.getByRole('button', { name: '保存地图', exact: true }).click();
await page.getByRole('alert').filter({ hasText: '重新加载' }).waitFor();
assert.equal(saved.trips[0].latitude, 30);
rejectSave = false;
await page.getByRole('button', { name: '删除此地点', exact: true }).click();
await page.getByRole('button', { name: '保存地图', exact: true }).click();
await expect(page.getByRole('button', { name: '保存地图', exact: true })).toBeEnabled();
assert.equal(saved.trips.length, 0);
await page.getByRole('button', { name: 'lake', exact: true }).click();
await page.screenshot({ path: `${root}/editor.png`, fullPage: true });
console.log(
  'admin map: add/edit/reference selection/save/reload/invalid coordinate/conflict/delete passed',
);
await browser.close();

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import { startArchivePreview } from './lib/archiveBrowserPreview.mjs';

const out = process.env.QA_SCREENSHOT_DIR || 'output/archive-browsing/lab';
const snapshot = JSON.parse(await fs.readFile('src/client/generated/site-data.json', 'utf8'));
const imageRoot = 'https://cirnogeneralstorage.blob.core.windows.net/general/';
const tools = [
  {
    id: '小小冒险',
    name: '小小冒险',
    description: '和朋友们做的 RPG 小游戏',
    imageUrl: imageRoot + 'tinyadv1.jpg',
    kind: 'page',
    html: '<p>小小冒险的制作笔记</p>',
  },
  {
    id: 'ctf',
    name: 'CTF 题集合',
    description: '自制的 CTF 题目仓库',
    imageUrl: imageRoot + 'lab_images/ctf.png',
    kind: 'external',
    url: 'https://puzzles.example.test/challenges/',
  },
  {
    id: 'game',
    name: '神秘空间小游戏',
    description: 'C 语言小游戏的网页版',
    imageUrl: imageRoot + 'lab_images/mysterious_space.png',
    kind: 'internal',
    route: '/lab/mysterious_space/',
  },
].map((tool) => ({ ...tool, enabled: true }));
const radioPath = '/lab/reading-radio';
const carriagePath = '/lab/carriage';
const labProject = (id, name, route, image) => ({
  id,
  name,
  route,
  imageUrl: '/images/lab/lab-' + image + '-preview.webp',
  kind: 'internal',
  enabled: true,
});
const projects = [
  labProject('travel-carriage', '旅行车厢', carriagePath, 'carriage'),
  labProject('caeloris', 'Caeloris', '/lab/caeloris/', 'caeloris'),
  ...tools,
  labProject('reading-radio-project', '沿途阅读电台', radioPath, 'radio'),
];
const screenshot = (width) => path.join(out, `lab-${width}.png`);
const preview = await startArchivePreview();
let browser;
try {
  await fs.mkdir(out, { recursive: true });
  browser = await chromium.launch();
  const results = [];
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 900 },
      hasTouch: width === 390,
    });
    const page = await context.newPage();
    const standalone = [
      { ...tools[2], id: 'calendar', name: '日历工具', route: '/tools/calendar/index.html' },
      {
        ...tools[1],
        id: 'guide',
        name: '项目手册',
        url: preview.origin + '/handbook/?view=full#toc',
      },
    ];
    await context.addInitScript(
      ({ projects, standalone }) => {
        window.archiveBrowserFixture = {
          labTools:
            location.search === '?empty'
              ? []
              : location.search === '?documents'
                ? standalone
                : location.search === '?hidden'
                  ? projects.map((tool) =>
                      tool.id === 'caeloris' ? { ...tool, enabled: false } : tool,
                    )
                  : projects,
          friendLinks: [],
        };
      },
      { projects, standalone },
    );
    await context.route('**/*', async (route) => {
      const url = route.request().url();
      if (
        new URL(url).pathname === '/tools/calendar/index.html' ||
        new URL(url).pathname === '/handbook/'
      ) {
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: '<h1>独立项目文档</h1>',
        });
      }
      if (url === tools[1].url)
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: '<h1>题库目录</h1>',
        });
      if (url === preview.origin + '/data/manifest.json') return route.fulfill({ json: snapshot });
      if (url.startsWith(preview.origin + '/data/carriage'))
        return route.fulfill({ status: 404, body: 'fixture' });
      if (url.startsWith(preview.origin + '/')) return route.continue();
      if (process.env.QA_FIXTURE_CACHE && tools.some((tool) => tool.imageUrl === url)) {
        const key = createHash('sha256').update(url).digest('hex');
        const file = path.join(process.env.QA_FIXTURE_CACHE, key + '.body');
        if (
          await fs.stat(file).then(
            (stat) => stat.isFile(),
            (error) => {
              if (error.code === 'ENOENT') return false;
              throw error;
            },
          )
        ) {
          return route.fulfill({
            path: file,
            contentType: url.endsWith('.png') ? 'image/png' : 'image/jpeg',
          });
        }
      }
      if (tools.some((tool) => tool.imageUrl === url)) {
        return route.fulfill({
          path: 'public/lab/mysterious_space/images/top.jpg',
          contentType: 'image/jpeg',
        });
      }
      return route.abort();
    });
    const requests = [];
    const scripts = [];
    let labChunk;
    page.on('request', (request) => requests.push(new URL(request.url()).pathname));
    page.on('response', (response) => {
      if (response.request().resourceType() === 'script') {
        scripts.push(
          response.text().then((script) => {
            if (script.includes('lab-experiments')) labChunk = response.url();
            return script;
          }),
        );
      }
    });
    await page.goto(preview.origin + '/about');
    await expect(page.locator('#page-content h1')).toBeVisible();
    assert.ok(
      (await Promise.all(scripts.splice(0))).every((script) => !script.includes('lab-experiments')),
      'Lab module downloaded outside the Lab route',
    );
    if (width === 1440) {
      for (const [tool, expected] of [
        [standalone[0], preview.origin + standalone[0].route],
        [standalone[1], standalone[1].url],
      ]) {
        await page.goto(preview.origin + '/lab?documents');
        await page
          .locator('#page-content')
          .getByRole('link', { name: new RegExp(tool.name) })
          .click();
        await expect(page).toHaveURL(expected);
        await expect(page.getByRole('heading', { name: '独立项目文档' })).toBeVisible();
      }
    }
    requests.length = 0;
    await page.goto(preview.origin + '/lab');
    const content = page.locator('#page-content');
    const links = content.getByRole('link');
    const radio = links.filter({ hasText: '沿途阅读电台' });
    const carriage = links.filter({ hasText: '旅行车厢' });
    await expect(radio).toHaveAttribute('href', radioPath);
    await expect(carriage).toHaveAttribute('href', carriagePath);
    assert.deepEqual(
      await links.evaluateAll((items) => items.map((item) => item.getAttribute('href'))),
      [
        carriagePath,
        '/lab/caeloris/',
        '/lab/' + encodeURIComponent(tools[0].id),
        tools[1].url,
        tools[2].route,
        radioPath,
      ],
    );
    for (const link of [radio, carriage]) await expect(link).toContainText('实验');
    const previews = [];
    for (const link of [carriage, radio]) {
      await link.scrollIntoViewIfNeeded();
      const img = link.locator('img');
      await img.evaluate((element) => element.decode());
      const {
        width: imageWidth,
        x,
        y,
        height,
      } = await img.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { width: r.width, x: r.x, y: r.y + scrollY, height: r.height };
      });
      const bytes = await img.evaluate(
        (element) => performance.getEntriesByName(element.currentSrc)[0]?.decodedBodySize,
      );
      assert.ok(bytes > 0 && bytes < 64 * 1024, `Preview bytes: ${bytes}`);
      previews.push({ x, y, width: imageWidth, height, bytes });
    }
    if (width === 390) {
      assert.ok(previews[0].y + previews[0].height < previews[1].y);
      const hint = carriage.getByText(/电脑/);
      await carriage.scrollIntoViewIfNeeded();
      await expect(hint).toBeInViewport();
      assert.ok(
        (await hint.boundingBox()).y < (await carriage.boundingBox()).y + previews[0].height,
      );
    } else {
      assert.ok(previews[0].y < previews[1].y);
      assert.ok(previews[0].x < previews[1].x);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await content.focus();
    for (const link of await links.all()) {
      await page.keyboard.press('Tab');
      await expect(link).toBeFocused();
    }
    for (const [index, action] of ['了解项目', '查看题库', '玩游戏'].entries()) {
      const link = links.nth(index + 2);
      await expect(link).toContainText(tools[index].description);
      await expect(link).toContainText(action);
      await expect(link).not.toContainText(/https?:\/\/|\/lab\/|External|Internal/);
    }
    await links.nth(2).blur();
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: screenshot(width) });
    assert.ok(
      !requests.some((url) =>
        /\/data\/(manifest|carriage)|\/generated\/carriage\/|carriage-interior|carriage-scenery/.test(
          url,
        ),
      ),
      'Room artwork or experiment data loaded on the Lab index',
    );
    const shippedScripts = await Promise.all(scripts.splice(0));
    assert.ok(
      shippedScripts.every((script) => !/reading-radio-mode|carriage-mode/.test(script)),
      'An experiment runtime loaded on the Lab index',
    );
    const indexRequests = [...requests];
    const mobileNavigation = [];
    if (width === 390) {
      for (const [link, title] of [
        [links.nth(2), '小小冒险'],
        [carriage, '旅行车厢 · 实验'],
        [radio, '沿途阅读电台'],
      ]) {
        await link.evaluate((element) =>
          element.scrollIntoView({ block: 'center', behavior: 'instant' }),
        );
        const indexScroll = await page.evaluate(() => scrollY);
        if (link !== carriage)
          assert.ok(indexScroll > 0, 'The activated entry is below the page origin');
        await link.click();
        await expect(page.getByRole('heading', { name: title, exact: true })).toBeInViewport();
        await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
        await expect(page).toHaveTitle(
          title + (title === '沿途阅读电台' ? ' · 实验' : '') + ' | +7',
        );
        const arrivalScroll = await page.evaluate(() => scrollY);
        await page.goBack();
        await expect(carriage).toBeVisible();
        await expect.poll(() => page.evaluate(() => scrollY)).toBe(indexScroll);
        mobileNavigation.push({
          title,
          indexScroll,
          arrivalScroll,
          backScroll: await page.evaluate(() => scrollY),
        });
      }
    }
    if (width === 1440) {
      const indexUrl = page.url();
      const originalDocument = await page.evaluate(() => performance.timeOrigin);
      const [newTab] = await Promise.all([
        context.waitForEvent('page'),
        links.nth(2).click({ modifiers: ['ControlOrMeta'] }),
      ]);
      await expect(newTab.getByText('小小冒险的制作笔记')).toBeVisible();
      await expect(page).toHaveURL(indexUrl);
      await newTab.close();
      for (const [link, runtime, dataPath] of [
        [radio, 'reading-radio-mode', '/data/manifest.json'],
        [carriage, 'carriage-mode', '/data/carriage.json'],
      ]) {
        await Promise.all([
          page.waitForRequest((r) => new URL(r.url()).pathname === dataPath),
          link.press('Enter'),
        ]);
        assert.equal(await page.evaluate(() => performance.timeOrigin), originalDocument);
        await expect(page.locator('html')).toHaveClass(new RegExp(runtime));
        assert.ok(
          (await Promise.all(scripts.splice(0))).some((script) => script.includes(runtime)),
        );
        await page.goBack();
      }
      await links.nth(2).click();
      await expect(page.getByText('小小冒险的制作笔记')).toBeVisible();
      assert.equal(await page.evaluate(() => performance.timeOrigin), originalDocument);
      await page.goBack();
      await links.nth(3).click();
      await expect(page).toHaveURL(tools[1].url);
      await expect(page.getByRole('heading', { name: '题库目录' })).toBeVisible();
      await page.goBack();
      await links.nth(4).click();
      await expect(page).toHaveTitle('Mysterious Space');
      await expect(page.locator('#root')).toHaveCount(0);
    }
    await page.goto(preview.origin + '/lab?hidden');
    await expect(links).toHaveCount(5);
    await expect(links.filter({ hasText: 'Caeloris' })).toHaveCount(0);
    await expect(links.last()).toHaveAttribute('href', radioPath);
    await page.goto(preview.origin + '/lab?empty');
    await expect(content.getByRole('heading', { name: '杂物间暂无公开入口' })).toBeVisible();
    await expect(links).toHaveCount(0);
    if (width === 1440) {
      assert.ok(labChunk, 'The Lab listing has a dedicated module');
      await page.goto(preview.origin + '/about');
      let release;
      const pending = new Promise((resolve) => {
        release = resolve;
      });
      await page.route(
        labChunk,
        async (route) => {
          await pending;
          await route.abort();
        },
        { times: 1 },
      );
      await page
        .getByRole('navigation', { name: 'Public navigation' })
        .getByRole('link', { name: '杂物间' })
        .click();
      try {
        await expect(content.getByRole('status')).toContainText('杂物间');
      } finally {
        release();
      }
      const alert = content.getByRole('alert');
      await expect(alert).toContainText('杂物间');
      await alert.getByRole('button', { name: '重试' }).click();
      await expect(radio).toBeVisible();
      await expect(carriage).toBeVisible();
    }
    results.push({ width, previews, indexRequests, mobileNavigation });
    await context.close();
  }
  await verifyLabAdmin(browser, preview.origin);
  await fs.writeFile(path.join(out, 'result.json'), JSON.stringify(results, null, 2) + '\n');
  console.log(
    'Lab previews, order, Tab, destinations, empty state and deferred experiment resources passed.',
  );
} finally {
  await browser?.close();
  await preview.close();
}

async function verifyLabAdmin(browser, origin) {
  const page = await browser.newPage();
  const secondPage = await browser.newPage();
  const original = projects.find((project) => project.id === 'caeloris');
  let catalog = [original];
  let saves = 0;
  const unavailableApis = new Set(['/api/posts', '/api/photos', '/api/friend-links']);
  const revision = () =>
    '"' + createHash('sha256').update(JSON.stringify(catalog)).digest('hex') + '"';
  const unavailable = (route) =>
    route.fulfill({
      status: 503,
      json: { ok: false, error: { code: 'UNAVAILABLE', message: '暂时不可用' } },
    });
  const handleApi = (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (unavailableApis.has(pathname)) return unavailable(route);
    if (pathname === '/api/lab') {
      if (request.method() === 'PUT') {
        if (request.headers()['if-match'] !== revision()) {
          return route.fulfill({
            status: 412,
            json: { ok: false, error: { code: 'LAB_REVISION_CONFLICT', message: '目录已更新' } },
          });
        }
        saves++;
        catalog = request.postDataJSON();
      }
      return route.fulfill({
        headers: { etag: 'W/' + revision(), 'lab-revision': revision() },
        json: { ok: true, data: catalog },
      });
    }
    const data = {
      '/api/session': { authenticated: true, csrfToken: 'fixture' },
      '/api/about': snapshot.about,
      '/api/publish': { state: 'idle' },
      '/api/releases': { job: { state: 'idle' } },
      '/api/carriage-map': { version: 1, placements: [], trips: [] },
      '/api/photos': [
        {
          id: 'fixture-photo',
          title: '已有照片',
          date: '2026-11-19',
          imageUrl: original.imageUrl,
          thumbnailUrl: original.imageUrl,
          location: '',
          published: true,
          tags: [],
        },
      ],
      '/api/friend-links': [
        {
          id: 'fixture',
          name: '已有友链',
          url: 'https://example.com/',
          avatarUrl: original.imageUrl,
          enabled: true,
        },
      ],
    }[pathname];
    return route.fulfill({ json: { ok: true, data: data ?? [] } });
  };
  await Promise.all([page.route('**/api/**', handleApi), secondPage.route('**/api/**', handleApi)]);

  const openLab = async (target = page) => {
    await target.goto(origin + '/plusplus7_admin_portal');
    await target.getByRole('tab', { name: '杂物间', exact: true }).click();
  };
  const panel = page.getByRole('tabpanel');
  const rows = panel.locator('.metadata-row');
  const submit = panel.getByRole('button', { name: '新增入口' });
  await openLab();
  await openLab(secondPage);
  await expect(rows).toHaveCount(1, { timeout: 3000 });
  await expect(secondPage.getByRole('tabpanel').locator('.metadata-row')).toHaveCount(1);
  await panel.getByLabel('名称', { exact: true }).fill('Caeloris');
  await panel.getByLabel('图片 URL').fill(original.imageUrl);
  await panel.getByLabel('简介').fill('新入口');
  await panel.getByLabel('外部 URL').fill('https://example.com/');
  await submit.click();
  await expect(panel.getByRole('alert')).toContainText('已存在');
  await expect(panel.getByLabel('名称', { exact: true })).toHaveValue('Caeloris');
  assert.equal(saves, 0);
  assert.deepEqual(catalog, [original]);

  await panel.getByLabel('名称', { exact: true }).fill('独立项目');
  await submit.click();
  await expect(rows).toHaveCount(2);
  assert.equal(saves, 1);
  assert.deepEqual(catalog[1], original);

  const stalePanel = secondPage.getByRole('tabpanel');
  await stalePanel.getByLabel('名称', { exact: true }).fill('另一个标签页');
  await stalePanel.getByLabel('图片 URL').fill(original.imageUrl);
  await stalePanel.getByLabel('简介').fill('保留草稿');
  await stalePanel.getByLabel('外部 URL').fill('https://example.com/');
  const staleSubmit = stalePanel.getByRole('button', { name: '新增入口' });
  await staleSubmit.click();
  await expect(stalePanel.getByRole('alert')).toContainText('目录已更新');
  await expect(staleSubmit).toBeDisabled();
  assert.equal(saves, 1);
  await stalePanel.getByRole('button', { name: '重新读取目录' }).click();
  await expect(stalePanel.locator('.metadata-row')).toHaveCount(2);
  await expect(stalePanel.getByLabel('名称', { exact: true })).toHaveValue('另一个标签页');
  await staleSubmit.click();
  await expect(stalePanel.locator('.metadata-row')).toHaveCount(3);
  assert.deepEqual(
    catalog.map((tool) => tool.name),
    ['另一个标签页', '独立项目', original.name],
  );

  unavailableApis.add('/api/lab');
  await openLab();
  await expect(panel.getByRole('alert')).toContainText('暂时不可用');
  await expect(submit).toHaveCount(0);
  assert.equal(saves, 2);
  unavailableApis.delete('/api/lab');
  await panel.getByRole('button', { name: '重试' }).click();
  await expect(rows).toHaveCount(3);

  for (const [tab, url, saveLabel] of [
    ['摄影', '/api/photos', '上传照片'],
    ['友情链接', '/api/friend-links', '新增友链'],
  ]) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await expect(panel.getByRole('alert')).toContainText('暂时不可用');
    await expect(panel.getByRole('button', { name: saveLabel, exact: true })).toHaveCount(0);
    unavailableApis.delete(url);
    await panel.getByRole('button', { name: '重试' }).click();
    await expect(rows).toHaveCount(1);
    await expect(page.locator('.admin-operation-error')).toContainText('后台内容加载失败');
  }
  await Promise.all([page.close(), secondPage.close()]);
  console.log('Admin lists recover independently, and Lab preserves entries across stale saves.');
}

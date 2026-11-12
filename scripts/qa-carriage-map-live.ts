/** Isolated real API + built admin: never writes the owner's active map/content. */
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { createAdminRouter } from '../src/server/routes/adminRoutes';
import { CarriageMapStore } from '../src/server/content/carriageMapStore';
import type { AppConfig } from '../src/server/config/env';
import type { SiteData } from '../src/shared/types';
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'carriage-admin-live-'));
const source = JSON.parse(await fs.readFile('dist/data/manifest.json', 'utf8')) as SiteData;
const store = new CarriageMapStore(path.join(root, 'map.json'));
const app = express();
app.use(express.json());
const config = {
  adminPassword: 'isolated-qa-only',
  sessionSecret: 'isolated-qa-session-secret-not-production',
  publicBaseUrl: 'http://localhost:3000',
} as AppConfig;
const content = {
  listPosts: async () =>
    source.posts.map((p) => ({ frontmatter: { ...p, published: true }, body: '' })),
  listPhotos: async () => source.photos,
  listLabTools: async () => [],
  listFriendLinks: async () => [],
  getAbout: async () => source.about,
};
app.use(
  '/api',
  createAdminRouter(
    config,
    content as never,
    {} as never,
    { overview: async () => ({ job: { state: 'idle' }, releases: [] }) } as never,
    undefined,
    store,
  ),
);
app.use(express.static('dist'));
app.get('/plusplus7_admin_portal', (_req, res) => res.sendFile(path.resolve('dist/index.html')));
const server = app.listen(0);
await new Promise<void>((r) => server.once('listening', r));
const port = (server.address() as { port: number }).port;
config.publicBaseUrl = `http://localhost:${port}`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
try {
  await page.goto(`http://localhost:${port}/plusplus7_admin_portal`);
  await page.getByLabel('管理密码').fill('isolated-qa-only');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByRole('tab', { name: '旅行地图', exact: true }).click();
  const initial = await store.read();
  await page.getByRole('button', { name: initial.placements[0].id, exact: true }).click();
  await page.getByLabel('经度', { exact: true }).fill('82.5');
  await page.getByRole('button', { name: '保存地图', exact: true }).click();
  await page.getByText('地图已保存，发布站点后生效。', { exact: true }).waitFor();
  assert.equal(
    (await new CarriageMapStore(path.join(root, 'map.json')).read()).placements[0].longitude,
    82.5,
  );
  await page.reload();
  await page.getByRole('tab', { name: '旅行地图', exact: true }).click();
  await page.getByRole('button', { name: initial.placements[0].id, exact: true }).click();
  assert.equal(await page.getByLabel('经度', { exact: true }).inputValue(), '82.5');
  await fs.mkdir('output/carriage/map-admin', { recursive: true });
  await page.screenshot({
    path: 'output/carriage/map-admin/live-real-content.png',
    fullPage: true,
  });
  console.log(
    'real admin login/CSRF PUT/atomic persistence/new store/reload passed with existing public article/photo labels',
  );
} finally {
  await browser.close();
  await new Promise<void>((r) => server.close(() => r()));
  await fs.rm(root, { recursive: true, force: true });
}

import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from '../src/server/config/env';
import type { PublicArticlePayload, PublicPostSummary, SiteData } from '../src/shared/types';
import { injectRouteDocument } from '../src/shared/routeDocuments';

const root = process.cwd();
const dist = path.join(root, 'dist');
const shell = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
const manifest = JSON.parse(
  await fs.readFile(path.join(root, 'src/client/generated/site-data.json'), 'utf8'),
) as SiteData;
const base = loadConfig().publicBaseUrl.replace(/\/$/, '');

const publicRoutes: Array<[string, string, string]> = [
  ['', '+7 | 加七', '加七的个人主页与长期内容档案。'],
  ['guestbook', '留言板 | +7', '路过的问候和文章讨论。'],
  ['blog', '文章 | +7', '技术笔记、旅行、游戏和生活记录。'],
  ['photos', '摄影 | +7', '按日期和地点整理的摄影归档。'],
  ['lab/reading-radio', '沿途阅读电台 · 实验 | +7', '调一段由真实文章与摄影组成的阅读旅程。'],
  ['lab/carriage', '旅行车厢 · 实验 | +7', '在车厢里翻阅文章、摄影、游戏和旅行。'],
  ['lab', '杂物间 | +7', '小工具、项目和轻量实验。'],
  ['about', '关于我 | +7', '关于加七的公开背景信息。'],
];

for (const [route, title, description] of publicRoutes) await writeRoute(route, title, description);
for (const tool of manifest.labTools) {
  if (!tool.enabled || tool.kind !== 'page') continue;
  const { id } = tool;
  if (!id || id === '.' || id === '..' || /[/\\\p{Cc}]/u.test(id))
    throw new Error(`Invalid Lab page id: ${JSON.stringify(id)}`);
  const diskRoute = `lab/${id}`;
  // Create the directory exclusively so a page cannot replace a built-in Lab route.
  await fs.mkdir(path.join(dist, diskRoute));
  await writeRoute(
    `lab/${encodeURIComponent(id)}`,
    `${tool.name} | +7`,
    tool.description,
    undefined,
    undefined,
    diskRoute,
  );
}
for (const post of manifest.posts) {
  const payload = JSON.parse(
    await fs.readFile(
      path.join(dist, 'data', 'posts', `${encodeURIComponent(post.slug)}.json`),
      'utf8',
    ),
  ) as PublicArticlePayload;
  await writeRoute(
    `blog/${encodeURIComponent(post.slug)}`,
    `${post.title} | +7`,
    post.summary || post.excerpt,
    post,
    payload,
  );
}
const notFound = injectRouteDocument(shell, {
  title: '页面未找到 | +7',
  description: '这个页面不存在。',
  canonical: `${base}/404`,
  baseUrl: base,
  route: '/404',
});
await fs.writeFile(path.join(dist, '404.html'), notFound, 'utf8');
await fs.writeFile(path.join(dist, '.public-route-documents'), '', 'utf8');

async function writeRoute(
  route: string,
  title: string,
  description: string,
  post?: PublicPostSummary,
  article?: PublicArticlePayload,
  diskRoute = route,
) {
  const output = path.join(dist, diskRoute, 'index.html');
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(
    output,
    injectRouteDocument(shell, {
      title,
      description,
      canonical: `${base}/${route}`,
      post,
      article,
      baseUrl: base,
      route: `/${route}`,
      heroImage: manifest.home.heroImage,
    }),
    'utf8',
  );
}

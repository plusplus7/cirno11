import { prepareArticleCovers } from './lib/coverImages';
import crypto from 'node:crypto';
import { CarriageMapStore } from '../src/server/content/carriageMapStore';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { loadConfig } from '../src/server/config/env';
import { createContentStore } from '../src/server/content';
import { publishedPosts, renderMarkdown } from '../src/server/content/markdown';
import { resolvePlacements } from '../src/shared/carriage';
import { prepareCarriagePublicScene } from './lib/carriagePublicScene';
import { resolveTrips } from '../src/shared/carriageTrips';
import { buildDiscovery, buildEditorialHome } from '../src/shared/discovery';
import type { LabTool, PublicLabTool, SiteData } from '../src/shared/types';
import { validateArticlePayload, validateSiteData } from '../src/shared/validation';
import { LocalMediaStorage } from '../src/server/media/localMediaStorage';
import { AzurePhotoService } from '../src/server/media/azurePhotoService';

const config = loadConfig();
const store = createContentStore(config);
const mediaStorage = new LocalMediaStorage(config.localMediaRoot, config.publicMediaBaseUrl);
const azurePhotoService = new AzurePhotoService(mediaStorage);

const sourcePosts = publishedPosts(await store.listPosts());
const discovery = buildDiscovery(sourcePosts);
const photos = await azurePhotoService.ensurePublished(
  (await store.listPhotos())
    .filter((photo) => photo.published)
    .sort((a, b) => b.date.localeCompare(a.date)),
  2,
);
const labTools = (await store.listLabTools()).filter((tool) => tool.enabled).map(toPublicLabTool);
const friendLinks = (await store.listFriendLinks()).filter((link) => link.enabled);
const about = await store.getAbout();
const heroImage = await generateResponsiveHomeImage();
await prepareArticleCovers([...discovery.summaries, ...discovery.payloads.values()], {
  publicRoot: path.join(process.cwd(), 'public'),
  mediaRoot: config.localMediaRoot,
  mediaBaseUrl: config.publicMediaBaseUrl,
});
const home = buildEditorialHome(discovery.summaries, photos, labTools);
home.heroImage = heroImage;

const siteData: SiteData = {
  version: 2,
  posts: discovery.summaries,
  photos,
  labTools,
  friendLinks,
  about,
  archives: discovery.archives,
  home,
  generatedAt: new Date().toISOString(),
};
validateSiteData(siteData);
if (labTools.some((tool) => tool.id === 'carriage')) throw new Error('Reserved Lab id: carriage');
const mapSource = await new CarriageMapStore().read();
const sourcePlacements = mapSource.placements;
const placements = resolvePlacements(sourcePlacements, siteData);
const omittedReferences =
  sourcePlacements.reduce(
    (total: number, point: { targets: unknown[] }) => total + point.targets.length,
    0,
  ) - placements.reduce((total, point) => total + point.targets.length, 0);
if (omittedReferences) console.log(`Skipped ${omittedReferences} unavailable carriage references`);

const outputPath = path.join(process.cwd(), 'src/client/generated/site-data.json');
await fs.mkdir(path.dirname(outputPath), { recursive: true });
await fs.writeFile(outputPath, `${JSON.stringify(siteData, null, 2)}\n`, 'utf8');
console.log(`Generated ${outputPath}`);

const publicRoot = path.join(process.cwd(), 'public');
const postRoot = path.join(publicRoot, 'data', 'posts');
await fs.rm(path.join(publicRoot, 'data'), { recursive: true, force: true });
await fs.mkdir(postRoot, { recursive: true });
await Promise.all(
  [...discovery.payloads].map(([slug, payload]) =>
    fs.writeFile(
      path.join(postRoot, `${encodeURIComponent(slug)}.json`),
      `${JSON.stringify(validateArticlePayload(payload, `article:${slug}`), null, 2)}\n`,
      'utf8',
    ),
  ),
);
await fs.writeFile(
  path.join(publicRoot, 'data', 'search-index.json'),
  `${JSON.stringify(discovery.searchIndex)}\n`,
  'utf8',
);
await fs.writeFile(
  path.join(publicRoot, 'data', 'manifest.json'),
  `${JSON.stringify(siteData)}\n`,
  'utf8',
);

const tripPoints = resolveTrips(mapSource.trips, siteData);
const travelPoints = [...placements, ...tripPoints];
if (new Set(travelPoints.map((p) => p.id)).size !== travelPoints.length)
  throw new Error('Duplicate travel point id across placements and trips');
await fs.writeFile(
  path.join(publicRoot, 'data', 'carriage.json'),
  JSON.stringify(travelPoints),
  'utf8',
);
const scene = await prepareCarriagePublicScene(
  JSON.parse(await fs.readFile('config/carriage-scene.json', 'utf8')),
  siteData,
  { publicRoot, assetRoot: path.join(process.cwd(), 'src/client/assets/curated') },
);
await fs.writeFile(
  path.join(publicRoot, 'data', 'carriage-scene.json'),
  JSON.stringify(scene),
  'utf8',
);

const baseUrl = config.publicBaseUrl.replace(/\/$/, '');
const routes = [
  '/lab/carriage',
  '/',
  '/blog',
  '/photos',
  '/lab',
  '/about',
  ...siteData.posts.map((post) => `/blog/${encodeURIComponent(post.slug)}`),
];
const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
await fs.writeFile(
  path.join(publicRoot, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes.map((route) => `\n  <url><loc>${escapeXml(`${baseUrl}${route}`)}</loc></url>`).join('')}\n</urlset>\n`,
  'utf8',
);
await fs.writeFile(
  path.join(publicRoot, 'robots.txt'),
  `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`,
  'utf8',
);
await fs.writeFile(
  path.join(publicRoot, 'atom.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><title>+7 | 加七</title><id>${escapeXml(baseUrl)}</id><updated>${siteData.generatedAt}</updated>${siteData.posts.map((post) => `<entry><title>${escapeXml(post.title)}</title><id>${escapeXml(`${baseUrl}/blog/${encodeURIComponent(post.slug)}`)}</id><link href="${escapeXml(`${baseUrl}/blog/${encodeURIComponent(post.slug)}`)}"/><updated>${new Date(post.date).toISOString()}</updated><summary>${escapeXml(post.summary || post.excerpt)}</summary></entry>`).join('')}</feed>\n`,
  'utf8',
);

function toPublicLabTool(tool: LabTool): PublicLabTool {
  if (tool.kind !== 'page') return tool;
  const { body: _body, ...metadata } = tool;
  return { ...metadata, html: renderMarkdown(tool.body) };
}

async function generateResponsiveHomeImage() {
  const source = path.join(
    process.cwd(),
    'src',
    'client',
    'assets',
    'home-window-fox-lap-preview.jpg',
  );
  const input = await fs.readFile(source);
  const hash = crypto.createHash('sha256').update(input).digest('hex').slice(0, 10);
  const metadata = await sharp(input).metadata();
  if (!metadata.width || !metadata.height) throw new Error('Home image dimensions are unavailable');
  const outputRoot = path.join(process.cwd(), 'public', 'generated', 'images');
  await fs.rm(outputRoot, { recursive: true, force: true });
  await fs.mkdir(outputRoot, { recursive: true });
  const widths = [480, 960].filter((width) => width <= metadata.width);
  if (!widths.includes(metadata.width)) widths.push(metadata.width);
  const sources: Array<{ format: 'avif' | 'webp'; srcSet: string }> = [];
  for (const format of ['avif', 'webp'] as const) {
    const entries: string[] = [];
    for (const width of widths) {
      const filename = `home-entry-${hash}-${width}.${format}`;
      const output = path.join(outputRoot, filename);
      await sharp(input)
        .resize({ width, withoutEnlargement: true })
        [format]({ quality: format === 'avif' ? 58 : 76 })
        .toFile(output);
      entries.push(`/generated/images/${filename} ${width}w`);
    }
    sources.push({ format, srcSet: entries.join(', ') });
  }
  const fallbackName = `home-entry-${hash}.jpg`;
  await sharp(input)
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(path.join(outputRoot, fallbackName));
  return {
    src: `/generated/images/${fallbackName}`,
    width: metadata.width,
    height: metadata.height,
    sizes: '(max-width: 980px) 100vw, 40vw',
    sources,
  };
}

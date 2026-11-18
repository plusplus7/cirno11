import { articleExcerpt } from '../src/shared/discovery';
import { buildAtomFeed } from '../src/shared/atomFeed';
import { preparePhotoExif } from './lib/photoExif';
import { loadConfig } from '../src/server/config/env';
import { prepareArticleCovers } from './lib/coverImages';
import { CarriageMapStore } from '../src/server/content/carriageMapStore';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { stagePublicSnapshot } from './lib/publicSnapshot';
import { validateArticlePayload, validateSiteData } from '../src/shared/validation';
import { resolvePlacements } from '../src/shared/carriage';
import { prepareCarriagePublicScene } from './lib/carriagePublicScene';
import { resolveTrips } from '../src/shared/carriageTrips';

// Development-only: consume public output, never reconstruct source Markdown or publish a release.
const root = process.cwd();
const cache = path.resolve(process.argv[2] || 'output/carriage/public-snapshot');
const origin = new URL(process.env.PUBLIC_PREVIEW_ORIGIN || 'https://plusplus7.com');
if (!['https:', 'http:'].includes(origin.protocol) || origin.username || origin.password)
  throw new Error('Invalid public preview origin');
const readRemote = async (route: string) => {
  const response = await fetch(new URL(route, origin), {
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Public snapshot request failed (${response.status})`);
  return Buffer.from(await response.arrayBuffer());
};
await fs.mkdir(path.join(cache, 'posts'), { recursive: true });
if (
  !(await fs
    .stat(path.join(cache, 'manifest.json'))
    .then(() => true)
    .catch(() => false))
) {
  const bytes = await readRemote('/data/manifest.json');
  validateSiteData(JSON.parse(bytes.toString()));
  await fs.writeFile(path.join(cache, 'manifest.json'), bytes);
}
const manifest = validateSiteData(
  JSON.parse(await fs.readFile(path.join(cache, 'manifest.json'), 'utf8')),
);
for (let i = 0; i < manifest.posts.length; i += 4)
  await Promise.all(
    manifest.posts.slice(i, i + 4).map(async (post) => {
      const name = `${encodeURIComponent(post.slug)}.json`;
      const target = path.join(cache, 'posts', name);
      if (
        !(await fs
          .stat(target)
          .then(() => true)
          .catch(() => false))
      ) {
        const bytes = await readRemote(`/data/posts/${name}`);
        const payload = validateArticlePayload(
          JSON.parse(bytes.toString('utf8')),
          `snapshot:${post.slug}`,
        );
        if (payload.slug !== post.slug) throw new Error(`Snapshot slug mismatch: ${post.slug}`);
        await fs.writeFile(target, bytes);
      }
    }),
  );
const generated = path.join(root, 'src/client/generated/site-data.json');
const previous = await fs.readFile(generated);
try {
  const data = await stagePublicSnapshot(cache, path.join(root, 'public/data'));
  const config = loadConfig();
  data.photos = await preparePhotoExif(
    data.photos,
    config.localMediaRoot,
    config.publicMediaBaseUrl,
    true,
  );
  const payloadFiles = await Promise.all(
    data.posts.map(async (post) => {
      const filename = path.join(
        root,
        'public/data/posts',
        `${encodeURIComponent(post.slug)}.json`,
      );
      const payload = validateArticlePayload(JSON.parse(await fs.readFile(filename, 'utf8')));
      post.excerpt = articleExcerpt({ summary: post.summary, html: payload.html });
      return { filename, payload };
    }),
  );
  await prepareArticleCovers([...data.posts, ...payloadFiles.map((item) => item.payload)], {
    publicRoot: path.join(root, 'public'),
    mediaRoot: path.join(root, 'media'),
    mediaBaseUrl: '/media',
    sourceOrigin: origin.href,
  });
  await Promise.all(
    payloadFiles.map((item) => fs.writeFile(item.filename, JSON.stringify(item.payload))),
  );
  await fs.writeFile(path.join(root, 'public/data/manifest.json'), JSON.stringify(data));
  for (const filename of ['search-index.json']) {
    const cached = path.join(cache, filename);
    if (
      !(await fs
        .stat(cached)
        .then(() => true)
        .catch(() => false))
    )
      await fs.writeFile(cached, await readRemote(`/data/${filename}`));
    await fs.copyFile(cached, path.join(root, 'public/data', filename));
  }
  for (const filename of ['sitemap.xml', 'robots.txt']) {
    const cached = path.join(cache, filename);
    if (
      !(await fs
        .stat(cached)
        .then(() => true)
        .catch(() => false))
    )
      await fs.writeFile(cached, await readRemote(`/${filename}`));
    await fs.copyFile(cached, path.join(root, 'public', filename));
  }
  await fs.writeFile(
    path.join(root, 'public/atom.xml'),
    buildAtomFeed(data.posts, loadConfig().publicBaseUrl, data.generatedAt),
    'utf8',
  );
  const hero = data.home.heroImage;
  const heroPaths = new Set([
    hero?.src,
    ...(hero?.sources.flatMap((source) =>
      source.srcSet.split(',').map((candidate) => candidate.trim().split(/\s+/)[0]),
    ) || []),
  ]);
  for (const route of heroPaths) {
    if (!route?.startsWith('/generated/images/') || route.includes('..')) continue;
    const target = path.join(root, 'public', route.slice(1));
    if (
      !(await fs
        .stat(target)
        .then(() => true)
        .catch(() => false))
    ) {
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, await readRemote(route));
    }
  }
  const mapSource = await new CarriageMapStore().read();
  const placements = resolvePlacements(mapSource.placements, data);
  const tripPoints = resolveTrips(mapSource.trips, data);
  const travelPoints = [...placements, ...tripPoints];
  if (new Set(travelPoints.map((p) => p.id)).size !== travelPoints.length)
    throw new Error('Duplicate travel point id across placements and trips');
  await fs.writeFile('public/data/carriage.json', JSON.stringify(travelPoints));
  const scene = await prepareCarriagePublicScene(
    JSON.parse(await fs.readFile('config/carriage-scene.json', 'utf8')),
    data,
    {
      publicRoot: path.join(root, 'public'),
      assetRoot: path.join(root, 'src/client/assets/curated'),
    },
  );
  await fs.writeFile('public/data/carriage-scene.json', JSON.stringify(scene));
  await fs.writeFile(generated, JSON.stringify(data, null, 2) + '\n');
  const run = (args: string[]) =>
    execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  run(['node_modules/@rsbuild/core/bin/rsbuild.js', 'build']);
  run(['--import', 'tsx', 'scripts/generate-route-documents.ts']);
  console.log(
    `Lossless public preview built: ${data.posts.length} articles; original HTML/media references retained.`,
  );
} finally {
  await fs.writeFile(generated, previous);
}

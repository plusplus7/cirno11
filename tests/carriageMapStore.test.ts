import { afterEach, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { CarriageMapStore } from '../src/server/content/carriageMapStore';
import { resolvePlacements } from '../src/shared/carriage';
import { resolveTrips } from '../src/shared/carriageTrips';
const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});
async function setup() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'carriage-map-'));
  roots.push(root);
  await fs.writeFile(
    path.join(root, 'carriage-placements.json'),
    JSON.stringify([
      { id: 'lake', longitude: 80, latitude: 30, targets: [{ kind: 'post', slug: 'old.post' }] },
    ]),
  );
  await fs.writeFile(path.join(root, 'carriage-trips.json'), '[]');
  return { root, store: new CarriageMapStore(path.join(root, 'override.json'), root) };
}
it('seeds legacy maps then persists an atomic override across new instances', async () => {
  const { root, store } = await setup();
  const initial = await store.read();
  expect(initial.placements[0].id).toBe('lake');
  const next = await store.save({
    ...initial,
    placements: [],
    trips: [
      { id: 'visit', title: '海边', longitude: 120, latitude: 20, published: true, targets: [] },
    ],
  });
  expect(next.revision).not.toBe(initial.revision);
  expect(await new CarriageMapStore(path.join(root, 'override.json'), root).read()).toEqual(next);
  expect(resolveTrips(next.trips, { posts: [], photos: [] })).toHaveLength(1);
});
it('rejects invalid coordinates/dates/targets/duplicate IDs without altering saved data', async () => {
  const { store } = await setup();
  const initial = await store.read();
  for (const placements of [
    [{ ...initial.placements[0], latitude: 91 }],
    [initial.placements[0], initial.placements[0]],
    [{ ...initial.placements[0], targets: [{ kind: 'url', url: 'javascript:alert(1)' }] }],
    [{ ...initial.placements[0], targets: [{ kind: 'post', slug: '' }] }],
  ])
    await expect(store.save({ ...initial, placements })).rejects.toThrow();
  await expect(
    store.save({
      ...initial,
      trips: [
        {
          id: 'trip',
          title: 'Place',
          longitude: 0,
          latitude: 0,
          published: true,
          date: '2026-02-30',
        },
      ],
    }),
  ).rejects.toThrow();
  expect(await store.read()).toEqual(initial);
});
it('rejects stale and concurrent revisions without lost updates', async () => {
  const { store } = await setup();
  const initial = await store.read();
  const results = await Promise.allSettled([
    store.save({ ...initial, placements: [] }),
    store.save({ ...initial, trips: [] }),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  await expect(store.save(initial)).rejects.toThrow(/重新加载/);
});
it('persists owner-edited geographic labels across saves and public resolution', async () => {
  const { root, store } = await setup();
  const initial = await store.read();
  await store.save({
    ...initial,
    placements: [{ ...initial.placements[0], label: '湖区·观景台' }],
  });
  const reloaded = await new CarriageMapStore(path.join(root, 'override.json'), root).read();
  expect(reloaded.placements[0].label).toBe('湖区·观景台');
  const post = {
    slug: 'old.post',
    title: 'Article title',
    date: '2026-01-01',
    tags: [],
    excerpt: '',
    wordCount: 1,
    readingMinutes: 1,
    relatedSlugs: [],
  };
  expect(resolvePlacements(reloaded.placements, { posts: [post], photos: [] })[0].label).toBe(
    '湖区·观景台',
  );
});
it('keeps unavailable source references but filters them and private trips publicly', async () => {
  const { store } = await setup();
  const initial = await store.read();
  const saved = await store.save({
    ...initial,
    trips: [{ id: 'private', title: 'Private', longitude: 0, latitude: 0, published: false }],
  });
  expect(saved.placements[0].targets).toHaveLength(1);
  expect(resolvePlacements(saved.placements, { posts: [], photos: [] })).toEqual([]);
  expect(resolveTrips(saved.trips, { posts: [], photos: [] })).toEqual([]);
});
it('does not fall back to seed files when the override is corrupt', async () => {
  const { root, store } = await setup();
  await fs.writeFile(path.join(root, 'override.json'), '{broken');
  await expect(store.read()).rejects.toThrow();
});

it('loads the same dotenv map override in standalone preview/store processes', async () => {
  const { root } = await setup();
  const filename = path.join(root, 'configured.json');
  await fs.writeFile(
    filename,
    JSON.stringify({
      placements: [],
      trips: [{ id: 'env-trip', title: 'Env trip', longitude: 0, latitude: 0, published: true }],
    }),
  );
  const dotenv = path.join(root, '.env');
  await fs.writeFile(dotenv, `CARRIAGE_MAP_PATH=${filename}\n`);
  const env: NodeJS.ProcessEnv = { ...process.env, DOTENV_CONFIG_PATH: dotenv };
  delete env.CARRIAGE_MAP_PATH;
  const module = pathToFileURL(path.resolve('src/server/content/carriageMapStore.ts')).href;
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      '--import',
      'tsx',
      '--input-type=module',
      '-e',
      `import {CarriageMapStore} from ${JSON.stringify(module)}; console.log(JSON.stringify(await new CarriageMapStore().read()));`,
    ],
    { env },
  );
  expect(JSON.parse(stdout).trips).toMatchObject([{ id: 'env-trip' }]);
});

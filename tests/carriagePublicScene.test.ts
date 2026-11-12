import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, writeFile, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { prepareCarriagePublicScene } from '../scripts/lib/carriagePublicScene';
import type { SiteData } from '../src/shared/types';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});
const photo = (id: string, published = true) => ({
  id,
  published,
  title: id,
  date: '2026-01-01',
  location: '',
  imageUrl: '/normal.webp',
  tags: [],
});
const object = (id: string) => ({
  id: `object-${id}`,
  label: 'Public photo',
  evidence: ['PRIVATE CURATOR EXCERPT 44a9'],
  tier: 'wall',
  x: 0,
  y: 0,
  width: 0.2,
  height: 0.2,
  rotation: 0,
  asset: 'photo',
  action: { kind: 'photo', id },
});
const scene = (ids: string[]) => ({
  version: 1,
  canvas: { width: 1000, height: 1000 },
  sourceRevision: 'revision',
  objects: ids.map(object),
});
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'carriage-public-'));
  roots.push(root);
  const publicRoot = join(root, 'public'),
    assetRoot = join(root, 'assets');
  await mkdir(publicRoot);
  await mkdir(assetRoot);
  return { publicRoot, assetRoot };
}

describe('public carriage photo preparation', () => {
  it('copies only referenced public bytes and removes unpublished photo bytes and URLs on rebuild', async () => {
    const options = await setup();
    await writeFile(join(options.assetRoot, 'photo-one.webp'), 'first optimized bytes');
    await writeFile(join(options.assetRoot, 'photo-two.webp'), 'second optimized bytes');
    await writeFile(join(options.assetRoot, 'photo-unused.webp'), 'unreferenced private bytes');
    await mkdir(join(options.publicRoot, 'generated', 'other'), { recursive: true });
    await writeFile(join(options.publicRoot, 'generated', 'other', 'keep.txt'), 'keep');
    const data: Pick<SiteData, 'posts' | 'photos'> = {
      posts: [],
      photos: [photo('one'), photo('two'), photo('unused', false)],
    };
    const first = await prepareCarriagePublicScene(scene(['one', 'two']), data, options);
    const directory = join(options.publicRoot, 'generated', 'carriage', 'photos');
    const hashOne = createHash('sha256').update('first optimized bytes').digest('hex');
    const hashTwo = createHash('sha256').update('second optimized bytes').digest('hex');
    expect((await readdir(directory)).sort()).toEqual(
      [`${hashOne}.webp`, `${hashTwo}.webp`].sort(),
    );
    expect(await readFile(join(directory, `${hashOne}.webp`), 'utf8')).toBe(
      'first optimized bytes',
    );
    expect(first.objects.map((entry) => entry.photoSource)).toEqual([
      `/generated/carriage/photos/${hashOne}.webp`,
      `/generated/carriage/photos/${hashTwo}.webp`,
    ]);
    expect(JSON.stringify(first)).not.toContain('PRIVATE CURATOR EXCERPT');
    const second = await prepareCarriagePublicScene(
      first,
      { ...data, photos: [photo('one'), photo('two', false)] },
      options,
    );
    expect(await readdir(directory)).toEqual([`${hashOne}.webp`]);
    expect(second.objects).toHaveLength(1);
    expect(JSON.stringify(second)).not.toContain(hashTwo);
    expect(await readFile(join(options.publicRoot, 'generated', 'other', 'keep.txt'), 'utf8')).toBe(
      'keep',
    );
  });

  it('uses normal photo fallback when optimized source is absent and never preserves stale bundle URLs', async () => {
    const options = await setup();
    const input = scene(['missing']);
    Object.assign(input.objects[0], {
      photoSource: '/generated/carriage/photos/' + 'a'.repeat(64) + '.webp',
    });
    const result = await prepareCarriagePublicScene(
      input,
      { posts: [], photos: [photo('missing')] },
      options,
    );
    expect(result.objects).toHaveLength(1);
    expect(result.objects[0]).not.toHaveProperty('photoSource');
  });

  it('never copies an unsafe photo identity from outside the source directory', async () => {
    const options = await setup();
    const input = scene(['safe']);
    input.objects[0].action.id = '../escape';
    const result = await prepareCarriagePublicScene(
      input,
      { posts: [], photos: [photo('../escape')] },
      options,
    );
    expect(result.objects[0]).not.toHaveProperty('photoSource');
    expect(await readdir(join(options.publicRoot, 'generated', 'carriage', 'photos'))).toEqual([]);
  });
});

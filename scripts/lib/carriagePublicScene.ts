import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveCarriageScene, type CarriageScene } from '../../src/shared/carriageScene';
import type { SiteData } from '../../src/shared/types';

/** Publish only resolved photo bytes; source identities and curator notes stay build-only. */
export async function prepareCarriagePublicScene(
  input: unknown,
  data: Pick<SiteData, 'posts' | 'photos'>,
  options: { publicRoot: string; assetRoot: string },
): Promise<CarriageScene> {
  const scene = resolveCarriageScene(input, data);
  const output = path.join(options.publicRoot, 'generated', 'carriage', 'photos');
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  for (const object of scene.objects) {
    // Never retain a previous build's URL when its local bytes are no longer available.
    delete object.photoSource;
    if (object.action.kind !== 'photo') continue;
    const id = object.action.id;
    // Historical public identities can still use normal media URLs; only safe IDs map to local files.
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) continue;
    let bytes: Buffer;
    try {
      bytes = await readFile(path.join(options.assetRoot, `photo-${id}.webp`));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    const filename = `${createHash('sha256').update(bytes).digest('hex')}.webp`;
    await writeFile(path.join(output, filename), bytes);
    object.photoSource = `/generated/carriage/photos/${filename}`;
  }
  return scene;
}

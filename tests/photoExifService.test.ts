import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, expect, it, vi } from 'vitest';
import { PhotoExifService } from '../src/server/media/photoExifService';
import type { PhotoEntry } from '../src/shared/types';

const roots: string[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});
const sas = (name = 'image.jpg') =>
  `https://photos123.blob.core.windows.net/gallery/${name}?sr=b&sp=r&spr=https&se=2099-01-01T00%3A00%3A00Z&sig=fake-signature`;
const photo = (url = sas()): PhotoEntry => ({
  id: 'photo',
  title: 'Photo',
  date: '2026-11-17',
  location: '',
  imageUrl: url,
  thumbnailUrl: '/media/photos/thumbnails/photo.webp',
  tags: [],
  published: true,
});
async function setup() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'photo-exif-'));
  roots.push(root);
  const options = {
    mediaRoot: path.join(root, 'media'),
    mediaBaseUrl: '/media',
    cacheRoot: path.join(root, 'private-cache'),
  };
  await fs.mkdir(options.mediaRoot);
  return { root, options, service: new PhotoExifService(options) };
}
async function jpeg(model?: string) {
  const image = sharp({ create: { width: 20, height: 30, channels: 3, background: '#789' } });
  if (model)
    image.withExif({
      IFD0: { Model: model },
      IFD2: {
        FocalLength: '50/1',
        FNumber: '28/10',
        ExposureTime: '1/250',
        ISOSpeedRatings: '100',
      },
    });
  return new Uint8Array(await image.jpeg().toBuffer());
}
function serve(bytes: Uint8Array, status = 206) {
  return new Response(new Uint8Array(bytes), { status, headers: { 'Content-Type': 'image/jpeg' } });
}

it('retries a truncated response instead of caching parser errors as empty EXIF', async () => {
  const { service } = await setup();
  const bytes = await jpeg('Recovered camera');
  let requests = 0;
  vi.stubGlobal('fetch', async () => {
    requests++;
    return serve(requests === 1 ? bytes.subarray(0, 12) : bytes);
  });
  expect((await service.enrich([photo()]))[0].exif).toBeUndefined();
  expect((await service.enrich([photo()]))[0].exif).toContain('Recovered camera');
  expect(requests).toBe(2);
});

it.each(['NIKON Z 6', undefined])(
  'persists %s result across new service instances without another original fetch',
  async (model) => {
    const { options, service } = await setup();
    const bytes = await jpeg(model);
    let requests = 0;
    vi.stubGlobal('fetch', async () => {
      requests++;
      return serve(bytes);
    });
    const first = await service.enrich([photo()]);
    const second = await new PhotoExifService(options).enrich([photo()]);
    expect(first[0].exif).toBe(model ? 'NIKON Z 6 · 50mm · f/2.8 · 1/250s · ISO 100' : undefined);
    expect(second[0].exif).toBe(first[0].exif);
    expect(requests).toBe(1);
    const files = await fs.readdir(options.cacheRoot);
    expect(files).toHaveLength(1);
    const stored = await fs.readFile(path.join(options.cacheRoot, files[0]), 'utf8');
    expect(stored).not.toContain('sig=');
    expect(stored).not.toContain('fake-signature');
    expect(stored).not.toContain('https:');
  },
);

it('recomputes changed references and explicit refresh', async () => {
  const { options, service } = await setup();
  let requests = 0;
  vi.stubGlobal('fetch', async () => {
    requests++;
    return serve(await jpeg(`Camera ${requests}`));
  });
  await service.enrich([photo()]);
  expect((await service.enrich([photo(sas('replacement.jpg'))]))[0].exif).toContain('Camera 2');
  expect(
    (await new PhotoExifService({ ...options, refresh: true }).enrich([photo()]))[0].exif,
  ).toContain('Camera 3');
  expect(requests).toBe(3);
});

it('does not cache temporary failures and repairs a corrupt cache', async () => {
  const { options, service } = await setup();
  let requests = 0;
  vi.stubGlobal('fetch', async () => {
    requests++;
    if (requests === 1) throw new TypeError('network');
    return serve(await jpeg('Recovered'));
  });
  expect((await service.enrich([photo()]))[0].exif).toBeUndefined();
  expect((await service.enrich([photo()]))[0].exif).toContain('Recovered');
  const file = (await fs.readdir(options.cacheRoot))[0];
  await fs.writeFile(path.join(options.cacheRoot, file), 'broken');
  expect((await service.enrich([photo()]))[0].exif).toContain('Recovered');
  expect(requests).toBe(3);
});

it('detects local original replacement and never fetches a local file', async () => {
  const { options, service } = await setup();
  const target = path.join(options.mediaRoot, 'photo.jpg');
  await fs.writeFile(target, await jpeg('First'));
  let requests = 0;
  vi.stubGlobal('fetch', async () => {
    requests++;
    throw new Error('must not fetch');
  });
  expect((await service.enrich([photo('/media/photo.jpg')]))[0].exif).toContain('First');
  await fs.writeFile(target, await jpeg('Replacement camera with a different size'));
  expect((await service.enrich([photo('/media/photo.jpg')]))[0].exif).toContain(
    'Replacement camera',
  );
  expect(requests).toBe(0);
});

it('rejects path escapes, symlink escapes, unsupported hosts and over-permissioned SAS before reads', async () => {
  const { root, options, service } = await setup();
  await fs.writeFile(path.join(root, 'outside.jpg'), await jpeg('Private'));
  await fs.symlink(path.join(root, 'outside.jpg'), path.join(options.mediaRoot, 'escape.jpg'));
  let requests = 0;
  vi.stubGlobal('fetch', async () => {
    requests++;
    return serve(await jpeg('Bad'));
  });
  for (const url of [
    '/media/../outside.jpg',
    '/media/%2e%2e/outside.jpg',
    '/media/escape.jpg',
    'https://example.com/private',
    sas().replace('sp=r', 'sp=rw'),
  ]) {
    expect((await service.enrich([photo(url)]))[0].exif).toBeUndefined();
  }
  expect(requests).toBe(0);
});

it('bounds ignored Range responses and cancels instead of reading all bytes', async () => {
  const { service } = await setup();
  const bytes = new Uint8Array(400_000);
  bytes.set(await jpeg('Bounded'));
  let canceled = false;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    expect(init.headers).toMatchObject({ Range: 'bytes=0-262143' });
    expect(init.redirect).toBe('error');
    return new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(bytes);
        },
        cancel() {
          canceled = true;
        },
      }),
      { headers: { 'Content-Type': 'image/jpeg' } },
    );
  });
  expect((await service.enrich([photo()]))[0].exif).toContain('Bounded');
  expect(canceled).toBe(true);
});

it.each(['headers', 'body'])(
  'times out a hanging %s read without blocking publishing',
  async (phase) => {
    const { service } = await setup();
    vi.useFakeTimers();
    let aborted = false;
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      if (phase === 'body')
        return Promise.resolve(
          new Response(
            new ReadableStream({
              cancel() {
                aborted = true;
              },
            }),
            { headers: { 'Content-Type': 'image/jpeg' } },
          ),
        );
      return new Promise((_resolve, reject) =>
        init.signal?.addEventListener('abort', () => {
          aborted = true;
          reject(new Error('aborted'));
        }),
      );
    });
    const result = service.enrich([photo()]);
    // Cache inspection uses real filesystem I/O before the request timer starts.
    await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await result)[0].exif).toBeUndefined();
    expect(aborted).toBe(true);
  },
);

it('limits concurrent extraction to two requests', async () => {
  const { service } = await setup();
  const bytes = await jpeg('Camera');
  let active = 0,
    peak = 0;
  vi.stubGlobal('fetch', async () => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active--;
    return serve(bytes);
  });
  await service.enrich(
    Array.from({ length: 5 }, (_, i) => ({ ...photo(sas(`${i}.jpg`)), id: `photo-${i}` })),
  );
  expect(peak).toBe(2);
});

it('never reads metadata positioned beyond the 256KiB prefix', async () => {
  const { service } = await setup();
  const source = await jpeg('Beyond budget');
  const padding = Buffer.alloc(65537);
  padding.set([0xff, 0xe2, 0xff, 0xff]);
  const bytes = new Uint8Array(
    Buffer.concat([source.subarray(0, 2), ...Array(5).fill(padding), source.subarray(2)]),
  );
  let requests = 0;
  vi.stubGlobal('fetch', async () => {
    requests++;
    return serve(bytes, 200);
  });
  expect((await service.enrich([photo()]))[0].exif).toBeUndefined();
  expect(requests).toBe(1);
});

it.each(['redirect', 'http', 'type'])(
  'does not cache %s failure as absent metadata',
  async (kind) => {
    const { service } = await setup();
    let requests = 0;
    vi.stubGlobal('fetch', async () => {
      requests++;
      if (requests === 1)
        return new Response('unavailable', {
          status: kind === 'redirect' ? 302 : kind === 'http' ? 409 : 200,
          headers: { 'Content-Type': 'text/plain' },
        });
      return serve(await jpeg('Recovered'));
    });
    expect((await service.enrich([photo()]))[0].exif).toBeUndefined();
    expect((await service.enrich([photo()]))[0].exif).toContain('Recovered');
    expect(requests).toBe(2);
  },
);

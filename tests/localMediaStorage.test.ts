import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { LocalMediaStorage } from '../src/server/media/localMediaStorage';

describe('LocalMediaStorage', () => {
  it('preserves original photo uploads and writes a generated thumbnail', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-media-'));
    const storage = new LocalMediaStorage(root, '/media');
    const data = await sharp({
      create: {
        width: 1200,
        height: 900,
        channels: 3,
        background: '#6aa6a0',
      },
    })
      .jpeg()
      .toBuffer();

    const stored = await storage.storePhoto({
      id: 'sample-photo',
      filename: 'sample.jpg',
      contentType: 'image/jpeg',
      data,
    });

    expect(stored).toEqual({
      id: 'sample-photo',
      path: 'photos/sample-photo.jpg',
      url: '/media/photos/sample-photo.jpg',
      thumbnailPath: 'photos/thumbnails/sample-photo.webp',
      thumbnailUrl: '/media/photos/thumbnails/sample-photo.webp',
    });
    const originalStat = await fs.stat(path.join(root, stored.path));
    const thumbnailStat = await fs.stat(path.join(root, stored.thumbnailPath));
    expect(originalStat.isFile()).toBe(true);
    expect(thumbnailStat.isFile()).toBe(true);

    const thumbnailMetadata = await sharp(path.join(root, stored.thumbnailPath)).metadata();
    expect(thumbnailMetadata.format).toBe('webp');
    expect(
      Math.max(thumbnailMetadata.width ?? 0, thumbnailMetadata.height ?? 0),
    ).toBeLessThanOrEqual(800);
  });

  it('writes thumbnail-only media atomically and preserves the previous file after conversion failure', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-thumbnail-'));
    const storage = new LocalMediaStorage(root, '/media');
    const data = await sharp({
      create: {
        width: 1200,
        height: 900,
        channels: 3,
        background: '#d97757',
      },
    })
      .jpeg()
      .toBuffer();

    const stored = await storage.storeThumbnail('azure-photo', data);
    const before = await fs.readFile(path.join(root, stored.thumbnailPath));
    expect(await storage.hasThumbnail('azure-photo')).toBe(true);
    expect(stored.thumbnailUrl).toBe('/media/photos/thumbnails/azure-photo.webp');
    await expect(fs.stat(path.join(root, 'photos', 'azure-photo.jpg'))).rejects.toMatchObject({
      code: 'ENOENT',
    });

    await expect(
      storage.storeThumbnail('azure-photo', Buffer.from('not-an-image')),
    ).rejects.toBeDefined();
    expect(await fs.readFile(path.join(root, stored.thumbnailPath))).toEqual(before);
    const files = await fs.readdir(path.dirname(path.join(root, stored.thumbnailPath)));
    expect(files).toEqual(['azure-photo.webp']);
  });
});

it('names original photos by their decoded format and rejects unsuitable input before writing', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-format-'));
  try {
    const storage = new LocalMediaStorage(root, '/media');
    const data = await sharp({
      create: { width: 4, height: 4, channels: 3, background: '#abcdef' },
    })
      .png()
      .toBuffer();
    const photo = await storage.storePhoto({
      id: 'sample',
      filename: 'sample.jpg',
      contentType: 'image/png',
      data,
    });
    expect(photo.path).toBe('photos/sample.png');
    await expect(
      storage.storePhoto({
        id: 'mismatch',
        filename: 'sample.jpg',
        contentType: 'image/jpeg',
        data,
      }),
    ).rejects.toBeDefined();
    await expect(
      storage.storePhoto({
        id: 'vector',
        filename: 'sample.svg',
        contentType: 'image/svg+xml',
        data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"></svg>'),
      }),
    ).rejects.toBeDefined();
    expect((await fs.readdir(path.join(root, 'photos'))).sort()).toEqual([
      'sample.png',
      'thumbnails',
    ]);
    expect(await fs.readdir(path.join(root, 'photos/thumbnails'))).toEqual(['sample.webp']);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

it('serves a retained AVIF original with its image media type', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-avif-'));
  const { createApp } = await import('../src/server/app');
  const app = createApp({ localMediaRoot: root } as never, {} as never, {} as never, {} as never);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  try {
    const data = await sharp({
      create: { width: 16, height: 16, channels: 3, background: '#abcdef' },
    })
      .avif()
      .toBuffer();
    const photo = await new LocalMediaStorage(root, '/media').storePhoto({
      filename: 'source.avif',
      contentType: 'image/avif',
      data,
    });
    const response = await fetch(
      `http://127.0.0.1:${(server.address() as { port: number }).port}${photo.url}`,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/avif');
    expect(Buffer.from(await response.arrayBuffer())).toEqual(data);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(root, { recursive: true, force: true });
  }
});

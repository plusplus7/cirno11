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

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { AzurePhotoService } from '../src/server/media/azurePhotoService';
import { LocalMediaStorage } from '../src/server/media/localMediaStorage';
import type { PhotoEntry } from '../src/shared/types';

function sas(blob = 'photo.jpg', signature = 'fake-signature') {
  return `https://photos123.blob.core.windows.net/gallery/${blob}?sv=2026-01-01&sr=b&sp=r&spr=https&se=2099-07-31T00%3A00%3A00Z&sig=${signature}`;
}

async function image(background = '#6aa6a0') {
  return await sharp({
    create: { width: 1200, height: 900, channels: 3, background },
  })
    .jpeg()
    .toBuffer();
}

function imageResponse(data: Buffer, status = 200) {
  return new Response(new Uint8Array(data), {
    status,
    headers: {
      'content-type': 'image/jpeg',
      'content-length': String(data.length),
    },
  });
}

function photo(
  imageUrl: string,
  thumbnailUrl = '/media/photos/thumbnails/azure-photo.webp',
): PhotoEntry {
  return {
    id: 'azure-photo',
    title: 'Azure',
    date: '2026-07-31',
    location: 'SG',
    imageUrl,
    thumbnailUrl,
    tags: [],
    published: true,
  };
}

describe('AzurePhotoService', () => {
  it('stores only a local thumbnail for a new Azure reference', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-azure-photo-'));
    const storage = new LocalMediaStorage(root, '/media');
    const data = await image();
    const requests: RequestInit[] = [];
    const service = new AzurePhotoService(storage, {
      fetcher: async (_input, init) => {
        requests.push(init ?? {});
        return imageResponse(data);
      },
    });

    const prepared = await service.prepare({ url: sas() });
    expect(prepared.imageUrl).toBe(sas());
    expect(prepared.thumbnailUrl).toBe(`/media/photos/thumbnails/${prepared.id}.webp`);
    expect(prepared.reusedThumbnail).toBe(false);
    expect(requests[0]).toMatchObject({ method: 'GET', redirect: 'error' });
    expect(await storage.hasThumbnail(prepared.id)).toBe(true);
    expect(await fs.readdir(path.join(root, 'photos'))).toEqual(['thumbnails']);
  });

  it('reuses a thumbnail for query-only rotation and regenerates for a changed blob', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-azure-rotate-'));
    const storage = new LocalMediaStorage(root, '/media');
    const first = await image('#123456');
    const second = await image('#abcdef');
    await storage.storeThumbnail('azure-photo', first);
    const before = await fs.readFile(path.join(root, storage.thumbnailPath('azure-photo')));
    const methods: string[] = [];
    const service = new AzurePhotoService(storage, {
      fetcher: async (_input, init) => {
        methods.push(String(init?.method));
        return init?.method === 'HEAD'
          ? new Response(null, { status: 200, headers: { 'content-type': 'image/jpeg' } })
          : imageResponse(second);
      },
    });

    const rotated = await service.prepare({
      url: sas('photo.jpg', 'rotated'),
      existing: photo(sas()),
    });
    expect(rotated.id).toBe('azure-photo');
    expect(rotated.reusedThumbnail).toBe(true);
    expect(methods).toEqual(['HEAD']);
    expect(await fs.readFile(path.join(root, storage.thumbnailPath('azure-photo')))).toEqual(
      before,
    );

    const replaced = await service.prepare({ url: sas('replacement.jpg'), existing: photo(sas()) });
    expect(replaced.reusedThumbnail).toBe(false);
    expect(methods).toEqual(['HEAD', 'GET']);
    expect(await fs.readFile(path.join(root, storage.thumbnailPath('azure-photo')))).not.toEqual(
      before,
    );
  });

  it('enforces streamed byte limits and redacts failures', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-azure-limit-'));
    const storage = new LocalMediaStorage(root, '/media');
    const secret = 'must-not-leak';
    const service = new AzurePhotoService(storage, {
      maxBytes: 10,
      fetcher: async () =>
        new Response(new Uint8Array(20), {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
        }),
    });

    await expect(service.prepare({ url: sas('large.jpg', secret) })).rejects.toMatchObject({
      code: 'AZURE_PHOTO_TOO_LARGE',
      status: 413,
    });
    try {
      await service.prepare({ url: sas('large.jpg', secret) });
    } catch (error) {
      expect(String(error)).not.toContain(secret);
      expect(String(error)).not.toContain('sig=');
    }
  });

  it('keeps the timeout active while the response body is streaming', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-azure-timeout-'));
    const storage = new LocalMediaStorage(root, '/media');
    const service = new AzurePhotoService(storage, {
      timeoutMs: 5,
      fetcher: async (_input, init) =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              init?.signal?.addEventListener('abort', () => {
                controller.error(new DOMException('Aborted', 'AbortError'));
              });
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'image/jpeg' },
          },
        ),
    });

    await expect(service.prepare({ url: sas('slow.jpg') })).rejects.toMatchObject({
      code: 'AZURE_PHOTO_TIMEOUT',
      status: 504,
    });
  });

  it('reuses existing publish thumbnails and recovers missing ones without originals', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-azure-ensure-'));
    const storage = new LocalMediaStorage(root, '/media');
    const data = await image();
    await storage.storeThumbnail('existing', data);
    let downloads = 0;
    const service = new AzurePhotoService(storage, {
      fetcher: async () => {
        downloads += 1;
        return imageResponse(data);
      },
    });
    const entries = [
      { ...photo(sas('existing.jpg'), '/media/photos/thumbnails/existing.webp'), id: 'existing' },
      {
        ...photo(sas('missing.jpg')),
        id: 'missing',
        thumbnailUrl: '/media/photos/thumbnails/missing.webp',
      },
    ];

    const ensured = await service.ensurePublished(entries, 2);
    expect(downloads).toBe(1);
    expect(ensured.map((entry) => entry.thumbnailUrl)).toEqual([
      '/media/photos/thumbnails/existing.webp',
      '/media/photos/thumbnails/missing.webp',
    ]);
    expect(await storage.hasThumbnail('missing')).toBe(true);
    expect(await fs.readdir(path.join(root, 'photos'))).toEqual(['thumbnails']);
  });
});

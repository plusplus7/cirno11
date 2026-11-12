import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Request, Response } from 'express';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createSessionToken, hasOwnerSession, requireOwner } from '../src/server/auth/session';
import type { AppConfig } from '../src/server/config/env';
import type { MediaStorage } from '../src/server/media/mediaStorage';
import { LocalMediaStorage } from '../src/server/media/localMediaStorage';
import { AzurePhotoService } from '../src/server/media/azurePhotoService';
import { FileContentStore } from '../src/server/content/fileContentStore';
import {
  prepareAzurePhotoReference,
  PhotoUploadError,
  storeUploadedPhoto,
} from '../src/server/routes/adminRoutes';
import { isFriendLinkArray, isLabToolArray, normalizeLabTools } from '../src/shared/types';

const config: AppConfig = {
  port: 0,
  adminPassword: 'pw',
  sessionSecret: 'secret',
  githubBranch: 'main',
  contentRoot: 'content',
  localMediaRoot: 'media',
  publicMediaBaseUrl: '/media',
  distRoot: 'dist',
  releasesRoot: 'releases',
  currentReleasePath: 'current',
  publicBaseUrl: 'http://localhost:3000',
};

function responseMock() {
  const response = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  return response as Response & { statusCode: number; body: unknown };
}

describe('admin API authentication', () => {
  it('rejects unauthenticated admin middleware calls', () => {
    const middleware = requireOwner(config);
    const response = responseMock();
    let nextCalled = false;

    middleware({ headers: {} } as Request, response, () => {
      nextCalled = true;
    });

    expect(response.statusCode).toBe(401);
    expect(nextCalled).toBe(false);
  });

  it('accepts valid owner session cookies', () => {
    const token = createSessionToken(config);
    const request = {
      headers: { cookie: `cirno11_session=${encodeURIComponent(token)}` },
    } as Request;

    expect(hasOwnerSession(request, config)).toBe(true);
  });
});

describe('lab metadata validation', () => {
  it('accepts valid lab tool arrays', () => {
    expect(
      isLabToolArray([
        {
          id: 'tool',
          name: 'Tool',
          description: 'Useful tool',
          imageUrl: '/tool.png',
          kind: 'external',
          url: 'https://example.com',
          enabled: true,
        },
        {
          id: 'page',
          name: 'Page',
          description: 'Markdown page',
          imageUrl: '/page.png',
          kind: 'page',
          body: '# Hello',
          enabled: true,
        },
      ]),
    ).toBe(true);
  });

  it('normalizes legacy lab metadata without descriptions', () => {
    expect(
      normalizeLabTools([
        {
          id: 'legacy',
          name: 'Legacy Tool',
          imageUrl: '/legacy.png',
          kind: 'internal',
          route: '/tools/legacy',
          enabled: true,
        },
      ]),
    ).toEqual([
      {
        id: 'legacy',
        name: 'Legacy Tool',
        description: '',
        imageUrl: '/legacy.png',
        kind: 'internal',
        route: '/tools/legacy',
        enabled: true,
      },
    ]);
  });

  it('rejects non-array lab metadata', () => {
    expect(isLabToolArray({ heading: 'About', sections: [] })).toBe(false);
  });
});

describe('friend link metadata validation', () => {
  it('accepts valid friend link arrays', () => {
    expect(
      isFriendLinkArray([
        {
          id: 'friend',
          name: 'Friend Site',
          url: 'https://example.com',
          avatarUrl: 'https://example.com/avatar.png',
          enabled: true,
        },
      ]),
    ).toBe(true);
  });

  it('rejects invalid friend link metadata', () => {
    expect(
      isFriendLinkArray([
        {
          id: 'friend',
          name: 'Friend Site',
          url: 'https://example.com',
          enabled: true,
        },
      ]),
    ).toBe(false);
  });
});

describe('photo upload API', () => {
  it('stores multipart upload files and returns original and thumbnail references', async () => {
    let storedInput: { filename: string; contentType: string; data: Buffer } | undefined;
    const mediaStorage: MediaStorage = {
      storePhoto: async (input) => {
        storedInput = input;
        return {
          id: 'photo-id',
          path: 'photos/photo-id.jpg',
          url: '/media/photos/photo-id.jpg',
          thumbnailPath: 'photos/thumbnails/photo-id.webp',
          thumbnailUrl: '/media/photos/thumbnails/photo-id.webp',
        };
      },
      thumbnailPath: (id) => `photos/thumbnails/${id}.webp`,
      thumbnailUrl: (id) => `/media/photos/thumbnails/${id}.webp`,
      hasThumbnail: async () => false,
      storeThumbnail: async (id) => ({
        thumbnailPath: `photos/thumbnails/${id}.webp`,
        thumbnailUrl: `/media/photos/thumbnails/${id}.webp`,
      }),
      resolveUrl: (idOrPath) => `/media/${idOrPath}`,
      delete: async () => undefined,
    };

    const result = await storeUploadedPhoto(
      {
        fieldname: 'photo',
        originalname: 'sample.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        size: Buffer.byteLength('image-bytes'),
        buffer: Buffer.from('image-bytes'),
        destination: '',
        filename: '',
        path: '',
        stream: undefined as never,
      },
      mediaStorage,
    );

    expect(result).toEqual({
      id: 'photo-id',
      path: 'photos/photo-id.jpg',
      url: '/media/photos/photo-id.jpg',
      thumbnailPath: 'photos/thumbnails/photo-id.webp',
      thumbnailUrl: '/media/photos/thumbnails/photo-id.webp',
    });
    expect(storedInput?.filename).toBe('sample.jpg');
    expect(storedInput?.contentType).toBe('image/jpeg');
    expect(storedInput?.data.toString()).toBe('image-bytes');
  });

  it('rejects upload requests without a photo file', async () => {
    const mediaStorage: MediaStorage = {
      storePhoto: async () => {
        throw new Error('storePhoto should not be called');
      },
      thumbnailPath: (id) => `photos/thumbnails/${id}.webp`,
      thumbnailUrl: (id) => `/media/photos/thumbnails/${id}.webp`,
      hasThumbnail: async () => false,
      storeThumbnail: async (id) => ({
        thumbnailPath: `photos/thumbnails/${id}.webp`,
        thumbnailUrl: `/media/photos/thumbnails/${id}.webp`,
      }),
      resolveUrl: (idOrPath) => `/media/${idOrPath}`,
      delete: async () => undefined,
    };

    await expect(storeUploadedPhoto(undefined, mediaStorage)).rejects.toMatchObject({
      status: 400,
      code: 'PHOTO_FILE_REQUIRED',
      message: '请选择要上传的照片文件。',
    } satisfies Partial<PhotoUploadError>);
  });

  it('prepares Azure media and round-trips the exact signed URL', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-api-azure-'));
    const contentStore = new FileContentStore(path.join(root, 'content'));
    const mediaStorage = new LocalMediaStorage(path.join(root, 'media'), '/media');
    const data = await sharp({
      create: { width: 16, height: 16, channels: 3, background: '#abcdef' },
    })
      .jpeg()
      .toBuffer();
    const azurePhotos = new AzurePhotoService(mediaStorage, {
      fetcher: async () =>
        new globalThis.Response(new Uint8Array(data), {
          status: 200,
          headers: { 'content-type': 'image/jpeg', 'content-length': String(data.length) },
        }),
    });
    const signedUrl =
      'https://photos123.blob.core.windows.net/gallery/photo.jpg?sv=2026-01-01&sr=b&sp=r&spr=https&se=2099-07-31T00%3A00%3A00Z&sig=fake%2Bsignature%3D';

    const prepared = await prepareAzurePhotoReference(
      { url: signedUrl },
      contentStore,
      azurePhotos,
    );
    expect(prepared.imageUrl).toBe(signedUrl);

    const entry = {
      id: prepared.id,
      title: 'Azure',
      date: '2026-07-31',
      location: 'SG',
      imageUrl: prepared.imageUrl,
      thumbnailUrl: prepared.thumbnailUrl,
      tags: [],
      published: true,
    };
    await contentStore.savePhotos([entry]);
    expect((await contentStore.listPhotos())[0].imageUrl).toBe(signedUrl);

    const rotatedUrl = signedUrl.replace('fake%2Bsignature%3D', 'rotated');
    const rotated = await prepareAzurePhotoReference(
      { url: rotatedUrl, id: entry.id },
      contentStore,
      new AzurePhotoService(mediaStorage, {
        fetcher: async (_input, init) => {
          expect(init?.method).toBe('HEAD');
          return new globalThis.Response(null, {
            status: 200,
            headers: { 'content-type': 'image/jpeg' },
          });
        },
      }),
    );
    expect(rotated).toMatchObject({
      id: entry.id,
      imageUrl: rotatedUrl,
      reusedThumbnail: true,
    });

    const changedBlobUrl = rotatedUrl.replace('/photo.jpg?', '/other.jpg?');
    let saveCheckMethod = '';
    const checkedForSave = await new AzurePhotoService(mediaStorage, {
      fetcher: async (_input, init) => {
        saveCheckMethod = init?.method ?? '';
        expect(init?.method).toBe('GET');
        return new globalThis.Response(new Uint8Array(data), {
          status: 200,
          headers: { 'content-type': 'image/jpeg', 'content-length': String(data.length) },
        });
      },
    }).prepareForSave([{ ...entry, imageUrl: changedBlobUrl }], [entry]);
    expect(checkedForSave[0]).toMatchObject({
      id: entry.id,
      imageUrl: changedBlobUrl,
      thumbnailUrl: entry.thumbnailUrl,
    });
    expect(saveCheckMethod).toBe('GET');

    const unsafeUrl = signedUrl
      .replace('sp=r', 'sp=rw')
      .replace('fake%2Bsignature%3D', 'must-not-leak');
    try {
      await prepareAzurePhotoReference({ url: unsafeUrl }, contentStore, azurePhotos);
      throw new Error('unsafe Azure URL should have failed');
    } catch (error) {
      expect(error).toMatchObject({
        code: 'AZURE_PHOTO_PERMISSIONS_INVALID',
      });
      expect(String(error)).not.toContain('must-not-leak');
    }
  });
});

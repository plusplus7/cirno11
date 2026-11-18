import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FileContentStore } from '../src/server/content/fileContentStore';
import {
  ContentValidationError,
  assertUnique,
  isCanonicalDate,
  isExternalUrl,
  isInternalRoute,
  isSafeSlug,
  validateArticlePayload,
  validateEditorialHome,
  validatePhotos,
  validatePhotosForWrite,
  validatePost,
} from '../src/shared/validation';
import {
  AzurePhotoSourceError,
  inspectAzureBlobSas,
  sameAzureBlobSource,
  validateAzureBlobSas,
} from '../src/shared/azurePhoto';

it('accepts optional published EXIF text and rejects malformed metadata', () => {
  const entry = {
    id: 'photo',
    title: 'Photo',
    date: '2026-11-17',
    imageUrl: '/media/photo.jpg',
    location: '',
    tags: [],
    published: true,
  };
  expect(validatePhotos([{ ...entry, exif: 'Camera · ISO 100' }])[0].exif).toBe('Camera · ISO 100');
  for (const exif of [123, {}, 'x'.repeat(513)])
    expect(() => validatePhotos([{ ...entry, exif }])).toThrow(ContentValidationError);
});

function post(slug = 'hello', date = '2026-07-28') {
  return {
    path: '',
    frontmatter: { title: 'Hello', slug, date, tags: ['Test'], published: true },
    body: 'Body',
  };
}

describe('shared content validation', () => {
  it('validates canonical dates, safe slugs, URLs, routes, and uniqueness', () => {
    expect(isCanonicalDate('2026-07-28')).toBe(true);
    expect(isCanonicalDate('2021-2-171 7:07')).toBe(false);
    expect(isSafeSlug('safe-slug-2')).toBe(true);
    expect(isSafeSlug('../unsafe')).toBe(false);
    expect(isExternalUrl('https://example.com/path')).toBe(true);
    expect(isExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isInternalRoute('/tools/demo')).toBe(true);
    expect(isInternalRoute('//example.com')).toBe(false);
    expect(() => assertUnique(['one', 'one'], 'items')).toThrow(ContentValidationError);
  });

  it('returns field paths for invalid post input', () => {
    expect(() => validatePost(post('Bad Slug', 'not-a-date'), 'post', true)).toThrowError(
      /frontmatter\.slug/,
    );
  });

  it('validates generated reading and editorial contracts', () => {
    expect(
      validateArticlePayload({
        title: 'A',
        slug: 'a',
        date: '2026-07-29',
        tags: [],
        html: '<h2 id="a">A</h2>',
        headings: [{ id: 'a', text: 'A', level: 2 }],
        wordCount: 1,
        readingMinutes: 1,
        relatedSlugs: [],
      }).headings[0].id,
    ).toBe('a');
    expect(() =>
      validateArticlePayload({
        title: 'A',
        slug: 'a',
        date: '2026-07-29',
        tags: [],
        html: 'A',
        headings: [
          { id: 'same', text: 'A', level: 2 },
          { id: 'same', text: 'B', level: 2 },
        ],
        wordCount: -1,
        readingMinutes: 0,
        relatedSlugs: [],
      }),
    ).toThrow(ContentValidationError);
    expect(
      validateEditorialHome({
        dateBasis: '2026-07-29',
        recentPostSlugs: [],
        photoIds: [],
        labToolIds: [],
        stats: { posts: 0, photos: 0, labTools: 0, tags: 0 },
      }).stats.posts,
    ).toBe(0);
  });

  it('validates and inspects least-privilege Azure Blob SAS URLs without rewriting them', () => {
    const url =
      'https://photos123.blob.core.windows.net/gallery/path/photo.jpg?sv=2026-01-01&sr=b&sp=r&spr=https&se=2099-07-31T00%3A00%3A00Z&sig=fake%2Bsignature%3D';
    const inspected = inspectAzureBlobSas(url);
    expect(inspected.value).toBe(url);
    expect(inspected.sourceKey).toBe(
      'https://photos123.blob.core.windows.net/gallery/path/photo.jpg',
    );
    expect(inspected.sourceLabel).not.toContain('sig=');
    expect(validateAzureBlobSas(url).expiresAt).toBe('2099-07-31T00:00:00.000Z');
    expect(sameAzureBlobSource(url, url.replace('fake%2Bsignature%3D', 'rotated'))).toBe(true);
  });

  it('rejects unsafe Azure SAS variants with redacted validation errors', () => {
    const base = 'https://photos123.blob.core.windows.net/gallery/photo.jpg';
    const cases = [
      `http://photos123.blob.core.windows.net/gallery/photo.jpg?sr=b&sp=r&spr=https&se=2099-07-31T00%3A00%3A00Z&sig=secret-http`,
      `https://photos123.blob.core.windows.net:444/gallery/photo.jpg?sr=b&sp=r&spr=https&se=2099-07-31T00%3A00%3A00Z&sig=secret-port`,
      `https://example.com/gallery/photo.jpg?sr=b&sp=r&spr=https&se=2099-07-31T00%3A00%3A00Z&sig=secret-host`,
      `${base}?sr=b&sp=rw&spr=https&se=2099-07-31T00%3A00%3A00Z&sig=secret-write`,
      `${base}?sr=c&sp=r&spr=https&se=2099-07-31T00%3A00%3A00Z&sig=secret-container`,
      `${base}?ss=b&srt=o&sp=r&spr=https&se=2099-07-31T00%3A00%3A00Z&sig=secret-account`,
      `${base}?sr=b&sp=r&spr=https&se=2020-07-31T00%3A00%3A00Z&sig=secret-expired`,
      `${base}?sr=b&sp=r&spr=https&se=2099-07-31T00%3A00%3A00Z&sip=10.0.0.1&sig=secret-ip`,
    ];
    for (const value of cases) {
      expect(() => validateAzureBlobSas(value)).toThrow(AzurePhotoSourceError);
      try {
        validateAzureBlobSas(value);
      } catch (error) {
        expect(String(error)).not.toContain('secret-');
      }
    }
  });

  it('keeps local photo records compatible and requires thumbnails for Azure originals', () => {
    expect(
      validatePhotos([
        {
          id: 'local-photo',
          title: 'Local',
          date: '2026-07-31',
          location: 'SG',
          imageUrl: '/media/photos/local.jpg',
          tags: [],
          published: true,
        },
      ]),
    ).toHaveLength(1);
    const azure =
      'https://photos123.blob.core.windows.net/gallery/photo.jpg?sr=b&sp=r&spr=https&se=2099-07-31T00%3A00%3A00Z&sig=fake';
    expect(() =>
      validatePhotos([
        {
          id: 'azure-photo',
          title: 'Azure',
          date: '2026-07-31',
          location: 'SG',
          imageUrl: azure,
          tags: [],
          published: true,
        },
      ]),
    ).toThrowError(/thumbnailUrl/);
    expect(
      validatePhotos([
        {
          id: 'azure-photo',
          title: 'Azure',
          date: '2026-07-31',
          location: 'SG',
          imageUrl: azure,
          thumbnailUrl: '/media/photos/thumbnails/azure-photo.webp',
          tags: [],
          published: true,
        },
      ]),
    ).toHaveLength(1);
  });

  it('keeps expired Azure photo records readable so their credentials can be rotated', () => {
    const expired =
      'https://photos123.blob.core.windows.net/gallery/photo.jpg?sr=b&sp=r&spr=https&se=2020-07-31T00%3A00%3A00Z&sig=expired';
    const record = {
      id: 'azure-photo',
      title: 'Azure',
      date: '2026-07-31',
      location: 'SG',
      imageUrl: expired,
      thumbnailUrl: '/media/photos/thumbnails/azure-photo.webp',
      tags: [],
      published: false,
    };

    expect(validatePhotos([record])).toEqual([record]);
    expect(() => validateAzureBlobSas(expired)).toThrow(AzurePhotoSourceError);
    expect(() => validatePhotosForWrite([record])).toThrowError(/Azure SAS/);
  });
});

describe('FileContentStore integrity', () => {
  it('reports the source path for malformed stored metadata', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'content-validation-'));
    await fs.mkdir(path.join(root, 'data'), { recursive: true });
    await fs.writeFile(path.join(root, 'data', 'photos.json'), JSON.stringify([{ id: 'bad' }]));
    const store = new FileContentStore(root);
    await expect(store.listPhotos()).rejects.toThrow(path.join(root, 'data', 'photos.json'));
  });

  it('moves a renamed post after writing the new path', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'content-move-'));
    const store = new FileContentStore(root);
    const saved = await store.savePost(post());
    const moved = await store.updatePost('hello', {
      ...saved,
      frontmatter: { ...saved.frontmatter, slug: 'renamed' },
    });
    await expect(fs.stat(path.join(root, saved.path))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(fs.stat(path.join(root, moved.path))).resolves.toBeDefined();
  });

  it('rejects duplicate slugs without overwriting content', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'content-conflict-'));
    const store = new FileContentStore(root);
    await store.savePost(post('first'));
    await expect(store.savePost(post('first', '2026-07-29'))).rejects.toMatchObject({
      code: 'CONTENT_CONFLICT',
    });
  });
});

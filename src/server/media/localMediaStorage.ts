import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { MediaStorage, StoredMedia } from './mediaStorage';
import { createPhotoThumbnail } from './photoThumbnail';

function safeExtension(filename: string, contentType: string): string {
  const fromName = path.extname(filename).toLowerCase();
  if (fromName && /^[a-z0-9.]+$/.test(fromName)) {
    return fromName;
  }

  if (contentType === 'image/png') return '.png';
  if (contentType === 'image/webp') return '.webp';
  return '.jpg';
}

export class LocalMediaStorage implements MediaStorage {
  constructor(
    private readonly root: string,
    private readonly publicBaseUrl: string,
  ) {}

  async storePhoto(input: { id?: string; filename: string; contentType: string; data: Buffer }): Promise<StoredMedia> {
    const id = input.id ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const relativePath = `photos/${id}${safeExtension(input.filename, input.contentType)}`;
    const absolutePath = path.join(this.root, relativePath);
    const thumbnail = await this.storeThumbnail(id, input.data);

    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, input.data);

    return {
      id,
      path: relativePath,
      url: this.resolveUrl(relativePath),
      thumbnailPath: thumbnail.thumbnailPath,
      thumbnailUrl: thumbnail.thumbnailUrl,
    };
  }

  thumbnailPath(id: string): string {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) || id.includes('..')) throw new Error('Invalid photo id');
    return `photos/thumbnails/${id}.webp`;
  }

  thumbnailUrl(id: string): string {
    return this.resolveUrl(this.thumbnailPath(id));
  }

  async hasThumbnail(id: string): Promise<boolean> {
    const stat = await fs.stat(path.join(this.root, this.thumbnailPath(id))).catch(() => undefined);
    return Boolean(stat?.isFile());
  }

  async storeThumbnail(id: string, data: Buffer) {
    const thumbnailPath = this.thumbnailPath(id);
    const absoluteThumbnailPath = path.join(this.root, thumbnailPath);
    const temporaryPath = `${absoluteThumbnailPath}.${crypto.randomUUID()}.tmp`;
    const thumbnail = await createPhotoThumbnail(data);

    await fs.mkdir(path.dirname(absoluteThumbnailPath), { recursive: true });
    try {
      await fs.writeFile(temporaryPath, thumbnail);
      await fs.rename(temporaryPath, absoluteThumbnailPath);
    } finally {
      await fs.rm(temporaryPath, { force: true });
    }

    return {
      thumbnailPath,
      thumbnailUrl: this.resolveUrl(thumbnailPath),
    };
  }

  resolveUrl(idOrPath: string): string {
    const normalized = idOrPath.replace(/^\/+/, '');
    return `${this.publicBaseUrl.replace(/\/$/, '')}/${normalized}`;
  }

  async delete(idOrPath: string): Promise<void> {
    await fs.rm(path.join(this.root, idOrPath.replace(/^\/+/, '')), { force: true });
  }
}

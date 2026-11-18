import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { MediaStorage, StoredMedia } from './mediaStorage';
import { createPhotoThumbnail } from './photoThumbnail';

export class LocalMediaStorage implements MediaStorage {
  constructor(
    private readonly root: string,
    private readonly publicBaseUrl: string,
  ) {}

  async storePhoto(input: { id?: string; filename: string; contentType: string; data: Buffer }): Promise<StoredMedia> {
    const id = input.id ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const thumbnailPath = this.thumbnailPath(id);
    const { extension, thumbnail } = await createPhotoThumbnail(input.data, input.contentType);
    const relativePath = `photos/${id}.${extension}`;
    const absolutePath = path.join(this.root, relativePath);
    await this.writeThumbnail(thumbnailPath, thumbnail);

    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, input.data);

    return {
      id,
      path: relativePath,
      url: this.resolveUrl(relativePath),
      thumbnailPath,
      thumbnailUrl: this.resolveUrl(thumbnailPath),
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

  async storeThumbnail(id: string, data: Buffer, contentType?: string) {
    const thumbnailPath = this.thumbnailPath(id);
    const { thumbnail } = await createPhotoThumbnail(data, contentType);
    await this.writeThumbnail(thumbnailPath, thumbnail);
    return { thumbnailPath, thumbnailUrl: this.resolveUrl(thumbnailPath) };
  }

  private async writeThumbnail(thumbnailPath: string, thumbnail: Buffer) {
    const absoluteThumbnailPath = path.join(this.root, thumbnailPath);
    const temporaryPath = `${absoluteThumbnailPath}.${crypto.randomUUID()}.tmp`;

    await fs.mkdir(path.dirname(absoluteThumbnailPath), { recursive: true });
    try {
      await fs.writeFile(temporaryPath, thumbnail);
      await fs.rename(temporaryPath, absoluteThumbnailPath);
    } finally {
      await fs.rm(temporaryPath, { force: true });
    }

  }

  resolveUrl(idOrPath: string): string {
    const normalized = idOrPath.replace(/^\/+/, '');
    return `${this.publicBaseUrl.replace(/\/$/, '')}/${normalized}`;
  }

  async delete(idOrPath: string): Promise<void> {
    await fs.rm(path.join(this.root, idOrPath.replace(/^\/+/, '')), { force: true });
  }
}

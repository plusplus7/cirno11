import crypto from 'node:crypto';
import type { PhotoEntry, PreparedAzurePhotoReference } from '../../shared/types';
import {
  AzurePhotoSourceError,
  isAzureBlobUrl,
  sameAzureBlobSource,
  validateAzureBlobSas,
  type AzureBlobSasInfo,
} from '../../shared/azurePhoto';
import type { MediaStorage } from './mediaStorage';

export const remotePhotoMaxBytes = 100 * 1024 * 1024;
const defaultTimeoutMs = 30_000;

type Fetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export class AzurePhotoError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function sourceError(error: unknown): AzurePhotoError {
  if (error instanceof AzurePhotoError) return error;
  if (error instanceof AzurePhotoSourceError) {
    return new AzurePhotoError(400, error.code, error.message);
  }
  return new AzurePhotoError(422, 'AZURE_PHOTO_PROCESSING_FAILED', 'Azure 照片处理失败。');
}

export interface PrepareAzurePhotoInput {
  url: string;
  id?: string;
  existing?: PhotoEntry;
}

export interface AzurePhotoServiceOptions {
  fetcher?: Fetcher;
  timeoutMs?: number;
  maxBytes?: number;
}

export class AzurePhotoService {
  private readonly fetcher: Fetcher;
  private readonly timeoutMs: number;
  private readonly maxBytes: number;

  constructor(
    private readonly mediaStorage: MediaStorage,
    options: AzurePhotoServiceOptions = {},
  ) {
    this.fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = options.timeoutMs ?? defaultTimeoutMs;
    this.maxBytes = options.maxBytes ?? remotePhotoMaxBytes;
  }

  async prepare(input: PrepareAzurePhotoInput): Promise<PreparedAzurePhotoReference> {
    let source: AzureBlobSasInfo;
    try {
      source = validateAzureBlobSas(input.url);
    } catch (error) {
      throw sourceError(error);
    }

    const id = input.existing?.id ?? input.id ?? `${Date.now()}-${crypto.randomUUID().slice(0, 12)}`;
    const sameSource = Boolean(input.existing && isAzureBlobUrl(input.existing.imageUrl)
      && sameAzureBlobSource(input.existing.imageUrl, source.value));

    try {
      const hasThumbnail = await this.mediaStorage.hasThumbnail(id);
      const reusedThumbnail = sameSource && hasThumbnail;
      if (reusedThumbnail) {
        await this.assertReachable(source);
      } else {
        const original = await this.download(source);
        await this.mediaStorage.storeThumbnail(id, original.data, original.contentType);
      }

      return {
        id,
        imageUrl: source.value,
        thumbnailUrl: this.mediaStorage.thumbnailUrl(id),
        thumbnailPath: this.mediaStorage.thumbnailPath(id),
        expiresAt: source.expiresAt,
        sourceLabel: source.sourceLabel,
        reusedThumbnail,
      };
    } catch (error) {
      if (error instanceof AzurePhotoError) throw error;
      throw new AzurePhotoError(
        422,
        'AZURE_PHOTO_PROCESSING_FAILED',
        `Azure 照片处理失败：${source.sourceLabel}`,
      );
    }
  }

  async ensurePublished(photos: PhotoEntry[], concurrency = 2): Promise<PhotoEntry[]> {
    const result = [...photos];
    let cursor = 0;
    const worker = async () => {
      while (cursor < result.length) {
        const index = cursor;
        cursor += 1;
        result[index] = await this.ensurePhoto(result[index]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), result.length || 1) }, worker));
    return result;
  }

  async prepareForSave(photos: PhotoEntry[], existingPhotos: PhotoEntry[], concurrency = 2): Promise<PhotoEntry[]> {
    const result = [...photos];
    const existingById = new Map(existingPhotos.map((photo) => [photo.id, photo]));
    let cursor = 0;
    const worker = async () => {
      while (cursor < result.length) {
        const index = cursor;
        cursor += 1;
        const photo = result[index];
        if (!isAzureBlobUrl(photo.imageUrl)) continue;
        const prepared = await this.prepare({ url: photo.imageUrl, id: photo.id, existing: existingById.get(photo.id) });
        result[index] = { ...photo, imageUrl: prepared.imageUrl, thumbnailUrl: prepared.thumbnailUrl };
      }
    };
    await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), result.length || 1) }, worker));
    return result;
  }

  private async ensurePhoto(photo: PhotoEntry): Promise<PhotoEntry> {
    if (!isAzureBlobUrl(photo.imageUrl)) return photo;

    let source: AzureBlobSasInfo;
    try {
      source = validateAzureBlobSas(photo.imageUrl);
    } catch (error) {
      const mapped = sourceError(error);
      throw new AzurePhotoError(mapped.status, mapped.code, `照片 ${photo.id}：${mapped.message}`);
    }

    try {
      if (!await this.mediaStorage.hasThumbnail(photo.id)) {
        const original = await this.download(source);
        await this.mediaStorage.storeThumbnail(photo.id, original.data, original.contentType);
      }
      return { ...photo, thumbnailUrl: this.mediaStorage.thumbnailUrl(photo.id) };
    } catch (error) {
      if (error instanceof AzurePhotoError) {
        throw new AzurePhotoError(error.status, error.code, `照片 ${photo.id}：${error.message}`);
      }
      throw new AzurePhotoError(
        422,
        'AZURE_PHOTO_RECOVERY_FAILED',
        `照片 ${photo.id} 的 Azure 缩略图恢复失败：${source.sourceLabel}`,
      );
    }
  }

  private async assertReachable(source: AzureBlobSasInfo): Promise<void> {
    await this.withResponse(source, 'HEAD', (response) => {
      this.assertImageResponse(response, source);
    });
  }

  private async download(source: AzureBlobSasInfo) {
    return this.withResponse(source, 'GET', async (response) => {
      const contentType = this.assertImageResponse(response, source);

      const declaredLength = Number(response.headers.get('content-length'));
      if (Number.isFinite(declaredLength) && declaredLength > this.maxBytes) {
        throw new AzurePhotoError(413, 'AZURE_PHOTO_TOO_LARGE', `Azure 照片超过 100MB 限制：${source.sourceLabel}`);
      }
      if (!response.body) {
        throw new AzurePhotoError(422, 'AZURE_PHOTO_EMPTY', `Azure 照片没有可读取的内容：${source.sourceLabel}`);
      }

      const chunks: Buffer[] = [];
      let total = 0;
      const reader = response.body.getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > this.maxBytes) {
          await reader.cancel();
          throw new AzurePhotoError(413, 'AZURE_PHOTO_TOO_LARGE', `Azure 照片超过 100MB 限制：${source.sourceLabel}`);
        }
        chunks.push(Buffer.from(value));
      }
      if (!total) {
        throw new AzurePhotoError(422, 'AZURE_PHOTO_EMPTY', `Azure 照片没有可读取的内容：${source.sourceLabel}`);
      }
      return { data: Buffer.concat(chunks, total), contentType };
    });
  }

  private async withResponse<T>(
    source: AzureBlobSasInfo,
    method: 'GET' | 'HEAD',
    consume: (response: Response) => Promise<T> | T,
  ): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetcher(source.value, {
        method,
        redirect: 'error',
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new AzurePhotoError(
          422,
          'AZURE_PHOTO_UNAVAILABLE',
          `Azure 照片不可访问（HTTP ${response.status}）：${source.sourceLabel}`,
        );
      }
      return await consume(response);
    } catch (error) {
      if (error instanceof AzurePhotoError) throw error;
      const timedOut = controller.signal.aborted;
      throw new AzurePhotoError(
        timedOut ? 504 : 422,
        timedOut ? 'AZURE_PHOTO_TIMEOUT' : 'AZURE_PHOTO_UNAVAILABLE',
        timedOut
          ? `读取 Azure 照片超时：${source.sourceLabel}`
          : `Azure 照片不可访问：${source.sourceLabel}`,
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  private assertImageResponse(response: Response, source: AzureBlobSasInfo): string {
    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.startsWith('image/') || contentType.startsWith('image/svg+xml')) {
      throw new AzurePhotoError(415, 'AZURE_PHOTO_TYPE_INVALID', `Azure Blob 不是图片：${source.sourceLabel}`);
    }
    return contentType;
  }
}

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import exifr from 'exifr';
import type { PhotoEntry } from '../../shared/types';
import { validateAzureBlobSas } from '../../shared/azurePhoto';
import { formatPhotoExif } from '../../shared/photoExif';

const byteLimit = 256 * 1024;
const timeoutMs = 10_000;
interface Options {
  mediaRoot: string;
  mediaBaseUrl: string;
  cacheRoot: string;
  refresh?: boolean;
}

export class PhotoExifService {
  constructor(private readonly options: Options) {}

  async enrich(photos: PhotoEntry[]): Promise<PhotoEntry[]> {
    const result = [...photos];
    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(2, photos.length) }, async () => {
        while (next < photos.length) {
          const index = next++;
          result[index] = await this.enrichPhoto(photos[index]);
        }
      }),
    );
    return result;
  }

  private async enrichPhoto(photo: PhotoEntry): Promise<PhotoEntry> {
    const { exif: _previous, ...entry } = photo;
    if (!photo.published) return entry;
    let close: (() => Promise<void>) | undefined;
    try {
      let identity: unknown;
      let read: () => Promise<Uint8Array>;
      const prefix = `${this.options.mediaBaseUrl.replace(/\/$/, '')}/`;
      if (photo.imageUrl.startsWith(prefix) && photo.imageUrl.startsWith('/')) {
        const root = await fs.realpath(this.options.mediaRoot);
        const relative = decodeURIComponent(photo.imageUrl.slice(prefix.length));
        const candidate = path.resolve(root, relative);
        if (!candidate.startsWith(root + path.sep)) return entry;
        const real = await fs.realpath(candidate);
        if (!real.startsWith(root + path.sep)) return entry;
        const handle = await fs.open(real, 'r');
        close = () => handle.close();
        const stat = await handle.stat();
        if (!stat.isFile()) return entry;
        identity = [real, stat.size, stat.mtimeMs];
        read = async () => {
          const buffer = Buffer.alloc(byteLimit);
          const { bytesRead } = await handle.read(buffer, 0, byteLimit, 0);
          return buffer.subarray(0, bytesRead);
        };
      } else {
        const source = validateAzureBlobSas(photo.imageUrl);
        identity = source.value;
        read = () => this.readRemote(source.value);
      }
      const key = crypto
        .createHash('sha256')
        .update(JSON.stringify([1, photo.id, identity]))
        .digest('hex');
      const target = path.join(this.options.cacheRoot, `${key}.json`);
      if (!this.options.refresh) {
        const cached = await this.readCache(target);
        if (cached) return { ...entry, ...(cached.caption ? { exif: cached.caption } : {}) };
      }
      const tags = await exifr.parse(await read(), {
        pick: ['Model', 'FocalLength', 'FNumber', 'ExposureTime', 'ISO'],
        ifd1: false,
        gps: false,
        interop: false,
        makerNote: false,
        userComment: false,
        xmp: false,
        icc: false,
        iptc: false,
        jfif: false,
        ihdr: false,
      });
      if (tags?.errors?.length) throw new Error('Incomplete photo metadata');
      const caption = formatPhotoExif(tags);
      await this.writeCache(target, caption);
      return { ...entry, ...(caption ? { exif: caption } : {}) };
    } catch {
      // Optional extraction failures are retried at a later publish, never by visitors.
      // No source URL or raw parser error is emitted into logs or public artifacts.
      return entry;
    } finally {
      await close?.().catch(() => {});
    }
  }

  private async readCache(target: string): Promise<{ caption: string | null } | undefined> {
    try {
      const stat = await fs.stat(target);
      if (stat.size > 4096) return undefined;
      const cached = JSON.parse(await fs.readFile(target, 'utf8'));
      if (
        cached?.version === 1 &&
        (cached.caption === null ||
          (typeof cached.caption === 'string' && cached.caption.length <= 512))
      )
        return cached;
    } catch {
      /* Missing or corrupt cache is regenerated from the source. */
    }
    return undefined;
  }

  private async writeCache(target: string, caption: string | undefined): Promise<void> {
    await fs.mkdir(this.options.cacheRoot, { recursive: true, mode: 0o700 });
    const temporary = `${target}.${crypto.randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporary, JSON.stringify({ version: 1, caption: caption || null }), {
        mode: 0o600,
      });
      await fs.rename(temporary, target);
    } finally {
      await fs.rm(temporary, { force: true });
    }
  }

  private async readRemote(url: string): Promise<Uint8Array> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    const cancel = () => {
      void reader?.cancel().catch(() => {});
    };
    controller.signal.addEventListener('abort', cancel, { once: true });
    try {
      const response = await fetch(url, {
        headers: { Range: `bytes=0-${byteLimit - 1}` },
        signal: controller.signal,
        redirect: 'error',
      });
      if (
        !response.ok ||
        !response.headers.get('content-type')?.toLowerCase().startsWith('image/') ||
        !response.body
      ) {
        void response.body?.cancel().catch(() => {});
        throw new Error('Unavailable photo metadata');
      }
      reader = response.body.getReader();
      const prefix = new Uint8Array(byteLimit);
      let length = 0;
      while (length < byteLimit && !controller.signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        const part = value.subarray(0, byteLimit - length);
        prefix.set(part, length);
        length += part.length;
      }
      if (controller.signal.aborted) throw new Error('Photo metadata deadline');
      return prefix.subarray(0, length);
    } finally {
      clearTimeout(timer);
      controller.signal.removeEventListener('abort', cancel);
      cancel();
    }
  }
}

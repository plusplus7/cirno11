import path from 'node:path';
import { PhotoExifService } from '../../src/server/media/photoExifService';
import type { PhotoEntry } from '../../src/shared/types';

export async function preparePhotoExif(
  photos: PhotoEntry[],
  mediaRoot: string,
  mediaBaseUrl: string,
  preservePublished = false,
): Promise<PhotoEntry[]> {
  const service = new PhotoExifService({
    mediaRoot,
    mediaBaseUrl,
    cacheRoot:
      process.env.PHOTO_EXIF_CACHE_ROOT || path.resolve(mediaRoot, '..', 'photo-exif-cache'),
    refresh: process.env.PHOTO_EXIF_REFRESH === '1',
  });
  if (!preservePublished || process.env.PHOTO_EXIF_REFRESH === '1') return service.enrich(photos);
  const missing = await service.enrich(photos.filter((photo) => photo.exif === undefined));
  const byId = new Map(missing.map((photo) => [photo.id, photo]));
  return photos.map((photo) => byId.get(photo.id) ?? photo);
}

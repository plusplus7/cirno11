import type { PhotoEntry } from '../shared/types';

export type PhotoImageStage = 'thumbnail' | 'original' | 'unavailable';

export function initialPhotoImageStage(
  photo: Pick<PhotoEntry, 'imageUrl' | 'thumbnailUrl'>,
): PhotoImageStage {
  return photo.thumbnailUrl && photo.thumbnailUrl !== photo.imageUrl ? 'thumbnail' : 'original';
}

export function photoImageSource(
  photo: Pick<PhotoEntry, 'imageUrl' | 'thumbnailUrl'>,
  stage: PhotoImageStage,
): string | undefined {
  if (stage === 'thumbnail') return photo.thumbnailUrl;
  if (stage === 'original') return photo.imageUrl;
  return undefined;
}

export function nextPhotoImageStage(
  photo: Pick<PhotoEntry, 'imageUrl' | 'thumbnailUrl'>,
  stage: PhotoImageStage,
): PhotoImageStage {
  if (stage === 'thumbnail' && photo.imageUrl !== photo.thumbnailUrl) return 'original';
  return 'unavailable';
}

export function focusedPhotoUrl(photo: Pick<PhotoEntry, 'imageUrl'>): string {
  return photo.imageUrl;
}

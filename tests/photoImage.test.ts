import { describe, expect, it } from 'vitest';
import type { PhotoEntry } from '../src/shared/types';
import {
  focusedPhotoUrl,
  initialPhotoImageStage,
  nextPhotoImageStage,
  photoImageSource,
} from '../src/client/photoImage';

function photo(overrides: Partial<PhotoEntry> = {}): PhotoEntry {
  return {
    id: 'photo',
    title: 'Photo',
    date: '2026-07-31',
    location: 'SG',
    imageUrl: 'https://photos123.blob.core.windows.net/gallery/photo.jpg?sig=fake',
    thumbnailUrl: '/media/photos/thumbnails/photo.webp',
    tags: [],
    published: true,
    ...overrides,
  };
}

describe('photo image fallback state', () => {
  it('uses a thumbnail without falling back when it loads', () => {
    const entry = photo();
    const stage = initialPhotoImageStage(entry);
    expect(stage).toBe('thumbnail');
    expect(photoImageSource(entry, stage)).toBe(entry.thumbnailUrl);
  });

  it('falls back once to the original and then stops retrying', () => {
    const entry = photo();
    const original = nextPhotoImageStage(entry, 'thumbnail');
    expect(original).toBe('original');
    expect(photoImageSource(entry, original)).toBe(entry.imageUrl);
    const unavailable = nextPhotoImageStage(entry, original);
    expect(unavailable).toBe('unavailable');
    expect(photoImageSource(entry, unavailable)).toBeUndefined();
  });

  it('does not retry an original when no distinct thumbnail exists', () => {
    const entry = photo({ thumbnailUrl: undefined });
    expect(initialPhotoImageStage(entry)).toBe('original');
    expect(nextPhotoImageStage(entry, 'original')).toBe('unavailable');
  });

  it('uses the remote original directly in the focused view', () => {
    const entry = photo();
    expect(focusedPhotoUrl(entry)).toBe(entry.imageUrl);
  });
});

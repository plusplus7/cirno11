import { describe, expect, it } from 'vitest';
import { formatPhotoExif } from '../src/shared/photoExif';

describe('photo EXIF text', () => {
  it('shows only the five supported fields in camera order', () => {
    expect(
      formatPhotoExif({
        Model: ' NIKON Z 6 ',
        FocalLength: 50,
        FNumber: 2.8,
        ExposureTime: 0.004,
        ISO: 100,
        GPSLatitude: 12,
        BodySerialNumber: 'private',
      }),
    ).toBe('NIKON Z 6 · 50mm · f/2.8 · 1/250s · ISO 100');
  });

  it.each([
    [{ Model: 'Camera' }, 'Camera'],
    [{ FocalLength: 35, FNumber: 4, ISO: 200 }, '35mm · f/4 · ISO 200'],
    [{ ExposureTime: 1 }, '1s'],
    [{ ExposureTime: 2.5 }, '2.5s'],
    [{ ExposureTime: 0.3 }, '0.3s'],
    [{ ExposureTime: 1 / 8000 }, '1/8000s'],
    [{ Model: ' ', FocalLength: 0, FNumber: -1, ISO: Infinity, ExposureTime: NaN }, undefined],
    [{ Model: 42, FocalLength: '50', ISO: [100], GPSLatitude: 1 }, undefined],
    [undefined, undefined],
    [{}, undefined],
  ])('formats %j as %s', (input, expected) => {
    expect(formatPhotoExif(input)).toBe(expected);
  });
});

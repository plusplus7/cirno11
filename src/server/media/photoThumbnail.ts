import sharp, { type Metadata } from 'sharp';

export const photoThumbnailMaxSize = 800;
export const photoThumbnailQuality = 80;
export const photoInputPixelLimit = 100_000_000;

// Restrict libvips before metadata inspection so other format loaders never see photo input.
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({
  operation: ['Jpeg', 'Png', 'Webp', 'Heif', 'Nsgif', 'Tiff']
    .map((format) => `VipsForeignLoad${format}`),
});

const photoFormats = {
  jpeg: { extension: 'jpg', types: ['image/jpeg', 'image/jpg', 'image/pjpeg'] },
  png: { extension: 'png', types: ['image/png'] },
  webp: { extension: 'webp', types: ['image/webp'] },
  avif: { extension: 'avif', types: ['image/avif'] },
  heif: { extension: 'heif', types: ['image/heif', 'image/heic'] },
  gif: { extension: 'gif', types: ['image/gif'] },
  tiff: { extension: 'tiff', types: ['image/tiff', 'image/x-tiff'] },
};

export class InvalidPhotoFormatError extends Error {}

export function verifyRasterPhoto(metadata: Metadata, contentType?: string) {
  const key = metadata.format === 'heif' && metadata.compression === 'av1' ? 'avif' : metadata.format;
  if (!key || !Object.hasOwn(photoFormats, key)) {
    throw new InvalidPhotoFormatError('Unsupported photo format');
  }
  const format = photoFormats[key as keyof typeof photoFormats];
  if (contentType && !format.types.includes(contentType.split(';', 1)[0].trim().toLowerCase())) {
    throw new InvalidPhotoFormatError('Photo media type does not match its format');
  }
  return format;
}

export async function createPhotoThumbnail(data: Buffer, contentType?: string) {
  const photo = sharp(data, {
    failOn: 'warning',
    limitInputPixels: photoInputPixelLimit,
    sequentialRead: true,
  });
  let metadata: Metadata;
  try {
    metadata = await photo.metadata();
  } catch {
    throw new InvalidPhotoFormatError('Invalid or unsupported photo');
  }
  const { extension } = verifyRasterPhoto(metadata, contentType);
  const thumbnail = await photo
    .rotate()
    .resize({
      width: photoThumbnailMaxSize,
      height: photoThumbnailMaxSize,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: photoThumbnailQuality })
    .toBuffer();
  return { extension, thumbnail };
}

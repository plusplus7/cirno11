import sharp from 'sharp';

export const photoThumbnailMaxSize = 800;
export const photoThumbnailQuality = 80;
export const photoInputPixelLimit = 100_000_000;

export async function createPhotoThumbnail(data: Buffer): Promise<Buffer> {
  return await sharp(data, {
    failOn: 'warning',
    limitInputPixels: photoInputPixelLimit,
    sequentialRead: true,
  })
    .rotate()
    .resize({
      width: photoThumbnailMaxSize,
      height: photoThumbnailMaxSize,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: photoThumbnailQuality })
    .toBuffer();
}

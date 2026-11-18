import { chromium, expect } from '@playwright/test';
import fs from 'node:fs/promises';

// Read-only verification after deploying persisted EXIF; no injected parser.
const origin = 'https://plusplus7.com';
const response = await fetch(origin + '/data/manifest.json');
if (!response.ok) throw new Error('Published manifest is unavailable');
const manifest = await response.json();
const index = manifest.photos.findIndex((photo) => photo.exif);
if (index < 0) throw new Error('Server-persisted EXIF is not deployed in the public manifest yet');
const photo = manifest.photos[index];
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const metadataRequests = [];
  page.on('request', (request) => {
    if (
      request.resourceType() === 'fetch' &&
      (new URL(request.url()).hostname.endsWith('.blob.core.windows.net') ||
        new URL(request.url()).pathname.startsWith('/media/'))
    )
      metadataRequests.push(new URL(request.url()).pathname);
  });
  await page.goto(origin + '/photos');
  await page.locator('.photo-card-button').nth(index).click();
  await expect(page.locator('.photo-modal-exif')).toHaveText(photo.exif);
  await page.reload();
  await page.locator('.photo-card-button').nth(index).click();
  await expect(page.locator('.photo-modal-exif')).toHaveText(photo.exif);
  expect(metadataRequests).toEqual([]);
  await fs.mkdir('output/photo-exif-persisted', { recursive: true });
  const result = {
    origin,
    checkedAt: new Date().toISOString(),
    photoId: photo.id,
    exif: photo.exif,
    metadataRequests,
  };
  await fs.writeFile(
    'output/photo-exif-persisted/live-result.json',
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}

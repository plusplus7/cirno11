import { it, expect } from 'vitest';
import { frontendCollection } from '../scripts/lib/frontendCollection.mjs';
it('collects frontend code/data/font bytes without waiting for original media', () => {
  const rows = [
    { id: 'js', type: 'Script', url: '/app.js', encodedBodyBytes: 100, finish: 1 },
    { id: 'data', type: 'Fetch', url: '/data/post.json', encodedBodyBytes: 200, finish: 1 },
    { id: 'font', type: 'Font', url: '/font.woff2', encodedBodyBytes: 30, finish: 1 },
    { id: 'photo', type: 'Image', url: '/original.jpg', encodedBodyBytes: 59000000 },
    {
      id: 'fetched-image',
      type: 'Fetch',
      url: '/photo.png',
      mimeType: 'image/png',
      encodedBodyBytes: 5000000,
    },
  ];
  const state = frontendCollection(rows);
  expect(state.bytes).toBe(330);
  expect(state.active).toBe(false);
  expect(
    frontendCollection([
      ...rows,
      { id: 'css', type: 'Stylesheet', url: '/app.css', encodedBodyBytes: 50 },
    ]).active,
  ).toBe(true);
  expect(
    frontendCollection([
      ...rows,
      { id: 'css', type: 'Stylesheet', url: '/app.css', encodedBodyBytes: 50, failed: 'network' },
    ]).active,
  ).toBe(false);
});

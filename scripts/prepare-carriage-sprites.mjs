import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const keys = ['journal', 'clamp', 'certificate', 'cpu', 'archive', 'camera'];

export function alphaSilhouette(
  rgba,
  width,
  height,
  threshold = 100,
  grid = 2,
  includeDetached = false,
) {
  const cols = Math.ceil(width / grid),
    rows = Math.ceil(height / grid);
  const mask = new Uint8Array(cols * rows);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] >= threshold)
        mask[Math.floor(y / grid) * cols + Math.floor(x / grid)] = 1;
    }
  // Default atlases retain the primary object. App cells also keep substantial detached accessories.
  const visited = new Uint8Array(mask.length);
  let largest = [];
  const components = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || visited[i]) continue;
    const component = [i];
    visited[i] = 1;
    for (let q = 0; q < component.length; q++) {
      const at = component[q],
        x = at % cols,
        y = Math.floor(at / cols);
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        const next = ny * cols + nx;
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && mask[next] && !visited[next]) {
          visited[next] = 1;
          component.push(next);
        }
      }
    }
    components.push(component);
    if (component.length > largest.length) largest = component;
  }
  if (!largest.length) throw new Error('Sprite has no visible alpha');
  if (includeDetached)
    largest = components.filter((component) => component.length >= largest.length * 0.01).flat();
  mask.fill(0);
  for (const i of largest) mask[i] = 1;
  const edges = [],
    outgoing = new Map();
  let left = width,
    top = height,
    right = 0,
    bottom = 0;
  const add = (x1, y1, x2, y2) => {
    const edge = { a: [x1, y1], b: [x2, y2], used: false };
    edges.push(edge);
    const key = `${x1},${y1}`;
    if (!outgoing.has(key)) outgoing.set(key, []);
    outgoing.get(key).push(edge);
  };
  const filled = (x, y) => x >= 0 && x < cols && y >= 0 && y < rows && mask[y * cols + x];
  for (const i of largest) {
    const x = i % cols,
      y = Math.floor(i / cols);
    const x1 = x * grid,
      y1 = y * grid,
      x2 = Math.min(width, x1 + grid),
      y2 = Math.min(height, y1 + grid);
    left = Math.min(left, x1);
    top = Math.min(top, y1);
    right = Math.max(right, x2);
    bottom = Math.max(bottom, y2);
    if (!filled(x, y - 1)) add(x1, y1, x2, y1);
    if (!filled(x + 1, y)) add(x2, y1, x2, y2);
    if (!filled(x, y + 1)) add(x2, y2, x1, y2);
    if (!filled(x - 1, y)) add(x1, y2, x1, y1);
  }
  const paths = [];
  for (const initial of edges) {
    if (initial.used) continue;
    const points = [];
    let edge = initial;
    while (!edge.used) {
      edge.used = true;
      points.push(edge.a);
      if (edge.b[0] === initial.a[0] && edge.b[1] === initial.a[1]) break;
      const candidates = (outgoing.get(`${edge.b[0]},${edge.b[1]}`) ?? []).filter(
        (candidate) => !candidate.used,
      );
      // At a diagonal touch, follow the clockwise boundary rather than crossing it.
      const dx = edge.b[0] - edge.a[0],
        dy = edge.b[1] - edge.a[1];
      candidates.sort((a, b) => {
        const turn = (next) => {
          const nx = next.b[0] - next.a[0],
            ny = next.b[1] - next.a[1];
          const cross = dx * ny - dy * nx,
            dot = dx * nx + dy * ny;
          return cross > 0 ? 0 : dot > 0 ? 1 : cross < 0 ? 2 : 3;
        };
        return turn(a) - turn(b);
      });
      if (!candidates.length) throw new Error('Open alpha contour');
      edge = candidates[0];
    }
    const corners = points.filter((point, i) => {
      const prev = points[(i + points.length - 1) % points.length],
        next = points[(i + 1) % points.length];
      return (
        (point[0] - prev[0]) * (next[1] - point[1]) !== (point[1] - prev[1]) * (next[0] - point[0])
      );
    });
    paths.push(`M${corners.map((point) => point.join(' ')).join('L')}Z`);
  }
  return { path: paths.join(''), bounds: { left, top, right, bottom } };
}

export function selfTest() {
  // Hidden opaque RGB and a soft shadow must never make transparent padding clickable.
  const rgba = Buffer.alloc(12 * 10 * 4, 255);
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 0;
  for (let y = 2; y < 8; y++) for (let x = 4; x < 10; x++) rgba[(y * 12 + x) * 4 + 3] = 253;
  rgba[(9 * 12 + 11) * 4 + 3] = 40;
  assert.deepEqual(alphaSilhouette(rgba, 12, 10), {
    path: 'M4 2L10 2L10 8L4 8Z',
    bounds: { left: 4, top: 2, right: 10, bottom: 8 },
  });
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) rgba[(y * 12 + x) * 4 + 3] = 253;
  const detached = alphaSilhouette(rgba, 12, 10, 100, 2, true);
  assert.deepEqual(detached.bounds, { left: 0, top: 0, right: 10, bottom: 8 });
  assert.ok(detached.path.includes('M0 0L2 0L2 2L0 2Z'));
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url) &&
  process.argv[2] === '--self-test'
) {
  selfTest();
  console.log('Alpha silhouette fixture passed');
}

export async function prepareSprites(
  atlasPath,
  root = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  history = false,
  app = false,
) {
  const atlas = sharp(atlasPath).ensureAlpha();
  const metadata = await atlas.metadata();
  const columns = history || app ? 2 : 3;
  const selectedKeys = app
    ? ['return-ticket', 'console', 'album']
    : history
      ? ['tickets', 'puzzle', 'learning', 'disks']
      : keys;
  if (metadata.width % columns || metadata.height % 2)
    throw new Error(`Expected a ${columns}-column, 2-row atlas`);
  const cellWidth = metadata.width / columns,
    cellHeight = metadata.height / 2;
  const assetDir = resolve(root, 'src/client/assets/curated');
  await mkdir(assetDir, { recursive: true });
  const output = resolve(root, 'src/client/carriage/sprite-contours.json');
  let contours = {};
  try {
    contours = JSON.parse(await readFile(output, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  for (const [index, key] of selectedKeys.entries()) {
    // The journal crosses the nominal first cell by a few pixels; leave its complete edge intact.
    const regionLeft =
      !history && !app && index === 1
        ? Math.round((cellWidth * 540) / 512)
        : (index % columns) * cellWidth;
    const regionWidth =
      !history && !app && index === 0
        ? Math.round((cellWidth * 550) / 512)
        : !history && !app && index === 1
          ? cellWidth * 2 - regionLeft
          : cellWidth;
    const cell = await atlas
      .clone()
      .extract({
        left: regionLeft,
        top: Math.floor(index / columns) * cellHeight,
        width: regionWidth,
        height: cellHeight,
      })
      .raw()
      .toBuffer();
    const primary = alphaSilhouette(cell, regionWidth, cellHeight, 10, 1, app);
    // Transparent trim comes exclusively from alpha, retaining a 2px antialias margin.
    const left = Math.max(0, primary.bounds.left - 2),
      top = Math.max(0, primary.bounds.top - 2);
    const width = Math.min(regionWidth, primary.bounds.right + 2) - left;
    const height = Math.min(cellHeight, primary.bounds.bottom + 2) - top;
    const trimmed = await sharp(cell, {
      raw: { width: regionWidth, height: cellHeight, channels: 4 },
    })
      .extract({ left, top, width, height })
      .raw()
      .toBuffer();
    const sprite = await sharp(trimmed, { raw: { width, height, channels: 4 } })
      .webp({ quality: 88, alphaQuality: 100, effort: 6 })
      .toBuffer();
    await writeFile(resolve(assetDir, `${key}.webp`), sprite);
    // Derive the path from the delivered WebP alpha, keeping geometry aligned to actual runtime pixels.
    const delivered = await sharp(sprite).ensureAlpha().raw().toBuffer();
    const silhouette = alphaSilhouette(delivered, width, height, 100, 2, app);
    contours[key] = { width, height, path: silhouette.path };
    console.log(
      JSON.stringify({ key, width, height, bytes: sprite.length, alphaBounds: silhouette.bounds }),
    );
  }
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(contours, null, 2) + '\n');
  return contours;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url) &&
  process.argv[2] !== '--self-test'
) {
  const history = process.argv[2] === '--history';
  const app = process.argv[2] === '--app';
  const atlasPath = process.argv[history || app ? 3 : 2];
  if (!atlasPath)
    throw new Error(
      'Usage: node scripts/prepare-carriage-sprites.mjs [--history|--app] ATLAS.png | --self-test',
    );
  selfTest();
  await prepareSprites(atlasPath, undefined, history, app);
}

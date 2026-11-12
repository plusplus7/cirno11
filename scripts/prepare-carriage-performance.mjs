import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const root = 'src/client/assets';
const output = path.join(root, 'carriage-optimized');
await fs.mkdir(output, { recursive: true });
const scene = JSON.parse(await fs.readFile('config/carriage-scene.json', 'utf8'));
const rows = [];
for (const asset of new Set(scene.objects.map((o) => o.asset))) {
  if (['photo', 'map'].includes(asset)) continue;
  const source = path.join(root, 'curated', asset + '.webp');
  const metadata = await sharp(source).metadata();
  // Full fitted scene at2560x1080, DPR2. Preserve native detail when it is already smaller.
  const width = Math.min(
    metadata.width,
    Math.ceil(
      Math.max(...scene.objects.filter((o) => o.asset === asset).map((o) => o.width)) * 1916 * 2,
    ),
  );
  const target = path.join(output, asset + '.webp');
  await sharp(source)
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 78, alphaQuality: 100 })
    .toFile(target);
  rows.push({
    asset,
    sourceWidth: metadata.width,
    width,
    sourceBytes: (await fs.stat(source)).size,
    bytes: (await fs.stat(target)).size,
  });
}
await sharp(path.join(root, 'curated/atlas-paper.webp'))
  .resize(768)
  .webp({ quality: 70 })
  .toFile(path.join(output, 'atlas-paper.webp'));
const rect = { left: 934, top: 298, width: 80, height: 80 };
await sharp(path.join(root, 'curated/carriage-blink-natural-seat.webp'))
  .extract(rect)
  .webp({ lossless: true })
  .toFile(path.join(output, 'carriage-eye-patch.webp'));
await fs.writeFile(
  path.join(output, 'provenance.json'),
  JSON.stringify({ sourceCanvas: { width: 1670, height: 942 }, eyeRect: rect, rows }, null, 2) +
    '\n',
);
console.log(
  JSON.stringify({
    spriteBefore: rows.reduce((s, r) => s + r.sourceBytes, 0),
    spriteAfter: rows.reduce((s, r) => s + r.bytes, 0),
    eye: (await fs.stat(path.join(output, 'carriage-eye-patch.webp'))).size,
    paper: (await fs.stat(path.join(output, 'atlas-paper.webp'))).size,
  }),
);

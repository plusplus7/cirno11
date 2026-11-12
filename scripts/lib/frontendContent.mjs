import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
const hash = (body) => crypto.createHash('sha256').update(body).digest('hex');

export async function fingerprintDirectory(root, include = () => true) {
  const files = [];
  async function visit(directory) {
    for (const entry of (await fs.readdir(directory, { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const full = path.join(directory, entry.name),
        relative = path.relative(root, full).split(path.sep).join('/');
      if (entry.isSymbolicLink()) throw new Error('Frozen build must not contain symlinks');
      if (entry.isDirectory()) {
        await visit(full);
        continue;
      }
      if (!include(relative)) continue;
      const body = await fs.readFile(full);
      files.push({ path: relative, bytes: body.length, sha256: hash(body) });
    }
  }
  await visit(root);
  return { sha256: hash(JSON.stringify(files)), files };
}

export async function frozenContent(root) {
  const result = await fingerprintDirectory(
    root,
    (relative) =>
      /^(data|generated|media|lab\/mysterious_space)\//.test(relative) ||
      (/^static\//.test(relative) &&
        /\.(avif|webp|png|jpe?g|gif|svg|woff2?|ttf|otf|mp3|ogg|mp4|webm)$/.test(relative)),
  );
  if (!result.files.some((row) => row.path.startsWith('data/')))
    throw new Error('Frozen build has no public data');
  return result;
}

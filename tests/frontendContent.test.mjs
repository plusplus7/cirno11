import { expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { frozenContent, fingerprintDirectory } from '../scripts/lib/frontendContent.mjs';

it('binds compiled build bytes and external fixture bytes, excluding private TLS keys', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'frontend-fingerprint-'));
  try {
    await fs.writeFile(path.join(root, 'main.js'), 'first');
    const first = await fingerprintDirectory(root);
    await fs.writeFile(path.join(root, 'main.js'), 'second');
    expect((await fingerprintDirectory(root)).sha256).not.toBe(first.sha256);
    const fixtures = (file) => /\.(body|json)$/.test(file);
    await fs.writeFile(path.join(root, 'media.body'), 'original');
    const fixed = await fingerprintDirectory(root, fixtures);
    await fs.writeFile(path.join(root, 'fixture-key.pem'), 'private');
    expect((await fingerprintDirectory(root, fixtures)).sha256).toBe(fixed.sha256);
    await fs.writeFile(path.join(root, 'media.body'), 'changed');
    expect((await fingerprintDirectory(root, fixtures)).sha256).not.toBe(fixed.sha256);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

it('pins unmeasured article bodies and media bytes while allowing compiled code filenames to change', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'frontend-content-'));
  try {
    for (const variant of ['before', 'after']) {
      await fs.mkdir(path.join(root, variant, 'data/posts'), { recursive: true });
      await fs.mkdir(path.join(root, variant, 'static/image'), { recursive: true });
      await fs.mkdir(path.join(root, variant, 'static/js'), { recursive: true });
      await fs.writeFile(
        path.join(root, variant, 'data/posts/unmeasured.json'),
        'complete article',
      );
      await fs.writeFile(path.join(root, variant, 'static/image/photo.webp'), 'original bytes');
    }
    const before = await frozenContent(path.join(root, 'before'));
    await fs.writeFile(path.join(root, 'after/static/js/new-hash.js'), 'new compiled code');
    expect((await frozenContent(path.join(root, 'after'))).sha256).toBe(before.sha256);
    await fs.writeFile(path.join(root, 'after/data/posts/unmeasured.json'), 'one paragraph');
    expect((await frozenContent(path.join(root, 'after'))).sha256).not.toBe(before.sha256);
    await fs.writeFile(path.join(root, 'after/data/posts/unmeasured.json'), 'complete article');
    await fs.writeFile(path.join(root, 'after/static/image/photo.webp'), 'smaller substitute');
    expect((await frozenContent(path.join(root, 'after'))).sha256).not.toBe(before.sha256);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

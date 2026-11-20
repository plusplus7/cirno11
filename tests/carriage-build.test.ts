import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

describe('carriage static generation', () => {
  it('emits reference-only public data and a reloadable route without changing ordinary manifest shape', async () => {
    // Run actual generators in a disposable checkout-shaped directory, never the live preview.
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'carriage-build-'));
    try {
      for (const dir of ['scripts', 'src', 'config'])
        await fs.cp(dir, path.join(root, dir), { recursive: true });
      await fs.copyFile('package.json', path.join(root, 'package.json'));
      await fs.symlink(path.resolve('node_modules'), path.join(root, 'node_modules'), 'dir');
      const content = path.join(root, 'content');
      await fs.mkdir(path.join(content, 'posts'), { recursive: true });
      await fs.writeFile(
        path.join(content, 'posts', 'trip.md'),
        [
          '---\ntitle: Trip\nslug: 202609.kailash\ndate: 2026-01-01\npublished: true\n---',
          '## A memory\nPublic text.',
          '![First](/images/first.jpg)',
          '`<img src="example">`',
          '<img src="/images/later.jpg" alt="Later" width="400" height="300">',
        ].join('\n\n'),
      );
      await fs.writeFile(
        path.join(content, 'posts', 'draft.md'),
        '---\ntitle: Secret\nslug: secret\ndate: 2026-01-01\npublished: false\n---\nDO NOT PUBLISH',
      );
      await fs.mkdir(path.join(content, 'data'));
      const labPage = {
        kind: 'page',
        description: 'Markdown detail',
        imageUrl: '/images/example.png',
        body: 'Page body.',
      };
      await fs.writeFile(
        path.join(content, 'data/lab.json'),
        JSON.stringify([
          { ...labPage, id: '小小冒险', name: '小小冒险', enabled: true },
          { ...labPage, id: '未公开实验', name: '未公开实验', enabled: false },
        ]),
      );
      await fs.writeFile(
        path.join(root, 'config/carriage-trips.json'),
        JSON.stringify([
          {
            id: 'standalone',
            title: 'A recorded visit',
            longitude: 0,
            latitude: 0,
            published: true,
          },
        ]),
      );
      const env = {
        ...process.env,
        CONTENT_ROOT: content,
        GITHUB_TOKEN: '',
        GITHUB_OWNER: '',
        GITHUB_REPO: '',
      };
      const output = execFileSync(
        process.execPath,
        ['--import', 'tsx', 'scripts/generate-public-data.ts'],
        { cwd: root, env, stdio: 'pipe', encoding: 'utf8' },
      );
      expect(output).toMatch(/Skipped \d+ unavailable carriage references/);
      const read = (file: string) => fs.readFile(path.join(root, file), 'utf8');
      const manifest = JSON.parse(await read('public/data/manifest.json'));
      const placements = JSON.parse(await read('public/data/carriage.json'));
      const scene = JSON.parse(await read('public/data/carriage-scene.json'));
      expect(scene.version).toBe(1);
      expect(
        scene.objects.some(
          (o: { action: { kind: string; slug?: string } }) =>
            o.action.kind === 'post' && o.action.slug === '202609.kailash',
        ),
      ).toBe(true);
      expect(JSON.stringify(scene)).not.toContain('DO NOT PUBLISH');
      expect(manifest.version).toBe(2);
      expect(manifest.posts).toHaveLength(1);
      expect(manifest.posts[0]).not.toHaveProperty('html');
      expect(placements).toEqual([
        {
          id: 'kailash',
          label: '西藏·阿里·冈仁波齐',
          longitude: 81.3119,
          latitude: 31.0675,
          targets: [{ kind: 'post', slug: '202609.kailash' }],
        },
        {
          id: 'trip-standalone',
          longitude: 0,
          latitude: 0,
          targets: [],
          visits: [{ id: 'standalone', title: 'A recorded visit' }],
        },
      ]);
      expect(JSON.stringify(placements)).not.toContain('Public text');
      expect(JSON.stringify(manifest)).not.toContain('DO NOT PUBLISH');
      await fs.mkdir(path.join(root, 'dist'));
      await fs.writeFile(
        path.join(root, 'dist/index.html'),
        '<html><head><title>Shell</title></head><body><div id="root"></div></body></html>',
      );
      await fs.cp(path.join(root, 'public/data'), path.join(root, 'dist/data'), {
        recursive: true,
      });
      execFileSync(process.execPath, ['--import', 'tsx', 'scripts/generate-route-documents.ts'], {
        cwd: root,
        env,
        stdio: 'pipe',
      });
      expect(await read('dist/lab/carriage/index.html')).toContain('旅行车厢');
      const article = await read('dist/blog/202609.kailash/index.html');
      const articlePayload = JSON.parse(await read('dist/data/posts/202609.kailash.json'));
      expect(articlePayload.html).toContain('<img src="/images/first.jpg" alt="First">');
      const laterImage = '<img src="/images/later.jpg" alt="Later" width="400" height="300">';
      expect(articlePayload.html).toContain(laterImage);
      expect(articlePayload.html).not.toContain('fetchpriority');
      expect(articlePayload.html).toContain('&lt;img src=&quot;example&quot;&gt;');
      expect(article).toContain(
        articlePayload.html.replace(
          laterImage,
          laterImage.replace('<img ', '<img fetchpriority="low" '),
        ),
      );
      const lab = await read('dist/lab/小小冒险/index.html');
      expect(lab).toContain('<title>小小冒险 | +7</title>');
      expect(lab).toContain('/lab/' + encodeURIComponent('小小冒险'));
      await expect(read('dist/lab/未公开实验/index.html')).rejects.toMatchObject({
        code: 'ENOENT',
      });
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  }, 20000);
});

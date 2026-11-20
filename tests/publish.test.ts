import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { PublishService, verifyRelease } from '../src/server/publish/publishService';
import type { AppConfig } from '../src/server/config/env';

async function retentionFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'publish-retention-failure-'));
  const cfg = { ...config(root), releaseRetention: 2 };
  const ids = ['old-current', 'old-locked', 'old-removable'];
  for (const id of ids) await validRelease(cfg.releasesRoot, id);
  await validRelease(root, 'dist');
  await fs.symlink(path.join(cfg.releasesRoot, ids[0]), cfg.currentReleasePath);
  await fs.mkdir(path.join(cfg.releasesRoot, '.publish'), { recursive: true });
  const statePath = path.join(cfg.releasesRoot, '.publish/state.json');
  await fs.writeFile(
    statePath,
    JSON.stringify({
      version: 1,
      job: { id: 'previous', state: 'succeeded' },
      activeReleaseId: ids[0],
      releases: ids.map((id) => ({ id, createdAt: id, verified: true, active: id === ids[0] })),
    }),
  );
  return { root, cfg, statePath };
}

it('keeps an activated publish successful and records only failed cleanup entries for retry', async () => {
  const { root, cfg, statePath } = await retentionFixture();
  const rm = fs.rm.bind(fs);
  const locked = path.join(cfg.releasesRoot, 'old-locked');
  const spy = vi.spyOn(fs, 'rm').mockImplementation(async (target, options) => {
    if (target === locked)
      throw Object.assign(new Error('fixture permission failure'), { code: 'EACCES' });
    return rm(target, options);
  });
  try {
    const service = new PublishService(cfg, async () => {});
    const job = await service.start();
    await vi.waitFor(async () => {
      const state = JSON.parse(await fs.readFile(statePath, 'utf8'));
      expect(state.job.state).toBe('succeeded');
      expect(state.job.log).toContain('WARNING:');
      expect(state.job.log).toContain('old-locked');
      expect(state.job.log).toContain('EACCES');
      expect(state.releases.map((r: { id: string }) => r.id)).toEqual([
        job.id,
        'old-current',
        'old-locked',
      ]);
    });
    expect(await fs.readlink(cfg.currentReleasePath)).toBe(path.join(cfg.releasesRoot, job.id));
    await expect(verifyRelease(path.join(cfg.releasesRoot, job.id))).resolves.toBeUndefined();
    await expect(fs.stat(path.join(cfg.releasesRoot, 'old-removable'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    expect((await new PublishService(cfg).overview()).job.state).toBe('succeeded');
  } finally {
    spy.mockRestore();
    await fs.rm(root, { recursive: true, force: true });
  }
});

it('persists successful activation before slow cleanup and prevents another build during housekeeping', async () => {
  const { root, cfg, statePath } = await retentionFixture();
  const rm = fs.rm.bind(fs);
  let cleanupEntered!: () => void;
  const entered = new Promise<void>((resolve) => {
    cleanupEntered = resolve;
  });
  let releaseCleanup!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseCleanup = resolve;
  });
  let builds = 0;
  const spy = vi.spyOn(fs, 'rm').mockImplementation(async (target, options) => {
    if (target === path.join(cfg.releasesRoot, 'old-locked')) {
      cleanupEntered();
      await gate;
    }
    return rm(target, options);
  });
  const service = new PublishService(cfg, async () => {
    builds++;
  });
  try {
    const job = await service.start();
    await entered;
    expect(JSON.parse(await fs.readFile(statePath, 'utf8')).job.state).toBe('succeeded');
    const duplicate = await service.start();
    expect(duplicate.id).toBe(job.id);
    expect(builds).toBe(1);
    await expect(service.rollback('old-current')).rejects.toThrow('in progress');
    releaseCleanup();
    await vi.waitFor(async () => {
      expect(JSON.parse(await fs.readFile(statePath, 'utf8')).releases).toHaveLength(2);
    });
  } finally {
    releaseCleanup();
    await vi.waitFor(async () => {
      expect(JSON.parse(await fs.readFile(statePath, 'utf8')).releases).toHaveLength(2);
    });
    spy.mockRestore();
    await fs.rm(root, { recursive: true, force: true });
  }
});

async function validRelease(root: string, id = '20260728-120000', verifiedMarker = true) {
  const dir = path.join(root, id);
  await fs.mkdir(path.join(dir, 'data'), { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(dir, 'index.html'), '<html><head></head><body></body></html>'),
    fs.writeFile(path.join(dir, '404.html'), '<html><head></head><body>404</body></html>'),
    fs.writeFile(path.join(dir, 'sitemap.xml'), '<urlset/>'),
    fs.writeFile(path.join(dir, 'robots.txt'), 'User-agent: *'),
    fs.writeFile(path.join(dir, 'atom.xml'), '<feed/>'),
    fs.writeFile(
      path.join(dir, 'data', 'manifest.json'),
      JSON.stringify({
        version: 2,
        posts: [],
        photos: [],
        labTools: [],
        friendLinks: [],
        about: { heading: 'A', intro: 'B', sections: [] },
        archives: [],
        home: {
          dateBasis: '2026-07-28',
          recentPostSlugs: [],
          photoIds: [],
          labToolIds: [],
          stats: { posts: 0, photos: 0, labTools: 0, tags: 0 },
        },
        generatedAt: new Date().toISOString(),
      }),
    ),
    fs.writeFile(
      path.join(dir, 'data', 'search-index.json'),
      JSON.stringify({ version: 1, entries: [] }),
    ),
    verifiedMarker ? fs.writeFile(path.join(dir, '.verified.json'), '{}') : Promise.resolve(),
  ]);
  return dir;
}

function config(root: string): AppConfig {
  return {
    port: 0,
    adminPassword: 'password',
    sessionSecret: 'secret',
    githubBranch: 'main',
    contentRoot: 'content',
    localMediaRoot: 'media',
    publicMediaBaseUrl: '/media',
    distRoot: path.join(root, 'dist'),
    releasesRoot: path.join(root, 'releases'),
    currentReleasePath: path.join(root, 'current'),
    publicBaseUrl: 'http://localhost:3000',
    releaseRetention: 3,
  };
}

describe('publish release verification', () => {
  it('accepts a complete release', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'release-ok-'));
    await expect(verifyRelease(await validRelease(root))).resolves.toBeUndefined();
  });

  it('rejects a release without discovery output so the previous release remains active', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'release-bad-'));
    await fs.writeFile(path.join(dir, 'index.html'), '<main></main>');
    await expect(verifyRelease(dir)).rejects.toThrow('missing');
  });

  it('requires matching pre-rendered article bodies and heading markers', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'release-article-'));
    const dir = await validRelease(root);
    const manifest = {
      version: 2,
      posts: [
        {
          title: 'Article',
          slug: 'article',
          date: '2026-07-29',
          tags: [],
          excerpt: 'Body',
          wordCount: 2,
          readingMinutes: 1,
          relatedSlugs: [],
        },
      ],
      photos: [],
      labTools: [],
      friendLinks: [],
      about: { heading: 'A', intro: 'B', sections: [] },
      archives: [],
      home: {
        dateBasis: '2026-07-29',
        recentPostSlugs: ['article'],
        photoIds: [],
        labToolIds: [],
        stats: { posts: 1, photos: 0, labTools: 0, tags: 0 },
      },
      generatedAt: '2026-07-29T00:00:00Z',
    };
    const payload = {
      title: 'Article',
      slug: 'article',
      date: '2026-07-29',
      tags: [],
      html:
        '<h2 id="section">Section</h2><p>Body</p>' +
        '<img src="/first.jpg" alt="First"><img src="/second.jpg" alt="Second">',
      headings: [{ id: 'section', text: 'Section', level: 2 }],
      wordCount: 2,
      readingMinutes: 1,
      relatedSlugs: [],
    };
    await fs.mkdir(path.join(dir, 'data', 'posts'), { recursive: true });
    await fs.mkdir(path.join(dir, 'blog', 'article'), { recursive: true });
    await fs.writeFile(path.join(dir, 'data', 'manifest.json'), JSON.stringify(manifest));
    await fs.writeFile(path.join(dir, 'data', 'posts', 'article.json'), JSON.stringify(payload));
    await fs.writeFile(
      path.join(dir, 'blog', 'article', 'index.html'),
      `<article data-prerendered-article data-article-slug="article">${payload.html}</article>`,
    );
    await expect(verifyRelease(dir)).resolves.toBeUndefined();
    const optimizedBody = payload.html.replace(
      '<img src="/second.jpg"',
      '<img fetchpriority="low" src="/second.jpg"',
    );
    const prerendered = (body: string) =>
      `<article data-prerendered-article data-article-slug="article">${body}</article>`;
    const route = path.join(dir, 'blog', 'article', 'index.html');
    await fs.writeFile(route, prerendered(optimizedBody));
    await expect(verifyRelease(dir)).resolves.toBeUndefined();
    await fs.writeFile(route, prerendered(optimizedBody.replace('/second.jpg', '/wrong.jpg')));
    await expect(verifyRelease(dir)).rejects.toThrow('pre-rendered');
    await fs.writeFile(
      path.join(dir, 'blog', 'article', 'index.html'),
      '<article>Body only</article>',
    );
    await expect(verifyRelease(dir)).rejects.toThrow('pre-rendered');
  });

  it('rejects owner code in an initial public asset', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'release-bundle-'));
    const dir = await validRelease(root);
    await fs.mkdir(path.join(dir, 'static'), { recursive: true });
    await fs.writeFile(path.join(dir, 'static', 'app.js'), 'console.log("保存文章")');
    await fs.writeFile(
      path.join(dir, 'index.html'),
      '<html><head></head><body><script src="/static/app.js"></script></body></html>',
    );
    await expect(verifyRelease(dir)).rejects.toThrow('owner workspace');
  });

  it('restores durable terminal state after restart and rolls back only to verified releases', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'publish-state-'));
    const cfg = config(root);
    const releaseId = '20260728-120000';
    await validRelease(cfg.releasesRoot, releaseId);
    await fs.mkdir(path.join(cfg.releasesRoot, '.publish'), { recursive: true });
    await fs.writeFile(
      path.join(cfg.releasesRoot, '.publish', 'state.json'),
      JSON.stringify({
        version: 1,
        job: { id: 'job', state: 'succeeded' },
        releases: [{ id: releaseId, createdAt: '2026-07-28', verified: true, active: false }],
      }),
    );
    const service = new PublishService(cfg);
    expect((await service.overview()).job.state).toBe('succeeded');
    expect((await service.rollback(releaseId)).activeReleaseId).toBe(releaseId);
    await expect(service.rollback('../outside')).rejects.toThrow('eligible');
  });

  it('reconstructs verified release history when durable state is corrupt', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'publish-corrupt-'));
    const cfg = config(root);
    await validRelease(cfg.releasesRoot, 'verified-release');
    await fs.mkdir(path.join(cfg.releasesRoot, '.publish'), { recursive: true });
    await fs.writeFile(path.join(cfg.releasesRoot, '.publish', 'state.json'), '{bad-json');
    const overview = await new PublishService(cfg).overview();
    expect(overview.releases.map((release) => release.id)).toContain('verified-release');
  });

  it('reconstructs missing durable state and identifies the release targeted by current', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'publish-missing-'));
    const cfg = config(root);
    const releaseId = 'verified-release';
    const releasePath = await validRelease(cfg.releasesRoot, releaseId, false);
    await fs.symlink(releasePath, cfg.currentReleasePath, 'dir');

    const overview = await new PublishService(cfg).overview();

    expect(overview.activeReleaseId).toBe(releaseId);
    expect(overview.releases).toContainEqual(
      expect.objectContaining({ id: releaseId, active: true }),
    );
    await expect(
      fs.readFile(path.join(cfg.releasesRoot, '.publish', 'state.json'), 'utf8'),
    ).resolves.toContain(releaseId);
  });

  it('verifies a historical release after an Azure source credential expires', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'release-expired-azure-'));
    const dir = await validRelease(root);
    const manifestPath = path.join(dir, 'data', 'manifest.json');
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8')) as Record<string, unknown>;
    manifest.photos = [
      {
        id: 'azure-photo',
        title: 'Azure',
        date: '2026-07-31',
        location: 'SG',
        imageUrl:
          'https://photos123.blob.core.windows.net/gallery/photo.jpg?sr=b&sp=r&spr=https&se=2020-07-31T00%3A00%3A00Z&sig=expired',
        thumbnailUrl: '/media/photos/thumbnails/azure-photo.webp',
        tags: [],
        published: false,
      },
    ];
    await fs.writeFile(manifestPath, JSON.stringify(manifest));

    await expect(verifyRelease(dir)).resolves.toBeUndefined();
  });

  it('bounds logs, deduplicates a pending start, and safely removes only excess releases', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'publish-retention-'));
    const cfg = { ...config(root), releaseRetention: 2, publishLogMaxBytes: 10 };
    const service = new PublishService(cfg);
    await service.overview();
    const internal = service as unknown as {
      state: {
        job: { id: string; state: 'pending'; log: string };
        activeReleaseId?: string;
        releases: Array<{ id: string; createdAt: string; verified: boolean; active: boolean }>;
      };
      appendLog(chunk: string): Promise<void>;
      cleanupReleases(): Promise<void>;
    };
    internal.state.job = { id: 'same-job', state: 'pending', log: '' };
    await internal.appendLog('123456789012345');
    expect(service.current().log).toBe('6789012345');
    expect((await service.start()).id).toBe('same-job');
    for (const id of ['d', 'c', 'b', 'a'])
      await fs.mkdir(path.join(cfg.releasesRoot, id), { recursive: true });
    internal.state.activeReleaseId = 'd';
    internal.state.releases = ['d', 'c', 'b', 'a'].map((id) => ({
      id,
      createdAt: id,
      verified: true,
      active: id === 'd',
    }));
    await internal.cleanupReleases();
    expect(internal.state.releases.map((release) => release.id)).toEqual(['d', 'c']);
    await expect(fs.stat(path.join(cfg.releasesRoot, 'd'))).resolves.toBeDefined();
    await expect(fs.stat(path.join(cfg.releasesRoot, 'b'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('keeps the active release when Azure thumbnail recovery fails during the build', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'publish-azure-failure-'));
    const cfg = config(root);
    const activeId = 'active-release';
    await validRelease(cfg.releasesRoot, activeId);
    await fs.mkdir(path.join(cfg.releasesRoot, '.publish'), { recursive: true });
    await fs.writeFile(
      path.join(cfg.releasesRoot, '.publish', 'state.json'),
      JSON.stringify({
        version: 1,
        job: { id: 'idle', state: 'idle' },
        activeReleaseId: activeId,
        releases: [{ id: activeId, createdAt: '2026-07-31', verified: true, active: true }],
      }),
    );
    const service = new PublishService(cfg, async () => {
      throw new Error(
        '照片 azure-photo：Azure 缩略图恢复失败：photos123.blob.core.windows.net/gallery/photo.jpg',
      );
    });

    await service.start();
    let overview = await service.overview();
    for (let attempt = 0; attempt < 20 && overview.job.state === 'pending'; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      overview = await service.overview();
    }

    expect(overview.job.state).toBe('failed');
    expect(overview.activeReleaseId).toBe(activeId);
    expect(overview.releases.find((release) => release.id === activeId)?.active).toBe(true);
    expect(overview.job.log).toContain('azure-photo');
    expect(overview.job.log).not.toContain('sig=');
  });
});

it('atomically persists concurrent state updates without shared-temp rename collisions', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'publish-concurrent-'));
  try {
    const cfg = config(root),
      service = new PublishService(cfg, async () => {});
    await service.overview();
    const internal = service as unknown as {
      persist(): Promise<void>;
      state: { job: { log: string } };
    };
    const results = await Promise.allSettled(
      Array.from({ length: 24 }, (_, index) => {
        internal.state.job.log = String(index);
        return internal.persist();
      }),
    );
    expect(results.filter((result) => result.status === 'rejected')).toEqual([]);
    const persisted = JSON.parse(
      await fs.readFile(path.join(cfg.releasesRoot, '.publish/state.json'), 'utf8'),
    );
    expect(persisted.version).toBe(1);
    expect(persisted.job.state).toBe('idle');
    expect(persisted.job.log).toBe('23');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

it('reports a failed atomic rename and permits subsequent state persistence', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'publish-write-recovery-'));
  try {
    const cfg = config(root),
      service = new PublishService(cfg, async () => {});
    await service.overview();
    const internal = service as unknown as { persist(): Promise<void> };
    vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('injected atomic rename failure'));
    await expect(internal.persist()).rejects.toThrow('injected atomic rename failure');
    await expect(internal.persist()).resolves.toBeUndefined();
    expect(
      JSON.parse(await fs.readFile(path.join(cfg.releasesRoot, '.publish/state.json'), 'utf8')).job
        .state,
    ).toBe('idle');
  } finally {
    vi.restoreAllMocks();
    await fs.rm(root, { recursive: true, force: true });
  }
});

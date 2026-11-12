import { afterEach, describe, expect, it, vi } from 'vitest';
import { GitHubContentStore } from '../src/server/content/githubContentStore';

const config = {
  port: 4000,
  adminPassword: 'pw',
  sessionSecret: 'secret',
  githubOwner: 'owner',
  githubRepo: 'repo',
  githubBranch: 'main',
  githubToken: 'token',
  contentRoot: 'content',
  localMediaRoot: 'media',
  publicMediaBaseUrl: '/media',
  distRoot: 'dist',
  releasesRoot: 'releases',
  currentReleasePath: 'current',
  publicBaseUrl: 'http://localhost:3000',
};

function githubResponse(status: number, body: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function postFile(path: string, content: string) {
  return {
    name: path.split('/').pop() ?? path,
    path,
    type: 'file',
    sha: path,
    content: Buffer.from(content, 'utf8').toString('base64'),
    encoding: 'base64',
  };
}

describe('GitHubContentStore', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('commits a post file', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(githubResponse(404))
      .mockResolvedValueOnce(githubResponse(200, []))
      .mockResolvedValueOnce(githubResponse(404))
      .mockResolvedValueOnce(githubResponse(200));
    vi.stubGlobal('fetch', fetchMock);

    const store = new GitHubContentStore(config);
    await store.savePost({
      path: '',
      frontmatter: { title: 'Hello', slug: 'hello', date: '2026-05-05', tags: [], published: true },
      body: 'Body',
    });

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(JSON.parse(fetchMock.mock.calls[3][1].body).message).toContain('Save post');
  });

  it('reports write failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(githubResponse(500)));
    const store = new GitHubContentStore(config);

    await expect(store.savePhotos([])).rejects.toThrow('GitHub request failed');
  });

  it('commits about profile content', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(githubResponse(404))
      .mockResolvedValueOnce(githubResponse(200));
    vi.stubGlobal('fetch', fetchMock);

    const store = new GitHubContentStore(config);
    await store.saveAbout({
      heading: 'About',
      intro: 'Intro',
      sections: [{ term: 'Tech', description: 'Backend and frontend.' }],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).message).toContain('Update about profile');
  });

  it('commits friend link metadata', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(githubResponse(404))
      .mockResolvedValueOnce(githubResponse(200));
    vi.stubGlobal('fetch', fetchMock);

    const store = new GitHubContentStore(config);
    await store.saveFriendLinks([
      {
        id: 'friend',
        name: 'Friend Site',
        url: 'https://example.com',
        avatarUrl: 'https://example.com/avatar.png',
        enabled: true,
      },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).message).toContain(
      'Update friend link metadata',
    );
  });

  it('caches listed posts to avoid repeated GitHub reads', async () => {
    const markdown =
      '---\ntitle: Cached\nslug: cached\ndate: "2026-05-05"\ntags: []\npublished: true\n---\nBody';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        githubResponse(200, [
          { name: 'cached.md', path: 'posts/cached.md', type: 'file', sha: 'dir-sha' },
        ]),
      )
      .mockResolvedValueOnce(githubResponse(200, postFile('posts/cached.md', markdown)));
    vi.stubGlobal('fetch', fetchMock);

    const store = new GitHubContentStore(config);
    const first = await store.listPosts();
    const second = await store.listPosts();

    expect(first[0].frontmatter.slug).toBe('cached');
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns cached posts when refresh fails after the cache expires', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-05T00:00:00Z'));
    const markdown =
      '---\ntitle: Stale\nslug: stale\ndate: "2026-05-05"\ntags: []\npublished: true\n---\nBody';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        githubResponse(200, [
          { name: 'stale.md', path: 'posts/stale.md', type: 'file', sha: 'dir-sha' },
        ]),
      )
      .mockResolvedValueOnce(githubResponse(200, postFile('posts/stale.md', markdown)))
      .mockResolvedValue(githubResponse(500));
    vi.stubGlobal('fetch', fetchMock);

    const store = new GitHubContentStore(config);
    const first = await store.listPosts();
    vi.setSystemTime(new Date('2026-05-05T00:02:00Z'));
    const secondPromise = store.listPosts();
    await vi.advanceTimersByTimeAsync(1_000);
    const second = await secondPromise;

    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('retries transient GitHub read failures', async () => {
    vi.useFakeTimers();
    const markdown =
      '---\ntitle: Retry\nslug: retry\ndate: "2026-05-05"\ntags: []\npublished: true\n---\nBody';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(githubResponse(502))
      .mockResolvedValueOnce(
        githubResponse(200, [
          { name: 'retry.md', path: 'posts/retry.md', type: 'file', sha: 'dir-sha' },
        ]),
      )
      .mockResolvedValueOnce(githubResponse(200, postFile('posts/retry.md', markdown)));
    vi.stubGlobal('fetch', fetchMock);

    const store = new GitHubContentStore(config);
    const postsPromise = store.listPosts();
    await vi.advanceTimersByTimeAsync(200);
    const posts = await postsPromise;

    expect(posts[0].frontmatter.slug).toBe('retry');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('rejects an update with a stale GitHub revision before writing', async () => {
    const markdown =
      '---\ntitle: Current\nslug: current\ndate: "2026-05-05"\ntags: []\npublished: true\n---\nBody';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        githubResponse(200, [
          { name: 'current.md', path: 'posts/current.md', type: 'file', sha: 'new-sha' },
        ]),
      )
      .mockResolvedValueOnce(githubResponse(200, postFile('posts/current.md', markdown)));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GitHubContentStore(config);
    await expect(
      store.updatePost('current', {
        path: 'posts/current.md',
        revision: 'old-sha',
        frontmatter: {
          title: 'Edit',
          slug: 'current',
          date: '2026-05-05',
          tags: [],
          published: true,
        },
        body: 'Edit',
      }),
    ).rejects.toMatchObject({ code: 'CONTENT_CONFLICT' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('writes a moved post before deleting its previous GitHub path', async () => {
    const markdown =
      '---\ntitle: Original\nslug: original\ndate: "2026-05-05"\ntags: []\npublished: true\n---\nBody';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        githubResponse(200, [
          { name: 'original.md', path: 'posts/original.md', type: 'file', sha: 'original-sha' },
        ]),
      )
      .mockResolvedValueOnce(githubResponse(200, postFile('posts/original.md', markdown)))
      .mockResolvedValueOnce(githubResponse(404))
      .mockResolvedValueOnce(githubResponse(200))
      .mockResolvedValueOnce(githubResponse(200));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GitHubContentStore(config);
    await store.listPosts();
    const moved = await store.updatePost('original', {
      path: 'posts/original.md',
      revision: 'original-sha',
      frontmatter: { title: 'Moved', slug: 'moved', date: '2026-05-06', tags: [], published: true },
      body: 'Moved',
    });
    expect(moved.path).toBe('posts/2026-05-06-moved.md');
    expect(fetchMock.mock.calls[3][1].method).toBe('PUT');
    expect(fetchMock.mock.calls[4][1].method).toBe('DELETE');
  });

  it('reports an incomplete move when old GitHub path cleanup fails', async () => {
    const markdown =
      '---\ntitle: Original\nslug: original\ndate: "2026-05-05"\ntags: []\npublished: true\n---\nBody';
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          githubResponse(200, [
            { name: 'original.md', path: 'posts/original.md', type: 'file', sha: 'original-sha' },
          ]),
        )
        .mockResolvedValueOnce(githubResponse(200, postFile('posts/original.md', markdown)))
        .mockResolvedValueOnce(githubResponse(404))
        .mockResolvedValueOnce(githubResponse(200))
        .mockResolvedValueOnce(githubResponse(500)),
    );
    const store = new GitHubContentStore(config);
    await store.listPosts();
    await expect(
      store.updatePost('original', {
        path: 'posts/original.md',
        revision: 'original-sha',
        frontmatter: {
          title: 'Moved',
          slug: 'moved',
          date: '2026-05-06',
          tags: [],
          published: true,
        },
        body: 'Moved',
      }),
    ).rejects.toMatchObject({ code: 'CONTENT_MOVE_INCOMPLETE' });
  });
});

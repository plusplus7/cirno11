import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import type { LabTool } from '../src/shared/types';
import { createApp } from '../src/server/app';
import { csrfTokenFor, createSessionToken } from '../src/server/auth/session';
import { loadConfig } from '../src/server/config/env';
import { FileContentStore } from '../src/server/content/fileContentStore';
import { GitHubContentStore } from '../src/server/content/githubContentStore';

function entry(id: string): LabTool {
  return {
    id,
    name: id,
    description: '',
    kind: 'internal',
    route: '/lab/' + id,
    imageUrl: '/images/fixture.png',
    enabled: true,
  };
}

it('keeps the first Lab save when both owner requests use the same version', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'lab-catalog-'));
  const config = { ...loadConfig(), localMediaRoot: path.join(root, 'media') };
  const store = new FileContentStore(root);
  const server = createApp(config, store, {} as never, {} as never).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + (server.address() as { port: number }).port + '/api/lab';
    const token = createSessionToken(config);
    const auth = {
      cookie: 'cirno11_session=' + token,
      'X-CSRF-Token': csrfTokenFor(token, config),
    };
    const load = () => fetch(url, { headers: auth });
    const put = (tools: LabTool[], revision?: string) =>
      fetch(url, {
        method: 'PUT',
        headers: {
          ...auth,
          'Content-Type': 'application/json',
          ...(revision ? { 'If-Match': revision } : {}),
        },
        body: JSON.stringify(tools),
      });
    const initial = await load();
    const revision = initial.headers.get('lab-revision')!;
    expect(revision).toMatch(/^"[a-f0-9]{64}"$/);
    expect(initial.headers.get('etag')).toBe(revision);
    expect((await initial.json()).data).toEqual([]);
    expect((await put([entry('first')])).status).toBe(428);
    expect((await put([entry('first')], '*')).status).toBe(400);

    const writes = await Promise.all([
      put([entry('first')], revision),
      put([entry('second')], revision),
    ]);
    expect(writes.map((response) => response.status).sort()).toEqual([200, 412]);
    const accepted = writes.find((response) => response.ok)!;
    const latest = (await accepted.json()).data;
    const latestRevision = accepted.headers.get('lab-revision')!;
    expect(latestRevision).not.toBe(revision);
    expect((await load()).headers.get('lab-revision')).toBe(latestRevision);
    expect(await store.listLabTools()).toEqual(latest);
    expect((await put([...latest, entry('retry')], latestRevision)).status).toBe(200);
    expect(await store.listLabTools()).toEqual([...latest, entry('retry')]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});

it('uses the checked GitHub blob SHA in the conditional write', async () => {
  const { labRevision } = await import('../src/server/content/labRevision');
  const first = entry('first');
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        sha: 'loaded-blob',
        content: Buffer.from(JSON.stringify([first])).toString('base64'),
      }),
    )
    .mockResolvedValueOnce(Response.json({}, { status: 409 }));
  vi.stubGlobal('fetch', fetchMock);
  try {
    const store = new GitHubContentStore({
      ...loadConfig(),
      githubOwner: 'fixture',
      githubRepo: 'fixture',
      githubToken: 'fixture',
    });
    await expect(
      store.saveLabTools([first, entry('next')], labRevision([first])),
    ).rejects.toMatchObject({
      code: 'CONTENT_CONFLICT',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).sha).toBe('loaded-blob');
  } finally {
    vi.unstubAllGlobals();
  }
});

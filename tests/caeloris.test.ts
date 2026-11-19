import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { it, expect } from 'vitest';
import { createApp } from '../src/server/app';
import { loadConfig } from '../src/server/config/env';
import { createSessionToken, csrfTokenFor } from '../src/server/auth/session';

it('publishes and withdraws whole uploads only with owner session and CSRF', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'caeloris-'));
  const config = { ...loadConfig(), localMediaRoot: path.join(root, 'media') };
  const server = createApp(config, {} as never, {} as never, {} as never).listen(0, '127.0.0.1');
  try {
    await new Promise((resolve) => server.once('listening', resolve));
    const port = (server.address() as { port: number }).port;
    const base = 'http://127.0.0.1:' + port + '/api/caeloris/';
    const token = createSessionToken(config);
    const cookie = { cookie: 'cirno11_session=' + token };
    const headers = { ...cookie, 'X-CSRF-Token': csrfTokenFor(token, config) };
    const published = async () => (await (await fetch(base + 'routes')).json()).data;
    const send = (segments: unknown) => {
      const body = new FormData();
      body.append('file', new Blob(['private original']), 'trail.gpx');
      body.append(
        'routes',
        JSON.stringify([
          {
            name: 'Trail',
            sourceCrs: 'WGS84',
            date: '2026-05-01',
            recorded: true,
            segments,
            waypoints: [],
            notes: '',
            tags: ['徒步'],
          },
        ]),
      );
      return fetch(base + 'uploads', { method: 'POST', headers, body });
    };
    expect(await published()).toEqual([]);
    expect((await fetch(base + 'uploads', { method: 'POST' })).status).toBe(401);
    expect((await fetch(base + 'uploads', { method: 'POST', headers: cookie })).status).toBe(403);
    expect((await send([[[200, 0, null, null]]])).status).toBe(400);
    const line = [
      [
        [110, 30, 100, null],
        [111, 31, 200, null],
      ],
    ];
    expect((await (await send(line)).json()).data.added).toBe(1);
    expect((await (await send(line)).json()).data.added).toBe(0);
    const [summary] = await published();
    expect(summary.stats.distance).toBeGreaterThan(0);
    const detail = await (await fetch(base + 'routes/' + summary.id)).json();
    expect(detail.data.segments).toEqual(line);
    expect(detail.data).not.toHaveProperty('original');
    const rename = (name: string, auth: HeadersInit) =>
      fetch(base + 'routes/' + summary.id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({ name }),
      });
    expect((await rename('新路线', {})).status).toBe(401);
    expect((await rename('新路线', cookie)).status).toBe(403);
    expect((await rename('  ', headers)).status).toBe(400);
    expect((await rename('  新路线  ', headers)).status).toBe(200);
    expect(await published()).toEqual([{ ...summary, name: '新路线' }]);
    expect((await (await fetch(base + 'routes/' + summary.id)).json()).data).toEqual({
      ...detail.data,
      name: '新路线',
    });
    const uploads = (await (await fetch(base + 'uploads', { headers })).json()).data;
    expect(uploads[0].routes).toEqual([{ id: summary.id, name: '新路线', tags: ['徒步'] }]);
    const target = base + 'uploads/' + summary.id.split('-')[0];
    expect((await fetch(target, { method: 'DELETE' })).status).toBe(401);
    expect((await fetch(target, { method: 'DELETE', headers })).status).toBe(200);
    expect(await published()).toEqual([]);
    expect((await fetch(base + 'routes/' + summary.id)).status).toBe(404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});

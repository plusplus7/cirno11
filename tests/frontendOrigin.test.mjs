import { expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { createFrontendOrigin } from '../scripts/lib/frontendOrigin.mjs';

it('serves fixed bytes with distinct asset/API cache policies and resets isolated authentication', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'frontend-origin-'));
  let server;
  try {
    await fs.mkdir(path.join(root, 'data'), { recursive: true });
    await fs.mkdir(path.join(root, 'static'), { recursive: true });
    await fs.writeFile(
      path.join(root, 'data/manifest.json'),
      JSON.stringify({ posts: [], photos: [], labTools: [] }),
    );
    await fs.writeFile(path.join(root, 'static/a.js'), 'fixed artifact bytes');
    server = await createFrontendOrigin({ build: root, cache: path.join(root, 'private') });
    const asset = await fetch(server.origin + '/static/a.js');
    expect(await asset.text()).toBe('fixed artifact bytes');
    expect(asset.headers.get('cache-control')).toContain('immutable');
    server.authenticate();
    const api = await fetch(server.origin + '/api/session');
    expect(api.headers.get('cache-control')).toBe('private, no-store');
    expect((await api.json()).data.authenticated).toBe(true);
    const proxyRequest = (url) =>
      new Promise((resolve, reject) => {
        const target = new URL(server.origin);
        http
          .get({ hostname: target.hostname, port: target.port, path: url }, (res) => {
            res.resume();
            res.once('end', () => resolve(res.statusCode));
          })
          .once('error', reject);
      });
    expect(await proxyRequest('https://accounts.google.com/ListAccounts')).toBe(204);
    expect(server.misses.size).toBe(0);
    expect([...server.browserBackground]).toEqual(['https://accounts.google.com/ListAccounts']);
    expect(await proxyRequest('https://accounts.google.com/real-image.png')).toBe(502);
    expect(server.misses.size).toBe(1);
    server.reset();
    expect((await (await fetch(server.origin + '/api/session')).json()).data.authenticated).toBe(
      false,
    );
  } finally {
    await server?.close();
    await fs.rm(root, { recursive: true, force: true });
  }
});

it('closes an unfinished CONNECT tunnel without waiting for a TLS handshake', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'frontend-tunnel-'));
  let server, tunnel, closing;
  try {
    await fs.mkdir(path.join(root, 'data'));
    await fs.writeFile(
      path.join(root, 'data/manifest.json'),
      JSON.stringify({ posts: [], photos: [], labTools: [] }),
    );
    server = await createFrontendOrigin({ build: root, cache: path.join(root, 'private') });
    const url = new URL(server.origin);
    tunnel = net.connect(Number(url.port), '127.0.0.1');
    await new Promise((resolve) => tunnel.once('connect', resolve));
    tunnel.write('CONNECT fixture.test:443 HTTP/1.1\r\nHost: fixture.test:443\r\n\r\n');
    await new Promise((resolve) => tunnel.once('data', resolve));
    closing = server.close();
    const stopped = await Promise.race([
      closing.then(() => true),
      new Promise((resolve) => setTimeout(() => resolve(false), 150)),
    ]);
    expect(stopped).toBe(true);
  } finally {
    tunnel?.destroy();
    await closing;
    await fs.rm(root, { recursive: true, force: true });
  }
});

it('freezes and replays genuine upstream HTTP failures without inventing successful media', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'frontend-upstream-status-'));
  const upstream = http.createServer((req, res) => {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('original missing media');
  });
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  let server;
  try {
    await fs.mkdir(path.join(root, 'data'));
    await fs.writeFile(
      path.join(root, 'data/manifest.json'),
      JSON.stringify({ posts: [], photos: [], labTools: [] }),
    );
    const options = {
      build: root,
      cache: path.join(root, 'private'),
      source: `http://127.0.0.1:${upstream.address().port}`,
    };
    server = await createFrontendOrigin({ ...options, prepare: true });
    const captured = await fetch(server.origin + '/media/missing.jpg');
    expect(captured.status).toBe(404);
    expect(await captured.text()).toBe('original missing media');
    await server.close();
    server = await createFrontendOrigin(options);
    const replay = await fetch(server.origin + '/media/missing.jpg');
    expect(replay.status).toBe(404);
    expect(await replay.text()).toBe('original missing media');
    expect(server.misses.size).toBe(0);
  } finally {
    await server?.close();
    upstream.closeAllConnections();
    await new Promise((resolve) => upstream.close(resolve));
    await fs.rm(root, { recursive: true, force: true });
  }
});

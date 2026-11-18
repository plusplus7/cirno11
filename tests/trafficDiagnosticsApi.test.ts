import express from 'express';
import type { Server } from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createAdminRouter } from '../src/server/routes/adminRoutes';
import { applySecurityHeaders } from '../src/server/app';
import { createSessionToken } from '../src/server/auth/session';
import type { AppConfig } from '../src/server/config/env';
import { trafficFixture } from './fixtures/traffic';
import { trafficGeoFixture } from './fixtures/trafficGeolocation';

let root: string;
let server: Server;
let url: string;
let cookie: string;
const config = {
  adminPassword: 'test',
  sessionSecret: 'test-traffic-secret',
  publicBaseUrl: 'http://localhost:3000',
  localMediaRoot: '/unused/media',
  distRoot: '/unused/dist',
  currentReleasePath: '/unused/current',
  releasesRoot: '/unused/releases',
} as AppConfig;
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'traffic-api-'));
  const app = express();
  app.use(applySecurityHeaders);
  app.use(
    '/api',
    createAdminRouter(
      { ...config, trafficDiagnosticsRoot: root },
      {} as never,
      {} as never,
      {} as never,
    ),
  );
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/traffic-diagnostics`;
  const login = await fetch(new URL('/api/login', url), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: config.adminPassword }),
  });
  expect(login.status).toBe(200);
  cookie = login.headers.get('set-cookie')!.split(';')[0]!;
  await login.json();
});
afterEach(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  await fs.rm(root, { recursive: true, force: true });
});

it('rejects anonymous and expired reads without cacheable state disclosure', async () => {
  await fs.writeFile(path.join(root, 'snapshot.json'), JSON.stringify(trafficGeoFixture()));
  const cases: Record<string, string>[] = [
    {},
    { Cookie: `cirno11_session=${createSessionToken(config, 0)}` },
  ];
  for (const headers of cases) {
    const response = await fetch(url, { headers });
    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(JSON.stringify(await response.json())).not.toContain('203.0.113');
  }
});

it('serves a private validated snapshot from the fixed configured path without writes or weakened headers', async () => {
  await fs.writeFile(path.join(root, 'snapshot.json'), JSON.stringify(trafficFixture()));
  const before = await fs.readdir(root);
  for (let i = 0; i < 2; i++) {
    const response = await fetch(`${url}?path=/etc/hosts`, { headers: { Cookie: cookie } });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect((await response.json()).data).toMatchObject({
      availability: 'ready',
      snapshot: {
        summary: { requests: 3 },
        panels: { ips: { items: [{ ip: '2001:db8::1234' }, { ip: '203.0.113.7' }] } },
      },
    });
  }
  expect(await fs.readdir(root)).toEqual(before);
});

it('reports missing and invalid data safely instead of fabricated zeroes', async () => {
  const read = async () => (await (await fetch(url, { headers: { Cookie: cookie } })).json()).data;
  expect(await read()).toMatchObject({ availability: 'missing', snapshot: null });
  await fs.writeFile(path.join(root, 'snapshot.json'), 'secret?sig=private');
  const result = await read();
  expect(result).toMatchObject({ availability: 'invalid', snapshot: null });
  expect(JSON.stringify(result)).not.toContain('private');
});

it('serves only same-generation whitelisted offline geography without read side effects', async () => {
  const fixture = trafficGeoFixture();
  fixture.geolocation.dataset.secret = 'not-for-api';
  fixture.geolocation.regions.items[0].coordinates = [1, 2];
  const snapshotPath = path.join(root, 'snapshot.json');
  await fs.writeFile(snapshotPath, JSON.stringify(fixture));
  const before = await fs.stat(snapshotPath);
  for (let i = 0; i < 3; i++) {
    const response = await fetch(url, { headers: { Cookie: cookie } });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const { data } = await response.json();
    expect(data.snapshot).toEqual(trafficGeoFixture());
    expect(data.snapshot.summary).toEqual(trafficFixture().summary);
  }
  expect((await fs.stat(snapshotPath)).mtimeMs).toBe(before.mtimeMs);
  expect(await fs.readdir(root)).toEqual(['snapshot.json']);
});

it('rejects a damaged, oversized or different-generation geography safely', async () => {
  for (const mutate of [
    (g: any) => {
      g.generationId = 'other';
    },
    (g: any) => {
      g.ips[0].location.city = 'x'.repeat(129);
    },
    (g: any) => {
      g.paths[0].unknownRequests = 100;
    },
    (g: any) => {
      g.ips.push(...Array(1001).fill(g.ips[0]));
    },
  ]) {
    const fixture = trafficGeoFixture();
    mutate(fixture.geolocation);
    await fs.writeFile(path.join(root, 'snapshot.json'), JSON.stringify(fixture));
    const response = await fetch(url, { headers: { Cookie: cookie } });
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const { data } = await response.json();
    expect(data).toMatchObject({ availability: 'invalid', snapshot: null });
    expect(JSON.stringify(data)).not.toContain('Mountain View');
  }
});

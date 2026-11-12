import express from 'express';
import type { Server } from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createAdminRouter } from '../src/server/routes/adminRoutes';
import { CarriageMapStore } from '../src/server/content/carriageMapStore';
import { createSessionToken, csrfTokenFor } from '../src/server/auth/session';
import type { AppConfig } from '../src/server/config/env';
const config = {
  adminPassword: 'test',
  sessionSecret: 'secret',
  publicBaseUrl: 'http://localhost:3000',
} as AppConfig;
let server: Server;
let root: string;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server.close(() => r()));
  if (root) await fs.rm(root, { recursive: true, force: true });
});
it('protects map reads/writes and persists valid owner changes, rejecting bad/stale saves', async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'map-api-'));
  await fs.writeFile(path.join(root, 'carriage-placements.json'), '[]');
  await fs.writeFile(path.join(root, 'carriage-trips.json'), '[]');
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createAdminRouter(
      config,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      new CarriageMapStore(path.join(root, 'map.json'), root),
    ),
  );
  server = app.listen(0);
  await new Promise<void>((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/carriage-map`;
  expect((await fetch(base)).status).toBe(401);
  const token = createSessionToken(config);
  const headers = { 'Content-Type': 'application/json', Cookie: `cirno11_session=${token}` };
  const read = await fetch(base, { headers });
  expect(read.status).toBe(200);
  const initial = (await read.json()).data;
  expect(initial).toMatchObject({ placements: [], trips: [], revision: expect.any(String) });
  const payload = {
    ...initial,
    trips: [
      { id: 'lake', title: '湖边', longitude: 81, latitude: 30, published: true, targets: [] },
    ],
  };
  expect(
    (await fetch(base, { method: 'PUT', headers, body: JSON.stringify(payload) })).status,
  ).toBe(403);
  const validHeaders = {
    ...headers,
    'X-CSRF-Token': csrfTokenFor(token, config),
    Origin: config.publicBaseUrl,
  };
  expect(
    (
      await fetch(base, {
        method: 'PUT',
        headers: { ...validHeaders, Origin: 'https://evil.example' },
        body: JSON.stringify(payload),
      })
    ).status,
  ).toBe(403);
  const saved = await fetch(base, {
    method: 'PUT',
    headers: validHeaders,
    body: JSON.stringify(payload),
  });
  expect(saved.status).toBe(200);
  const document = (await saved.json()).data;
  expect((await (await fetch(base, { headers })).json()).data).toEqual(document);
  expect(
    (
      await fetch(base, {
        method: 'PUT',
        headers: validHeaders,
        body: JSON.stringify({ ...document, trips: [{ ...payload.trips[0], latitude: 200 }] }),
      })
    ).status,
  ).toBe(400);
  expect(
    (await fetch(base, { method: 'PUT', headers: validHeaders, body: JSON.stringify(initial) }))
      .status,
  ).toBe(409);
  expect((await (await fetch(base, { headers })).json()).data).toEqual(document);
});

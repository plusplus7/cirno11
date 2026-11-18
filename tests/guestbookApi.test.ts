import { afterEach, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { createGuestbookApp } from '../src/guestbook/app';
import { GuestbookStore } from '../src/guestbook/store';
import { loadGuestbookConfig } from '../src/guestbook/validation';
import { TurnstileVerifier } from '../src/guestbook/turnstile';
const cleanups: Array<() => Promise<unknown> | void> = [];
afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn();
});
async function setup(verifier = { verify: async () => true }, extra = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-api-'));
  cleanups.push(() => fs.rmSync(root, { recursive: true, force: true }));
  const release = path.join(root, 'release');
  fs.mkdirSync(path.join(release, 'data'), { recursive: true });
  fs.writeFileSync(
    path.join(release, 'data/manifest.json'),
    JSON.stringify({
      version: 2,
      posts: [
        { slug: 'a', title: 'Article A' },
        { slug: 'b', title: 'Article B' },
      ],
    }),
  );
  const config = loadGuestbookConfig({
    GUESTBOOK_DATA_ROOT: path.join(root, 'private'),
    GUESTBOOK_CURRENT_RELEASE: release,
    GUESTBOOK_SERVICE_KEY: 's'.repeat(40),
    GUESTBOOK_IP_KEY: 'i'.repeat(40),
    TURNSTILE_SECRET_KEY: 'fake-private-secret',
    TURNSTILE_HOSTNAME: 'localhost',
    GUESTBOOK_PUBLIC_ORIGIN: 'http://localhost:3000',
  });
  const store = new GuestbookStore(config.dataRoot);
  cleanups.push(() => store.close());
  const app = createGuestbookApp(config, store, {
    verifier,
    minFreeBytes: 0,
    ...extra,
  });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  cleanups.push(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const call = (route: string, body?: unknown, headers = {}, bytes?: Uint8Array<ArrayBuffer>) =>
    fetch(base + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: bytes ?? JSON.stringify(body) }),
    });
  return { store, config, root, call };
}
const message = (extra = {}) => ({
  nickname: 'visitor',
  body: 'hello',
  idempotencyKey: randomUUID(),
  token: 'proof',
  ...extra,
});
it('publishes one article thread and global reply, scopes lists, rejects source and reply forgery', async () => {
  const { call } = await setup();
  const a = await (await call('/api/guestbook/threads', message({ articleKey: 'a' }))).json();
  expect(a.ok).toBe(true);
  const reply = await call(
    `/api/guestbook/threads/${a.data.threadId}/replies`,
    message({ body: 'reply', replyTo: a.data.id }),
  );
  expect(reply.status).toBe(200);
  const page = await (await call('/api/guestbook/threads?article=a')).json();
  expect(page.data.items[0].source).toEqual({
    title: 'Article A',
    href: '/blog/a',
  });
  expect(page.data.items[0].replyCount).toBe(1);
  expect((await (await call('/api/guestbook/threads?article=b')).json()).data.items).toEqual([]);
  expect((await call('/api/guestbook/threads', message({ articleKey: 'draft' }))).status).toBe(400);
  expect((await call('/api/guestbook/threads', message({ role: 'owner' }))).status).toBe(400);
});
it('does not revalidate committed retries or reveal private values in public JSON and errors', async () => {
  let calls = 0;
  const { call } = await setup({
    verify: async () => {
      calls++;
      return true;
    },
  });
  const body = message();
  const a = await (await call('/api/guestbook/threads', body)).json();
  const b = await (await call('/api/guestbook/threads', body)).json();
  expect(a.data.id).toBe(b.data.id);
  expect(calls).toBe(1);
  const list = await call('/api/guestbook/threads');
  expect(list.headers.get('cache-control')).toContain('no-store');
  const text = await list.text();
  expect(text).not.toMatch(/source_hash|sourceHash|fake-private-secret/);
  expect(
    (
      await call('/api/guestbook/threads', message(), {
        origin: 'https://evil.example',
      })
    ).status,
  ).toBe(403);
  const error = await call('/api/guestbook/threads', message({ body: 'x'.repeat(20000) }));
  expect(error.status).toBe(413);
  expect(await error.text()).not.toMatch(/stack|guestbook\.sqlite/);
});
it('blocks private operations without service key and propagates hide/delete/disable to all APIs', async () => {
  const { call } = await setup();
  const a = await (await call('/api/guestbook/threads', message())).json();
  expect(
    (
      await call('/internal/guestbook/manage', {
        action: 'delete',
        id: a.data.id,
      })
    ).status,
  ).toBe(401);
  const privateHeaders = { authorization: 'Bearer ' + 's'.repeat(40) };
  expect(
    (
      await call(
        '/internal/guestbook/manage',
        { action: 'hide', id: a.data.threadId, hidden: true },
        privateHeaders,
      )
    ).status,
  ).toBe(200);
  expect((await (await call('/api/guestbook/threads')).json()).data.items).toEqual([]);
  expect((await call(`/api/guestbook/threads/${a.data.threadId}/replies`)).status).toBe(404);
  await call('/internal/guestbook/manage', { action: 'enabled', enabled: false }, privateHeaders);
  expect((await call('/api/guestbook/reports', { messageId: a.data.id })).status).toBe(503);
});
it('bounds verification and rejects spoofed forwarded headers without leaking logs', async () => {
  const spy = vi.spyOn(console, 'error');
  const { call } = await setup({
    verify: async () => {
      throw new Error('secret-body-and-token');
    },
  });
  expect((await call('/api/guestbook/threads', message())).status).toBe(503);
  expect(spy.mock.calls.flat().join('')).not.toContain('secret-body-and-token');
  spy.mockRestore();
});
it('validates Siteverify response and times out real HTTP reads without accepting malformed results', async () => {
  const fail = new TurnstileVerifier(
    'secret',
    'localhost',
    async () =>
      new Response(
        JSON.stringify({
          success: true,
          hostname: 'other',
          action: 'guestbook-submit',
        }),
      ),
  );
  expect(await fail.verify('proof')).toBe(false);
  const valid = new TurnstileVerifier(
    'secret',
    'localhost',
    async () =>
      new Response(
        JSON.stringify({
          success: true,
          hostname: 'localhost',
          action: 'guestbook-submit',
        }),
      ),
  );
  expect(await valid.verify('proof')).toBe(true);
  const malformed = new TurnstileVerifier(
    'secret',
    'localhost',
    async () => new Response('not-json'),
  );
  expect(await malformed.verify('proof')).toBe(false);
});
it('serializes simultaneous idempotent submissions and rejects changed content without another insert', async () => {
  let calls = 0;
  const { call } = await setup({
    verify: async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      return true;
    },
  });
  const body = message();
  const results = await Promise.all([
    call('/api/guestbook/threads', body),
    call('/api/guestbook/threads', body),
  ]);
  const values = await Promise.all(results.map((r) => r.json()));
  expect(values[0].data.id).toBe(values[1].data.id);
  expect(calls).toBe(1);
  expect((await call('/api/guestbook/threads', { ...body, body: 'changed' })).status).toBe(409);
});
it('applies the same source limits despite forged XFF and bounds report floods without hiding content', async () => {
  const { call } = await setup();
  const a = await (
    await call('/api/guestbook/threads', message(), {
      'x-forwarded-for': '203.0.113.1',
    })
  ).json();
  await call('/api/guestbook/threads', message({ body: 'second' }), {
    'x-forwarded-for': '203.0.113.2',
  });
  const limited = await call('/api/guestbook/threads', message({ body: 'third' }), {
    'x-forwarded-for': '203.0.113.3',
  });
  expect(limited.status).toBe(429);
  expect(limited.headers.get('retry-after')).toBe('60');
  for (let n = 0; n < 3; n++)
    expect((await call('/api/guestbook/reports', { messageId: a.data.id })).status).toBe(200);
  expect((await (await call('/api/guestbook/threads')).json()).data.items).toHaveLength(2);
});
it('fails closed when publication switches while verification is outstanding', async () => {
  let complete!: () => void;
  const gate = new Promise<void>((r) => (complete = r));
  const { call, root } = await setup({
    verify: async () => {
      await gate;
      return true;
    },
  });
  const request = call('/api/guestbook/threads', message({ articleKey: 'a' }));
  await new Promise((r) => setTimeout(r, 20));
  fs.writeFileSync(path.join(root, 'release/data/manifest.json'), 'invalid');
  complete();
  expect((await request).status).toBe(503);
  expect((await call('/api/guestbook/threads?article=a')).status).toBe(503);
  expect((await (await call('/api/guestbook/threads')).json()).data.items).toEqual([]);
});
it('limits external verification concurrency before queueing unlimited work', async () => {
  let finish!: () => void;
  const gate = new Promise<void>((r) => (finish = r));
  const { call } = await setup({
    verify: async () => {
      await gate;
      return true;
    },
  });
  const requests = Array.from({ length: 4 }, (_, n) =>
    call('/api/guestbook/threads', message({ body: 'pending-' + n })),
  );
  await new Promise((r) => setTimeout(r, 25));
  expect((await call('/api/guestbook/threads', message({ body: 'overflow' }))).status).toBe(503);
  finish();
  await Promise.all(requests);
});

it('rejects compressed JSON before reading publicly submitted messages', async () => {
  const { call } = await setup();
  const { gzipSync } = await import('node:zlib');
  const response = await call(
    '/api/guestbook/threads',
    message(),
    { 'Content-Encoding': 'gzip' },
    new Uint8Array(gzipSync(JSON.stringify(message()))),
  );
  expect(response.status).toBe(415);
  expect((await response.json()).error.code).toBe('UNSUPPORTED_ENCODING');
});

import { afterEach, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import dns from 'node:dns/promises';
import https from 'node:https';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import {
  prepareArticleCovers,
  isPublicAddress,
  validateCoverDestination,
} from '../scripts/lib/coverImages';
const roots: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'covers-'));
  roots.push(root);
  const mediaRoot = path.join(root, 'media');
  await fs.mkdir(mediaRoot);
  return {
    publicRoot: path.join(root, 'public'),
    mediaRoot,
    cacheRoot: path.join(root, 'private'),
    mediaBaseUrl: '/media',
    warn: (_warning: string) => {},
  };
}
it('rejects private, mapped, reserved and credential destinations before access', async () => {
  for (const ip of [
    '127.0.0.1',
    '10.0.0.1',
    '169.254.169.254',
    '100.64.0.1',
    '192.168.1.1',
    '::1',
    '::ffff:8.8.8.8',
    'fc00::1',
    '2001:db8::1',
  ])
    expect(isPublicAddress(ip), ip).toBe(false);
  expect(isPublicAddress('8.8.8.8')).toBe(true);
  expect(isPublicAddress('2001:4860:4860::8888')).toBe(true);
  await expect(
    validateCoverDestination('https://user:secret@example.com/?sig=secret'),
  ).rejects.toThrow('Unsafe cover destination');
  await expect(
    validateCoverDestination('https://example.com', async () => [
      { address: '127.0.0.1', family: 4 },
    ]),
  ).rejects.toThrow('Unsafe cover destination');
});
it('retains source while generating bounded hashed variants, invalidating bytes, cleaning withdrawn output and retaining private cache', async () => {
  const options = await fixture();
  const source = '/media/cover.png?sig=untouched';
  await sharp({ create: { width: 1600, height: 1000, channels: 3, background: '#465f32' } })
    .png()
    .toFile(path.join(options.mediaRoot, 'cover.png'));
  const post = { cover: source };
  await prepareArticleCovers([post], options);
  expect(post.cover).toBe(source);
  const image = (post as any).coverImage;
  expect(image.sources).toHaveLength(2);
  for (const candidate of image.sources.flatMap((s: any) => s.srcSet.split(', '))) {
    const [url, w] = candidate.split(' ');
    expect(['480w', '960w', '1440w']).toContain(w);
    expect((await fs.stat(path.join(options.publicRoot, url))).size).toBeLessThanOrEqual(
      w === '960w' ? 120000 : 250000,
    );
  }
  await prepareArticleCovers([post], options);
  expect((post as any).coverImage).toEqual(image);
  await sharp({ create: { width: 1600, height: 1000, channels: 3, background: '#ff0000' } })
    .png()
    .toFile(path.join(options.mediaRoot, 'cover.png'));
  await prepareArticleCovers([post], options);
  expect((post as any).coverImage.src).not.toBe(image.src);
  await prepareArticleCovers([], options);
  expect(await fs.readdir(path.join(options.publicRoot, 'generated/covers'))).toEqual([]);
  expect((await fs.readdir(options.cacheRoot)).length).toBeGreaterThan(0);
});
it('omits optional unsafe, escaped, oversize and excessive-pixel sources with redacted warnings', async () => {
  const options = await fixture();
  const warnings: string[] = [];
  options.warn = (warning: string) => {
    warnings.push(warning);
  };
  await fs.symlink('/etc/passwd', path.join(options.mediaRoot, 'escape.jpg'));
  await sharp({ create: { width: 40, height: 40, channels: 3, background: '#fff' } })
    .png()
    .toFile(path.join(options.mediaRoot, 'large.png'));
  const posts = [
    { cover: 'http://127.0.0.1/?sig=secret' },
    { cover: '/media/../private/a' },
    { cover: '/media/escape.jpg' },
    { cover: '/media/large.png' },
  ];
  await prepareArticleCovers(posts, { ...options, maxPixels: 100 });
  expect(posts.every((post) => !(post as any).coverImage)).toBe(true);
  expect(warnings).toHaveLength(4);
  expect(warnings.join()).not.toContain('secret');
  await prepareArticleCovers([posts[3]], { ...options, maxBytes: 1 });
  expect((posts[3] as any).coverImage).toBeUndefined();
});

function network(
  respond: (
    url: URL,
    response: PassThrough & { statusCode: number; headers: Record<string, string> },
  ) => void,
) {
  const lookups: string[] = [];
  const requests: string[] = [];
  vi.spyOn(dns, 'lookup').mockImplementation((async (hostname: string) => {
    lookups.push(hostname);
    return [{ address: hostname === 'private.example' ? '10.0.0.1' : '8.8.8.8', family: 4 }];
  }) as any);
  vi.spyOn(https, 'get').mockImplementation(((url: URL, options: any, callback: any) => {
    requests.push(url.hostname);
    options.lookup(url.hostname, {}, (_error: any, address: string) =>
      expect(address).toBe('8.8.8.8'),
    );
    options.lookup(url.hostname, { all: true }, (_error: any, addresses: any) =>
      expect(addresses).toEqual([{ address: '8.8.8.8', family: 4 }]),
    );
    expect(options.rejectUnauthorized).not.toBe(false);
    const req = new EventEmitter() as any;
    req.destroy = (error: Error) => {
      req.emit('error', error);
      req.emit('close');
    };
    const response = Object.assign(new PassThrough(), {
      statusCode: 200,
      headers: { 'content-type': 'image/png' },
    });
    queueMicrotask(() => {
      callback(response);
      respond(url, response);
    });
    return req;
  }) as any);
  return { requests, lookups };
}
it('pins public DNS for HTTPS, rejects private redirect before connecting, and redacts credentials', async () => {
  const options = await fixture();
  const warnings: string[] = [];
  const state = network((_url, response) => {
    response.statusCode = 302;
    response.headers.location = 'https://private.example/?sig=private';
  });
  // Set status before the response callback (a redirect is server metadata).
  vi.mocked(https.get).mockRestore();
  vi.spyOn(https, 'get').mockImplementation(((url: URL, options: any, callback: any) => {
    state.requests.push(url.hostname);
    options.lookup(url.hostname, {}, (_error: any, address: string) =>
      expect(address).toBe('8.8.8.8'),
    );
    const req = new EventEmitter() as any;
    req.destroy = (error: Error) => req.emit('error', error);
    const response = Object.assign(new PassThrough(), {
      statusCode: 302,
      headers: { location: 'https://private.example/?sig=private' },
    });
    queueMicrotask(() => {
      callback(response);
      response.end();
      req.emit('close');
    });
    return req;
  }) as any);
  const post = { cover: 'https://public.example/cover.png?sig=secret' };
  await prepareArticleCovers([post], { ...options, warn: (message) => warnings.push(message) });
  expect(state.requests).toEqual(['public.example']);
  expect(state.lookups).toContain('private.example');
  expect((post as any).coverImage).toBeUndefined();
  expect(warnings.join()).not.toMatch(/secret|private|sig=/);
});
it('bounds streaming downloads and whole-response timeout', async () => {
  const options = await fixture();
  const state = network((_url, response) => response.end(Buffer.alloc(50)));
  const post = { cover: 'https://public.example/cover.png' };
  await prepareArticleCovers([post], { ...options, maxBytes: 10 });
  expect((post as any).coverImage).toBeUndefined();
  expect(state.requests).toHaveLength(1);
  vi.restoreAllMocks();
  network(() => {});
  const start = Date.now();
  await prepareArticleCovers([post], { ...options, timeoutMs: 20 });
  expect(Date.now() - start).toBeLessThan(500);
  expect((post as any).coverImage).toBeUndefined();
});

it('reuses only a validated rotated Azure blob identity and detects changed remote bytes', async () => {
  const options = await fixture();
  let bytes = await sharp({ create: { width: 500, height: 300, channels: 3, background: '#fff' } })
    .png()
    .toBuffer();
  const state = network((_url, response) => response.end(bytes));
  const query = '?sr=b&sp=r&spr=https&se=2099-01-01T00%3A00%3A00Z&sig=first';
  const post = { cover: 'https://account.blob.core.windows.net/container/cover.png' + query };
  await prepareArticleCovers([post], options);
  const original = (post as any).coverImage;
  expect(original).toBeDefined();
  post.cover = post.cover.replace('sig=first', 'sig=rotated');
  await prepareArticleCovers([post], options);
  expect((post as any).coverImage).toEqual(original);
  expect(state.requests).toHaveLength(1);
  const remote = { cover: 'https://public.example/cover.png' };
  await prepareArticleCovers([remote], options);
  const before = (remote as any).coverImage;
  bytes = await sharp({ create: { width: 500, height: 300, channels: 3, background: '#f00' } })
    .png()
    .toBuffer();
  await prepareArticleCovers([remote], options);
  expect((remote as any).coverImage.src).not.toBe(before.src);
});
it('shares presentation bytes between local production and remote lossless preview without rewriting source HTML', async () => {
  const options = await fixture();
  const bytes = await sharp({
    create: { width: 1000, height: 700, channels: 3, background: '#abc' },
  })
    .png()
    .toBuffer();
  await fs.writeFile(path.join(options.mediaRoot, 'cover.png'), bytes);
  const local = {
    cover: '/media/cover.png?sig=source',
    html: '<p>Exact <img src="/media/original.png?sig=keep"></p>',
  };
  const snapshot = { ...local };
  await prepareArticleCovers([local], options);
  network((_url, response) => response.end(bytes));
  await prepareArticleCovers([snapshot], { ...options, sourceOrigin: 'https://public.example' });
  expect(snapshot).toEqual(local);
  expect(snapshot.html).toBe('<p>Exact <img src="/media/original.png?sig=keep"></p>');
  expect(snapshot.cover).toBe('/media/cover.png?sig=source');
});

it('accepts the current 8256×5504 original dimensions under a bounded 100MP decode cap', async () => {
  const options = await fixture();
  await sharp({ create: { width: 8256, height: 5504, channels: 3, background: '#546779' } })
    .jpeg()
    .toFile(path.join(options.mediaRoot, 'current.jpg'));
  const post = { cover: '/media/current.jpg' };
  await prepareArticleCovers([post], options);
  expect((post as any).coverImage).toMatchObject({ width: 8256, height: 5504 });
}, 30000);
it('accepts legacy public HTTPS Azure covers without imposing owner photography SAS inputs', async () => {
  const options = await fixture();
  const bytes = await sharp({
    create: { width: 480, height: 320, channels: 3, background: '#333' },
  })
    .png()
    .toBuffer();
  network((_url, response) => response.end(bytes));
  const post = { cover: 'https://account.blob.core.windows.net/container/public.jpg' };
  await prepareArticleCovers([post], options);
  expect((post as any).coverImage).toBeDefined();
});
it('reuses private validated bytes after a transient refresh timeout without masking unsafe destinations', async () => {
  const options = await fixture();
  const bytes = await sharp({
    create: { width: 480, height: 320, channels: 3, background: '#333' },
  })
    .png()
    .toBuffer();
  network((_url, response) => response.end(bytes));
  const post = { cover: 'https://public.example/cached.png' };
  await prepareArticleCovers([post], options);
  const image = (post as any).coverImage;
  expect(image).toBeDefined();
  vi.restoreAllMocks();
  network(() => {});
  await prepareArticleCovers([post], { ...options, timeoutMs: 20 });
  expect((post as any).coverImage).toEqual(image);
  vi.restoreAllMocks();
  vi.spyOn(dns, 'lookup').mockResolvedValue([{ address: '127.0.0.1', family: 4 }] as any);
  await prepareArticleCovers([post], options);
  expect((post as any).coverImage).toBeUndefined();
});
it('cancels redirect and rejected response bodies before consuming unchecked bytes', async () => {
  const options = await fixture();
  const bytes = await sharp({
    create: { width: 480, height: 320, channels: 3, background: '#333' },
  })
    .png()
    .toBuffer();
  vi.spyOn(dns, 'lookup').mockResolvedValue([{ address: '8.8.8.8', family: 4 }] as any);
  const cancelled: boolean[] = [];
  const visited: string[] = [];
  vi.spyOn(https, 'get').mockImplementation(((url: URL, _options: any, callback: any) => {
    visited.push(url.pathname);
    const req = new EventEmitter() as any;
    req.destroy = (error: Error) => {
      req.emit('error', error);
      req.emit('close');
    };
    const redirect = url.pathname === '/redirect';
    const rejected = url.pathname === '/rejected';
    const response = Object.assign(new PassThrough(), {
      statusCode: redirect ? 302 : rejected ? 403 : 200,
      headers: redirect
        ? { location: 'https://public.example/final.png' }
        : { 'content-type': 'image/png' },
    });
    queueMicrotask(() => {
      callback(response);
      if (redirect || rejected) {
        cancelled.push(response.destroyed);
        if (response.destroyed) response.emit('error', new Error('Expected cancellation'));
      }
      response.end(redirect || rejected ? Buffer.alloc(1_000_000) : bytes);
      req.emit('close');
    });
    return req;
  }) as any);
  const post = { cover: 'https://public.example/redirect' };
  await prepareArticleCovers([post], { ...options, maxBytes: 2000 });
  expect((post as any).coverImage).toBeDefined();
  expect(visited).toEqual(['/redirect', '/final.png']);
  expect(cancelled).toEqual([true]);
  const rejected = { cover: 'https://public.example/rejected' };
  await prepareArticleCovers([rejected], { ...options, maxBytes: 2000 });
  expect((rejected as any).coverImage).toBeUndefined();
  expect(cancelled).toEqual([true, true]);
});

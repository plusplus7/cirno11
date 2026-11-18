import { createHmac } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import {
  createSessionToken,
  csrfTokenFor,
  isValidSessionToken,
  requireOwnerMutation,
} from '../src/server/auth/session';
import { validateProductionConfig, type AppConfig } from '../src/server/config/env';
import { LoginThrottle } from '../src/server/routes/adminRoutes';
import { applySecurityHeaders, createApp } from '../src/server/app';

const config: AppConfig = {
  port: 0,
  adminPassword: 'a-secure-password',
  sessionSecret: 'a-very-long-secret-value-for-testing-only',
  githubBranch: 'main',
  contentRoot: 'content',
  localMediaRoot: 'media',
  publicMediaBaseUrl: '/media',
  distRoot: 'dist',
  releasesRoot: 'releases',
  currentReleasePath: 'current',
  publicBaseUrl: 'https://preview.example.com',
  sessionTtlMs: 1000,
};

function responseMock() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  } as Response & { statusCode: number; body: unknown };
}

describe('owner access security', () => {
  it('expires sessions and rejects malformed signatures', () => {
    const token = createSessionToken(config, 1000);
    expect(isValidSessionToken(token, config, 1500)).toBe(true);
    expect(isValidSessionToken(token, config, 2001)).toBe(false);
    expect(isValidSessionToken(`${token}bad`, config, 1500)).toBe(false);
  });

  it('requires trusted origin and CSRF proof for mutations', () => {
    const token = createSessionToken(config);
    const middleware = requireOwnerMutation(config);
    const response = responseMock();
    let called = false;
    const headers: Record<string, string> = {
      cookie: `cirno11_session=${token}`,
      origin: 'https://evil.example',
    };
    const request = {
      method: 'POST',
      headers,
      header(name: string) {
        return headers[name.toLowerCase()];
      },
    } as unknown as Request;
    middleware(request, response, (() => {
      called = true;
    }) as NextFunction);
    expect(response.statusCode).toBe(403);
    expect(called).toBe(false);
    headers.origin = 'https://preview.example.com';
    headers['x-csrf-token'] = csrfTokenFor(token, config);
    middleware(request, responseMock(), (() => {
      called = true;
    }) as NextFunction);
    expect(called).toBe(true);
  });

  it('rejects default production secrets', () => {
    expect(() =>
      validateProductionConfig(
        { ...config, adminPassword: 'change-me', sessionSecret: 'dev-session-secret' },
        'production',
      ),
    ).toThrow('Invalid production configuration');
  });

  it('throttles repeated failures and resets after the bounded window', () => {
    const throttle = new LoginThrottle(2, 1000);
    throttle.fail('client', 100);
    expect(throttle.retryAfterSeconds('client', 200)).toBe(0);
    throttle.fail('client', 200);
    expect(throttle.retryAfterSeconds('client', 300)).toBe(1);
    expect(throttle.retryAfterSeconds('client', 1300)).toBe(0);
    throttle.fail('client', 1400);
    throttle.reset('client');
    expect(throttle.retryAfterSeconds('client', 1401)).toBe(0);
  });

  it('applies framing, sniffing, referrer, and content policies', () => {
    const headers = new Map<string, string>();
    const response = {
      setHeader(name: string, value: string) {
        headers.set(name, value);
      },
    } as unknown as Response;
    let next = false;
    applySecurityHeaders({} as Request, response, (() => {
      next = true;
    }) as NextFunction);
    expect(headers.get('X-Frame-Options')).toBe('DENY');
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('Content-Security-Policy')).toContain("default-src 'self'");
    expect(next).toBe(true);
  });

  it('trusts forwarded client addresses only from the local reverse proxy', () => {
    const app = createApp(config, {} as never, {} as never, {} as never);
    const trustProxy = app.get('trust proxy fn') as (address: string, index: number) => boolean;

    expect(trustProxy('127.0.0.1', 0)).toBe(true);
    expect(trustProxy('::1', 0)).toBe(true);
    expect(trustProxy('203.0.113.8', 0)).toBe(false);
  });
});

it('checks authorization and login throttling before parsing and bounds login JSON', async () => {
  const app = createApp(config, {} as never, {} as never, {} as never);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = (route: string, body: string, headers = {}) =>
    fetch(base + '/api/' + route, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body,
    });
  try {
    expect((await post('posts', '{')).status).toBe(401);
    const { gzipSync } = await import('node:zlib');
    const compressed = await fetch(base + '/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-encoding': 'gzip' },
      body: new Uint8Array(gzipSync('{}')),
    });
    expect(compressed.status).toBe(415);
    expect((await post('login', '{}', { 'content-type': 'text/plain' })).status).toBe(415);
    expect((await post('login', JSON.stringify({ password: 'x'.repeat(4096) }))).status).toBe(413);
    expect((await post('login', '{')).status).toBe(400);
    const session = await post('login', JSON.stringify({ password: config.adminPassword }));
    expect(session.status).toBe(200);
    const cookie = session.headers.get('set-cookie')!.split(';')[0]!;
    expect((await post('posts', '{', { cookie })).status).toBe(403);
    const { data } = await session.json();
    const response = await post('preview/markdown', '{"markdown":"**Works**"}', {
      cookie,
      'x-csrf-token': data.csrfToken,
    });
    expect((await response.json()).data.html).toContain('<strong>Works</strong>');
    for (let i = 0; i < 5; i++) {
      expect((await post('login', '{"password":"wrong"}')).status).toBe(401);
    }
    const throttled = await post('login', '{');
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get('retry-after')).toBeTruthy();
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

it('revokes browser sessions on logout and rejects pre-restart sessions', async () => {
  const activeConfig = { ...config, sessionTtlMs: 60_000 };
  const makeApp = (settings: AppConfig) =>
    createApp(settings, {} as never, {} as never, {} as never);
  const server = makeApp(activeConfig).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/`;
  const login = async () => {
    const response = await fetch(base + 'login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: activeConfig.adminPassword }),
    });
    expect(response.status).toBe(200);
    const cookie = response.headers.get('set-cookie')!.split(';')[0]!;
    return { cookie, csrf: (await response.json()).data.csrfToken as string };
  };
  try {
    const legacyPayload = Buffer.from(
      JSON.stringify({
        owner: true,
        issuedAt: Date.now(),
        expiresAt: Date.now() + 60_000,
      }),
    ).toString('base64url');
    const legacySignature = createHmac('sha256', activeConfig.sessionSecret)
      .update(legacyPayload)
      .digest('hex');
    const legacy = await fetch(base + 'session', {
      headers: { cookie: `cirno11_session=${legacyPayload}.${legacySignature}` },
    });
    expect((await legacy.json()).data.authenticated).toBe(false);
    const first = await login();
    const second = await login();
    expect(second.cookie).not.toBe(first.cookie);
    const logout = await fetch(base + 'logout', {
      method: 'POST',
      headers: { cookie: first.cookie, 'x-csrf-token': first.csrf },
    });
    expect(logout.status).toBe(200);
    expect(logout.headers.get('set-cookie')).toContain('cirno11_session=;');
    const session = (cookie: string) =>
      fetch(base + 'session', { headers: { cookie } }).then((response) => response.json());
    expect((await session(first.cookie)).data.authenticated).toBe(false);
    expect((await session(second.cookie)).data.authenticated).toBe(true);
    expect(
      isValidSessionToken(second.cookie.slice('cirno11_session='.length), { ...activeConfig }),
    ).toBe(false);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

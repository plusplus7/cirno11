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

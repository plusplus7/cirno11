import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { AppConfig } from '../config/env';

const cookieName = 'cirno11_session';
const defaultSessionTtlMs = 8 * 60 * 60 * 1000;

function sign(value: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {};
  return Object.fromEntries(
    header.split(';').map((cookie) => {
      const [key, ...value] = cookie.trim().split('=');
      return [key, decodeURIComponent(value.join('='))];
    }),
  );
}

export function createSessionToken(config: AppConfig, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ owner: true, issuedAt: now, expiresAt: now + (config.sessionTtlMs ?? defaultSessionTtlMs) }), 'utf8').toString('base64url');
  return `${payload}.${sign(payload, config.sessionSecret)}`;
}

export function isValidSessionToken(token: string | undefined, config: AppConfig, now = Date.now()): boolean {
  if (!token) return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  const expected = Buffer.from(sign(payload, config.sessionSecret));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
    return decoded.owner === true && typeof decoded.expiresAt === 'number' && decoded.expiresAt > now;
  } catch {
    return false;
  }
}

export function setSessionCookie(response: Response, token: string, config?: AppConfig): void {
  response.cookie(cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: config?.sessionTtlMs ?? defaultSessionTtlMs,
  });
}

export function clearSessionCookie(response: Response): void {
  response.clearCookie(cookieName, { path: '/' });
}

export function requireOwner(config: AppConfig) {
  return (request: Request, response: Response, next: NextFunction) => {
    const token = parseCookies(request.headers.cookie)[cookieName];
    if (!isValidSessionToken(token, config)) {
      response.status(401).json({ ok: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });
      return;
    }

    next();
  };
}

export function hasOwnerSession(request: Request, config: AppConfig): boolean {
  return isValidSessionToken(parseCookies(request.headers.cookie)[cookieName], config);
}

export function ownerSessionToken(request: Request): string | undefined {
  return parseCookies(request.headers.cookie)[cookieName];
}

export function csrfTokenFor(sessionToken: string, config: AppConfig): string {
  return sign(`csrf:${sessionToken}`, config.sessionSecret);
}

export function requireOwnerMutation(config: AppConfig) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) { next(); return; }
    const token = ownerSessionToken(request);
    const csrf = request.header('x-csrf-token');
    const origin = request.header('origin');
    let trustedOrigin: string;
    try { trustedOrigin = new URL(config.publicBaseUrl).origin; } catch { trustedOrigin = ''; }
    if (!token || csrf !== csrfTokenFor(token, config) || (origin && origin !== trustedOrigin)) {
      response.status(403).json({ ok: false, error: { code: 'CSRF_REJECTED', message: 'Trusted origin and CSRF token required' } });
      return;
    }
    next();
  };
}

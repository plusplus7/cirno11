import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { AppConfig } from '../config/env';

const cookieName = 'cirno11_session';
const defaultSessionTtlMs = 8 * 60 * 60 * 1000;

function sign(value: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

const maxActiveSessions = 256;
const sessionsByConfig = new WeakMap<AppConfig, Map<string, number>>();

export function createSessionToken(config: AppConfig, now = Date.now()): string {
  let sessions = sessionsByConfig.get(config);
  if (!sessions) {
    sessions = new Map();
    sessionsByConfig.set(config, sessions);
  }
  for (const [token, expiry] of sessions) {
    if (expiry <= now) sessions.delete(token);
  }
  if (sessions.size >= maxActiveSessions) {
    const oldest = sessions.keys().next();
    if (!oldest.done) sessions.delete(oldest.value);
  }

  const id = crypto.randomBytes(32).toString('base64url');
  const token = `v2.${id}.${sign(id, config.sessionSecret)}`;
  sessions.set(token, now + (config.sessionTtlMs ?? defaultSessionTtlMs));
  return token;
}

export function isValidSessionToken(token: string | undefined, config: AppConfig, now = Date.now()): boolean {
  if (!token) return false;
  const sessions = sessionsByConfig.get(config);
  const expiry = sessions?.get(token);
  if (expiry === undefined) return false;
  if (expiry > now) return true;
  sessions?.delete(token);
  return false;
}

export function revokeSessionToken(token: string | undefined, config: AppConfig): void {
  if (token) sessionsByConfig.get(config)?.delete(token);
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
    const token = ownerSessionToken(request);
    if (!isValidSessionToken(token, config)) {
      response.status(401).json({ ok: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });
      return;
    }

    next();
  };
}

export function hasOwnerSession(request: Request, config: AppConfig): boolean {
  return isValidSessionToken(ownerSessionToken(request), config);
}

export function ownerSessionToken(request: Request): string | undefined {
  for (const part of request.headers.cookie?.split(';') ?? []) {
    const cookie = part.trim();
    if (cookie.startsWith(`${cookieName}=`)) {
      return cookie.slice(cookieName.length + 1);
    }
  }
  return undefined;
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

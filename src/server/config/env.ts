import 'dotenv/config';
import path from 'node:path';
import process from 'node:process';
import { readPrivateConfigFile } from '../../shared/privateConfig';

export interface AppConfig {
  port: number;
  adminPassword: string;
  sessionSecret: string;
  githubOwner?: string;
  githubRepo?: string;
  githubBranch: string;
  githubToken?: string;
  contentRoot: string;
  localMediaRoot: string;
  publicMediaBaseUrl: string;
  distRoot: string;
  releasesRoot: string;
  currentReleasePath: string;
  publicBaseUrl: string;
  sessionTtlMs?: number;
  releaseRetention?: number;
  publishLogMaxBytes?: number;
  trafficDiagnosticsRoot?: string;
  guestbookPort?: number;
  guestbookServiceKey?: string;
}

export function loadConfig(): AppConfig {
  const root = process.cwd();
  if (process.env.NODE_ENV === 'production' && process.env.GUESTBOOK_SERVICE_KEY)
    throw new Error('Production guestbook bridge key must not be supplied through environment variables');
  const guestbookServiceKey = process.env.GUESTBOOK_SERVICE_KEY_FILE
    ? readPrivateConfigFile(process.env.GUESTBOOK_SERVICE_KEY_FILE, 256).trim()
    : process.env.GUESTBOOK_SERVICE_KEY;
  if (process.env.GUESTBOOK_SERVICE_KEY_FILE && (!guestbookServiceKey || guestbookServiceKey.length < 32 || /[\u0000-\u001f\u007f]/.test(guestbookServiceKey)))
    throw new Error('Invalid private guestbook bridge key');

  const config: AppConfig = {
    port: Number(process.env.PORT ?? 4000),
    adminPassword: process.env.ADMIN_PASSWORD ?? 'change-me',
    sessionSecret: process.env.SESSION_SECRET ?? 'dev-session-secret',
    githubOwner: process.env.GITHUB_OWNER,
    githubRepo: process.env.GITHUB_REPO,
    githubBranch: process.env.GITHUB_BRANCH ?? 'main',
    githubToken: process.env.GITHUB_TOKEN,
    contentRoot: process.env.CONTENT_ROOT ?? path.join(root, 'content'),
    localMediaRoot: process.env.LOCAL_MEDIA_ROOT ?? path.join(root, 'media'),
    publicMediaBaseUrl: process.env.PUBLIC_MEDIA_BASE_URL ?? '/media',
    distRoot: process.env.DIST_ROOT ?? path.join(root, 'dist'),
    releasesRoot: process.env.RELEASES_ROOT ?? path.join(root, 'releases'),
    currentReleasePath: process.env.CURRENT_RELEASE_PATH ?? path.join(root, 'current'),
    publicBaseUrl: process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000',
    sessionTtlMs: Number(process.env.SESSION_TTL_HOURS ?? 8) * 60 * 60 * 1000,
    releaseRetention: Number(process.env.RELEASE_RETENTION ?? 5),
    publishLogMaxBytes: Number(process.env.PUBLISH_LOG_MAX_BYTES ?? 64 * 1024),
    trafficDiagnosticsRoot: process.env.TRAFFIC_DIAGNOSTICS_ROOT || undefined,
    guestbookPort: Number(process.env.GUESTBOOK_PORT || 4001),
    guestbookServiceKey,
  };
  validateProductionConfig(config);
  return config;
}

export function validateProductionConfig(config: AppConfig, nodeEnv = process.env.NODE_ENV): void {
  if (nodeEnv !== 'production') return;
  const errors: string[] = [];
  if (config.adminPassword === 'change-me' || config.adminPassword.length < 12) errors.push('ADMIN_PASSWORD must be non-default and at least 12 characters');
  if (config.sessionSecret === 'dev-session-secret' || config.sessionSecret.length < 32) errors.push('SESSION_SECRET must be non-default and at least 32 characters');
  if (errors.length) throw new Error(`Invalid production configuration: ${errors.join('; ')}`);
}

export function isGitHubConfigured(config: AppConfig): boolean {
  return Boolean(config.githubOwner && config.githubRepo && config.githubToken);
}

import { afterEach, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadGuestbookConfig } from '../src/guestbook/validation';
import { loadConfig } from '../src/server/config/env';

const roots: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-private-config-'));
  roots.push(root);
  const values = {
    GUESTBOOK_PORT: '0',
    GUESTBOOK_DATA_ROOT: path.join(root, 'data'),
    GUESTBOOK_CURRENT_RELEASE: path.join(root, 'current'),
    GUESTBOOK_PUBLIC_ORIGIN: 'https://plusplus7.com',
    TURNSTILE_HOSTNAME: 'plusplus7.com',
    TURNSTILE_SITE_KEY: 'public-site-key',
    TURNSTILE_SECRET_KEY: 'fake-turnstile-marker-'.repeat(2),
    GUESTBOOK_SERVICE_KEY: 's'.repeat(40),
    GUESTBOOK_IP_KEY: 'i'.repeat(40),
  };
  const file = path.join(root, 'config.json');
  fs.writeFileSync(file, JSON.stringify(values), { mode: 0o600 });
  return { root, values, file, env: { NODE_ENV: 'production', GUESTBOOK_CONFIG_FILE: file } };
}
it('loads production secrets into config without placing them in parent or child environment', () => {
  const f = fixture(),
    config = loadGuestbookConfig(f.env);
  expect(config.secret).toBe(f.values.TURNSTILE_SECRET_KEY);
  expect(config.serviceKey).toBe(f.values.GUESTBOOK_SERVICE_KEY);
  expect(f.env).toEqual({ NODE_ENV: 'production', GUESTBOOK_CONFIG_FILE: f.file });
  const script = `import {loadGuestbookConfig} from './src/guestbook/validation.ts';import {execFileSync} from 'node:child_process';const c=loadGuestbookConfig();if(!c.secret)throw Error('missing');const text=execFileSync(process.execPath,['-e','console.log(JSON.stringify(process.env))'],{encoding:'utf8'});for(const value of [c.secret,c.serviceKey,c.ipKey])if(text.includes(value))throw Error('child inherited secret');console.log('private config loaded; child environment clean')`;
  expect(
    execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
      env: { PATH: process.env.PATH, ...f.env },
      encoding: 'utf8',
    }),
  ).toContain('child environment clean');
});
it('fails closed on production secret environments and missing or unsafe config files', () => {
  const f = fixture();
  expect(() => loadGuestbookConfig({ ...f.values, NODE_ENV: 'production' })).toThrow(
    /environment/i,
  );
  expect(() => loadGuestbookConfig({ ...f.env, GITHUB_TOKEN: 'inherited-owner-marker' })).toThrow(
    /environment/i,
  );
  expect(() => loadGuestbookConfig({ NODE_ENV: 'production' })).toThrow(/configuration/i);
  fs.chmodSync(f.file, 0o644);
  expect(() => loadGuestbookConfig(f.env)).toThrow(/private/i);
  fs.chmodSync(f.file, 0o600);
  const link = path.join(f.root, 'link');
  fs.symlinkSync(f.file, link);
  expect(() => loadGuestbookConfig({ ...f.env, GUESTBOOK_CONFIG_FILE: link })).toThrow();
  fs.writeFileSync(f.file, JSON.stringify({ ...f.values, NODE_ENV: 'development' }));
  expect(() => loadGuestbookConfig(f.env)).toThrow(/configuration/i);
});
it('loads only the owner bridge key from its separate private file without env mutation', () => {
  const f = fixture(),
    file = path.join(f.root, 'owner-key');
  fs.writeFileSync(file, 'b'.repeat(64) + '\n', { mode: 0o600 });
  vi.stubEnv('GUESTBOOK_SERVICE_KEY', undefined);
  vi.stubEnv('GUESTBOOK_SERVICE_KEY_FILE', file);
  expect(loadConfig().guestbookServiceKey).toBe('b'.repeat(64));
  expect(process.env.GUESTBOOK_SERVICE_KEY).toBeUndefined();
  fs.chmodSync(file, 0o644);
  expect(() => loadConfig()).toThrow(/private/i);
});
it('refuses a production owner bridge key in the process environment', () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('ADMIN_PASSWORD', 'strong-owner-password');
  vi.stubEnv('SESSION_SECRET', 's'.repeat(48));
  vi.stubEnv('GUESTBOOK_SERVICE_KEY', 'b'.repeat(64));
  expect(() => loadConfig()).toThrow(/environment/i);
});
it('rejects non-regular private files without waiting for a FIFO writer', () => {
  const f = fixture(),
    fifo = path.join(f.root, 'not-a-config');
  execFileSync('mkfifo', [fifo]);
  const script = `import {readPrivateConfigFile} from './src/shared/privateConfig.ts';try{readPrivateConfigFile(process.argv[1],64);process.exit(2)}catch{process.exit(0)}`;
  expect(() =>
    execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script, fifo], {
      timeout: 1000,
      killSignal: 'SIGKILL',
      stdio: 'ignore',
    }),
  ).not.toThrow();
});

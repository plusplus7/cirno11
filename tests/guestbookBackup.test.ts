import { expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import { GuestbookStore } from '../src/guestbook/store';

const run = promisify(execFile);
const completed = (directory: string) =>
  fs.readdirSync(directory).filter((n) => /^guestbook-\d+\.sqlite$/.test(n));
const backup = (data: string, directory: string) =>
  run(process.execPath, ['--import', 'tsx', 'scripts/guestbook-backup.ts', data, directory]);

it('never publishes an interrupted backup or counts it against three completed snapshots', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-atomic-backup-'));
  const data = path.join(root, 'data'),
    directory = path.join(root, 'backups');
  const live = new GuestbookStore(data);
  fs.mkdirSync(directory);
  const db = new Database(path.join(data, 'guestbook.sqlite'));
  db.exec('CREATE TABLE padding(value BLOB); INSERT INTO padding VALUES(zeroblob(16777216))');
  db.close();
  try {
    for (let n = 1; n <= 3; n++)
      await live.backup(path.join(directory, `guestbook-${Date.now() - 10000 + n}.sqlite`));
    const before = completed(directory).sort();
    const child = spawn(
      process.execPath,
      ['--import', 'tsx', 'scripts/guestbook-backup.ts', data, directory],
      { stdio: 'ignore' },
    );
    let interruptedFile: string | undefined;
    const watcher = fs.watch(directory, (_event, name) => {
      if (
        name &&
        !before.includes(String(name)) &&
        (/\.pending$/.test(String(name)) || /^guestbook-\d+\.sqlite$/.test(String(name)))
      ) {
        interruptedFile = String(name);
        child.kill('SIGKILL');
      }
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
    const signal = await new Promise<NodeJS.Signals | null>((resolve) =>
      child.once('exit', (_code, signal) => resolve(signal)),
    );
    clearTimeout(timer);
    watcher.close();
    expect(signal).toBe('SIGKILL');
    expect(interruptedFile).toBeDefined();
    expect(completed(directory).sort()).toEqual(before);
    await backup(data, directory);
    expect(completed(directory)).toHaveLength(3);
    expect(fs.readdirSync(directory).filter((n) => n.includes('.pending'))).toEqual([]);
    for (const name of completed(directory)) {
      const snapshot = new Database(path.join(directory, name), { readonly: true });
      try {
        expect(snapshot.pragma('integrity_check', { simple: true })).toBe('ok');
        expect(snapshot.pragma('foreign_key_check')).toEqual([]);
        expect(snapshot.prepare('SELECT length(value) AS size FROM padding').get()).toEqual({
          size: 16777216,
        });
      } finally {
        snapshot.close();
      }
    }
  } finally {
    live.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}, 20000);

it('refuses overlapping backup and restore while a kernel snapshot lock is held', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-locked-backup-'));
  const data = path.join(root, 'data'),
    directory = path.join(root, 'backups');
  const live = new GuestbookStore(data);
  fs.mkdirSync(directory);
  const snapshot = path.join(directory, 'guestbook-1.sqlite');
  await live.backup(snapshot);
  const fd = fs.openSync(path.join(directory, '.guestbook-snapshot.lock'), 'a+', 0o600);
  // The inherited descriptor shares the parent's open file description: the
  // kernel lock survives this short Python process, and dies with the parent fd.
  execFileSync('python3', ['-c', 'import fcntl; fcntl.flock(3, fcntl.LOCK_EX | fcntl.LOCK_NB)'], {
    stdio: ['ignore', 'ignore', 'pipe', fd],
  });
  try {
    await expect(backup(data, directory)).rejects.toThrow(/Snapshot lock unavailable/);
    await expect(
      run(process.execPath, [
        '--import',
        'tsx',
        'scripts/guestbook-restore.ts',
        snapshot,
        path.join(root, 'restored'),
      ]),
    ).rejects.toThrow(/Snapshot lock unavailable/);
    expect(completed(directory)).toEqual(['guestbook-1.sqlite']);
  } finally {
    fs.closeSync(fd);
    live.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

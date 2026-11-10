import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import Database from 'better-sqlite3';
import { GuestbookStore } from './store';

/** Keep the POSIX lock on our own descriptor, including across SIGKILL. Python
 * only performs flock on the inherited descriptor; it exits before any DB work.
 * -I prevents loading Python code from the working directory or environment. */
export async function withSnapshotLock<T>(directory: string, operation: () => Promise<T> | T): Promise<T> {
  const info = await fs.lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink() || info.uid !== process.getuid?.())
    throw new Error('Snapshot directory must belong to the current user');
  await fs.chmod(directory, 0o700);
  const lock = await fs.open(path.join(directory, '.guestbook-snapshot.lock'), constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW, 0o600);
  try {
    const metadata = await lock.stat();
    if (!metadata.isFile() || metadata.uid !== process.getuid?.()) throw new Error('Unsafe snapshot lock');
    await lock.chmod(0o600);
    try {
      execFileSync('python3', ['-I', '-c', 'import fcntl; fcntl.flock(3, fcntl.LOCK_EX | fcntl.LOCK_NB)'], {
        stdio: ['ignore', 'ignore', 'pipe', lock.fd], timeout: 5000,
      });
    } catch { throw new Error('Snapshot lock unavailable; another backup or restore may be active'); }
    return await operation();
  } finally { await lock.close(); }
}

async function syncDirectory(directory: string) {
  const handle = await fs.open(directory, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}

export async function createConsistentBackup(root: string, directory: string) {
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  return withSnapshotLock(directory, async () => {
    // Only our abandoned temporary files are removed, while holding the same
    // kernel lock used by both backup and restore. Never follow their links.
    for (const name of await fs.readdir(directory)) {
      if (/^\.guestbook-\d+-[\da-f-]{36}\.pending(?:-(?:wal|shm|journal))?$/.test(name)) {
        const file = path.join(directory, name), info = await fs.lstat(file);
        if (info.isFile() || info.isSymbolicLink()) await fs.unlink(file);
      }
    }
    const space = await fs.statfs(directory);
    if (Number(space.bavail) * Number(space.bsize) < 640 * 1024 * 1024)
      throw new Error('Insufficient backup space: reserve plus full database snapshot required');
    const previous = (await fs.readdir(directory)).filter(n => /^guestbook-\d+\.sqlite$/.test(n));
    const stampOf = (name: string) => BigInt(name.slice(10, -7));
    previous.sort((a, b) => stampOf(a) < stampOf(b) ? -1 : stampOf(a) > stampOf(b) ? 1 : 0);
    let stamp = BigInt(Date.now());
    if (previous.length && stamp <= stampOf(previous.at(-1)!)) stamp = stampOf(previous.at(-1)!) + 1n;
    const pending = path.join(directory, `.guestbook-${stamp}-${randomUUID()}.pending`);
    const final = path.join(directory, `guestbook-${stamp}.sqlite`);
    const store = new GuestbookStore(root, { minFreeBytes: 512 * 1024 * 1024 });
    try {
      await store.backup(pending);
      // The backup inherits WAL mode. Finalize this private copy as a standalone
      // file before readonly checks, so no WAL/SHM sidecars need publication.
      const finalize = new Database(pending, { fileMustExist: true });
      try { finalize.pragma('journal_mode=DELETE'); } finally { finalize.close(); }
      const check = new Database(pending, { readonly: true, fileMustExist: true });
      try {
        if (check.pragma('integrity_check', { simple: true }) !== 'ok' || (check.pragma('foreign_key_check') as unknown[]).length)
          throw new Error('Backup integrity verification failed');
      } finally { check.close(); }
      const handle = await fs.open(pending, 'r');
      try { await handle.sync(); } finally { await handle.close(); }
      await fs.rename(pending, final);
      await syncDirectory(directory);
      for (const old of previous.slice(0, -2)) await fs.unlink(path.join(directory, old));
      await syncDirectory(directory);
      return final;
    } finally {
      store.close();
      await fs.rm(pending, { force: true });
    }
  });
}

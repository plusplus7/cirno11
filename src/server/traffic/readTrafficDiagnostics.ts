import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { parseTrafficSnapshot, parseTrafficStatus, type TrafficDiagnostics } from '../../shared/trafficDiagnostics';

async function readPrivateFile(filename: string, max: number): Promise<unknown> {
  const file = await fs.open(filename, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > max) throw new Error('invalid');
    // Read at most max+1 bytes even if an unexpected writer grows the file after stat.
    const bytes = Buffer.alloc(Math.min(stat.size + 1, max + 1));
    let length = 0;
    while (length < bytes.length) {
      const read = await file.read(bytes, length, bytes.length - length, null);
      if (!read.bytesRead) break;
      length += read.bytesRead;
    }
    if (length > stat.size || length > max) throw new Error('invalid');
    return JSON.parse(bytes.subarray(0, length).toString('utf8'));
  } finally { await file.close(); }
}

export async function readTrafficDiagnostics(root: string | undefined, now = Date.now(), publicRoots: string[] = []): Promise<TrafficDiagnostics> {
  const result: TrafficDiagnostics = { availability: root ? 'missing' : 'disabled', stale: false, snapshot: null, lastAttempt: null };
  if (!root) return result;
  try {
    const resolve = async (directory: string) => {
      try { return await fs.realpath(directory); }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return path.resolve(directory); throw error; }
    };
    const privateRoot = await resolve(root);
    for (const directory of publicRoots) {
      const relative = path.relative(await resolve(directory), privateRoot);
      if (!relative || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))) {
        return { ...result, availability: 'invalid' };
      }
    }
  } catch { return { ...result, availability: 'unavailable' }; }
  // The producer replaces snapshot before status. Retry an unpaired generation
  // once, then use timestamps only to identify a genuinely later failed run.
  for (let attempt = 0; attempt < 2; attempt++) {
    result.availability = 'missing'; result.lastAttempt = null; result.snapshot = null;
    try {
      result.snapshot = parseTrafficSnapshot(await readPrivateFile(path.join(root, 'snapshot.json'), 5 * 1024 * 1024));
      if (Date.parse(result.snapshot.generatedAt) > now) throw new Error('invalid');
      result.availability = 'ready';
      result.stale = now - Date.parse(result.snapshot.generatedAt) > 2 * 60 * 60 * 1000;
    } catch (error) {
      result.snapshot = null;
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') result.availability = code === 'EACCES' || code === 'EPERM' ? 'unavailable' : 'invalid';
    }
    try {
      result.lastAttempt = parseTrafficStatus(await readPrivateFile(path.join(root, 'status.json'), 4096));
      if (Date.parse(result.lastAttempt.attemptedAt) > now) throw new Error('invalid');
    } catch (error) {
      result.lastAttempt = null;
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') result.availability = 'invalid';
    }
    const { snapshot, lastAttempt } = result;
    if (!snapshot || !lastAttempt || snapshot.generationId === lastAttempt.generationId) break;
    if (attempt === 0) continue;
    if (Date.parse(lastAttempt.attemptedAt) <= Date.parse(snapshot.generatedAt)) result.lastAttempt = null;
    else if (lastAttempt.outcome === 'success') {
      result.lastAttempt = null; result.availability = 'invalid';
    }
  }
  return result;
}

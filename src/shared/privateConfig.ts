import fs from 'node:fs';

/** Read a bounded private regular file without following a final symlink. The
 * operator owns production files as root; private files owned by the current
 * user also support development and isolated runtime checks. */
export function readPrivateConfigFile(file: string, maximumBytes: number): string {
  const descriptor = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const info = fs.fstatSync(descriptor);
    if (!info.isFile() || ![0, process.getuid?.()].includes(info.uid) || (info.mode & 0o137) || info.size > maximumBytes)
      throw new Error('Unsafe private configuration file');
    const buffer = Buffer.alloc(maximumBytes + 1);
    let length = 0;
    while (length < buffer.length) {
      const read = fs.readSync(descriptor, buffer, length, buffer.length - length, length);
      if (!read) break;
      length += read;
    }
    if (length > maximumBytes) throw new Error('Private configuration file exceeds budget');
    return buffer.toString('utf8', 0, length);
  } finally { fs.closeSync(descriptor); }
}

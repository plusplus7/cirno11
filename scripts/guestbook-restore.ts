import { GuestbookStore } from '../src/guestbook/store';
import path from 'node:path';
import { withSnapshotLock } from '../src/guestbook/snapshots';
const [source, destination] = process.argv.slice(2);
if (!source || !destination)
  throw new Error('Usage: guestbook:restore <backup-file> <new-data-root>');
process.umask(0o077);
await withSnapshotLock(path.dirname(source), () => GuestbookStore.restore(source, destination));
console.log('Isolated restore integrity verified');

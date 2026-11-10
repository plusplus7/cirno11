import { createConsistentBackup } from "../src/guestbook/snapshots";
const [root, directory] = process.argv.slice(2);
if (!root || !directory)
  throw new Error("Usage: guestbook:backup <data-root> <backup-dir>");
process.umask(0o077);
await createConsistentBackup(root, directory);
console.log("Consistent backup completed");

import fs from 'node:fs/promises';
import { loadConfig } from '../src/server/config/env';
import { createContentStore } from '../src/server/content';
import { labRevision } from '../src/server/content/labRevision';
import type { LabTool } from '../src/shared/types';

// Dry run by default. Apply once to the configured content source before publishing.
const store = createContentStore(loadConfig());
const tools = await store.listLabTools();
const legacyUrl = 'http://plusplus7.com:8080/mysterious_space/';
const target = '/lab/mysterious_space/';
const matches = tools.filter((tool) => tool.kind === 'external' && tool.url === legacyUrl);
if (matches.length > 1) throw new Error('Multiple legacy game entries; inspect before migrating');
if (!matches.length) {
  if (!tools.some((tool) => tool.kind === 'internal' && tool.route === target)) {
    throw new Error('Game entry not found in the configured content source');
  }
  console.log('Game entry already migrated');
} else {
  const migrated = tools.map((tool): LabTool => {
    if (tool !== matches[0] || tool.kind !== 'external') return tool;
    const { url: _url, kind: _kind, ...metadata } = tool;
    return { ...metadata, kind: 'internal', route: target };
  });
  console.log(`Migrate Lab entry ${matches[0].id} to ${target}`);
  if (process.argv.includes('--apply')) {
    const backupPath = process.env.LAB_MIGRATION_BACKUP;
    if (!backupPath)
      throw new Error('Set LAB_MIGRATION_BACKUP to a new backup file before applying');
    await fs.writeFile(backupPath, `${JSON.stringify(tools, null, 2)}\n`, {
      flag: 'wx',
      mode: 0o600,
    });
    await store.saveLabTools(migrated, labRevision(tools));
    console.log('Saved migrated Lab entry; original metadata backed up');
  } else {
    console.log('Dry run only; pass --apply with LAB_MIGRATION_BACKUP to save');
  }
}

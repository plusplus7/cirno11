import { expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

it('never labels an unthrottled preparation pair as a matching controlled environment', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'frontend-compare-'));
  try {
    const row = { js: { raw: 1, gzip: 21 }, css: { raw: 0, gzip: 0 } };
    const inventory = path.join(root, 'inventory.json');
    await fs.writeFile(inventory, JSON.stringify({ entries: { index: row }, async: row }));
    for (const variant of ['baseline', 'candidate']) {
      const dir = path.join(root, variant);
      await fs.mkdir(dir);
      await fs.writeFile(
        path.join(dir, 'environment.json'),
        JSON.stringify({
          paired: true,
          pairId: 'same',
          variant,
          mode: 'preparation',
          node: 'fixture',
          chrome: 'fixture',
          profiles: {},
          network: {},
          scenarios: [],
          scriptHash: 'same',
          contentHash: 'same',
        }),
      );
      await fs.writeFile(path.join(dir, 'samples.json'), '[]');
    }
    const report = path.join(root, 'report.json');
    await promisify(execFile)(process.execPath, [
      'scripts/compare-frontend.mjs',
      inventory,
      inventory,
      path.join(root, 'baseline'),
      path.join(root, 'candidate'),
      report,
    ]).catch(() => {});
    expect(JSON.parse(await fs.readFile(report, 'utf8')).environmentPass).toBe(false);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

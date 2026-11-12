import { expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runCommands } from '../scripts/lib/qaRunner.mjs';

it('propagates child failures and does not start later commands after a failed prerequisite', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'qa-runner-')),
    marker = path.join(root, 'started');
  try {
    const result = await runCommands([
      { program: process.execPath, args: ['-e', 'process.exit(7)'] },
      {
        program: process.execPath,
        args: ['-e', `require('fs').writeFileSync(${JSON.stringify(marker)},'started')`],
      },
    ]);
    expect(result.code).toBe(7);
    expect(result.results).toHaveLength(1);
    expect(
      await fs.stat(marker).then(
        () => true,
        () => false,
      ),
    ).toBe(false);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
it('reports an unavailable executable as failure rather than a passed or skipped check', async () => {
  const result = await runCommands([{ program: '/nonexistent/cirno11-command', args: [] }]);
  expect(result.code).not.toBe(0);
  expect(result.results[0].status).toBe('unavailable');
});

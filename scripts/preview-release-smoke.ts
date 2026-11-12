import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/server/config/env';
import { PublishService, verifyRelease } from '../src/server/publish/publishService';

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cirno11-preview-release-'));
const releasesRoot = path.join(root, 'releases');
const currentReleasePath = path.join(root, 'current');
const previousId = 'preview-previous';
const previousPath = path.join(releasesRoot, previousId);
await fs.mkdir(releasesRoot, { recursive: true });
await fs.cp(path.join(process.cwd(), 'dist'), previousPath, { recursive: true });
await verifyRelease(previousPath);
await fs.writeFile(path.join(previousPath, '.verified.json'), '{}');
await fs.symlink(previousPath, currentReleasePath, 'dir');
await fs.mkdir(path.join(releasesRoot, '.publish'), { recursive: true });
await fs.writeFile(
  path.join(releasesRoot, '.publish', 'state.json'),
  JSON.stringify({
    version: 1,
    job: { id: 'baseline', state: 'succeeded' },
    activeReleaseId: previousId,
    releases: [
      { id: previousId, createdAt: new Date().toISOString(), verified: true, active: true },
    ],
  }),
);

const base = loadConfig();
const config = {
  ...base,
  distRoot: path.join(process.cwd(), 'dist'),
  releasesRoot,
  currentReleasePath,
  releaseRetention: 3,
};
const service = new PublishService(config);
await service.start();
const published = await waitForTerminal(service);
if (published.job.state !== 'succeeded')
  throw new Error(`Preview publish failed: ${published.job.error}`);
await service.rollback(previousId);
if (!(await fs.readlink(currentReleasePath)).endsWith(previousId))
  throw new Error('Preview rollback did not restore the previous release');

const failedService = new PublishService({ ...config, distRoot: path.join(root, 'missing-dist') });
await failedService.start();
const failed = await waitForTerminal(failedService);
if (failed.job.state !== 'failed') throw new Error('Induced preview build failure did not fail');
if (!(await fs.readlink(currentReleasePath)).endsWith(previousId))
  throw new Error('Failed preview publish changed the active release');

console.log(
  JSON.stringify(
    {
      root,
      publishedRelease: published.job.releaseId,
      rolledBackTo: previousId,
      inducedFailure: failed.job.error,
      activePreserved: true,
    },
    null,
    2,
  ),
);

async function waitForTerminal(service: PublishService) {
  for (let attempt = 0; attempt < 180; attempt += 1) {
    const overview = await service.overview();
    if (overview.job.state !== 'pending') return overview;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('Timed out waiting for preview publish');
}

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseTrafficSnapshot, parseTrafficStatus } from '../src/shared/trafficDiagnostics';
import { readTrafficDiagnostics } from '../src/server/traffic/readTrafficDiagnostics';
import { trafficFixture, trafficStatusFixture } from './fixtures/traffic';

const now = Date.parse('2026-11-08T14:00:00Z');
let root: string;
afterEach(async () => {
  if (root) await fs.rm(root, { recursive: true, force: true });
});

describe('traffic snapshot boundary', () => {
  it('accepts a versioned snapshot and strips unrecognized producer fields', () => {
    const fixture = trafficFixture();
    expect(parseTrafficSnapshot({ ...fixture, rawLog: 'sig=secret' })).toEqual(fixture);
  });

  it.each([
    (f: any) => {
      f.schemaVersion = 2;
    },
    (f: any) => {
      f.summary.requests = -1;
    },
    (f: any) => {
      f.panels.ips.items[0].ip = 'not-an-ip';
    },
    (f: any) => {
      f.panels.paths.items[0].path = '/?sig=private';
    },
    (f: any) => {
      f.panels.paths.items[0].path = '/%3Fsig%3Dprivate';
    },
    (f: any) => {
      f.panels.ips.limit = 1001;
    },
    (f: any) => {
      f.panels.ips.limit = 1;
    },
    (f: any) => {
      f.generatedAt = 'tomorrow';
    },
    (f: any) => {
      f.windowEnd = '2026-10-01T00:00:00Z';
    },
    (f: any) => {
      f.source.mediaLogged = true;
    },
    (f: any) => {
      f.panels.paths.items[0].avgTimeMs = Infinity;
    },
    (f: any) => {
      f.summary = { requests: 0, visitors: 0, bytes: 0, errorRequests: 0 };
      f.dataThrough = null;
    },
    (f: any) => {
      f.windowStart = '2025-01-01T00:00:00Z';
    },
    (f: any) => {
      f.panels.days.items[0].date = '2026-01-01';
    },
    (f: any) => {
      f.panels.ips.items[0].requests = 100;
    },
    (f: any) => {
      f.panels.ips.items[0].visitors = 3;
    },
    (f: any) => {
      f.panels.ips.items[1].ip = f.panels.ips.items[0].ip;
    },
    (f: any) => {
      f.panels.statuses.items.pop();
    },
  ])('rejects unsafe, incompatible or contradictory producer data %#', (change) => {
    const fixture = trafficFixture();
    change(fixture);
    expect(() => parseTrafficSnapshot(fixture)).toThrow('Invalid traffic snapshot');
  });

  it('keeps a successful empty dataset distinguishable from missing data', () => {
    const fixture = trafficFixture();
    fixture.summary = { requests: 0, visitors: 0, bytes: 0, errorRequests: 0 };
    fixture.dataThrough = null;
    for (const panel of Object.values(fixture.panels)) panel.items = [];
    expect(parseTrafficSnapshot(fixture).summary.requests).toBe(0);
  });

  it('accepts fixed safe failure reasons and rejects raw subprocess errors', () => {
    expect(parseTrafficStatus(trafficStatusFixture()).reason).toBe('memory');
    expect(() =>
      parseTrafficStatus({ ...trafficStatusFixture(), reason: 'failed /private/path?sig=secret' }),
    ).toThrow();
  });
});

describe('private snapshot read lifecycle', () => {
  async function setup() {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'traffic-read-'));
    return root;
  }
  it('distinguishes disabled, missing and a successful empty report', async () => {
    expect((await readTrafficDiagnostics(undefined, now)).availability).toBe('disabled');
    expect((await readTrafficDiagnostics(await setup(), now)).availability).toBe('missing');
    const fixture = trafficFixture();
    fixture.summary = { requests: 0, visitors: 0, bytes: 0, errorRequests: 0 };
    fixture.dataThrough = null;
    for (const panel of Object.values(fixture.panels)) panel.items = [];
    await fs.writeFile(path.join(root, 'snapshot.json'), JSON.stringify(fixture));
    expect(await readTrafficDiagnostics(root, now)).toMatchObject({
      availability: 'ready',
      stale: false,
      snapshot: { summary: { requests: 0 } },
    });
  });

  it('retains the last successful snapshot with a later failed attempt and computes staleness', async () => {
    await setup();
    await fs.writeFile(path.join(root, 'snapshot.json'), JSON.stringify(trafficFixture()));
    await fs.writeFile(path.join(root, 'status.json'), JSON.stringify(trafficStatusFixture()));
    expect(await readTrafficDiagnostics(root, now)).toMatchObject({
      availability: 'ready',
      stale: false,
      lastAttempt: { outcome: 'failed', reason: 'memory' },
    });
    expect((await readTrafficDiagnostics(root, now + 1)).stale).toBe(true);
  });

  it('rejects corrupt, oversized, symlinked and future-dated snapshots without disclosing contents', async () => {
    await setup();
    const filename = path.join(root, 'snapshot.json');
    for (const data of [
      '{"secret":"sig=private"}',
      ' '.repeat(5 * 1024 * 1024 + 1),
      JSON.stringify({ ...trafficFixture(), generatedAt: '2099-01-01T00:00:00Z' }),
    ]) {
      await fs.writeFile(filename, data);
      const result = await readTrafficDiagnostics(root, now);
      expect(result.availability).toBe('invalid');
      expect(result.snapshot).toBeNull();
      expect(JSON.stringify(result)).not.toContain('private');
    }
    await fs.rm(filename);
    await fs.symlink('/etc/hosts', filename);
    expect((await readTrafficDiagnostics(root, now)).availability).toBe('invalid');
  });

  it('refuses a report directory exposed by a public root, including a symlink alias', async () => {
    await setup();
    await fs.writeFile(path.join(root, 'snapshot.json'), JSON.stringify(trafficFixture()));
    expect((await readTrafficDiagnostics(root, now, [root])).availability).toBe('invalid');
    const alias = path.join(root, 'public-alias');
    await fs.symlink(root, alias);
    expect((await readTrafficDiagnostics(root, now, [alias])).snapshot).toBeNull();
  });

  it('does not attach an older generation failure to a newly published snapshot', async () => {
    await setup();
    await fs.writeFile(path.join(root, 'snapshot.json'), JSON.stringify(trafficFixture()));
    await fs.writeFile(
      path.join(root, 'status.json'),
      JSON.stringify({ ...trafficStatusFixture(), attemptedAt: '2026-11-08T11:00:00Z' }),
    );
    expect(await readTrafficDiagnostics(root, now)).toMatchObject({
      availability: 'ready',
      lastAttempt: null,
      snapshot: { generationId: 'fixture-1' },
    });
  });

  it('does not present a newer unpaired success as successful generation of an older report', async () => {
    await setup();
    await fs.writeFile(path.join(root, 'snapshot.json'), JSON.stringify(trafficFixture()));
    await fs.writeFile(
      path.join(root, 'status.json'),
      JSON.stringify({ ...trafficStatusFixture(), outcome: 'success', reason: null }),
    );
    expect(await readTrafficDiagnostics(root, now)).toMatchObject({
      availability: 'invalid',
      lastAttempt: null,
      snapshot: { generationId: 'fixture-1' },
    });
  });

  it('accepts matching success status even though the attempt began before report generation', async () => {
    await setup();
    await fs.writeFile(path.join(root, 'snapshot.json'), JSON.stringify(trafficFixture()));
    await fs.writeFile(
      path.join(root, 'status.json'),
      JSON.stringify({
        ...trafficStatusFixture(),
        generationId: 'fixture-1',
        attemptedAt: '2026-11-08T11:59:00Z',
        outcome: 'success',
        reason: null,
      }),
    );
    expect(await readTrafficDiagnostics(root, now)).toMatchObject({
      availability: 'ready',
      lastAttempt: { generationId: 'fixture-1', outcome: 'success' },
    });
  });
});

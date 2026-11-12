import type { TrafficSnapshot, TrafficStatus } from '../../src/shared/trafficDiagnostics';

export function trafficFixture(): TrafficSnapshot {
  return {
    schemaVersion: 1,
    generationId: 'fixture-1',
    generatedAt: '2026-11-08T12:00:00Z',
    windowStart: '2026-11-01T16:00:00Z',
    windowEnd: '2026-11-08T12:00:00Z',
    collectionStartedAt: '2026-11-07T12:00:00Z',
    dataThrough: '2026-11-08T11:59:00Z',
    timezone: 'Asia/Shanghai',
    source: {
      inputBytes: 500,
      inputFiles: 2,
      rejectedRecords: 0,
      goaccessVersion: '1.9.4',
      excludedPaths: ['/api/traffic-diagnostics'],
      mediaLogged: false,
    },
    summary: { requests: 3, visitors: 2, bytes: 4096, errorRequests: 1 },
    panels: {
      days: {
        limit: 7,
        reachedLimit: false,
        items: [{ date: '2026-11-08', requests: 3, visitors: 2, bytes: 4096, avgTimeMs: 12.5 }],
      },
      ips: {
        limit: 200,
        reachedLimit: false,
        items: [
          { ip: '2001:db8::1234', requests: 2, visitors: 1, bytes: 3072, avgTimeMs: 15 },
          { ip: '203.0.113.7', requests: 1, visitors: 1, bytes: 1024, avgTimeMs: 7.5 },
        ],
      },
      paths: {
        limit: 200,
        reachedLimit: false,
        items: [
          { path: '/blog/example', requests: 2, visitors: 1, bytes: 3072, avgTimeMs: 15 },
          { path: '/missing', requests: 1, visitors: 1, bytes: 1024, avgTimeMs: 7.5 },
        ],
      },
      statuses: {
        limit: 200,
        reachedLimit: false,
        items: [
          { status: 200, requests: 2, bytes: 3072, avgTimeMs: 15 },
          { status: 404, requests: 1, bytes: 1024, avgTimeMs: 7.5 },
        ],
      },
      errors: {
        limit: 200,
        reachedLimit: false,
        items: [{ path: '/missing', requests: 1, bytes: 1024, avgTimeMs: 7.5 }],
      },
    },
  };
}

export function trafficStatusFixture(): TrafficStatus {
  return {
    schemaVersion: 1,
    generationId: 'fixture-2',
    attemptedAt: '2026-11-08T12:30:00Z',
    outcome: 'failed',
    reason: 'memory',
  };
}

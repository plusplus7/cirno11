import { trafficFixture } from './traffic';

// Synthetic geography for contract/UI tests, not assertions about real IP locations.
export const knownLocation = () => ({
  kind: 'known',
  countryCode: 'US',
  country: '美国',
  province: 'California',
  city: 'Mountain View',
  precision: 'city',
});
export const unknownLocation = () => ({
  kind: 'unknown',
  countryCode: null,
  country: null,
  province: null,
  city: null,
  precision: null,
});
export function trafficGeoFixture(): any {
  const base = trafficFixture();
  base.panels.ips.items[0].ip = '8.8.8.8';
  base.panels.ips.items[1].ip = '2001:4860:4860::8888';
  return {
    ...base,
    geolocation: {
      schemaVersion: 1,
      generationId: base.generationId,
      provider: 'ip2region',
      availability: 'ready',
      reason: null,
      dataset: {
        id: 'ip2region-fixture',
        ipv4: { sha256: 'a'.repeat(64), bytes: 11122714, builtAt: '2026-10-30T00:00:00Z' },
        ipv6: { sha256: 'b'.repeat(64), bytes: 37277813, builtAt: '2026-10-30T00:00:00Z' },
      },
      locatedRequests: 2,
      unknownRequests: 1,
      ips: base.panels.ips.items.map((row, i) => ({
        ip: row.ip,
        location: i ? unknownLocation() : knownLocation(),
      })),
      regions: {
        limit: 200,
        reachedLimit: false,
        items: [{ location: knownLocation(), requests: 2, bytes: 3072 }],
      },
      paths: [
        {
          path: '/blog/example',
          locatedRequests: 2,
          unknownRequests: 0,
          regions: {
            limit: 3,
            reachedLimit: false,
            items: [{ location: knownLocation(), requests: 2, bytes: 3072 }],
          },
        },
        {
          path: '/missing',
          locatedRequests: 0,
          unknownRequests: 1,
          regions: { limit: 3, reachedLimit: false, items: [] },
        },
      ],
    },
  };
}
export function unavailableGeoFixture(
  availability: 'disabled' | 'unavailable' = 'unavailable',
): any {
  const base = trafficFixture();
  return {
    ...base,
    geolocation: {
      schemaVersion: 1,
      generationId: base.generationId,
      provider: 'ip2region',
      availability,
      reason: availability === 'disabled' ? 'not-configured' : 'missing-database',
      dataset: null,
      locatedRequests: null,
      unknownRequests: null,
      ips: null,
      paths: null,
      regions: null,
    },
  };
}

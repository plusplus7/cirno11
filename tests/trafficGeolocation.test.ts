import { describe, it, expect } from 'vitest';
import { parseTrafficSnapshot } from '../src/shared/trafficDiagnostics';
import { trafficFixture } from './fixtures/traffic';
import { trafficGeoFixture, unavailableGeoFixture } from './fixtures/trafficGeolocation';

describe('optional same-generation offline geography', () => {
  it('keeps the legacy base format readable', () =>
    expect(parseTrafficSnapshot(trafficFixture())).toEqual(trafficFixture()));
  it('preserves validated full-IP, path and whole-report geography without changing base counts', () => {
    const fixture = trafficGeoFixture();
    expect(parseTrafficSnapshot(fixture)).toEqual(fixture);
  });
  it.each(['disabled', 'unavailable'] as const)(
    'does not confuse %s geography with unknown/zero requests',
    (availability) => {
      const fixture = unavailableGeoFixture(availability);
      expect(parseTrafficSnapshot(fixture)).toEqual(fixture);
    },
  );
  it.each([
    (g: any) => {
      g.generationId = 'other-generation';
    },
    (g: any) => {
      g.dataset.ipv4.builtAt = '2026-02-30T00:00:00Z';
    },
    (g: any) => {
      g.locatedRequests = 3;
    },
    (g: any) => {
      g.unknownRequests = -1;
    },
    (g: any) => {
      g.dataset.ipv4.sha256 = 'fake';
    },
    (g: any) => {
      g.dataset.ipv6.bytes = 64 * 1024 * 1024;
    },
    (g: any) => {
      g.dataset.ipv4.builtAt = '2099-01-01T00:00:00Z';
    },
    (g: any) => {
      g.ips[0].ip = '203.0.113.7';
    },
    (g: any) => {
      g.ips.pop();
    },
    (g: any) => {
      g.ips[1].ip = g.ips[0].ip;
    },
    (g: any) => {
      g.ips[0].location.precision = 'house';
    },
    (g: any) => {
      g.ips[0].location.city = 'x'.repeat(129);
    },
    (g: any) => {
      g.ips[1].location.city = 'fabricated';
    },
    (g: any) => {
      g.regions.items[0].requests = 3;
    },
    (g: any) => {
      g.regions.items.push(g.regions.items[0]);
    },
    (g: any) => {
      const row = structuredClone(g.regions.items[0]);
      row.location.country = 'United States';
      g.regions.items.push(row);
      g.regions.items[0].requests = 1;
      row.requests = 1;
      g.regions.items[0].bytes = 1000;
      row.bytes = 1000;
    },
    (g: any) => {
      g.paths[0].path = '/unknown-path';
    },
    (g: any) => {
      g.paths[0].locatedRequests = 0;
      g.paths[0].unknownRequests = 2;
      g.paths[0].regions.items = [];
    },
    (g: any) => {
      g.ips[0].location = g.ips[1].location;
    },
    (g: any) => {
      g.paths[0].regions.limit = 4;
    },
    (g: any) => {
      g.paths[0].regions.items[0].requests = 1;
    },
    (g: any) => {
      g.paths[0].unknownRequests = 1;
    },
    (g: any) => {
      g.paths[0].regions.items[0].bytes = 4096;
    },
    (g: any) => {
      g.paths[1].regions.items = g.regions.items;
    },
  ])('rejects unsafe or contradictory geography %#', (mutate) => {
    const fixture = trafficGeoFixture();
    mutate(fixture.geolocation);
    expect(() => parseTrafficSnapshot(fixture)).toThrow('Invalid traffic snapshot');
  });
  it('uses the configured base panel limit for global regions', () => {
    const fixture = trafficGeoFixture();
    fixture.panels.paths.limit = 10;
    fixture.geolocation.regions.limit = 10;
    expect(parseTrafficSnapshot(fixture)).toEqual(fixture);
  });
  it('rejects unavailable geography disguised as a successful zero-location result', () => {
    const fixture = unavailableGeoFixture();
    fixture.geolocation.unknownRequests = 0;
    expect(() => parseTrafficSnapshot(fixture)).toThrow('Invalid traffic snapshot');
  });
  it('reconstructs a whitelist including geography rather than returning hidden provider fields', () => {
    const fixture = trafficGeoFixture();
    fixture.geolocation.dataset.rawIp = 'secret';
    fixture.geolocation.regions.items[0].coordinates = [1, 2];
    expect(parseTrafficSnapshot(fixture)).toEqual(trafficGeoFixture());
  });
});

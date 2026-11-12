import { expect, it } from 'vitest';
import { groupPlacements, placementLabel, resolvePlacements } from '../src/shared/carriage';
import { validateCarriageMap } from '../src/shared/carriageMap';
import { resolvePublicTravelPoints, resolveTrips } from '../src/shared/carriageTrips';

const post = {
  slug: 'trip',
  title: 'Article title',
  date: '2026-01-01',
  tags: [],
  excerpt: '',
  wordCount: 1,
  readingMinutes: 1,
  relatedSlugs: [],
};
const data = { posts: [post], photos: [] };
const point = {
  id: 'mountain',
  longitude: 81.3,
  latitude: 31,
  label: '西藏·阿里·冈仁波齐',
  targets: [{ kind: 'post' as const, slug: 'trip' }],
};

it('falls back to geographic coordinates for old unnamed records', () => {
  expect(placementLabel({ ...point, label: undefined })).toBe('北纬31.00° · 东经81.30°');
  expect(placementLabel({ ...point, label: undefined, latitude: -20, longitude: -115 })).toBe(
    '南纬20.00° · 西经115.00°',
  );
});

it('preserves an explicit geographic label through owner validation and public resolution', () => {
  const source = validateCarriageMap({ placements: [point], trips: [] });
  expect(source.placements[0]).toHaveProperty('label', point.label);
  const published = resolvePlacements(source.placements, data);
  expect(published[0]).toHaveProperty('label', point.label);
  expect(resolvePublicTravelPoints(published, data)[0]).toHaveProperty('label', point.label);
});

it('preserves a manually named place for an independent trip', () => {
  const trip = {
    id: 'harbor',
    title: 'Weekend walk',
    label: '新加坡·滨海湾',
    longitude: 103.86,
    latitude: 1.28,
    published: true,
  };
  const source = validateCarriageMap({ placements: [], trips: [trip] });
  expect(source.trips[0]).toHaveProperty('label', trip.label);
  expect(resolveTrips(source.trips, data)[0]).toHaveProperty('label', trip.label);
});

it('shows all distinct locations in a group without losing names or mutating source labels', () => {
  const next = { ...point, id: 'nearby', latitude: 30.44, label: '西藏·阿里·纳木那尼峰' };
  const groups = groupPlacements([point, next, { ...next, id: 'duplicate' }]);
  expect(groups).toHaveLength(1);
  expect(groups[0]).toHaveProperty('label', '西藏·阿里·冈仁波齐 / 西藏·阿里·纳木那尼峰');
  expect(point.label).toBe('西藏·阿里·冈仁波齐');
});

it.each([null, 123, {}, '', '  ', 'x'.repeat(161)])(
  'rejects invalid geographic labels %j',
  (label) => {
    expect(() => validateCarriageMap({ placements: [{ ...point, label }], trips: [] })).toThrow(
      /label/,
    );
    expect(() => resolvePublicTravelPoints([{ ...point, label }], data)).toThrow(/label/);
  },
);

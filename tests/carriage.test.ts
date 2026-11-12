import { describe, expect, it } from 'vitest';
import type { CarriagePlacement } from '../src/shared/carriage';
import type { PublicLabTool, SiteData } from '../src/shared/types';
import * as carriage from '../src/shared/carriage';
import { classifyPublicRoute, shouldShowArchiveRail } from '../src/client/publicRouting';
const data: SiteData = {
  version: 2,
  posts: [
    {
      slug: 'trip',
      title: 'Trip',
      date: '2026-01-01',
      tags: [],
      excerpt: 'Trip',
      wordCount: 10,
      readingMinutes: 1,
      relatedSlugs: [],
    },
  ],
  photos: [
    {
      id: 'pic',
      title: 'Mountain',
      published: true,
      date: '2026-01-01',
      location: 'Tibet',
      imageUrl: '/pic.webp',
      tags: [],
    },
  ],
  labTools: [],
  friendLinks: [],
  about: { heading: 'A', intro: 'B', sections: [] },
  archives: [],
  home: {
    dateBasis: '2026-01-01',
    recentPostSlugs: ['trip'],
    photoIds: ['pic'],
    labToolIds: [],
    stats: { posts: 1, photos: 1, labTools: 0, tags: 0 },
  },
  generatedAt: '2026-01-01T00:00:00Z',
};
const points: CarriagePlacement[] = [
  {
    id: 'mountain',
    longitude: 81.3,
    latitude: 31,
    targets: [
      { kind: 'post', slug: 'trip' },
      { kind: 'photo', id: 'pic' },
      { kind: 'post', slug: 'draft' },
    ],
  },
];
describe('carriage public data', () => {
  it('preserves configured page, internal, and external cartridge destinations', () => {
    const base = {
      id: 'my-game',
      name: 'Game',
      description: '',
      imageUrl: '/game.webp',
      enabled: true,
    };
    const examples: PublicLabTool[] = [
      { ...base, kind: 'page', html: '<p>Game</p>' },
      { ...base, kind: 'internal', route: '/lab/mysterious_space/' },
      { ...base, kind: 'external', url: 'https://example.com/game' },
    ];
    expect(examples.map(carriage.cartridgeHref)).toEqual([
      '/lab/my-game',
      '/lab/mysterious_space/',
      'https://example.com/game',
    ]);
  });
  it('resolves only public references without copying article bodies or photo records', () => {
    expect(carriage.resolvePlacements(points, data)).toEqual([
      {
        id: 'mountain',
        longitude: 81.3,
        latitude: 31,
        targets: [
          { kind: 'post', slug: 'trip' },
          { kind: 'photo', id: 'pic' },
        ],
      },
    ]);
    expect(data.posts).toHaveLength(1);
  });
  it('omits unavailable and unpublished photo targets', () => {
    expect(
      carriage.resolvePlacements(points, {
        ...data,
        posts: [],
        photos: [{ ...data.photos[0], published: false }],
      }),
    ).toEqual([]);
  });
  it.each([NaN, Infinity, 181])('rejects invalid longitude %s', (longitude) => {
    expect(() => carriage.resolvePlacements([{ ...points[0], longitude }], data)).toThrow(
      /placements\[0\].longitude/,
    );
  });
  it('rejects latitude, duplicate identifiers, and invalid target shapes', () => {
    expect(() => carriage.resolvePlacements([{ ...points[0], latitude: 91 }], data)).toThrow(
      /latitude/,
    );
    expect(() => carriage.resolvePlacements([points[0], points[0]], data)).toThrow(/duplicate/i);
    expect(() =>
      carriage.resolvePlacements(
        [{ ...points[0], targets: [{ kind: 'url', url: 'javascript:bad' }] }],
        data,
      ),
    ).toThrow(/targets/);
  });
  it('projects hand-checked Mercator landmarks and bounds polar coordinates', () => {
    expect(carriage.mercatorPoint(0, 0)).toEqual({ x: 500, y: 500 });
    expect(carriage.mercatorPoint(90, 0)).toEqual({ x: 750, y: 500 });
    expect(carriage.mercatorPoint(0, 90).y).toBeCloseTo(0, 4);
    expect(carriage.mercatorPoint(0, -90).y).toBeCloseTo(1000, 4);
    expect(carriage.mercatorPoint(360, 0)).toEqual({ x: 500, y: 500 });
  });
  it('groups neighboring map pins so their activation areas do not obscure each other', () => {
    const nearby: CarriagePlacement[] = [
      ...points,
      {
        ...points[0],
        id: 'next',
        longitude: 82,
        targets: [{ kind: 'photo', id: 'other' }],
      },
      { ...points[0], id: 'far', longitude: -115 },
    ];
    const groups = carriage.groupPlacements(nearby);
    expect(groups).toHaveLength(2);
    expect(groups[0].targets).toContainEqual({ kind: 'photo', id: 'other' });
  });
  it.each([
    { name: 'Meili in Yunnan and Kailash in Tibet', a: [81.3119, 31.0675], b: [98.68, 28.44] },
    { name: 'Chamonix and Istanbul', a: [6.887, 45.879], b: [28.978, 41.008] },
    { name: 'Paryang and Kailash', a: [81.3119, 31.0675], b: [83.47, 30.04] },
    {
      name: 'distant northern locations compressed by the world overview',
      a: [10, 70],
      b: [20, 70],
    },
  ])('keeps $name at their own coordinates', ({ a, b }) => {
    const separate: CarriagePlacement[] = [
      {
        id: 'first',
        longitude: a[0],
        latitude: a[1],
        targets: [{ kind: 'post', slug: 'journey' }],
      },
      { id: 'second', longitude: b[0], latitude: b[1], targets: [{ kind: 'photo', id: 'photo' }] },
    ];
    expect(carriage.groupPlacements(separate)).toEqual(separate);
  });
  it('detects mobile access without treating every touch desktop as a phone', () => {
    expect(carriage.isMobileCarriage('iPhone', 1200, false)).toBe(true);
    expect(carriage.isMobileCarriage('Desktop', 390, true)).toBe(true);
    expect(carriage.isMobileCarriage('Desktop', 1440, true)).toBe(false);
    expect(carriage.isMobileCarriage('Desktop', 700, false)).toBe(false);
  });
  it('reserves the carriage before generic lab routes and removes its archive sidebar', () => {
    expect(classifyPublicRoute('/lab/carriage', data)).toBe('carriage');
    expect(shouldShowArchiveRail('/lab/carriage')).toBe(false);
  });
});

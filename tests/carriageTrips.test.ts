import { describe, expect, it } from 'vitest';
import { groupPlacements } from '../src/shared/carriage';
import { resolveTrips, resolvePublicTravelPoints } from '../src/shared/carriageTrips';
import type { SiteData } from '../src/shared/types';

const data: Pick<SiteData, 'posts' | 'photos'> = {
  posts: [
    {
      slug: 'journey.old',
      title: 'Journey',
      date: '2026-01-01',
      tags: [],
      excerpt: '',
      wordCount: 1,
      readingMinutes: 1,
      relatedSlugs: [],
    },
  ],
  photos: [
    {
      id: 'photo',
      title: 'Photo',
      published: true,
      date: '2026-01-01',
      location: '',
      imageUrl: '/photo.webp',
      tags: [],
    },
    {
      id: 'private',
      title: 'Private',
      published: false,
      date: '2026-01-01',
      location: '',
      imageUrl: '/private.webp',
      tags: [],
    },
  ],
};
const visit = {
  id: 'harbor',
  title: 'A quiet harbor',
  longitude: 120,
  latitude: 30,
  published: true,
};

describe('independent public trips', () => {
  it('retains a published trip without creating any article or photograph', () => {
    expect(resolveTrips([visit], data)).toEqual([
      {
        id: 'trip-harbor',
        longitude: 120,
        latitude: 30,
        targets: [],
        visits: [{ id: 'harbor', title: 'A quiet harbor' }],
      },
    ]);
    expect(resolveTrips([], data)).toEqual([]);
  });

  it('keeps optional canonical date and empty targets without emitting arbitrary source fields', () => {
    expect(
      resolveTrips(
        [{ ...visit, date: '2024-02-29', targets: [], notes: 'PRIVATE SOURCE NOTES' }],
        data,
      ),
    ).toEqual([
      {
        id: 'trip-harbor',
        longitude: 120,
        latitude: 30,
        targets: [],
        visits: [{ id: 'harbor', title: 'A quiet harbor', date: '2024-02-29' }],
      },
    ]);
  });

  it('omits unpublished trips completely', () => {
    expect(resolveTrips([{ ...visit, published: false }], data)).toEqual([]);
  });

  it('filters absent and private references without deleting the manual visit', () => {
    const resolved = resolveTrips(
      [
        {
          ...visit,
          targets: [
            { kind: 'post', slug: 'journey.old', body: 'PRIVATE EXTRA' },
            { kind: 'post', slug: 'removed' },
            { kind: 'photo', id: 'photo' },
            { kind: 'photo', id: 'private' },
            { kind: 'photo', id: 'missing' },
          ],
        },
      ],
      data,
    );
    expect(resolved[0].targets).toEqual([
      { kind: 'post', slug: 'journey.old' },
      { kind: 'photo', id: 'photo' },
    ]);
    expect(JSON.stringify(resolved)).not.toContain('PRIVATE');
    expect(
      resolveTrips([{ ...visit, targets: [{ kind: 'post', slug: 'missing' }] }], data)[0],
    ).toHaveProperty('visits', [{ id: 'harbor', title: 'A quiet harbor' }]);
  });

  it.each([null, {}, 'trips'])('rejects a non-array source %j', (input) => {
    expect(() => resolveTrips(input, data)).toThrow(/trips/);
  });

  it.each([
    null,
    [],
    { ...visit, id: '' },
    { ...visit, id: '../escape' },
    { ...visit, title: '' },
    { ...visit, title: '   ' },
    { ...visit, published: undefined },
    { ...visit, published: 'true' },
    { ...visit, longitude: NaN },
    { ...visit, longitude: Infinity },
    { ...visit, longitude: 180.1 },
    { ...visit, latitude: -90.1 },
    { ...visit, latitude: '30' },
    { ...visit, date: '2026-02-29' },
    { ...visit, date: '2024-02-30' },
    { ...visit, date: '2026-13-01' },
    { ...visit, date: '2026-00-01' },
    { ...visit, date: '2026-01-00' },
    { ...visit, date: '2026-1-1' },
    { ...visit, date: '2026-01-01T00:00:00Z' },
    { ...visit, date: '' },
    { ...visit, date: 20260101 },
    { ...visit, targets: null },
    { ...visit, targets: {} },
    { ...visit, targets: [null] },
    { ...visit, targets: [{ kind: 'url', url: 'javascript:bad' }] },
    { ...visit, targets: [{ kind: 'post', slug: '' }] },
    { ...visit, targets: [{ kind: 'photo', id: 3 }] },
  ])('rejects malformed record %j', (record) => {
    expect(() => resolveTrips([record], data)).toThrow(/trips\[0\]/);
  });

  it('validates private record fields and duplicate IDs before omitting private rows', () => {
    expect(() => resolveTrips([{ ...visit, published: false, date: '2026-02-30' }], data)).toThrow(
      /date/,
    );
    expect(() => resolveTrips([{ ...visit, published: false }, visit], data)).toThrow(/duplicate/);
    expect(() =>
      resolveTrips([{ ...visit, published: false, targets: [{ kind: 'post', slug: 3 }] }], data),
    ).toThrow(/targets/);
  });

  it('accepts coordinate endpoints and real leap-century dates', () => {
    expect(
      resolveTrips([{ ...visit, longitude: -180, latitude: 90, date: '2000-02-29' }], data),
    ).toHaveLength(1);
    expect(() => resolveTrips([{ ...visit, date: '1900-02-29' }], data)).toThrow(/date/);
  });
});

describe('nearby travel grouping', () => {
  it('retains standalone metadata and merges target-backed visits without mutating inputs', () => {
    const points = [
      {
        id: 'article',
        longitude: 120,
        latitude: 30,
        targets: [{ kind: 'post' as const, slug: 'journey.old' }],
      },
      {
        id: 'trip-harbor',
        longitude: 120.1,
        latitude: 30,
        targets: [],
        visits: [{ id: 'harbor', title: 'A quiet harbor', date: '2024-02-29' }],
      },
      {
        id: 'trip-island',
        longitude: 120.2,
        latitude: 30,
        targets: [{ kind: 'photo' as const, id: 'photo' }],
        visits: [{ id: 'island', title: 'Island walk' }],
      },
      {
        id: 'trip-far',
        longitude: -90,
        latitude: 30,
        targets: [],
        visits: [{ id: 'far', title: 'Far away' }],
      },
    ];
    const before = JSON.stringify(points);
    const grouped = groupPlacements(points);
    expect(grouped).toHaveLength(2);
    expect(grouped[0].targets).toEqual([
      { kind: 'post', slug: 'journey.old' },
      { kind: 'photo', id: 'photo' },
    ]);
    expect(grouped[0].visits).toEqual([
      { id: 'harbor', title: 'A quiet harbor', date: '2024-02-29' },
      { id: 'island', title: 'Island walk' },
    ]);
    expect(grouped[1].visits).toEqual([{ id: 'far', title: 'Far away' }]);
    expect(JSON.stringify(points)).toBe(before);
  });

  it('deduplicates visits by stable identity when maps reuse the same point', () => {
    const point = {
      id: 'trip-harbor',
      longitude: 120,
      latitude: 30,
      targets: [],
      visits: [{ id: 'harbor', title: 'Harbor' }],
    };
    const groups = groupPlacements([
      point,
      {
        ...point,
        id: 'duplicate',
        visits: [
          { id: 'harbor', title: 'Harbor' },
          { id: 'second', title: 'Second visit' },
        ],
      },
    ]);
    expect(groups[0].visits).toEqual([
      { id: 'harbor', title: 'Harbor' },
      { id: 'second', title: 'Second visit' },
    ]);
    groups[0].visits![0].title = 'Changed copy';
    expect(point.visits[0].title).toBe('Harbor');
  });
});

const publicPoint = {
  id: 'map-point',
  longitude: 120,
  latitude: 30,
  targets: [{ kind: 'post', slug: 'journey.old' }],
};
describe('public travel response validation', () => {
  it.each(
    [
      {},
      null,
      'bad',
      [null],
      [[]],
      [{ ...publicPoint, id: '../escape' }],
      [{ ...publicPoint, longitude: Infinity }],
      [{ ...publicPoint, latitude: 91 }],
      [{ ...publicPoint, targets: undefined }],
      [{ ...publicPoint, targets: {} }],
      [{ ...publicPoint, targets: [null] }],
      [{ ...publicPoint, targets: [{ kind: 'url', url: '/bad' }] }],
      [{ ...publicPoint, targets: [{ kind: 'post', slug: '' }] }],
      [{ ...publicPoint, targets: [{ kind: 'photo', id: 42 }] }],
      [{ ...publicPoint, visits: {} }],
      [{ ...publicPoint, visits: [null] }],
      [{ ...publicPoint, visits: [{ id: '../unsafe', title: 'Bad' }] }],
      [{ ...publicPoint, visits: [{ id: 'visit', title: '   ' }] }],
      [{ ...publicPoint, visits: [{ id: 'visit', title: 'Visit', date: '2026-02-30' }] }],
      [{ ...publicPoint, visits: [{ id: 'visit', title: 'Visit', date: '2026-1-1' }] }],
    ].map((input) => ({ input })),
  )('rejects malformed HTTP-success payload $input', ({ input }) => {
    expect(() => resolvePublicTravelPoints(input, data)).toThrow(/travel/);
  });

  it('preserves targetless visits with optional dates and strips unknown fields', () => {
    expect(
      resolvePublicTravelPoints(
        [
          {
            ...publicPoint,
            targets: [],
            secret: 'PRIVATE',
            visits: [{ id: 'harbor', title: 'Harbor', date: '2024-02-29', secret: 'PRIVATE' }],
          },
        ],
        data,
      ),
    ).toEqual([
      {
        id: 'map-point',
        longitude: 120,
        latitude: 30,
        targets: [],
        visits: [{ id: 'harbor', title: 'Harbor', date: '2024-02-29' }],
      },
    ]);
  });

  it('filters unavailable content while preserving manual metadata and clean public references', () => {
    expect(
      resolvePublicTravelPoints(
        [
          {
            ...publicPoint,
            targets: [
              { kind: 'photo', id: 'private' },
              { kind: 'post', slug: 'removed' },
            ],
            visits: [{ id: 'harbor', title: 'Harbor' }],
          },
          {
            ...publicPoint,
            id: 'linked',
            targets: [
              { kind: 'photo', id: 'photo', secret: 'PRIVATE' },
              { kind: 'post', slug: 'journey.old' },
            ],
          },
          { ...publicPoint, id: 'unavailable', targets: [{ kind: 'photo', id: 'private' }] },
          { ...publicPoint, id: 'empty', targets: [], visits: [] },
        ],
        data,
      ),
    ).toEqual([
      {
        id: 'map-point',
        longitude: 120,
        latitude: 30,
        targets: [],
        visits: [{ id: 'harbor', title: 'Harbor' }],
      },
      {
        id: 'linked',
        longitude: 120,
        latitude: 30,
        targets: [
          { kind: 'photo', id: 'photo' },
          { kind: 'post', slug: 'journey.old' },
        ],
      },
    ]);
  });

  it('rejects duplicate point IDs even when an earlier point would be omitted', () => {
    expect(() =>
      resolvePublicTravelPoints([{ ...publicPoint, targets: [] }, publicPoint], data),
    ).toThrow(/duplicate/);
  });

  it('rejects globally duplicate visit IDs before any result is returned', () => {
    const visits = [{ id: 'harbor', title: 'Harbor' }];
    expect(() =>
      resolvePublicTravelPoints(
        [
          { ...publicPoint, visits },
          { ...publicPoint, id: 'second', visits },
        ],
        data,
      ),
    ).toThrow(/duplicate/);
    expect(() =>
      resolvePublicTravelPoints([{ ...publicPoint, visits: [...visits, ...visits] }], data),
    ).toThrow(/duplicate/);
  });
});

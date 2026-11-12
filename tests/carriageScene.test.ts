import { describe, expect, it } from 'vitest';
import { resolveCarriageScene } from '../src/shared/carriageScene';
import type { SiteData } from '../src/shared/types';

const data: Pick<SiteData, 'posts' | 'photos'> = {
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
const object = {
  id: 'trip-journal',
  label: 'Trip journal',
  evidence: ['A mountain journey'],
  tier: 'table',
  x: 0.2,
  y: 0.3,
  width: 0.1,
  height: 0.2,
  rotation: -10,
  asset: 'journal',
  action: { kind: 'post', slug: 'trip' },
};
const scene = (objects: unknown[] = [object]) => ({
  version: 1,
  canvas: { width: 1600, height: 1000 },
  sourceRevision: 'sha256:public-content',
  objects,
});

describe('carriage scene public contract', () => {
  it('resolves a fixed blog action without preserving arbitrary navigation or HTML fields', () => {
    const result = resolveCarriageScene(
      scene([
        {
          ...object,
          action: { kind: 'blog', url: 'javascript:bad', html: '<script>bad</script>' },
        },
      ]),
      data,
    );
    expect(result.objects[0].action).toEqual({ kind: 'blog' });
  });

  it('accepts return-ticket only for the fixed blog action', () => {
    expect(
      resolveCarriageScene(
        scene([{ ...object, asset: 'return-ticket', action: { kind: 'blog' } }]),
        data,
      ).objects[0],
    ).toMatchObject({ asset: 'return-ticket', action: { kind: 'blog' } });
    expect(() =>
      resolveCarriageScene(scene([{ ...object, asset: 'return-ticket' }]), data),
    ).toThrow(/return-ticket.*blog/);
  });

  it.each(['console', 'album'])('accepts compiled tangible scene asset %s', (asset) => {
    expect(resolveCarriageScene(scene([{ ...object, asset }]), data).objects[0].asset).toBe(asset);
  });

  it.each(['table', 'shelf', 'wall'])(
    'preserves an explicitly configured %s surface',
    (surface) => {
      expect(resolveCarriageScene(scene([{ ...object, surface }]), data).objects[0]).toHaveProperty(
        'surface',
        surface,
      );
    },
  );

  it.each([
    { tiltX: 0, skewX: -25 },
    { tiltX: 65, skewX: 25 },
  ])('preserves bounded plane transforms %j', (transform) => {
    expect(
      resolveCarriageScene(scene([{ ...object, ...transform }]), data).objects[0],
    ).toMatchObject(transform);
  });

  it('keeps older objects free of unspecified plane defaults', () => {
    const resolved = resolveCarriageScene(scene(), data).objects[0];
    expect(resolved).not.toHaveProperty('surface');
    expect(resolved).not.toHaveProperty('tiltX');
    expect(resolved).not.toHaveProperty('skewX');
  });

  it.each([
    { surface: 'ceiling' },
    { surface: null },
    { surface: 1 },
    { tiltX: -1 },
    { tiltX: 66 },
    { tiltX: NaN },
    { tiltX: Infinity },
    { tiltX: '10deg' },
    { tiltX: '0);url(javascript:bad)' },
    { skewX: -26 },
    { skewX: 26 },
    { skewX: NaN },
    { skewX: -Infinity },
    { skewX: 'rotate(10deg)' },
    { skewX: null },
  ])('rejects unsafe or malformed plane fields %j', (plane) => {
    expect(() => resolveCarriageScene(scene([{ ...object, ...plane }]), data)).toThrow(
      /surface|tiltX|skewX/,
    );
  });

  it('accepts a configurable wall-map object with the map action', () => {
    expect(
      resolveCarriageScene(scene([{ ...object, asset: 'map', action: { kind: 'map' } }]), data)
        .objects[0],
    ).toMatchObject({ asset: 'map', action: { kind: 'map' } });
  });

  it('rejects a wall-map asset with a surviving non-map action', () => {
    expect(() => resolveCarriageScene(scene([{ ...object, asset: 'map' }]), data)).toThrow(
      /map.*action|action.*map/,
    );
  });

  it('omits an unavailable wall-map reference before applying the asset action constraint', () => {
    expect(
      resolveCarriageScene(
        scene([{ ...object, asset: 'map', action: { kind: 'post', slug: 'missing' } }]),
        data,
      ).objects,
    ).toEqual([]);
  });

  it.each(['tickets', 'puzzle', 'learning', 'disks'])(
    'accepts compiled historical sprite %s',
    (asset) => {
      expect(resolveCarriageScene(scene([{ ...object, asset }]), data).objects[0].asset).toBe(
        asset,
      );
    },
  );
  it('drops curator evidence and arbitrary fields from public objects', () => {
    const input = scene([
      {
        ...object,
        label: '<em>Trip</em>',
        evidence: ['<script>text only</script>'],
        html: '<script>ignored</script>',
      },
    ]);
    expect(resolveCarriageScene(input, data)).toEqual({
      version: 1,
      canvas: { width: 1600, height: 1000 },
      sourceRevision: 'sha256:public-content',
      objects: [
        {
          id: 'trip-journal',
          label: '<em>Trip</em>',
          tier: 'table',
          x: 0.2,
          y: 0.3,
          width: 0.1,
          height: 0.2,
          rotation: -10,
          asset: 'journal',
          action: { kind: 'post', slug: 'trip' },
        },
      ],
    });
  });

  it('revalidates public objects without evidence', () => {
    const { evidence: _evidence, ...publicObject } = object;
    expect(resolveCarriageScene(scene([publicObject]), data).objects[0]).toEqual(publicObject);
  });

  it('removes private collection references and curator excerpts completely', () => {
    const input = scene([
      {
        ...object,
        evidence: ['UNIQUE PRIVATE EXCERPT 9b82'],
        action: {
          kind: 'collection',
          content: 'photos',
          targets: [
            { kind: 'photo', id: 'pic' },
            { kind: 'photo', id: 'private' },
          ],
        },
      },
    ]);
    const publicScene = resolveCarriageScene(input, data);
    expect(publicScene.objects[0].action).toEqual({
      kind: 'collection',
      content: 'photos',
      targets: [{ kind: 'photo', id: 'pic' }],
    });
    expect(JSON.stringify(publicScene)).not.toContain('UNIQUE PRIVATE EXCERPT');
    expect(publicScene.objects[0]).not.toHaveProperty('evidence');
  });

  it('retains a hashed local photo source only on direct photo objects', () => {
    const photoSource = '/generated/carriage/photos/' + 'a'.repeat(64) + '.webp';
    const publicScene = resolveCarriageScene(
      scene([{ ...object, action: { kind: 'photo', id: 'pic' }, photoSource }]),
      data,
    );
    expect(publicScene.objects[0]).toHaveProperty('photoSource', photoSource);
  });

  it.each([
    'https://example.com/photo.webp',
    '/generated/carriage/photos/private.webp',
    '/generated/carriage/photos/' + 'a'.repeat(64) + '.webp?sig=private',
    '/generated/carriage/photos/../secret.webp',
  ])('rejects unsafe photo source %s', (photoSource) => {
    expect(() =>
      resolveCarriageScene(
        scene([{ ...object, action: { kind: 'photo', id: 'pic' }, photoSource }]),
        data,
      ),
    ).toThrow(/photoSource/);
  });

  it('rejects a photo source on post or collection actions', () => {
    const photoSource = '/generated/carriage/photos/' + 'a'.repeat(64) + '.webp';
    expect(() => resolveCarriageScene(scene([{ ...object, photoSource }]), data)).toThrow(
      /photoSource/,
    );
    expect(() =>
      resolveCarriageScene(
        scene([
          {
            ...object,
            photoSource,
            action: {
              kind: 'collection',
              content: 'photos',
              targets: [{ kind: 'photo', id: 'pic' }],
            },
          },
        ]),
        data,
      ),
    ).toThrow(/photoSource/);
  });

  it.each([
    null,
    [],
    { ...scene(), version: 2 },
    { ...scene(), sourceRevision: '' },
    { ...scene(), canvas: { width: 0, height: 1000 } },
    { ...scene(), canvas: { width: Infinity, height: 1000 } },
    { ...scene(), canvas: { width: 1000, height: '1000' } },
    { ...scene(), objects: {} },
  ])('rejects malformed scene %j', (input) => {
    expect(() => resolveCarriageScene(input, data)).toThrow();
  });

  it.each([
    null,
    [],
    { ...object, id: '../escape' },
    { ...object, id: '' },
    { ...object, label: '' },
    { ...object, evidence: 'unsupported' },
    { ...object, evidence: [42] },
    { ...object, evidence: [] },
    { ...object, tier: 'ceiling' },
    { ...object, asset: 'https://example.com/sprite.svg' },
    { ...object, asset: '<svg onload="alert(1)">' },
  ])('rejects malformed object %j', (input) => {
    expect(() => resolveCarriageScene(scene([input]), data)).toThrow();
  });

  it('rejects duplicate stable IDs even when the first reference is unavailable', () => {
    expect(() =>
      resolveCarriageScene(
        scene([{ ...object, action: { kind: 'post', slug: 'missing' } }, object]),
        data,
      ),
    ).toThrow(/duplicate/i);
  });

  it.each([
    { x: -0.1 },
    { y: 1.1 },
    { width: 0 },
    { height: -0.1 },
    { width: 1.1 },
    { x: NaN },
    { height: Infinity },
    { x: 0.95 },
    { y: 0.95 },
    { rotation: 31 },
    { rotation: -31 },
    { rotation: NaN },
  ])('rejects invalid normalized geometry %j', (geometry) => {
    expect(() => resolveCarriageScene(scene([{ ...object, ...geometry }]), data)).toThrow();
  });

  it('accepts edge-aligned normalized bounds and bounded rotations', () => {
    const input = scene([
      { ...object, x: 0, y: 0, width: 1, height: 1, rotation: 30 },
      { ...object, id: 'other', rotation: -30 },
    ]);
    expect(resolveCarriageScene(input, data).objects).toHaveLength(2);
  });

  it.each([
    undefined,
    null,
    { kind: 'url', url: 'javascript:alert(1)' },
    { kind: 'post', slug: 42 },
    { kind: 'post', slug: '' },
    { kind: 'photo' },
    { kind: 'collection', content: 'all', targets: [] },
    { kind: 'collection', content: 'posts', targets: {} },
    { kind: 'collection', content: 'posts', targets: [{ kind: 'photo', id: 'pic' }] },
    { kind: 'collection', content: 'photos', targets: [{ kind: 'post', slug: 'trip' }] },
    { kind: 'collection', content: 'posts', targets: [{ kind: 'url', url: '/private' }] },
  ])('rejects unsafe or malformed action %j', (action) => {
    expect(() => resolveCarriageScene(scene([{ ...object, action }]), data)).toThrow();
  });

  it('omits absent post, absent photo, and unpublished photo objects', () => {
    expect(
      resolveCarriageScene(
        scene([
          { ...object, action: { kind: 'post', slug: 'missing' } },
          {
            ...object,
            id: 'missing-photo',
            asset: 'photo',
            action: { kind: 'photo', id: 'missing' },
          },
          {
            ...object,
            id: 'draft-photo',
            asset: 'photo',
            action: { kind: 'photo', id: 'private' },
          },
        ]),
        data,
      ).objects,
    ).toEqual([]);
  });

  it('filters explicit collections and omits empty collections', () => {
    const resolved = resolveCarriageScene(
      scene([
        {
          ...object,
          id: 'posts',
          asset: 'archive',
          tier: 'archive',
          action: {
            kind: 'collection',
            content: 'posts',
            targets: [
              { kind: 'post', slug: 'trip' },
              { kind: 'post', slug: 'missing' },
            ],
          },
        },
        {
          ...object,
          id: 'photos',
          asset: 'camera',
          action: {
            kind: 'collection',
            content: 'photos',
            targets: [
              { kind: 'photo', id: 'private' },
              { kind: 'photo', id: 'pic' },
            ],
          },
        },
        { ...object, id: 'empty', action: { kind: 'collection', content: 'posts', targets: [] } },
      ]),
      data,
    );
    expect(resolved.objects.map((entry) => entry.action)).toEqual([
      { kind: 'collection', content: 'posts', targets: [{ kind: 'post', slug: 'trip' }] },
      { kind: 'collection', content: 'photos', targets: [{ kind: 'photo', id: 'pic' }] },
    ]);
  });

  it('keeps map and games controls without copying arbitrary action fields or content records', () => {
    const resolved = resolveCarriageScene(
      scene([
        {
          ...object,
          id: 'map',
          tier: 'keepsake',
          asset: 'tickets',
          action: { kind: 'map', url: 'javascript:bad' },
        },
        { ...object, id: 'games', tier: 'keepsake', asset: 'cpu', action: { kind: 'games' } },
        { ...object, id: 'photo', asset: 'photo', action: { kind: 'photo', id: 'pic' } },
      ]),
      data,
    );
    expect(resolved.objects.map((entry) => entry.action)).toEqual([
      { kind: 'map' },
      { kind: 'games' },
      { kind: 'photo', id: 'pic' },
    ]);
    expect(JSON.stringify(resolved)).not.toContain('imageUrl');
  });
});

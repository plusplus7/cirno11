import { describe, it, expect } from 'vitest';
import {
  buildRadioCatalog,
  composeJourney,
  parseRadioState,
  radioSearch,
  parsePocket,
} from '../src/shared/readingRadio';
import type { SiteData, PublicPostSummary, PhotoEntry } from '../src/shared/types';
const post = (slug: string, minutes: number, title = slug, tags = ['Life']): PublicPostSummary => ({
  slug,
  title,
  date: '2026-01-01',
  tags,
  excerpt: '真实摘要',
  readingMinutes: minutes,
  wordCount: 100,
  relatedSlugs: [],
});
const photo = (id: string, published = true): PhotoEntry => ({
  id,
  published,
  title: '湖边',
  date: '2026-01-01',
  location: '西藏',
  imageUrl: 'https://example.com/photo.jpg',
  thumbnailUrl: '/thumb.webp',
  tags: [],
});
const data = (posts: PublicPostSummary[], photos: PhotoEntry[] = []) =>
  ({ posts, photos }) as SiteData;
const state = { channel: 'all' as const, minutes: 15 as const, edition: 0, item: '' };
describe('reading radio content', () => {
  it('prioritises technical evidence over generic Life and keeps only published photos', () => {
    const c = buildRadioCatalog(
      data(
        [
          post('ml', 3, '梯度下降算法', ['Life']),
          post('road', 5, '公路旅行'),
          post('game', 2, 'Undertale', ['Game']),
        ],
        [photo('yes'), photo('no', false)],
      ),
    );
    expect(c.find((i) => i.id === 'post:ml')?.channel).toBe('craft');
    expect(c.find((i) => i.id === 'post:road')?.channel).toBe('far');
    expect(c.find((i) => i.id === 'post:game')?.channel).toBe('life');
    expect(c).toHaveLength(4);
    expect(c.find((i) => i.id === 'post:ml')?.reason).toContain('梯度下降');
  });
  it('fits whole articles and counts photos separately without duplicates', () => {
    const c = buildRadioCatalog(
      data([post('long', 13), post('short', 3), post('two', 2)], [photo('p')]),
    );
    const j = composeJourney(c, { ...state, minutes: 5 });
    expect(j.readingMinutes).toBe(5);
    expect(j.items.filter((i) => i.kind === 'post')).toHaveLength(2);
    expect(j.items.some((i) => i.kind === 'photo')).toBe(true);
    expect(j.overBudget).toBe(false);
    expect(new Set(j.items.map((i) => i.id)).size).toBe(j.items.length);
  });
  it('truthfully includes shortest when no article fits and handles empty/photo-only', () => {
    const c = buildRadioCatalog(data([post('eight', 8), post('nine', 9)]));
    const j = composeJourney(c, { ...state, minutes: 5 });
    expect(j.readingMinutes).toBe(8);
    expect(j.overBudget).toBe(true);
    expect(composeJourney([], { ...state }).items).toEqual([]);
    expect(composeJourney(buildRadioCatalog(data([], [photo('p')])), state).readingMinutes).toBe(0);
  });
  it('unlimited exposes every matching identity and edition rotation is reproducible', () => {
    const c = buildRadioCatalog(
      data([post('a', 2), post('b', 3), post('c', 4)], [photo('p'), photo('q')]),
    );
    expect(composeJourney(c, { ...state, minutes: 'all' }).items).toHaveLength(5);
    expect(composeJourney(c, state)).toEqual(composeJourney(c, state));
    expect(composeJourney(c, { ...state, edition: 1 }).items.map((i) => i.id)).not.toEqual(
      composeJourney(c, state).items.map((i) => i.id),
    );
    expect(composeJourney(c, { ...state, channel: 'craft' }).items).toEqual([]);
  });
  it('round trips bounded URL state and defaults invalid input', () => {
    const valid = {
      ...state,
      channel: 'far' as const,
      minutes: 5 as const,
      edition: 12,
      item: 'photo:real',
    };
    expect(parseRadioState(radioSearch(valid))).toEqual(valid);
    expect(
      parseRadioState('?channel=evil&minutes=-1&edition=Infinity&item=' + 'x'.repeat(600)),
    ).toEqual(state);
    expect(parseRadioState('?edition=-1').edition).toBe(0);
    expect(parseRadioState('?edition=999999').edition).toBe(0);
  });
  it('filters corrupted, duplicate, stale and oversized pockets', () => {
    const c = buildRadioCatalog(data([post('one', 2)]));
    expect(parsePocket('["post:one","bad","post:one"]', c)).toEqual(['post:one']);
    for (const raw of ['{', '{}', '[1]', 'x'.repeat(30000)])
      expect(parsePocket(raw, c)).toEqual([]);
  });
});

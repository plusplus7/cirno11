import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildArchives,
  buildDiscovery,
  buildEditorialHome,
  rankSearch,
} from '../src/shared/discovery';
import { Home } from '../src/client/public/pages/Home';
import type { BlogPost, PhotoEntry, PublicLabTool } from '../src/shared/types';

const posts: BlogPost[] = [
  {
    path: 'posts/new.md',
    frontmatter: {
      title: 'Security Notes',
      slug: 'security-notes',
      date: '2026-07-28',
      tags: ['Security'],
      summary: 'CT log research',
      published: true,
    },
    body: 'certificate transparency details',
  },
  {
    path: 'posts/old.md',
    frontmatter: {
      title: 'Travel',
      slug: 'travel',
      date: '2025-03-02',
      tags: ['Life'],
      published: true,
    },
    body: 'mountain journal',
  },
];

describe('public discovery generation', () => {
  it('partitions summaries and article payloads with deterministic navigation', () => {
    const result = buildDiscovery(posts);
    expect(result.summaries[0]).not.toHaveProperty('html');
    expect(result.payloads.get('security-notes')?.html).toContain('certificate');
    expect(result.payloads.get('security-notes')?.wordCount).toBeGreaterThan(0);
    expect(result.payloads.get('security-notes')?.headings).toEqual([]);
    expect(result.summaries[0].previousSlug).toBe('travel');
    expect(result.archives).toEqual(buildArchives(result.summaries));
  });

  it('builds a deterministic public-only editorial home model', () => {
    const summaries = buildDiscovery(posts).summaries;
    const photos: PhotoEntry[] = [
      {
        id: 'photo',
        title: 'Photo',
        date: '2026-07-27',
        location: 'SG',
        imageUrl: '/photo.jpg',
        tags: [],
        published: true,
      },
    ];
    const tools: PublicLabTool[] = [
      {
        id: 'lab',
        name: 'Lab',
        description: '',
        imageUrl: '/lab.jpg',
        enabled: true,
        kind: 'internal',
        route: '/lab/demo',
      },
    ];
    const home = buildEditorialHome(summaries, photos, tools, new Date('2026-07-29T00:00:00Z'));
    expect(home).toMatchObject({
      dateBasis: '2026-07-29',
      recentPostSlugs: ['security-notes', 'travel'],
      rediscoverySlug: 'travel',
    });
    expect(home.stats).toEqual({ posts: 2, photos: 1, labTools: 1, tags: 2 });
    expect(JSON.stringify(home)).not.toContain('certificate transparency details');
    expect(buildEditorialHome([], [], [], new Date('2026-07-29T00:00:00Z'))).toMatchObject({
      recentPostSlugs: [],
      photoIds: [],
      labToolIds: [],
      stats: { posts: 0, photos: 0, labTools: 0, tags: 0 },
    });
  });

  it('renders semantic editorial-home modules and keyboard-operable archive links', () => {
    const html = renderToStaticMarkup(createElement(Home, { navigate: () => undefined }));
    expect(html).toContain('最近文章');
    expect(html).not.toContain('旧文重读');
    expect(html).toContain('摄影片段');
    expect(html).toContain('杂物间精选');
    expect(html).toContain('aria-label="归档入口"');
    expect(html).toContain('<a href="/blog">文章归档</a>');
    expect(html).toContain('<a href="/photos">摄影归档</a>');
    expect(html).not.toContain('role="link"');
  });

  it('ranks title and tag matches ahead of body-only matches', () => {
    const { searchIndex } = buildDiscovery(posts);
    expect(rankSearch(searchIndex.entries, 'security')[0].slug).toBe('security-notes');
    expect(rankSearch(searchIndex.entries, 'mountain')[0].slug).toBe('travel');
    expect(rankSearch(searchIndex.entries, 'missing')).toEqual([]);
  });
});

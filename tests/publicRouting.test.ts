import { describe, expect, it } from 'vitest';
import * as publicRouting from '../src/client/publicRouting';
import {
  classifyPublicRoute,
  filterPublicPosts,
  highlightSegments,
  loadArticlePayload,
  normalizePublicPath,
  parseBlogFilters,
  updateBlogFilterUrl,
} from '../src/client/publicRouting';
import type { SiteData } from '../src/shared/types';

const data: SiteData = {
  version: 2,
  posts: [
    {
      title: 'Security',
      slug: 'security',
      date: '2026-07-28',
      tags: ['Security'],
      excerpt: 'Notes',
      wordCount: 100,
      readingMinutes: 1,
      relatedSlugs: ['life'],
    },
    {
      title: 'Life',
      slug: 'life',
      date: '2025-03-02',
      tags: ['Life'],
      excerpt: 'Journal',
      wordCount: 200,
      readingMinutes: 1,
      relatedSlugs: [],
    },
  ],
  photos: [],
  labTools: [],
  friendLinks: [],
  about: { heading: 'A', intro: 'B', sections: [] },
  archives: [],
  home: {
    dateBasis: '2026-07-28',
    recentPostSlugs: ['security'],
    rediscoverySlug: 'life',
    photoIds: [],
    labToolIds: [],
    stats: { posts: 2, photos: 0, labTools: 0, tags: 2 },
    latestUpdate: '2026-07-28',
  },
  generatedAt: '2026-07-28T00:00:00Z',
};

describe('public route state', () => {
  it('intercepts only ordinary same-origin link activation', () => {
    const shouldHandleInternalNavigation = (
      publicRouting as unknown as {
        shouldHandleInternalNavigation?: (
          intent: {
            button: number;
            defaultPrevented: boolean;
            metaKey: boolean;
            ctrlKey: boolean;
            shiftKey: boolean;
            altKey: boolean;
            target?: string;
            download?: boolean;
          },
          href: string,
          origin: string,
        ) => boolean;
      }
    ).shouldHandleInternalNavigation;
    const ordinaryClick = {
      button: 0,
      defaultPrevented: false,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
    };

    expect(
      shouldHandleInternalNavigation?.(
        ordinaryClick,
        '/blog?tag=Security',
        'https://plusplus7.com',
      ),
    ).toBe(true);
    expect(
      shouldHandleInternalNavigation?.(
        { ...ordinaryClick, metaKey: true },
        '/blog',
        'https://plusplus7.com',
      ),
    ).toBe(false);
    expect(
      shouldHandleInternalNavigation?.(
        { ...ordinaryClick, button: 1 },
        '/blog',
        'https://plusplus7.com',
      ),
    ).toBe(false);
    expect(
      shouldHandleInternalNavigation?.(
        { ...ordinaryClick, target: '_blank' },
        '/blog',
        'https://plusplus7.com',
      ),
    ).toBe(false);
    expect(
      shouldHandleInternalNavigation?.(
        ordinaryClick,
        'https://example.com/blog',
        'https://plusplus7.com',
      ),
    ).toBe(false);
  });

  it('loads standalone game documents through the browser instead of the SPA', () => {
    const click = {
      button: 0,
      defaultPrevented: false,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
    };
    for (const path of [
      '/lab/mysterious_space',
      '/lab/mysterious_space/',
      '/lab/mysterious_space/game.html?play=1',
    ]) {
      expect(
        publicRouting.shouldHandleInternalNavigation(click, path, 'https://plusplus7.com'),
      ).toBe(false);
    }
    expect(
      publicRouting.shouldHandleInternalNavigation(
        click,
        '/lab/mysterious_space-not-a-game',
        'https://plusplus7.com',
      ),
    ).toBe(true);
  });

  it('keeps the archive rail on listings but removes it from the reading canvas', () => {
    const shouldShowArchiveRail = (
      publicRouting as unknown as {
        shouldShowArchiveRail?: (path: string) => boolean;
      }
    ).shouldShowArchiveRail;

    expect(shouldShowArchiveRail?.('/blog')).toBe(true);
    expect(shouldShowArchiveRail?.('/photos')).toBe(true);
    expect(shouldShowArchiveRail?.('/blog/security')).toBe(false);
    expect(shouldShowArchiveRail?.('/')).toBe(false);
  });

  it('identifies the owner workspace in document metadata', () => {
    const titleForPath = (
      publicRouting as unknown as {
        titleForPath?: (path: string, posts: SiteData['posts']) => string;
      }
    ).titleForPath;

    expect(titleForPath?.('/plusplus7_admin_portal', data.posts)).toBe('内容后台 | +7');
    expect(titleForPath?.('/blog/security', data.posts)).toBe('Security | +7');
    expect(titleForPath?.('/missing', data.posts)).toBe('页面未找到 | +7');
  });

  it('restores direct filter URLs and serializes state for browser history', () => {
    const first = parseBlogFilters('?tag=Security&year=2026&month=07&q=notes');
    expect(first).toEqual({ tag: 'Security', year: '2026', month: '07', query: 'notes' });
    expect(updateBlogFilterUrl('?tag=Security&year=2026', { month: '07', q: 'notes' })).toBe(
      '/blog?tag=Security&year=2026&month=07&q=notes',
    );
    const backState = parseBlogFilters('?tag=Life');
    expect(filterPublicPosts(data.posts, backState).map((post) => post.slug)).toEqual(['life']);
    expect(
      filterPublicPosts(data.posts, first, new Set(['security'])).map((post) => post.slug),
    ).toEqual(['security']);
  });

  it('keeps search failures scoped to an active query and permits retry', () => {
    expect(publicRouting.blogSearchStatus('security', false, false)).toBe('loading');
    expect(publicRouting.blogSearchStatus('security', false, true)).toBe('error');
    expect(publicRouting.blogSearchStatus('security', true, false)).toBe('ready');
    expect(publicRouting.blogSearchStatus('', false, true)).toBe('idle');
  });

  it('distinguishes published articles and unknown routes', () => {
    expect(classifyPublicRoute('/blog/security', data)).toBe('article');
    expect(classifyPublicRoute('/blog/draft', data)).toBe('not-found');
    expect(classifyPublicRoute('/unknown', data)).toBe('not-found');
  });

  it('treats malformed encoded route segments as not found', () => {
    expect(classifyPublicRoute('/blog/%E0%A4%A', data)).toBe('not-found');
    expect(classifyPublicRoute('/lab/%E0%A4%A', data)).toBe('not-found');
  });

  it('normalizes server directory redirects before resolving public routes', () => {
    expect(normalizePublicPath('/')).toBe('/');
    expect(normalizePublicPath('/blog/security/')).toBe('/blog/security');
    expect(normalizePublicPath('/about///')).toBe('/about');
  });

  it('surfaces article payload failures', async () => {
    const fetcher = async () => ({ ok: false }) as Response;
    await expect(loadArticlePayload('missing', fetcher as typeof fetch)).rejects.toThrow(
      'unavailable',
    );
  });

  it('splits safe highlight fragments for special and markup-like queries', () => {
    expect(
      highlightSegments('C++ <script> notes', 'C++ <script>')
        .filter((part) => part.match)
        .map((part) => part.text),
    ).toEqual(['C++', '<script>']);
    expect(highlightSegments('unchanged', '')).toEqual([{ text: 'unchanged', match: false }]);
  });
});

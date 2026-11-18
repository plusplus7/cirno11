import { findLabPage } from './public/lab';
import type { PublicArticlePayload, PublicPostSummary, SiteData } from '../shared/types';

export interface BlogFilters {
  tag: string;
  query: string;
  year: string;
  month: string;
}

export function normalizePublicPath(path: string): string {
  return path === '/' ? path : path.replace(/\/+$/, '');
}

export function decodePublicPathSegment(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

export type BlogSearchStatus = 'idle' | 'loading' | 'ready' | 'error';

export function blogSearchStatus(
  query: string,
  indexReady: boolean,
  failed: boolean,
): BlogSearchStatus {
  if (!query) return 'idle';
  if (failed) return 'error';
  return indexReady ? 'ready' : 'loading';
}

export interface NavigationIntent {
  button: number;
  defaultPrevented: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  target?: string;
  download?: boolean;
}

export function shouldHandleInternalNavigation(
  intent: NavigationIntent,
  href: string,
  origin: string,
): boolean {
  return shouldHandleLinkClick(intent, href, origin, intent.target, intent.download);
}

export function shouldHandleLinkClick(
  intent: Omit<NavigationIntent, 'target' | 'download'>,
  href: string,
  origin: string,
  target?: string,
  download?: boolean,
): boolean {
  if (
    intent.defaultPrevented ||
    intent.button !== 0 ||
    intent.metaKey ||
    intent.ctrlKey ||
    intent.shiftKey ||
    intent.altKey
  )
    return false;
  if (download || (target && target !== '_self')) return false;
  const url = new URL(href, origin);
  // This game owns its HTML documents and must bypass React navigation.
  if (url.pathname === '/lab/mysterious_space' || url.pathname.startsWith('/lab/mysterious_space/'))
    return false;
  return url.origin === origin;
}

export function shouldShowArchiveRail(path: string): boolean {
  return (
    path !== '/' &&
    path !== '/lab/carriage' &&
    path !== '/lab/reading-radio' &&
    !path.startsWith('/blog/')
  );
}

export function titleForPath(
  path: string,
  posts: PublicPostSummary[],
  labTools: SiteData['labTools'] = [],
): string {
  if (path === '/plusplus7_admin_portal') return '内容后台 | +7';
  const summary = path.startsWith('/blog/')
    ? posts.find((post) => `/blog/${post.slug}` === path)
    : undefined;
  if (summary) return `${summary.title} | +7`;
  if (path === '/guestbook') return '留言板 | +7';
  if (path === '/blog') return '文章 | +7';
  if (path === '/photos') return '摄影 | +7';
  if (path === '/lab/reading-radio') return '沿途阅读电台 · 实验 | +7';
  if (path === '/lab/carriage') return '旅行车厢 · 实验 | +7';
  if (path === '/lab') return '杂物间 | +7';
  if (path.startsWith('/lab/')) {
    const tool = findLabPage(labTools, decodePublicPathSegment(path.slice(5)));
    if (tool) return `${tool.name} | +7`;
  }
  if (path === '/about') return '关于我 | +7';
  if (path === '/') return '+7 | 加七';
  return '页面未找到 | +7';
}

export function photoHref(id: string): string {
  return `/photos?photo=${encodeURIComponent(id)}`;
}

export function parseBlogFilters(search: string): BlogFilters {
  const params = new URLSearchParams(search);
  return {
    tag: params.get('tag') ?? '',
    query: params.get('q') ?? '',
    year: params.get('year') ?? '',
    month: params.get('month') ?? '',
  };
}

export function updateBlogFilterUrl(
  search: string,
  changes: Partial<Record<'tag' | 'q' | 'year' | 'month', string>>,
): string {
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(changes))
    value ? params.set(key, value) : params.delete(key);
  return `/blog${params.size ? `?${params}` : ''}`;
}

export function filterPublicPosts(
  posts: PublicPostSummary[],
  filters: BlogFilters,
  searchSlugs?: Set<string>,
): PublicPostSummary[] {
  return posts.filter(
    (post) =>
      (!filters.tag || post.tags.includes(filters.tag)) &&
      (!filters.year || post.date.startsWith(filters.year)) &&
      (!filters.month ||
        post.date.match(/^\d{4}-(\d{1,2})/)?.[1].padStart(2, '0') === filters.month) &&
      (!searchSlugs || searchSlugs.has(post.slug)),
  );
}

export function classifyPublicRoute(
  path: string,
  data: SiteData,
):
  | 'guestbook'
  | 'home'
  | 'blog'
  | 'article'
  | 'photos'
  | 'lab'
  | 'lab-page'
  | 'carriage'
  | 'reading-radio'
  | 'about'
  | 'not-found' {
  if (path === '/guestbook') return 'guestbook';
  if (path === '/') return 'home';
  if (path === '/blog') return 'blog';
  if (path.startsWith('/blog/')) {
    const slug = decodePublicPathSegment(path.slice(6));
    return slug !== undefined && data.posts.some((post) => post.slug === slug)
      ? 'article'
      : 'not-found';
  }
  if (path === '/photos') return 'photos';
  if (path === '/lab/reading-radio') return 'reading-radio';
  if (path === '/lab/carriage') return 'carriage';
  if (path === '/lab') return 'lab';
  if (path.startsWith('/lab/')) {
    const id = decodePublicPathSegment(path.slice(5));
    return findLabPage(data.labTools, id) ? 'lab-page' : 'not-found';
  }
  if (path === '/about') return 'about';
  return 'not-found';
}

export async function loadArticlePayload(
  slug: string,
  fetcher: typeof fetch = fetch,
): Promise<PublicArticlePayload> {
  const response = await fetcher(`/data/posts/${encodeURIComponent(slug)}.json`);
  if (!response.ok) throw new Error('Article payload unavailable');
  return response.json() as Promise<PublicArticlePayload>;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

export function highlightSegments(text: string, rawQuery: string): HighlightSegment[] {
  const terms = [...new Set(rawQuery.trim().split(/\s+/).filter(Boolean))]
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!terms.length) return [{ text, match: false }];
  const pattern = new RegExp(`(${terms.join('|')})`, 'giu');
  return text
    .split(pattern)
    .filter(Boolean)
    .map((part) => ({
      text: part,
      match: terms.some((term) => new RegExp(`^${term}$`, 'iu').test(part)),
    }));
}

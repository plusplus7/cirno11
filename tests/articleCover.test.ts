import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { App, Home } from '../src/client/App';
import { renderPrerenderedArticle } from '../src/shared/routeDocuments';

vi.mock('../src/client/generated/site-data.json', () => ({ default: {
  version: 2,
  posts: [{ title: 'Mountain journal', slug: 'mountain', date: '2026-09-18', tags: [], cover: '/media/cover.jpg?view=wide&v=1', excerpt: 'A walk', wordCount: 100, readingMinutes: 1, relatedSlugs: [] }],
  photos: [], labTools: [], friendLinks: [], about: { heading: 'About', intro: '', sections: [] }, archives: [],
  home: { recentPostSlugs: ['mountain'], photoIds: [], labToolIds: [], stats: { posts: 1, photos: 0, labTools: 0, tags: 0 } },
} }));

afterEach(() => vi.unstubAllGlobals());

describe('configured article covers', () => {
  it('renders the configured cover on the home writing entry', () => {
    const html = renderToStaticMarkup(createElement(Home, { navigate: () => undefined }));
    expect(html).toMatch(/<img[^>]+src="\/media\/cover.jpg\?view=wide&amp;v=1"/);
  });

  it('renders the cover in the archive without losing its article link', () => {
    vi.stubGlobal('window', { location: { pathname: '/blog', search: '', origin: 'https://example.com' } });
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toMatch(/<img[^>]+src="\/media\/cover.jpg\?view=wide&amp;v=1"/);
    expect(html).toContain('href="/blog/mountain"');
  });

  it('renders an escaped cover in the readable static article, and omits absent or unsafe covers', () => {
    const post = { title: 'Mountain', slug: 'mountain', date: '2026-09-18', tags: [], html: '<p>A walk</p>', headings: [], wordCount: 100, readingMinutes: 1, relatedSlugs: [] };
    const html = renderPrerenderedArticle({ ...post, cover: '/media/cover.jpg?a=1&b=2"' });
    expect(html).toContain('src="/media/cover.jpg?a=1&amp;b=2&quot;"');
    expect(renderPrerenderedArticle(post)).not.toContain('<img');
    expect(renderPrerenderedArticle({ ...post, cover: 'javascript:alert(1)' })).not.toContain('<img');
  });
});

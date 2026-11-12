import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArticleCover } from '../src/client/ArticleCover';
import { validateArticlePayload } from '../src/shared/validation';
import { App } from '../src/client/App';
import { Home } from '../src/client/public/pages/Home';
import { renderPrerenderedArticle } from '../src/shared/routeDocuments';

vi.mock('../src/client/generated/site-data.json', () => ({
  default: {
    version: 2,
    posts: [
      {
        title: 'Mountain journal',
        slug: 'mountain',
        date: '2026-09-18',
        tags: [],
        cover: '/media/cover.jpg?view=wide&v=1',
        coverImage: {
          src: '/generated/covers/test-960.jpg',
          width: 1440,
          height: 960,
          sizes: '100vw',
          sources: [
            {
              format: 'avif',
              srcSet: '/generated/covers/test-480.avif 480w, /generated/covers/test-960.avif 960w',
            },
          ],
        },
        excerpt: 'A walk',
        wordCount: 100,
        readingMinutes: 1,
        relatedSlugs: [],
      },
    ],
    photos: [],
    labTools: [],
    friendLinks: [],
    about: { heading: 'About', intro: '', sections: [] },
    archives: [],
    home: {
      recentPostSlugs: ['mountain'],
      photoIds: [],
      labToolIds: [],
      stats: { posts: 1, photos: 0, labTools: 0, tags: 0 },
    },
  },
}));

afterEach(() => vi.unstubAllGlobals());

describe('configured article covers', () => {
  it('renders the configured cover on the home writing entry', () => {
    const html = renderToStaticMarkup(createElement(Home, { navigate: () => undefined }));
    expect(html).toContain('src="/generated/covers/test-960.jpg"');
    expect(html).toContain('type="image/avif"');
    expect(html).not.toContain('/media/cover.jpg');
  });

  it('renders the cover in the archive without losing its article link', () => {
    vi.stubGlobal('window', {
      location: { pathname: '/blog', search: '', origin: 'https://example.com' },
    });
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('src="/generated/covers/test-960.jpg"');
    expect(html).toContain('type="image/avif"');
    expect(html).not.toContain('/media/cover.jpg');
    expect(html).toContain('href="/blog/mountain"');
  });

  it('renders an escaped cover in the readable static article, and omits absent or unsafe covers', () => {
    const post = {
      title: 'Mountain',
      slug: 'mountain',
      date: '2026-09-18',
      tags: [],
      html: '<p>A walk</p>',
      headings: [],
      wordCount: 100,
      readingMinutes: 1,
      relatedSlugs: [],
    };
    const html = renderPrerenderedArticle({
      ...post,
      cover: '/media/cover.jpg?a=1&b=2"',
      coverImage: {
        src: '/generated/covers/test-960.jpg',
        width: 1440,
        height: 960,
        sizes: '100vw',
        sources: [{ format: 'avif', srcSet: '/generated/covers/test-960.avif 960w' }],
      },
    });
    expect(html).toContain('src="/generated/covers/test-960.jpg"');
    expect(html).toContain('type="image/avif"');
    expect(html).not.toContain('/media/cover.jpg');
    expect(renderPrerenderedArticle({ ...post, cover: '/media/original.jpg' })).not.toContain(
      '<img',
    );
    expect(renderPrerenderedArticle(post)).not.toContain('<img');
    expect(renderPrerenderedArticle({ ...post, cover: 'javascript:alert(1)' })).not.toContain(
      '<img',
    );
  });
});

it('never falls back to an original when presentation is unavailable or invalid', () => {
  expect(
    renderToStaticMarkup(
      createElement(ArticleCover, {
        cover: 'https://public.example/original-22MB.jpg',
        title: 'Missing',
      }),
    ),
  ).toBe('');
  const post = {
    title: 'X',
    slug: 'x',
    date: '2026-01-01',
    tags: [],
    html: '<p>x</p>',
    headings: [],
    relatedSlugs: [],
    wordCount: 1,
    readingMinutes: 1,
  };
  expect(() =>
    validateArticlePayload({
      ...post,
      coverImage: { src: 'https://private.example/original.jpg', sources: [null] },
    }),
  ).toThrow('generated responsive cover metadata');
});

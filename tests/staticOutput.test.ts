import { describe, expect, it } from 'vitest';
import { injectRouteDocument, renderPrerenderedArticle } from '../src/shared/routeDocuments';

describe('static route documents', () => {
  it('injects crawlable escaped metadata without removing built assets', () => {
    const shell =
      '<html><head><title>Old</title><script src="/static/app.js"></script></head><body></body></html>';
    const html = injectRouteDocument(shell, {
      title: 'A & B',
      description: 'Read <this>',
      canonical: 'https://example.com/blog/post',
      route: '/blog/post',
      baseUrl: 'https://example.com',
      post: {
        title: 'A & B',
        slug: 'post',
        date: '2026-07-28',
        tags: [],
        excerpt: 'Read',
        wordCount: 120,
        readingMinutes: 1,
        relatedSlugs: [],
      },
    });
    expect(html).toContain('<title>A &amp; B</title>');
    expect(html).toContain('name="description" content="Read &lt;this&gt;"');
    expect(html).toContain('rel="canonical" href="https://example.com/blog/post"');
    expect(html).toContain('property="og:type" content="article"');
    expect(html).toContain('src="/static/app.js"');
    expect(html).toContain('window.__INITIAL_ROUTE__="/blog/post"');
  });

  it('embeds sanitized article content with a progressive enhancement marker', () => {
    const article = {
      title: '文章 <A>',
      slug: 'article-a',
      date: '2026-07-29',
      tags: ['Test'],
      html: '<h2 id="section">Section</h2><p>Formula: $f(x)=g(x)+h(x)$$</p>',
      headings: [{ id: 'section', text: 'Section', level: 2 }],
      wordCount: 20,
      readingMinutes: 1,
      relatedSlugs: [],
    };
    const shell = '<html><head><title>Old</title></head><body><div id="root"></div></body></html>';
    const html = injectRouteDocument(shell, {
      title: article.title,
      description: 'Body',
      canonical: 'https://example.com/blog/article-a',
      route: '/blog/article-a',
      baseUrl: 'https://example.com',
      post: { ...article, excerpt: 'Body' },
      article,
    });
    expect(html).toContain('data-prerendered-article');
    expect(html).toContain('data-article-slug="article-a"');
    expect(html).toContain('<h1>文章 &lt;A&gt;</h1>');
    expect(html).toContain('<h2 id="section">Section</h2>');
    expect(html).toContain('$f(x)=g(x)+h(x)$$');
    expect(renderPrerenderedArticle(article)).not.toContain('<script>');
  });
});

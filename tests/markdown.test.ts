import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  calculateReadingStats,
  parsePostMarkdown,
  publishedPosts,
  renderMarkdown,
  renderMarkdownWithOutline,
  serializePostMarkdown,
} from '../src/server/content/markdown';
import { articleProgress } from '../src/client/ArticleReadingExperience';

const readingFixture = fs.readFileSync(
  new URL('./fixtures/reading-article.md', import.meta.url),
  'utf8',
);

describe('markdown posts', () => {
  it('parses and serializes frontmatter', () => {
    const post = parsePostMarkdown(
      'posts/2026-05-05-hello.md',
      `---
title: Hello
slug: hello
date: "2026-05-05"
tags:
  - react
published: true
---

# Body
`,
    );

    expect(post.frontmatter.slug).toBe('hello');
    expect(post.frontmatter.tags).toEqual(['react']);
    expect(serializePostMarkdown(post)).toContain('title: Hello');
  });

  it('filters drafts from published posts', () => {
    const published = parsePostMarkdown(
      'posts/a.md',
      '---\ntitle: A\nslug: a\ndate: "2026-01-02"\npublished: true\n---\nA',
    );
    const draft = parsePostMarkdown(
      'posts/b.md',
      '---\ntitle: B\nslug: b\ndate: "2026-01-03"\npublished: false\n---\nB',
    );

    expect(publishedPosts([draft, published])).toEqual([published]);
  });

  it('renders markdown without raw html execution', () => {
    expect(renderMarkdown('<script>alert(1)</script>')).not.toContain('<script>');
  });

  it('renders safe image html tags from markdown', () => {
    const html = renderMarkdown('<img src="https://example.com/a.jpg" alt="A photo" width=800 />');

    expect(html).toContain('<img src="https://example.com/a.jpg" alt="A photo" width="800">');
  });

  it('renders image html tags with curly quotes', () => {
    const html = renderMarkdown('<img src=“https://example.com/a.jpg” width=800 />');

    expect(html).toContain('<img src="https://example.com/a.jpg" alt="" width="800">');
  });

  it('does not preserve unsafe image html attributes', () => {
    const html = renderMarkdown('<img src="x.jpg" onerror="alert(1)" style="width: 100vw" />');

    expect(html).toContain('<img src="x.jpg" alt="">');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('style=');
    expect(renderMarkdown('<img src="javascript:alert(1)" alt="unsafe" />')).not.toContain('<img');
  });

  it('renders lab page markdown body with the same safety rules', () => {
    const html = renderMarkdown('# Lab Page\n\n<script>alert(1)</script>\n\nUseful content.');

    expect(html).toContain('<h1>Lab Page</h1>');
    expect(html).toContain('<p>Useful content.</p>');
    expect(html).not.toContain('<script>');
  });

  it('generates stable unique outlines for Chinese, bilingual, duplicate, and punctuation headings', () => {
    const { html, headings } = renderMarkdownWithOutline(
      parsePostMarkdown('fixture.md', readingFixture).body,
    );
    expect(headings.map((heading) => heading.id)).toEqual([
      '中文标题',
      '中文标题-2',
      'hello-世界',
      'section',
    ]);
    for (const heading of headings) expect(html).toContain(`id="${heading.id}"`);
    expect(
      renderMarkdownWithOutline(parsePostMarkdown('fixture.md', readingFixture).body).headings,
    ).toEqual(headings);
  });

  it('calculates deterministic reading statistics without counting fenced code', () => {
    const stats = calculateReadingStats(parsePostMarkdown('fixture.md', readingFixture).body);
    expect(stats.wordCount).toBeGreaterThan(10);
    expect(stats.readingMinutes).toBe(1);
    expect(calculateReadingStats('```ts\nconst hiddenWords = true;\n```')).toEqual({
      wordCount: 0,
      readingMinutes: 1,
    });
  });

  it('clamps reading progress at both ends of an article', () => {
    const article = (top: number) =>
      ({ scrollHeight: 1000, getBoundingClientRect: () => ({ top }) }) as HTMLElement;
    expect(articleProgress(article(200), 600)).toBe(0);
    expect(articleProgress(article(-2_000), 600)).toBe(100);
    expect(articleProgress(article(-300), 600)).toBeGreaterThan(0);
  });
});

it('accepts implicit YAML or no metadata and rejects other declarations as a content error', () => {
  expect(parsePostMarkdown('posts/plain.md', '# Plain').body).toBe('# Plain');
  expect(
    parsePostMarkdown('posts/yaml.md', '---yaml\ntitle: YAML\n---\nText').frontmatter.title,
  ).toBe('YAML');
  expect(() =>
    parsePostMarkdown('posts/json.md', '\uFEFF---json\n{"title":"JSON"}\n---\nText'),
  ).toThrow('Unsupported frontmatter language in posts/json.md');
});

it('renders image punctuation as data and leaves image examples as code', () => {
  const punctuation = '中文 & "$&"';
  const html = renderMarkdown(
    `<img src="/a.png" alt='${punctuation}'>\n\n\`<img src="/example.png">\``,
  );
  expect(html).toContain('alt="中文 &amp; &quot;$&amp;&quot;"');
  expect(html).toContain('<code>&lt;img src=&quot;/example.png&quot;&gt;</code>');
  expect(html).not.toContain('<img src="/example.png"');
});

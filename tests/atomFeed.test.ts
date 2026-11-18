import { afterAll, beforeAll, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from '@playwright/test';
import { buildAtomFeed } from '../src/shared/atomFeed';
import { buildDiscovery } from '../src/shared/discovery';
import { publishedPosts } from '../src/server/content/markdown';
import type { BlogPost } from '../src/shared/types';

let browser: Browser;
let page: Page;
beforeAll(async () => {
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();
});
afterAll(async () => {
  await browser?.close();
});

const source = (slug: string, date: string, published = true): BlogPost => ({
  path: `posts/${slug}.md`,
  frontmatter: { slug, title: slug, date, tags: [], published, summary: `${slug} summary` },
  body: `PRIVATE_FULL_BODY_${slug}`,
});
const summaries = buildDiscovery(
  publishedPosts([source('old', '2020-01-01'), source('新文章', '2026-11-16')]),
).summaries;
const generatedAt = '2026-11-16T01:00:00.000Z';
async function parse(xml: string) {
  return page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror'))
      throw new Error(doc.documentElement.textContent ?? 'Invalid XML');
    const text = (el: Element, selector: string) => el.querySelector(selector)?.textContent;
    const root = doc.documentElement;
    return {
      namespace: root.namespaceURI,
      title: text(root, ':scope > title'),
      id: text(root, ':scope > id'),
      author: text(root, ':scope > author > name'),
      updated: text(root, ':scope > updated'),
      links: Array.from(root.children)
        .filter((el) => el.localName === 'link')
        .map((el) => ({
          href: el.getAttribute('href'),
          rel: el.getAttribute('rel'),
          type: el.getAttribute('type'),
        })),
      entries: Array.from(root.querySelectorAll('entry')).map((el) => ({
        title: text(el, 'title'),
        id: text(el, 'id'),
        href: el.querySelector('link')?.getAttribute('href'),
        updated: text(el, 'updated'),
        summary: text(el, 'summary'),
        summaryType: el.querySelector('summary')?.getAttribute('type') ?? 'text',
        contentCount: el.querySelectorAll('content').length,
      })),
    };
  }, xml);
}

it('provides complete Atom metadata under the configured base URL', async () => {
  const feed = await parse(buildAtomFeed(summaries, 'https://blog.example/', generatedAt));
  expect(feed.namespace).toBe('http://www.w3.org/2005/Atom');
  expect(feed.title).toBe('+7 | 加七');
  expect(feed.id).toBe('https://blog.example');
  expect(feed.author).toBe('加七');
  expect(feed.updated).toBe(generatedAt);
  expect(feed.links).toEqual([
    { href: 'https://blog.example/atom.xml', rel: 'self', type: 'application/atom+xml' },
    { href: 'https://blog.example/', rel: 'alternate', type: 'text/html' },
  ]);
  expect(feed.entries[0]).toMatchObject({
    id: 'https://blog.example/blog/%E6%96%B0%E6%96%87%E7%AB%A0',
    href: 'https://blog.example/blog/%E6%96%B0%E6%96%87%E7%AB%A0',
    updated: '2026-11-16T00:00:00.000Z',
    summaryType: 'text',
    contentCount: 0,
  });
});

it('preserves plain multilingual text and escapes markup instead of creating XML elements', async () => {
  const title = '中文 & <entry> "星星" 🌟';
  const feed = await parse(
    buildAtomFeed(
      [{ ...summaries[0], title, summary: '</summary><content>假的 & 正文</content>' }],
      'https://example.com',
      generatedAt,
    ),
  );
  expect(feed.entries).toHaveLength(1);
  expect(feed.entries[0]).toMatchObject({
    title,
    summary: '</summary><content>假的 & 正文</content>',
    contentCount: 0,
  });
});

it('normalizes XML-forbidden code points while preserving valid whitespace and emoji', async () => {
  const feed = await parse(
    buildAtomFeed(
      [{ ...summaries[0], summary: '\u0000\u0001\ud800\ufffe\uffff正常\t\n🌟' }],
      'https://example.com',
      generatedAt,
    ),
  );
  expect(feed.entries[0].summary).toBe('正常\t\n🌟');
});

it('uses excerpt fallback and supports empty archives', async () => {
  const feed = await parse(
    buildAtomFeed(
      [{ ...summaries[0], summary: '', excerpt: '摘要 fallback' }],
      'https://example.com',
      generatedAt,
    ),
  );
  expect(feed.entries[0].summary).toBe('摘要 fallback');
  const empty = await parse(buildAtomFeed([], 'https://example.com', generatedAt));
  expect(empty.entries).toEqual([]);
  expect(empty.author).toBe('加七');
  expect(empty.updated).toBe(generatedAt);
});

it('keeps entry identities stable across rebuilds and orders newest first', async () => {
  const feed = await parse(
    buildAtomFeed([...summaries].reverse(), 'https://example.com', generatedAt),
  );
  expect(feed.entries.map((entry) => entry.title)).toEqual(['新文章', 'old']);
  const rebuilt = await parse(
    buildAtomFeed(summaries, 'https://example.com', '2026-11-17T00:00:00.000Z'),
  );
  expect(rebuilt.entries.map((entry) => entry.id)).toEqual(feed.entries.map((entry) => entry.id));
});

it('excludes drafts, full bodies and withdrawn entries through the real public discovery boundary', async () => {
  const published = source('public', '2026-11-16');
  const withdrawn = source('withdrawn', '2026-11-15');
  const draft = source('SECRET_DRAFT', '2026-11-17', false);
  const generate = (posts: BlogPost[]) =>
    buildAtomFeed(
      buildDiscovery(publishedPosts(posts)).summaries,
      'https://example.com',
      generatedAt,
    );
  const before = generate([published, withdrawn, draft]);
  expect((await parse(before)).entries.map((entry) => entry.title)).toEqual([
    'public',
    'withdrawn',
  ]);
  expect(before).not.toContain('SECRET_DRAFT');
  expect(before).not.toContain('PRIVATE_FULL_BODY');
  const after = await parse(
    generate([
      published,
      { ...withdrawn, frontmatter: { ...withdrawn.frontmatter, published: false } },
      draft,
    ]),
  );
  expect(after.entries.map((entry) => entry.title)).toEqual(['public']);
});

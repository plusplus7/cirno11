import { expect, it } from 'vitest';
import { buildDiscovery } from '../src/shared/discovery';
import { postExcerpt } from '../src/client/public/archive';
import { buildAtomFeed } from '../src/shared/atomFeed';
import { renderPrerenderedArticle } from '../src/shared/routeDocuments';
import type { BlogPost } from '../src/shared/types';

function article(body: string, summary?: string) {
  const post: BlogPost = {
    path: 'trip.md',
    frontmatter: {
      slug: 'trip',
      title: '旅行札记',
      date: '2026-01-01',
      tags: [],
      published: true,
      summary,
    },
    body,
  };
  const discovery = buildDiscovery([post]);
  return { preview: discovery.summaries[0], payload: discovery.payloads.get('trip')! };
}

it.each(['<!-- more -->', '!-- more --', '&lt;!-- more --&gt;', '<!--more-->'])(
  'omits only standalone %s lines from the generated excerpt',
  (marker) => {
    const { preview, payload } = article(`起点\n${marker}\n下一站\n\n${marker}\n\n终点`);
    expect(preview.excerpt).toBe('起点 下一站 终点');
    expect(payload.html).toContain('more');
  },
);

it('retains marker literals in fenced, indented and inline code and in explanatory prose', () => {
  const { preview } = article(
    [
      '```html',
      '<!-- more -->',
      '```',
      '',
      '    <!-- more -->',
      '',
      '`<!-- more -->`',
      '',
      '示例 <!-- more --> 说明',
      '',
      '<!-- more -->',
    ].join('\n'),
  );
  expect(preview.excerpt).toBe('<!-- more --> <!-- more --> <!-- more --> 示例 <!-- more --> 说明');
});

it('keeps ordinary text and favors an explicit author summary', () => {
  expect(article('沿**山路**，看 A & B。').preview.excerpt).toBe('沿山路，看 A & B。');
  expect(article('开头\n\n<!-- more -->', '作者导语 & 说明').preview.excerpt).toBe(
    '作者导语 & 说明',
  );
});

it.each([
  ['一段。\n\n后文。', '一段。', false],
  [
    '**第一段** A & B。\n\n[第二段](https://example.com)。\n\n后文。',
    '第一段   A & B。\n 第二段。',
    false,
  ],
  ['第一段。\n\n第二段有补充。', '第一段。 第二段', true],
  ['第一段。\n\n第二段。', '独立导语。', true],
  ['## 标题\n\n第一段。', '第一段。', true],
  ['第一段。\n\n![图](/photo.jpg)\n\n第二段。', '第一段。 第二段。', true],
  ['第一段。\n\n`第二段。`', '第一段。 第二段。', true],
  ['> 第一段。', '第一段。', true],
  ['a part', 'apart', true],
  ['正文。', undefined, false],
])('displays the article summary only for distinct opening text (%s)', (body, summary, visible) => {
  const { payload, preview } = article(body, summary);
  const html = renderPrerenderedArticle(payload);
  expect(html.includes('class="article-summary"')).toBe(visible);
  expect(html).toContain(payload.html);
  expect(preview.summary).toBe(summary);
});

it('recognizes a separator even when the following Markdown line break is explicit', () => {
  expect(article('起点  \n<!-- more -->  \n终点').preview.excerpt).toBe('起点 终点');
});

it('keeps an image-only post publishable when the separator is its only prose', () => {
  const { preview, payload } = article('![雪山](/mountain.jpg)\n\n<!-- more -->');
  expect(preview.excerpt.trim()).toBeTruthy();
  expect(preview.excerpt).not.toContain('more');
  expect(payload.html).toContain('alt="雪山"');
});

it('removes a standalone divider from the author preview while retaining literal code and publication metadata', () => {
  const summary = [
    '作者导语',
    '&lt;!-- more --&gt;',
    '代码示例',
    '',
    '```html',
    '<!-- more -->',
    '```',
  ].join('\n');
  const { preview, payload } = article('正文摘录。', summary);
  const expected = '作者导语\n代码示例\n\n```html\n<!-- more -->\n```';
  expect(preview.excerpt).toBe(expected);
  expect(postExcerpt(preview)).toBe(expected);
  expect(payload.summary).toBe(summary);
  expect(preview.summary).toBe(summary);
  expect(buildAtomFeed([preview], 'https://example.com', '2026-01-01')).toContain(
    '代码示例\n\n```html\n&lt;!-- more --&gt;',
  );
});

it('uses the body excerpt when a migrated author summary consists solely of the separator', () => {
  const { preview } = article('沿途的星光。', '!-- more --');
  expect(postExcerpt(preview)).toBe('沿途的星光。');
});

it('preserves author punctuation, Markdown spelling, spacing and line endings around a divider', () => {
  const summary = '2019 -- 2020 (c)\r\n\r\n<!-- more -->\r\n\r\n2022 (tm) **星星**  ';
  expect(article('正文', summary).preview.excerpt).toBe(
    '2019 -- 2020 (c)\r\n\r\n\r\n2022 (tm) **星星**  ',
  );
});

it('removes only prose dividers beside fenced, indented and multiline inline code in a summary', () => {
  const examples = [
    '~~~html',
    '<!-- more -->',
    '~~~',
    '',
    '    &lt;!-- more --&gt;',
    '',
    '行内 ``开头',
    '!-- more --',
    '结尾`` 保留 (tm)。',
  ].join('\n');
  const summary = '作者 -- 导语\n!-- more --\n\n' + examples + '\n\n<!--more-->\n原文。';
  expect(article('正文', summary).preview.excerpt).toBe(
    '作者 -- 导语\n\n' + examples + '\n\n原文。',
  );
});

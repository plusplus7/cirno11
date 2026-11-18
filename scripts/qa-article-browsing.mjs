import { chromium, expect } from '@playwright/test';
import { buildDiscovery } from '../src/shared/discovery.ts';
import { startArchivePreview } from './lib/archiveBrowserPreview.mjs';

const first = '天亮了，A & B 出发。';
const second = '先去山里，再去海边。';
const cases = [
  {
    slug: 'divider',
    title: '旧游记',
    body: '路上\n\n<!-- more -->\n\n`<!-- more -->`',
    excerpt: '路上 <!-- more -->',
  },
  { slug: 'duplicate', title: '重复的开头', summary: first + '\n\n' + second },
  { slug: 'partial', title: '部分相似', summary: first + ' 先去山里', show: true },
  {
    slug: 'distinct',
    title: '作者导语',
    summary: '2019 -- 2020 (c)\n<!-- more -->\n**星星** 2022 (tm)',
    excerpt: '2019 -- 2020 (c)\n**星星** 2022 (tm)',
    show: true,
  },
];
const { summaries, payloads } = buildDiscovery(
  cases.map(({ slug, title, summary, body }) => ({
    path: slug + '.md',
    frontmatter: { slug, title, summary, date: '2026-11-18', tags: [], published: true },
    body: body || first + '\n\n' + second + '\n\n后文。',
  })),
);
const preview = await startArchivePreview();
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addInitScript((posts) => {
    window.archiveBrowserFixture = {
      posts,
      photos: [],
      labTools: [],
      friendLinks: [],
      home: {
        recentPostSlugs: posts.slice(0, 3).map((post) => post.slug),
        photoIds: [],
        labToolIds: [],
        stats: { posts: posts.length, photos: 0, labTools: 0, tags: 0 },
      },
    };
  }, summaries);
  await page.route('**/data/posts/*.json', (route) =>
    route.fulfill({
      json: payloads.get(new URL(route.request().url()).pathname.split('/').pop().slice(0, -5)),
    }),
  );
  await page.route('**/api/guestbook/**', (route) =>
    route.fulfill({ status: 503, json: { ok: false } }),
  );
  await page.goto(preview.origin);
  await expect(page.locator('.home-lead-story > p:not(.post-meta)')).toHaveText(cases[0].excerpt);
  await page.locator('[aria-labelledby="home-recent-title"] a[href="/blog"]').click();
  for (const { slug, title, summary, excerpt, show } of cases) {
    const row = page
      .locator('.post-row')
      .filter({ has: page.getByRole('link', { name: title, exact: true }) });
    await expect(row.locator('.post-row-content > p')).toHaveText(excerpt || summary);
    await row.getByRole('link', { name: title, exact: true }).click();
    await expect(page.locator('.article-reading-layout .article-body')).toBeVisible();
    await expect(page.locator('.article-header .article-summary')).toHaveCount(show ? 1 : 0);
    if (show) await expect(page.locator('.article-summary')).toHaveText(summary);
    if (slug === 'divider')
      await expect(page.locator('.article-body code')).toHaveText('<!-- more -->');
    else await expect(page.locator('.article-body p')).toHaveText([first, second, '后文。']);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      summary || excerpt,
    );
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      'content',
      summary || excerpt,
    );
    await page.locator('.article .back-link').click();
  }
  console.log(
    'Verified home and archive excerpts, four client-side detail cases, complete body and description metadata.',
  );
} finally {
  await browser?.close();
  await preview.close();
}

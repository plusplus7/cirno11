import { chromium, expect } from '@playwright/test';
import { buildDiscovery } from '../src/shared/discovery.ts';
import { renderPrerenderedArticle } from '../src/shared/routeDocuments.ts';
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
const readingFixture = {
  path: 'interaction.md',
  frontmatter: {
    slug: 'interaction',
    title: '阅读交互验收',
    date: '2026-11-17',
    tags: ['reading'],
    published: true,
  },
  body: [
    '## 第一节',
    '![验收图片](/images/lab/lab-carriage-preview.webp)',
    '```js\nconst sample = "双语";\nconsole.log(sample);\n```',
    '## 第二节',
    ...Array.from({ length: 40 }, (_, index) => '阅读段落 ' + index),
    '## 第三节',
    ...Array.from({ length: 40 }, (_, index) => '结尾段落 ' + index),
  ].join('\n\n'),
};
const { summaries, payloads } = buildDiscovery([
  ...cases.map(({ slug, title, summary, body }) => ({
    path: slug + '.md',
    frontmatter: { slug, title, summary, date: '2026-11-18', tags: [], published: true },
    body: body || first + '\n\n' + second + '\n\n后文。',
  })),
  readingFixture,
]);
const preview = await startArchivePreview();
let browser;
try {
  browser = await chromium.launch();
  const page = await openArticleFixture();
  const articleChunk = findChunk(page, '正在加载文章');
  const readingChunk = findChunk(page, '文章阅读进度');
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
  await verifyArticleRequestOrder(page);
  await verifyArticleChunkRecovery(await articleChunk, await readingChunk);
  await verifyReadingInteractions();
  console.log(
    'Verified article excerpts, complete bodies, metadata, request ordering and chunk recovery.',
  );
} finally {
  await browser?.close();
  await preview.close();
}

async function openArticleFixture(options) {
  const page = await browser.newPage(options);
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
    route.fulfill({ json: { ok: true, data: { enabled: false, items: [] } } }),
  );
  return page;
}

async function verifyReadingInteractions() {
  const page = await openArticleFixture({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  const secondId = payloads.get('interaction').headings[1].id;
  const articleUrl = preview.origin + '/blog/interaction';
  const body = page.locator('.article-reading-layout .article-body');
  const second = body.getByRole('heading', { name: '第二节' });
  const progress = page.getByRole('progressbar', { name: '文章阅读进度' });
  try {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(articleUrl + '#' + encodeURIComponent(secondId));
    await expect(second).toBeFocused();
    await expect(progress).toHaveAttribute('aria-valuemin', '0');
    await expect(progress).toHaveAttribute('aria-valuemax', '100');
    await expect
      .poll(async () => Number(await progress.getAttribute('aria-valuenow')))
      .toBeGreaterThan(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(progress).toHaveAttribute('aria-valuenow', '0');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(progress).toHaveAttribute('aria-valuenow', '100');

    const outlineToggle = page.getByRole('button', { name: '展开文章目录' });
    await outlineToggle.press('Enter');
    const outline = page.getByRole('navigation', { name: '文章目录' });
    await outline.getByRole('button', { name: '第二节', exact: true }).press('Enter');
    await expect(second).toBeFocused();
    await expect(
      outline.locator('li.active').getByRole('button', { name: '第二节', exact: true }),
    ).toHaveCount(1);
    expect(await second.evaluate((heading) => heading.getBoundingClientRect().top)).toBeLessThan(
      200,
    );

    const copy = body.getByRole('button', { name: '复制代码块' });
    const exactCode = await body.locator('pre code').textContent();
    await copy.press('Enter');
    await expect(page.locator('.sr-status')).toHaveText('代码已复制');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exactCode);
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error('Clipboard unavailable'));
    });
    await copy.press('Enter');
    await expect(page.locator('.sr-status')).toHaveText('无法访问剪贴板，请手动复制代码');

    const trigger = body.getByRole('button', { name: '查看大图：验收图片' });
    await trigger.press('Enter');
    const dialog = page.getByRole('dialog', { name: '验收图片' });
    const close = dialog.getByRole('button', { name: '关闭' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(await trigger.evaluate((element) => element.matches(':focus-visible'))).toBe(true);

    await page.goto(preview.origin + '/blog');
    await page.getByRole('link', { name: '阅读交互验收', exact: true }).first().click();
    await trigger.press('Enter');
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toHaveCount(0);
    await expect(progress).toHaveCount(0);
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
  } finally {
    await page.close();
  }
}

async function findChunk(page, marker) {
  const response = await page.waitForEvent('response', async (candidate) => {
    if (!candidate.url().includes('/static/js/async/')) return false;
    return (await candidate.text()).includes(marker);
  });
  return response.url();
}

async function verifyArticleRequestOrder(page) {
  await page.goto(preview.origin + '/blog/divider');
  await expect(page.getByRole('heading', { name: cases[0].title })).toBeVisible();
  const next = page.locator('.article-navigation a').first();
  const nextSlug = (await next.getAttribute('href')).split('/').pop();
  let finish;
  const delayed = new Promise((resolve) => {
    finish = resolve;
  });
  const nextPayload = '**/data/posts/' + nextSlug + '.json';
  await page.route(nextPayload, async (route) => {
    await delayed;
    await route.fulfill({ json: payloads.get(nextSlug) });
  });
  try {
    await Promise.all([page.waitForRequest(nextPayload), next.click()]);
    await page.goBack();
    await expect(page.getByRole('heading', { name: cases[0].title })).toBeVisible();
    const received = page.waitForResponse(nextPayload);
    finish();
    await (await received).finished();
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await expect(page).toHaveURL(/\/blog\/divider$/);
    await expect(page).toHaveTitle(cases[0].title + ' | +7');
    await expect(page.locator('.article-body code')).toHaveText('<!-- more -->');
  } finally {
    finish();
    await page.unroute(nextPayload);
  }
}

async function verifyArticleChunkRecovery(articleChunk, readingChunk) {
  const page = await openArticleFixture();
  const articleUrl = preview.origin + '/blog/divider';
  await page.route(articleChunk, (route) => route.abort(), { times: 1 });
  await page.goto(preview.origin + '/blog');
  await page.getByRole('link', { name: cases[0].title, exact: true }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('文章');
  await expect(page.getByRole('navigation', { name: 'Public navigation' })).toBeVisible();
  await alert.getByRole('button', { name: '重试' }).click();
  await expect(page.locator('.article-reading-layout code')).toHaveText('<!-- more -->');
  await page.close();

  const direct = await openArticleFixture();
  await direct.route(articleUrl, async (route) => {
    const response = await route.fetch();
    const prerendered = renderPrerenderedArticle(payloads.get('divider'));
    const body = (await response.text()).replace(
      '<div id="root"></div>',
      prerendered + '<div id="root"></div>',
    );
    await route.fulfill({ response, body });
  });
  await direct.route(articleChunk, (route) => route.abort());
  await direct.goto(articleUrl);
  await expect(direct.getByRole('alert')).toContainText('文章');
  await expect(direct.locator('[data-prerendered-article] code')).toHaveText('<!-- more -->');
  await direct.getByRole('navigation', { name: 'Public navigation' }).getByText('文章').click();
  await expect(direct.locator('[data-prerendered-article]')).toHaveCount(0);
  await direct.close();

  const reading = await openArticleFixture();
  const failed = reading.waitForEvent('requestfailed', (request) => request.url() === readingChunk);
  await reading.route(readingChunk, (route) => route.abort());
  await reading.goto(articleUrl);
  await failed;
  await expect(reading.locator('.article-body code')).toHaveText('<!-- more -->');
  await expect(reading.getByRole('navigation', { name: '文章导航' })).toBeVisible();
  await reading.close();
}

import { articleHeaderSummary } from './articlePresentation';
import { articleCoverImage } from './articleCover';
import type { PublicArticlePayload, PublicPostSummary, ResponsiveImage } from './types';

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The document parser can start several inline photo downloads before the
// app's scripts are ready. Keep the first photo at its default priority.
export function prioritizePrerenderedArticleImages(html: string): string {
  let first = true;
  return html.replace(/<img(\s[^<>]*?)>/gi, (tag, attributes: string) => {
    if (first) {
      first = false;
      return tag;
    }
    if (/\sfetchpriority\s*=/i.test(attributes)) return tag;
    return `<img fetchpriority="low"${attributes}>`;
  });
}

export function renderPrerenderedArticle(post: PublicArticlePayload): string {
  const summary = articleHeaderSummary(post);
  const cover = articleCoverImage(post.coverImage);
  const coverMarkup = cover ? `<picture class="article-cover-picture">${cover.sources.map(source => `<source type="image/${source.format}" srcset="${escapeHtml(source.srcSet)}" sizes="${escapeHtml(cover.sizes)}">`).join('')}<img class="article-cover" src="${escapeHtml(cover.src)}" width="${cover.width}" height="${cover.height}" alt="${escapeHtml(post.title)} 封面" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer" onerror="this.closest('picture').hidden=true"></picture>` : '';
  const tags = post.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('');
  return `<article id="prerendered-article" data-prerendered-article data-article-slug="${escapeHtml(post.slug)}" class="article page prerendered-article">
  <a class="back-link" href="/blog">返回文章列表</a>
  <header class="article-header"><p class="eyebrow">${escapeHtml(post.date)}</p><h1>${escapeHtml(post.title)}</h1>${summary ? `<p class="article-summary">${escapeHtml(summary)}</p>` : ''}<p class="article-reading-meta">约 ${post.readingMinutes} 分钟 · ${post.wordCount.toLocaleString()} 字</p><div class="tags">${tags}</div>${coverMarkup}</header>
  <div class="article-body">${prioritizePrerenderedArticleImages(post.html)}</div>
</article>`;
}

export function injectRouteDocument(html: string, options: { title: string; description: string; canonical: string; route: string; post?: PublicPostSummary; article?: PublicArticlePayload; baseUrl: string; heroImage?: ResponsiveImage }): string {
  const { title, description, canonical, route, post, article, baseUrl } = options;
  const cover = post?.cover ? new URL(post.cover, baseUrl).href : undefined;
  const hero=options.route==='/'?options.heroImage:undefined;
  const candidate=hero?.sources[0];
  const hint=hero&&candidate?`<link rel="preload" as="image" type="image/${candidate.format}" imagesrcset="${escapeHtml(candidate.srcSet)}" imagesizes="${escapeHtml(hero.sizes)}" fetchpriority="high">`: '';
  const metadata = [
    hint,
    `<link rel="alternate" type="application/atom+xml" title="+7 | 加七 · 文章订阅" href="${escapeHtml(`${baseUrl.replace(/\/$/, '')}/atom.xml`)}">`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta property="og:type" content="${post ? 'article' : 'website'}">`,
    cover ? `<meta property="og:image" content="${escapeHtml(cover)}">` : '',
    `<script>window.__INITIAL_ROUTE__=${JSON.stringify(route).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('');
  const withoutFeed = html.replace(/<link\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi, tag =>
    /\btype\s*=\s*["']application\/atom\+xml["']/i.test(tag) && /\brel\s*=\s*["']alternate["']/i.test(tag) ? '' : tag);
  const document = withoutFeed.replace(/<title>.*?<\/title>/s, `<title>${escapeHtml(title)}</title>`).replace('</head>', `${metadata}</head>`);
  if (!article) return document;
  const prerendered = renderPrerenderedArticle(article);
  return document.includes('<div id="root"></div>')
    ? document.replace('<div id="root"></div>', () => `${prerendered}<div id="root"></div>`)
    : document.replace('</body>', () => `${prerendered}</body>`);
}

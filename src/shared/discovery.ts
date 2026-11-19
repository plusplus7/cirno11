import { isDedicatedLabProject } from './labProjects';
import { decodeMarkdownText, inlineFormatting, normalizeWhitespace, unavailableExcerpt } from './articlePresentation';
import type { ArchiveBucket, BlogPost, EditorialHome, PhotoEntry, PublicArticlePayload, PublicBlogPost, PublicLabTool, PublicPostSummary, SearchEntry, SearchIndex } from './types';
import { calculateReadingStats, renderMarkdown, renderMarkdownWithOutline, toPublicPost } from '../server/content/markdown';

// Old separators can lose their angle brackets or acquire en dashes from Markdown typography.
const moreMarker = /^(?:<!(?:--|–)\s*more\s*(?:--|–)>|!(?:--|–)\s*more\s*(?:--|–))$/i;

const paragraphs = /<p>([\s\S]*?)<\/p>/g;
const lineBreak = /<br\s*\/?>|\n/gi;

function withoutPreviewDividers(html: string): string {
  // Inline code retains its <code> wrapper here. Fenced and indented code live outside paragraphs.
  return html.replace(paragraphs, (paragraph, content: string) => {
    const lines = content.split(lineBreak);
    const prose = lines.filter(line => !moreMarker.test(decodeMarkdownText(line.trim())));
    return prose.length === lines.length ? paragraph : `<p>${prose.join('\n')}</p>`;
  });
}

function previewText(html: string): string {
  const text = html.replace(inlineFormatting, '').replace(/<\/?code(?:\s[^<>]*)?>/gi, '').replace(/<[^>]+>/g, ' ');
  return normalizeWhitespace(decodeMarkdownText(text));
}

function authorExcerpt(source: string): string {
  if (!/more/i.test(source)) return source;
  // Tag candidate lines in a disposable copy. Markdown determines which are standalone
  // prose, including across multiline code spans. Edits target the original lines only.
  const lines = source.match(/[^\r\n]*(?:\r\n|[\r\n]|$)/g)!;
  let prefix = 'EXCERPTDIVIDER';
  while (source.includes(prefix)) prefix += 'X';
  const candidates = new Map<string, number>();
  const tagged = lines.map((line, index) => {
    const candidate = line.trim();
    if (!moreMarker.test(decodeMarkdownText(candidate).replace(/\\([<>])/g, '$1'))) return line;
    const key = prefix + index;
    candidates.set(key, index);
    return line.replace(candidate, key);
  });
  if (!candidates.size) return source;
  for (const [, paragraph] of renderMarkdown(tagged.join('')).matchAll(paragraphs)) {
    for (const line of paragraph.split(lineBreak)) {
      const index = candidates.get(line.trim());
      if (index !== undefined) lines[index] = '';
    }
  }
  return lines.join('');
}

export function articleExcerpt({ summary, html }: Pick<PublicBlogPost, 'summary' | 'html'>): string {
  if (summary) {
    const text = authorExcerpt(summary);
    if (text.trim()) return text;
  }
  const text = previewText(withoutPreviewDividers(html));
  return text.length > 160 ? `${text.slice(0, 160)}…` : text || unavailableExcerpt;
}

function plainText(markdown: string): string {
  return renderMarkdown(markdown).replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim();
}

export function buildDiscovery(posts: BlogPost[]) {
  const publicPosts = posts.map(toPublicPost);
  const summaries: PublicPostSummary[] = publicPosts.map((post, index) => {
    const reading = calculateReadingStats(posts[index].body);
    const relatedSlugs = publicPosts
      .filter((candidate) => candidate.slug !== post.slug)
      .map((candidate) => ({
        slug: candidate.slug,
        score: candidate.tags.filter((tag) => post.tags.includes(tag)).length,
        date: candidate.date,
      }))
      .filter((candidate) => candidate.score > 0)
      .sort((a, b) => b.score - a.score || b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
      .slice(0, 3)
      .map((candidate) => candidate.slug);
    return {
      title: post.title,
      slug: post.slug,
      date: post.date,
      tags: post.tags,
      summary: post.summary,
      cover: post.cover,
      excerpt: articleExcerpt(post),
      ...reading,
      previousSlug: publicPosts[index + 1]?.slug,
      nextSlug: publicPosts[index - 1]?.slug,
      relatedSlugs,
    };
  });

  const payloads = new Map<string, PublicArticlePayload>(publicPosts.map((post, index) => [post.slug, {
    ...post,
    ...renderMarkdownWithOutline(posts[index].body),
    wordCount: summaries[index].wordCount,
    readingMinutes: summaries[index].readingMinutes,
    previousSlug: summaries[index].previousSlug,
    nextSlug: summaries[index].nextSlug,
    relatedSlugs: summaries[index].relatedSlugs,
  }]));

  const searchIndex: SearchIndex = {
    version: 1,
    entries: posts.map((post): SearchEntry => ({
      slug: post.frontmatter.slug,
      title: post.frontmatter.title,
      date: post.frontmatter.date,
      tags: post.frontmatter.tags,
      summary: post.frontmatter.summary ?? '',
      text: plainText(post.body).slice(0, 12_000),
    })),
  };

  return { summaries, payloads, searchIndex, archives: buildArchives(summaries) };
}

export function buildEditorialHome(
  posts: PublicPostSummary[],
  photos: PhotoEntry[],
  labTools: PublicLabTool[],
  dateBasis = new Date(),
): EditorialHome {
  const date = dateBasis.toISOString().slice(0, 10);
  const monthDay = date.slice(5);
  const eligibleRediscovery = posts
    .filter((post) => post.slug !== posts[0]?.slug)
    .sort((a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug));
  const rediscovery = eligibleRediscovery.find((post) => post.date.slice(5, 10) === monthDay)
    ?? eligibleRediscovery[0];
  const tags = new Set(posts.flatMap((post) => post.tags.map((tag) => tag.toLocaleLowerCase())));
  const latestUpdate = [...posts.map((post) => post.date), ...photos.map((photo) => photo.date)]
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a))[0];

  return {
    dateBasis: date,
    recentPostSlugs: posts.slice(0, 3).map((post) => post.slug),
    rediscoverySlug: rediscovery?.slug,
    photoIds: [...photos].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)).slice(0, 3).map((photo) => photo.id),
    labToolIds: labTools.filter((tool) => !isDedicatedLabProject(tool)).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)).slice(0, 3).map((tool) => tool.id),
    stats: { posts: posts.length, photos: photos.length, labTools: labTools.length, tags: tags.size },
    latestUpdate,
  };
}

export function buildArchives(posts: Array<{ date: string }>): ArchiveBucket[] {
  const years = new Map<string, Map<string, number>>();
  for (const post of posts) {
    const match = post.date.match(/^(\d{4})-(\d{1,2})/);
    if (!match) continue;
    const year = match[1];
    const month = match[2].padStart(2, '0');
    const months = years.get(year) ?? new Map<string, number>();
    months.set(month, (months.get(month) ?? 0) + 1);
    years.set(year, months);
  }
  return [...years.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([year, months]) => ({
    year,
    count: [...months.values()].reduce((sum, count) => sum + count, 0),
    months: [...months.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([month, count]) => ({ month, count })),
  }));
}

export function rankSearch(entries: SearchEntry[], rawQuery: string): SearchEntry[] {
  const terms = rawQuery.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return entries;
  return entries.map((entry) => {
    const title = entry.title.toLocaleLowerCase();
    const tags = entry.tags.join(' ').toLocaleLowerCase();
    const summary = entry.summary.toLocaleLowerCase();
    const text = entry.text.toLocaleLowerCase();
    const score = terms.reduce((total, term) => total
      + (title.includes(term) ? 12 : 0)
      + (tags.includes(term) ? 8 : 0)
      + (summary.includes(term) ? 4 : 0)
      + (text.includes(term) ? 1 : 0), 0);
    return { entry, score };
  }).filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date) || a.entry.slug.localeCompare(b.entry.slug))
    .map((item) => item.entry);
}

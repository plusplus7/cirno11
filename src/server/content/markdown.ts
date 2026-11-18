import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import { ContentStoreError } from './store';
import type { ArticleHeading, BlogPost, PostFrontmatter, PublicBlogPost, ReadingStats } from '../../shared/types';

const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
});

interface RenderEnvironment {
  headings?: ArticleHeading[];
  slugger?: HeadingSlugger;
}

export interface HeadingSlugger {
  slug(text: string): string;
}

export function createHeadingSlugger(): HeadingSlugger {
  const seen = new Map<string, number>();
  return {
    slug(text: string) {
      const base = text.normalize('NFKC')
        .toLocaleLowerCase()
        .replace(/[^\p{Letter}\p{Number}\s_-]/gu, '')
        .trim()
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'section';
      const count = (seen.get(base) ?? 0) + 1;
      seen.set(base, count);
      return count === 1 ? base : `${base}-${count}`;
    },
  };
}

markdown.renderer.rules.heading_open = (tokens, index, options, env: RenderEnvironment, renderer) => {
  const token = tokens[index];
  const level = Number(token.tag.slice(1));
  const text = tokens[index + 1]?.content?.trim() ?? '';
  const slugger = env.slugger ?? createHeadingSlugger();
  env.slugger = slugger;
  if (level >= 2 && level <= 4) {
    const id = slugger.slug(text);
    token.attrSet('id', id);
    token.attrSet('tabindex', '-1');
    env.headings?.push({ id, text, level });
  }
  return renderer.renderToken(tokens, index, options);
};

interface SafeImage {
  src: string;
  alt?: string;
  width?: string;
  height?: string;
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseImageAttributes(input: string): SafeImage | undefined {
  const attributes: Record<string, string> = {};
  const pattern = /([A-Za-z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|“([^”]*)”|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    const name = match[1]?.toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? match[5] ?? '';
    if (name) {
      attributes[name] = value;
    }
  }

  const src = attributes.src?.trim();
  if (!src || !isSafeImageSource(src)) {
    return undefined;
  }

  return {
    src,
    alt: attributes.alt,
    width: /^\d+$/.test(attributes.width ?? '') ? attributes.width : undefined,
    height: /^\d+$/.test(attributes.height ?? '') ? attributes.height : undefined,
  };
}

function isSafeImageSource(value: string): boolean {
  const normalized = value.replace(/[\t\r\n]/g, '');
  if (/^[\\/]{2}/.test(normalized)) return false;
  try {
    const url = new URL(normalized, 'https://example.invalid');
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderImage(image: SafeImage): string {
  const attributes = [
    `src="${escapeAttribute(image.src)}"`,
    `alt="${escapeAttribute(image.alt ?? '')}"`,
    image.width ? `width="${image.width}"` : undefined,
    image.height ? `height="${image.height}"` : undefined,
  ].filter(Boolean);

  return `<img ${attributes.join(' ')}>`;
}

const rawImageTag = /<img\b([^<>]*)\/?>/iy;
markdown.inline.ruler.before('html_inline', 'safe_image_html', (state, silent) => {
  if (state.src[state.pos] !== '<') return false;
  rawImageTag.lastIndex = state.pos;
  const match = rawImageTag.exec(state.src);
  if (!match || rawImageTag.lastIndex > state.posMax) return false;
  const image = parseImageAttributes(match[1]);
  if (!image) return false;
  state.pos = rawImageTag.lastIndex;
  if (!silent) state.push('safe_image_html', 'img', 0).content = renderImage(image);
  return true;
});
markdown.renderer.rules.safe_image_html = (tokens, index) => tokens[index].content;

markdown.core.ruler.after('inline', 'standalone_safe_image', ({ tokens }) => {
  for (let i = 1; i + 1 < tokens.length; i++) {
    const children = tokens[i].children;
    if (tokens[i - 1].type === 'paragraph_open' && tokens[i + 1].type === 'paragraph_close'
      && children?.length === 1 && children[0].type === 'safe_image_html') {
      tokens[i - 1].hidden = true;
      tokens[i + 1].hidden = true;
    }
  }
});

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map(String).filter(Boolean);
}

export function normalizeFrontmatter(data: Record<string, unknown>): PostFrontmatter {
  return {
    title: String(data.title ?? ''),
    slug: String(data.slug ?? ''),
    date: normalizeLegacyDate(String(data.date ?? '')),
    tags: stringArray(data.tags),
    summary: data.summary ? String(data.summary) : undefined,
    cover: data.cover ? String(data.cover) : undefined,
    published: data.published === undefined ? true : Boolean(data.published),
  };
}

function normalizeLegacyDate(value: string): string {
  if (/^2021-2-171(?:\s|$)/.test(value)) return '2021-02-17';
  const match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s|T|$)/);
  if (!match) return value;
  const canonical = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
  return Number.isNaN(Date.parse(`${canonical}T00:00:00Z`)) ? value : canonical;
}

export function parsePostMarkdown(path: string, markdownSource: string): BlogPost {
  const source = markdownSource.replace(/^\uFEFF+/, '');
  if (matter.test(source) && !source.startsWith('----')) {
    const { name } = matter.language(source);
    if (name && name !== 'yaml') {
      throw new ContentStoreError(`Unsupported frontmatter language in ${path}`, 'INVALID_FRONTMATTER');
    }
  }
  let parsed: ReturnType<typeof matter<string, { language: string }>>;
  try {
    parsed = matter(source, {
      language: 'yaml',
      engines: {
        javascript: () => { throw new Error('Executable frontmatter is disabled'); },
      },
    });
  } catch {
    throw new ContentStoreError(`Invalid YAML frontmatter in ${path}`, 'INVALID_FRONTMATTER');
  }
  const frontmatter = normalizeFrontmatter(parsed.data);

  if (!frontmatter.slug) {
    const filename = path.split('/').pop() ?? path;
    frontmatter.slug = filename.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
  }

  return {
    frontmatter,
    body: parsed.content.trim(),
    path,
  };
}

export function serializePostMarkdown(post: BlogPost): string {
  const frontmatter: Record<string, string | string[] | boolean> = {
    title: post.frontmatter.title,
    slug: post.frontmatter.slug,
    date: post.frontmatter.date,
    tags: post.frontmatter.tags,
    published: post.frontmatter.published,
  };

  if (post.frontmatter.summary) {
    frontmatter.summary = post.frontmatter.summary;
  }

  if (post.frontmatter.cover) {
    frontmatter.cover = post.frontmatter.cover;
  }

  return matter.stringify(`${post.body.trim()}\n`, frontmatter);
}

export function renderMarkdownWithOutline(source: string): { html: string; headings: ArticleHeading[] } {
  const headings: ArticleHeading[] = [];
  const rendered = markdown.render(source, { headings, slugger: createHeadingSlugger() } satisfies RenderEnvironment);
  return { html: rendered, headings };
}

export function renderMarkdown(source: string): string {
  return renderMarkdownWithOutline(source).html;
}

export function calculateReadingStats(source: string): ReadingStats {
  const readable = source
    .replace(/^---[\s\S]*?---\s*/u, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');
  const hanCount = readable.match(/\p{Script=Han}/gu)?.length ?? 0;
  const nonHanWords = readable
    .replace(/\p{Script=Han}/gu, ' ')
    .match(/[\p{Letter}\p{Number}]+(?:['’-][\p{Letter}\p{Number}]+)*/gu)?.length ?? 0;
  const wordCount = hanCount + nonHanWords;
  const readingMinutes = Math.max(1, Math.ceil((hanCount / 300) + (nonHanWords / 200)));
  return { wordCount, readingMinutes };
}

export function toPublicPost(post: BlogPost): PublicBlogPost {
  return {
    title: post.frontmatter.title,
    slug: post.frontmatter.slug,
    date: post.frontmatter.date,
    tags: post.frontmatter.tags,
    summary: post.frontmatter.summary,
    cover: post.frontmatter.cover,
    html: renderMarkdown(post.body),
  };
}

export function publishedPosts(posts: BlogPost[]): BlogPost[] {
  return posts
    .filter((post) => post.frontmatter.published)
    .sort(comparePostsByDateDesc);
}

export function comparePostsByDateDesc(a: BlogPost, b: BlogPost): number {
  return dateValue(b.frontmatter.date) - dateValue(a.frontmatter.date);
}

function dateValue(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

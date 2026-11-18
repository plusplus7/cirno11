import type { PublicBlogPost } from './types';

// The Markdown renderer escapes text before placing it between tags. Decode once, after
// inspecting those tags, so e.g. a literal <code> in the prose remains ordinary text.
export function decodeMarkdownText(html: string): string {
  return html
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

export function normalizeWhitespace(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export const inlineFormatting = /<\/?(?:a|em|strong|s)(?:\s[^<>]*)?>/gi;

export function articleHeaderSummary({
  summary,
  html,
}: Pick<PublicBlogPost, 'summary' | 'html'>): string | undefined {
  if (!summary?.trim()) return undefined;
  let remaining = normalizeWhitespace(summary);
  const openingParagraph = /\s*<p>([\s\S]*?)<\/p>/gy;
  let match: RegExpExecArray | null;
  while ((match = openingParagraph.exec(html))) {
    const prose = match[1].replace(inlineFormatting, '').replace(/<br\s*\/?>/gi, ' ');
    if (prose.includes('<')) break; // A code span, image or other non-prose node.
    const paragraph = normalizeWhitespace(decodeMarkdownText(prose));
    if (!paragraph || !remaining.startsWith(paragraph)) break;
    remaining = remaining.slice(paragraph.length).trimStart();
    if (!remaining) return undefined;
  }
  return summary;
}

export const unavailableExcerpt = 'No excerpt available.';

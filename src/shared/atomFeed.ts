import type { PublicPostSummary } from './types';

// XML 1.0 permits tab, newline, carriage return and these Unicode ranges.
function escapeXml(value: string): string {
  return value
    .replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function buildAtomFeed(posts: PublicPostSummary[], baseUrl: string, generatedAt: string): string {
  const base = baseUrl.replace(/\/$/, '');
  const entries = [...posts].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).map(post => {
    const url = escapeXml(`${base}/blog/${encodeURIComponent(post.slug)}`);
    return `<entry><title>${escapeXml(post.title)}</title><id>${url}</id><link rel="alternate" href="${url}"/><updated>${new Date(post.date).toISOString()}</updated><summary type="text">${escapeXml(post.summary || post.excerpt)}</summary></entry>`;
  }).join('');
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>+7 | 加七</title><id>${escapeXml(base)}</id><updated>${new Date(generatedAt).toISOString()}</updated><author><name>加七</name></author><link rel="self" type="application/atom+xml" href="${escapeXml(`${base}/atom.xml`)}"/><link rel="alternate" type="text/html" href="${escapeXml(`${base}/`)}"/>${entries}</feed>
`;
}

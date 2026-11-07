import type { ResponsiveImage } from './types';

/** Keep cover URLs intact (including signed queries), allowing web and relative images only. */
export function articleCoverSource(cover?: string): string | undefined {
  const source = cover?.trim();
  if (!source) return undefined;
  try {
    const url = new URL(source, 'https://example.invalid');
    return url.protocol === 'https:' || url.protocol === 'http:' ? source : undefined;
  } catch {
    return undefined;
  }
}

/** Only public generated presentation files may become browser requests. */
export function articleCoverImage(value?: ResponsiveImage): ResponsiveImage | undefined {
  if (!value || !/^\/generated\/covers\/[a-zA-Z0-9-]+\.jpg$/.test(value.src)
    || !Number.isInteger(value.width) || value.width <= 0 || !Number.isInteger(value.height) || value.height <= 0
    || typeof value.sizes !== 'string' || !value.sizes || !Array.isArray(value.sources) || !value.sources.length) return undefined;
  return value.sources.every(source => source && ['avif', 'webp'].includes(source.format) && typeof source.srcSet === 'string'
    && source.srcSet.split(',').every(candidate => new RegExp(`^/generated/covers/[a-zA-Z0-9-]+\\.${source.format} [1-9][0-9]*w$`).test(candidate.trim()))) ? value : undefined;
}

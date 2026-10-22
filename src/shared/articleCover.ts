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

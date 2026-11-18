import { unavailableExcerpt } from '../../shared/articlePresentation';
import type { PublicPostSummary, SearchEntry } from '../../shared/types';

export function getTagCounts(posts: PublicPostSummary[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const post of posts) {
    for (const tag of post.tags) counts[tag] = (counts[tag] ?? 0) + 1;
  }
  return counts;
}

export function postExcerpt(post: PublicPostSummary): string {
  return post.excerpt || post.summary || unavailableExcerpt;
}

export function rankEntries(entries: SearchEntry[], rawQuery: string): SearchEntry[] {
  const terms = rawQuery.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  return entries
    .map((entry) => {
      const fields = [
        entry.title.toLocaleLowerCase(),
        entry.tags.join(' ').toLocaleLowerCase(),
        entry.summary.toLocaleLowerCase(),
        entry.text.toLocaleLowerCase(),
      ];
      const score = terms.reduce(
        (sum, term) =>
          sum +
          (fields[0].includes(term) ? 12 : 0) +
          (fields[1].includes(term) ? 8 : 0) +
          (fields[2].includes(term) ? 4 : 0) +
          (fields[3].includes(term) ? 1 : 0),
        0,
      );
      return { entry, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date))
    .map((item) => item.entry);
}

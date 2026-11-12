import siteData from '../generated/site-data.json';

import type { SiteData } from '../../shared/types';

export const data = siteData as unknown as SiteData;

export function postForSlug(slug: string) {
  return data.posts.find((post) => post.slug === slug);
}

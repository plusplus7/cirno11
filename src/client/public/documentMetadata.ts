import type { PublicArticlePayload } from '../../shared/types';

import { data } from './siteData';

import { titleForPath } from '../publicRouting';

import { ownerProfile } from './profile';

export function updateDocumentMetadata(path: string, article?: PublicArticlePayload) {
  const summary =
    article ??
    (path.startsWith('/blog/')
      ? data.posts.find((post) => `/blog/${post.slug}` === path)
      : undefined);
  const title = article ? `${article.title} | +7` : titleForPath(path, data.posts);
  const description =
    summary?.summary ||
    (summary && 'excerpt' in summary ? summary.excerpt : '') ||
    ownerProfile.intro;
  document.title = title;
  setMeta('meta[name="description"]', 'name', 'description', description);
  setMeta('meta[property="og:title"]', 'property', 'og:title', title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', description);
  const canonical = `${window.location.origin}${path}`;
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.append(link);
  }
  link.href = canonical;
}

export function setMeta(selector: string, attribute: string, name: string, content: string) {
  let element = document.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, name);
    document.head.append(element);
  }
  element.content = content;
}

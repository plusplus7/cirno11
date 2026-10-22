import { useState } from 'react';
import { articleCoverSource } from '../shared/articleCover';

/** Display optional article artwork without leaving a broken image when unavailable. */
export function ArticleCover({ cover, title, priority = false }: { cover?: string; title: string; priority?: boolean }) {
  const source = articleCoverSource(cover);
  const [failedSource, setFailedSource] = useState<string>();
  if (!source || source === failedSource) return null;
  return <img
    className="article-cover"
    src={source}
    alt={`${title} 封面`}
    loading={priority ? 'eager' : 'lazy'}
    fetchPriority={priority ? 'high' : undefined}
    decoding="async"
    referrerPolicy="no-referrer"
    onError={() => setFailedSource(source)}
  />;
}

import { useState } from 'react';
import { articleCoverImage } from '../shared/articleCover';

import type { ResponsiveImage } from '../shared/types';

/** Display optional article artwork without leaving a broken image when unavailable. */
export function ArticleCover({
  coverImage,
  title,
  priority = false,
}: {
  cover?: string;
  coverImage?: ResponsiveImage;
  title: string;
  priority?: boolean;
}) {
  const image = articleCoverImage(coverImage);
  const source = image?.src;
  const [failedSource, setFailedSource] = useState<string>();
  if (!source || source === failedSource) return null;
  return (
    <picture className="article-cover-picture">
      {image!.sources.map((candidate) => (
        <source
          key={candidate.format}
          type={`image/${candidate.format}`}
          srcSet={candidate.srcSet}
          sizes={image!.sizes}
        />
      ))}
      <img
        className="article-cover"
        src={source}
        width={image!.width}
        height={image!.height}
        alt={`${title} 封面`}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedSource(source)}
      />
    </picture>
  );
}

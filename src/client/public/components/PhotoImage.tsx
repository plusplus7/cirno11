import type { PhotoEntry } from '../../../shared/types';

import { useState, useEffect } from 'react';

import { initialPhotoImageStage, photoImageSource, nextPhotoImageStage } from '../../photoImage';

export function PhotoImage({ photo, alt }: { photo: PhotoEntry; alt: string }) {
  const [stage, setStage] = useState(() => initialPhotoImageStage(photo));
  useEffect(
    () => setStage(initialPhotoImageStage(photo)),
    [photo.id, photo.imageUrl, photo.thumbnailUrl],
  );
  const source = photoImageSource(photo, stage);

  if (!source) {
    return (
      <div
        className="photo-unavailable"
        role="img"
        aria-label={alt ? `${alt} 暂不可用` : '图片暂不可用'}
      >
        图片暂不可用
      </div>
    );
  }

  return (
    <img
      src={source}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onLoad={({ currentTarget: image }) => {
        image.toggleAttribute('data-portrait', image.naturalHeight > image.naturalWidth);
      }}
      onError={() => setStage((current) => nextPhotoImageStage(photo, current))}
    />
  );
}

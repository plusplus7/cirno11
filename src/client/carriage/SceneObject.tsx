import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { PhotoEntry } from '../../shared/types';
import type { CarriageSceneObject, CarriageSceneAsset } from '../../shared/carriageScene';
import contours from './sprite-contours.json';

const sprites = {
  'return-ticket': new URL('../assets/carriage-optimized/return-ticket.webp', import.meta.url).href,
  console: new URL('../assets/carriage-optimized/console.webp', import.meta.url).href,
  album: new URL('../assets/carriage-optimized/album.webp', import.meta.url).href,
  tickets: new URL('../assets/carriage-optimized/tickets.webp', import.meta.url).href,
  puzzle: new URL('../assets/carriage-optimized/puzzle.webp', import.meta.url).href,
  learning: new URL('../assets/carriage-optimized/learning.webp', import.meta.url).href,
  disks: new URL('../assets/carriage-optimized/disks.webp', import.meta.url).href,
  journal: new URL('../assets/carriage-optimized/journal.webp', import.meta.url).href,
  clamp: new URL('../assets/carriage-optimized/clamp.webp', import.meta.url).href,
  certificate: new URL('../assets/carriage-optimized/certificate.webp', import.meta.url).href,
  cpu: new URL('../assets/carriage-optimized/cpu.webp', import.meta.url).href,
  archive: new URL('../assets/carriage-optimized/archive.webp', import.meta.url).href,
  camera: new URL('../assets/carriage-optimized/camera.webp', import.meta.url).href,
};
type SpriteKey = keyof typeof sprites;
const spriteKey = (asset: CarriageSceneAsset): SpriteKey =>
  asset === 'photo' || asset === 'map' ? 'camera' : asset;

export function SceneObject({
  object,
  photos,
  activate,
  onArtworkChange,
}: {
  object: CarriageSceneObject;
  photos: PhotoEntry[];
  onArtworkChange?: () => void;
  activate: (object: CarriageSceneObject, source: HTMLButtonElement) => void;
}) {
  const [failed, setFailed] = useState(false);
  const [photoFallback, setPhotoFallback] = useState(0);
  const action = object.action;
  const photo = action.kind === 'photo' ? photos.find((p) => p.id === action.id) : undefined;
  const key = spriteKey(object.asset);
  const shape = contours[key];
  const isPhoto = object.asset === 'photo' && photo;
  const sources = photo
    ? [
        ...new Set(
          [object.photoSource, photo.thumbnailUrl, photo.imageUrl].filter((s): s is string =>
            Boolean(s),
          ),
        ),
      ]
    : [];
  const image = isPhoto ? sources[photoFallback] : sprites[key];
  const path = isPhoto ? 'M1 1H199V159H1Z' : shape.path;
  const width = isPhoto ? 200 : shape.width;
  const height = isPhoto ? 160 : shape.height;
  const surface =
    object.surface ||
    (object.tier === 'wall' ? 'wall' : object.tier === 'table' ? 'table' : 'shelf');
  const contact = `contact-${object.id}`;
  const cast = `cast-${object.id}`;
  const scale = width / 400;
  return (
    <button
      type="button"
      className={`carriage-object ${failed ? 'object-unavailable' : ''}`}
      data-object-id={object.id}
      data-tier={object.tier}
      data-asset={object.asset}
      data-surface={surface}
      aria-label={object.label}
      style={
        {
          left: `${object.x * 100}%`,
          top: `${object.y * 100}%`,
          width: `${object.width * 100}%`,
          height: `${object.height * 100}%`,
        } as CSSProperties
      }
      onClick={(event) => activate(object, event.currentTarget)}
    >
      <span
        className="carriage-object-plane"
        style={{
          transform: `perspective(900px) rotateZ(${object.rotation}deg) skewX(${object.skewX || 0}deg) rotateX(${object.tiltX || 0}deg)`,
          transformOrigin: surface === 'table' ? '50% 85%' : '50% 70%',
        }}
      >
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
          <defs>
            <filter id={contact} x="-30%" y="-30%" width="170%" height="190%">
              <feGaussianBlur stdDeviation={1.5 * scale} />
            </filter>
            <filter id={cast} x="-30%" y="-30%" width="170%" height="190%">
              <feGaussianBlur stdDeviation={(surface === 'wall' ? 2 : 5) * scale} />
            </filter>
          </defs>
          <path
            className="carriage-object-cast-shadow"
            d={path}
            fill="#241307"
            opacity={surface === 'table' ? 0.28 : 0.2}
            transform={`translate(${5 * scale} ${7 * scale})`}
            filter={`url(#${cast})`}
          />
          <path
            className="carriage-object-contact-shadow"
            d={path}
            fill="#241307"
            opacity=".38"
            transform={`translate(${scale} ${2 * scale})`}
            filter={`url(#${contact})`}
          />
          {isPhoto && <rect x="1" y="1" width="198" height="158" rx="1" fill="#f0e5ce" />}
          <image
            onLoad={onArtworkChange}
            href={image}
            visibility={failed ? 'hidden' : undefined}
            x={isPhoto ? 7 : 0}
            y={isPhoto ? 7 : 0}
            width={isPhoto ? 186 : width}
            height={isPhoto ? 141 : height}
            preserveAspectRatio="xMidYMid meet"
            onError={() => {
              if (isPhoto && photoFallback + 1 < sources.length) setPhotoFallback((n) => n + 1);
              else setFailed(true);
              onArtworkChange?.();
            }}
          />
          {isPhoto && surface === 'wall' && <circle cx="100" cy="4" r="2" fill="#a4814e" />}
          <path className="carriage-object-hit" d={path} fill="transparent" />
          <path
            className="carriage-object-contour"
            d={path}
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </span>
      <span className="carriage-object-label" aria-hidden="true">
        {object.label}
        {failed && <small>图像暂不可用，仍可打开内容</small>}
      </span>
    </button>
  );
}

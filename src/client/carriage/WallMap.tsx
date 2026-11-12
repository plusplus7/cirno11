import type { CarriagePlacement } from '../../shared/carriage';
import { mercatorPoint, placementLabel } from '../../shared/carriage';
import { useState } from 'react';
import type { CarriageSceneObject } from '../../shared/carriageScene';
import { AntiqueAtlas } from './AntiqueAtlas';

export function WallMap({
  object,
  points,
  activate,
}: {
  object: CarriageSceneObject;
  points: CarriagePlacement[];
  activate: (object: CarriageSceneObject, source: HTMLButtonElement) => void;
}) {
  const [hoveredPlace, setHoveredPlace] = useState<string>();
  return (
    <button
      type="button"
      className="carriage-object carriage-wall-map"
      aria-label="墙上的世界地图"
      data-object-id={object.id}
      data-tier={object.tier}
      data-asset="map"
      style={{
        left: `${object.x * 100}%`,
        top: `${object.y * 100}%`,
        width: `${object.width * 100}%`,
        height: `${object.height * 100}%`,
        transform: `rotate(${object.rotation}deg)`,
      }}
      onClick={(event) => activate(object, event.currentTarget)}
      onPointerLeave={() => setHoveredPlace(undefined)}
    >
      <AntiqueAtlas>
        <path className="carriage-object-hit" d="M1 1H999V999H1Z" fill="transparent" />
        {points.map((point) => {
          const at = mercatorPoint(point.longitude, point.latitude);
          return (
            <circle
              className="carriage-wall-pin"
              data-point-id={point.id}
              key={point.id}
              cx={at.x}
              cy={at.y}
              r="9"
              fill="#ba2f2a"
              stroke="#fff1d7"
              strokeWidth="3"
              onPointerEnter={() => setHoveredPlace(placementLabel(point))}
              onPointerLeave={() => setHoveredPlace(undefined)}
            />
          );
        })}
        <path
          className="carriage-object-contour"
          d="M1 1H999V999H1Z"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
      </AntiqueAtlas>
      <span className="carriage-object-label" aria-hidden="true">
        {hoveredPlace || '沿途的坐标 · 点开世界地图'}
      </span>
    </button>
  );
}

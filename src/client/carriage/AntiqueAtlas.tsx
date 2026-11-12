import type { ReactNode } from 'react';
import { mercatorPoint } from '../../shared/carriage';
const geography = new URL('../assets/carriage-world-antique.svg', import.meta.url).href;
const paper = new URL('../assets/carriage-optimized/atlas-paper.webp', import.meta.url).href;
const labels: [string, number, number, number][] = [
  ['NORTH AMERICA', -105, 48, 22],
  ['SOUTH AMERICA', -60, -20, 19],
  ['EUROPE', 20, 55, 20],
  ['AFRICA', 20, 1, 24],
  ['ASIA', 100, 45, 26],
  ['PACIFIC OCEAN', -145, -7, 17],
  ['ATLANTIC OCEAN', -30, 9, 15],
  ['INDIAN OCEAN', 80, -23, 17],
];
export function AntiqueAtlas({ children }: { children?: ReactNode }) {
  return (
    <svg
      className="carriage-atlas"
      viewBox="0 0 1000 1000"
      role="img"
      aria-label="复古墨卡托世界地图"
    >
      <image href={paper} width="1000" height="1000" preserveAspectRatio="none" />
      <g stroke="#7a6848" strokeWidth="1" opacity="0.23" fill="none">
        {[-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150].map((lon) => (
          <path key={`lon${lon}`} d={`M${mercatorPoint(lon, 0).x} 22V978`} />
        ))}
        {[-75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75].map((lat) => (
          <path key={`lat${lat}`} d={`M22 ${mercatorPoint(0, lat).y}H978`} />
        ))}
      </g>
      <image href={geography} width="1000" height="1000" opacity="0.92" />
      <rect x="17" y="17" width="966" height="966" fill="none" stroke="#6e5a3b" strokeWidth="3" />
      <rect x="27" y="27" width="946" height="946" fill="none" stroke="#867451" strokeWidth="1" />
      <text
        x="500"
        y="108"
        textAnchor="middle"
        fontFamily="Georgia,serif"
        fontSize="40"
        letterSpacing="8"
        fill="#5e4b30"
      >
        THE WORLD
      </text>
      <text
        x="500"
        y="141"
        textAnchor="middle"
        fontFamily="Georgia,serif"
        fontStyle="italic"
        fontSize="16"
        fill="#7a6848"
      >
        A traveller’s atlas · Mercator projection
      </text>
      <g fontFamily="Georgia,serif" fill="#594c35" opacity="0.82" textAnchor="middle">
        {labels.map(([name, lon, lat, size]) => {
          const p = mercatorPoint(lon, lat);
          return (
            <text
              key={name}
              x={p.x}
              y={p.y}
              fontSize={size}
              fontStyle={name.includes('OCEAN') ? 'italic' : 'normal'}
              letterSpacing="2"
            >
              {name}
            </text>
          );
        })}
      </g>
      <g transform="translate(150 785)" stroke="#6c593c" fill="#8e7851" opacity="0.8">
        <circle r="38" fill="none" strokeWidth="1" />
        <path d="M0-65 10-10 55 0 10 10 0 65-10 10-55 0-10-10Z" />
        <path d="M0-65 0 65M-55 0H55" fill="none" stroke="#ede0bf" />
        <text y="-77" textAnchor="middle" stroke="none" fontFamily="Georgia,serif" fontSize="20">
          N
        </text>
      </g>
      {children}
    </svg>
  );
}

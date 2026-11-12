import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { mercatorPoint, placementLabel, type CarriagePlacement } from '../../shared/carriage';

export function MapPoint({
  point,
  contentTitle,
  selected,
  activate,
}: {
  point: CarriagePlacement;
  contentTitle: string;
  selected: boolean;
  activate: (source: HTMLButtonElement) => void;
}) {
  const tooltipId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState<CSSProperties>();
  const [dismissed, setDismissed] = useState(false);
  const pos = mercatorPoint(point.longitude, point.latitude);
  function positionTooltip() {
    const source = button.current;
    const tag = tooltip.current;
    const map = source?.closest('.carriage-map');
    const pane = source?.closest('.carriage-map-workspace');
    if (!source || !tag || !map || !pane) return;
    const anchor = source.getBoundingClientRect();
    if (!anchor.width) return;
    const scale = anchor.width / source.offsetWidth;
    const bounds = map.getBoundingClientRect();
    const clip = pane.getBoundingClientRect();
    const gap = 8 * scale;
    const left = Math.max(0, bounds.left, clip.left) + gap;
    const right = Math.min(innerWidth, bounds.right, clip.right) - gap;
    const top = Math.max(0, clip.top) + gap;
    const bottom = Math.min(innerHeight, clip.bottom) - gap;
    const maxWidth = Math.max(1, Math.min(280, (right - left) / scale));
    const maxHeight = Math.max(1, (bottom - top) / scale);
    // Measure after constraining the text, so wrapping and layout zoom are included.
    tag.style.maxWidth = `${maxWidth}px`;
    tag.style.maxHeight = `${maxHeight}px`;
    const size = tag.getBoundingClientRect();
    const x = Math.max(
      left,
      Math.min(anchor.left + anchor.width / 2 - size.width / 2, right - size.width),
    );
    const above = anchor.top - size.height;
    const y = Math.max(top, Math.min(above >= top ? above : anchor.bottom, bottom - size.height));
    setPosition({
      left: (x - anchor.left) / scale,
      top: (y - anchor.top) / scale,
      bottom: 'auto',
      transform: 'none',
      maxWidth,
      maxHeight,
    });
  }
  useLayoutEffect(() => {
    const update = () => {
      if (button.current?.matches(':hover, :focus-visible')) positionTooltip();
    };
    const observer = new ResizeObserver(update);
    const map = button.current?.closest('.carriage-map');
    if (map) observer.observe(map);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [point.label]);
  return (
    <button
      ref={button}
      type="button"
      className={`carriage-map-point${dismissed ? ' tooltip-dismissed' : ''}`}
      data-point-id={point.id}
      style={{ left: `${pos.x / 10}%`, top: `${pos.y / 10}%` }}
      aria-label={contentTitle}
      aria-describedby={tooltipId}
      aria-pressed={selected}
      onPointerEnter={() => {
        positionTooltip();
        setDismissed(false);
      }}
      onFocus={() => {
        positionTooltip();
        setDismissed(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !dismissed) {
          event.stopPropagation();
          setDismissed(true);
        }
      }}
      onClick={(event) => activate(event.currentTarget)}
    >
      <span className="carriage-map-dot" aria-hidden="true" />
      <span
        ref={tooltip}
        className="carriage-map-tooltip"
        style={position}
        id={tooltipId}
        role="tooltip"
      >
        {placementLabel(point)}
      </span>
    </button>
  );
}

import { useEffect, useRef, useState } from 'react';
import { SiteLink, type Navigate } from '../navigation';

export function HomeExperimentLinks({ navigate }: { navigate: Navigate }) {
  const ref = useRef<HTMLDivElement>(null);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    let visible = false;
    const sync = () => setRunning(visible && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    if (ref.current) observer.observe(ref.current);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <div ref={ref} className="experiment-links" data-running={running}>
      <SiteLink
        className="experiment-link"
        href="/lab/carriage"
        navigate={navigate}
        aria-label="旅行车厢 · 实验"
      >
        <svg
          viewBox="0 0 40 40"
          width="32"
          height="32"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <g className="icon-motion icon-carriage">
            <path d="M5 11h30M8 8h24" />
            <rect x="6" y="11" width="28" height="18" rx="3" className="icon-cabinet" />
            <rect x="10" y="15" width="7" height="7" rx="1" className="icon-window" />
            <rect x="22" y="15" width="8" height="7" rx="1" className="icon-window" />
            <path d="M7 25h26M19 12v16" />
            <circle cx="12" cy="31" r="2.5" />
            <circle cx="28" cy="31" r="2.5" />
          </g>
          <path className="icon-motion icon-rails" d="M5 36h30M9 38h3m6 0h3m6 0h3" />
        </svg>
        <span className="experiment-label" aria-hidden="true">
          旅行车厢 · 实验
        </span>
      </SiteLink>
      <SiteLink
        className="experiment-link"
        href="/lab/reading-radio"
        navigate={navigate}
        aria-label="沿途阅读电台 · 实验"
      >
        <svg
          viewBox="0 0 40 40"
          width="32"
          height="32"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 14 8 5M11 35v1m18-1v1" />
          <rect x="6" y="14" width="28" height="20" rx="4" className="icon-cabinet" />
          <path d="M10 20h8m-8 4h8m-8 4h8" />
          <circle cx="26" cy="24" r="5" className="icon-window" />
          <path className="icon-motion icon-dial" d="M26 24l3-2" />
          <g className="icon-motion icon-signal">
            <path d="M20 10a7 7 0 0 1 10 0M17 6a11 11 0 0 1 16 0" />
          </g>
        </svg>
        <span className="experiment-label" aria-hidden="true">
          沿途阅读电台 · 实验
        </span>
      </SiteLink>
    </div>
  );
}

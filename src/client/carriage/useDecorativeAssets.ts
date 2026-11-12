import { useEffect, useState } from 'react';
import { interior, lake } from './loading';
export const eye = new URL('../assets/carriage-optimized/carriage-eye-patch.webp', import.meta.url)
  .href;
const snow = new URL('../assets/carriage-scenery-snow.webp', import.meta.url).href;
const sea = new URL('../assets/carriage-scenery-sea.webp', import.meta.url).href;
const decoded = new Map<string, Promise<void>>();
function decode(url: string, priority = false) {
  let promise = decoded.get(url);
  if (!promise) {
    const image = new Image();
    if (priority) image.fetchPriority = 'high';
    image.src = url;
    promise = image.decode().catch((e) => {
      decoded.delete(url);
      throw e;
    });
    decoded.set(url, promise);
  }
  return promise;
}
export function useOpeningFrame() {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setReady(false);
    setFailed(false);
    void Promise.all([interior, lake].map((url) => decode(url, true)))
      .then(() =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (active) setReady(true);
          }),
        ),
      )
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  return { ready, failed, attempt, retry: () => setAttempt((n) => n + 1) };
}
/** Only visible initial content gates readiness; idle decoration never gates the opening. */
export function useInitialScene(ready: boolean) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    if (!ready) return;
    let active = true;
    const urls = [
      ...document.querySelectorAll<HTMLImageElement | SVGImageElement>(
        '.carriage-artboard img,.carriage-artboard image',
      ),
    ]
      .map((e) => (e instanceof HTMLImageElement ? e.currentSrc || e.src : e.href.baseVal))
      .filter(Boolean);
    void Promise.all([...new Set(urls)].map((url) => decode(url)))
      .then(() => {
        if (active)
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              if (active) {
                if (document.querySelector('.carriage-artboard .object-unavailable'))
                  setFailed(true);
                else setLoaded(true);
              }
            }),
          );
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [ready, attempt, revision]);
  return {
    ready: loaded,
    failed,
    attempt,
    refresh: () => {
      setLoaded(false);
      setRevision((n) => n + 1);
    },
    retry: () => {
      setLoaded(false);
      setFailed(false);
      setAttempt((n) => n + 1);
    },
  };
}
export function useDecorativeAssets(initialReady: boolean, paused: boolean) {
  const [assets, setAssets] = useState<{ eye?: string; snow?: string; sea?: string }>({});
  const [reduced, setReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
    ).connection;
    if (
      !initialReady ||
      paused ||
      reduced ||
      connection?.saveData ||
      ['2g', 'slow-2g'].includes(connection?.effectiveType || '')
    )
      return;
    let active = true;
    const schedule = (key: 'eye' | 'snow' | 'sea', url: string, delay: number) =>
      setTimeout(() => {
        void decode(url)
          .then(() => {
            if (active) setAssets((a) => ({ ...a, [key]: url }));
          })
          .catch(() => {});
      }, delay);
    const timers = [
      schedule('eye', eye, 350),
      schedule('snow', snow, 12000),
      schedule('sea', sea, 26000),
    ];
    return () => {
      active = false;
      timers.forEach(clearTimeout);
    };
  }, [initialReady, paused, reduced]);
  return assets;
}

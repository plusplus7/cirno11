import { assessMapReadiness } from './loadingMetrics.mjs';

function installLoadingObserver(options, assessMapReadiness) {
  window.__loading = {
    lcp: 0,
    cls: 0,
    firstFrame: null,
    allRoom: null,
    activation: null,
    mapResponse: { complete: false, ok: false, status: null, pointIds: null },
    mapReady: false,
    mapPinIds: [],
  };
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) window.__loading.lcp = e.startTime;
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (!e.hadRecentInput) window.__loading.cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.closest('a[href="/lab/carriage"]'))
        window.__loading.activation = performance.now();
    },
    true,
  );
  const originalFetch = window.fetch.bind(window);
  window.fetch = (...args) => {
    let isMap = false;
    try {
      const input = args[0];
      isMap =
        new URL(typeof input === 'string' ? input : input.url || String(input), location.href)
          .pathname === '/data/carriage.json';
    } catch {}
    const request = originalFetch(...args);
    if (isMap) {
      window.__loading.mapResponse = { complete: false, ok: false, status: null, pointIds: null };
      void request.then(
        (response) => {
          void response
            .clone()
            .json()
            .then(
              (body) => {
                const pointIds =
                  Array.isArray(body) &&
                  body.every((point) => point && typeof point.id === 'string')
                    ? body.map((point) => point.id)
                    : null;
                window.__loading.mapResponse = {
                  complete: true,
                  ok: response.ok,
                  status: response.status,
                  pointIds,
                };
              },
              () => {
                window.__loading.mapResponse = {
                  complete: true,
                  ok: false,
                  status: response.status,
                  pointIds: null,
                };
              },
            );
        },
        () => {
          window.__loading.mapResponse = { complete: true, ok: false, status: 0, pointIds: null };
        },
      );
    }
    return request;
  };
  const loaded = new Map();
  async function imageReady(el) {
    const url =
      el.currentSrc || el.getAttribute?.('href') || el.getAttribute?.('xlink:href') || el.src;
    if (!url) return true;
    if (!loaded.has(url)) {
      loaded.set(
        url,
        new Promise((resolve) => {
          const i = new Image();
          i.onload = () =>
            i.decode().then(
              () => resolve(true),
              () => resolve(false),
            );
          i.onerror = () => resolve(false);
          i.src = url;
        }),
      );
    }
    return loaded.get(url);
  }
  let busy = false;
  async function check() {
    if (busy) return;
    busy = true;
    try {
      const state = window.__loading;
      const interior = document.querySelector('.carriage-interior'),
        lake = document.querySelector('.carriage-scenery-lake');
      if (
        interior &&
        lake &&
        state.firstFrame === null &&
        (await imageReady(interior)) &&
        (await imageReady(lake))
      ) {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        state.firstFrame = performance.now();
      }
      const objects = [...document.querySelectorAll('.carriage-object')];
      state.mapPinIds = [...document.querySelectorAll('.carriage-wall-pin[data-point-id]')].map(
        (pin) => pin.dataset.pointId,
      );
      state.mapReady = assessMapReadiness({
        expectedPointIds: options.expectedMapPointIds,
        renderedPointIds: state.mapPinIds,
        response: state.mapResponse,
      });
      if (
        state.firstFrame !== null &&
        state.allRoom === null &&
        state.mapReady &&
        objects.length === options.expectedObjectCount &&
        !document.querySelector('.object-unavailable,.art-unavailable,.carriage-image-missing') &&
        !document.querySelector('.carriage-scene-status[role="status"]')
      ) {
        const images = [
          ...document.querySelectorAll('.carriage-artboard img,.carriage-artboard image'),
        ].filter(
          (el) =>
            !el.matches('.carriage-character-blink,.carriage-scenery-snow,.carriage-scenery-sea'),
        );
        const cssImages = [];
        for (const el of document.querySelectorAll('.carriage-artboard,.carriage-artboard *')) {
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          for (const m of style.backgroundImage.matchAll(/url\(["']?([^"')]+)["']?\)/g))
            cssImages.push({ src: m[1] });
        }
        if ((await Promise.all([...images, ...cssImages].map(imageReady))).every(Boolean)) {
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          state.allRoom = performance.now();
        }
      }
    } finally {
      busy = false;
    }
  }
  setInterval(check, 50);
}

export function createLoadingObserverScript(options) {
  return `(${installLoadingObserver.toString()})(${JSON.stringify(options)},${assessMapReadiness.toString()})`;
}

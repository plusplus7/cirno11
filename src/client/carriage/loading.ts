/** Shared by intent prefetch and actual entry; no scene is rendered here. */
export const interior = new URL(
  '../assets/curated/carriage-interior-natural-seat.webp',
  import.meta.url,
).href;
export const lake = new URL('../assets/carriage-scenery.webp', import.meta.url).href;
const hinted = new Set<string>();
export function preloadOpening() {
  for (const href of [interior, lake]) {
    if (hinted.has(href)) continue;
    hinted.add(href);
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = href;
    link.fetchPriority = 'high';
    document.head.append(link);
  }
}
let sceneImport: Promise<typeof import('./Carriage')> | undefined;
export function loadScene() {
  preloadOpening();
  return (sceneImport ??= import('./Carriage').catch((error) => {
    sceneImport = undefined;
    throw error;
  }));
}
const requests = new Map<string, Promise<unknown>>();
export function roomData(path: '/data/carriage.json' | '/data/carriage-scene.json') {
  let result = requests.get(path);
  if (!result) {
    result = fetch(path, { cache: 'no-cache' })
      .then((r) => {
        if (!r.ok) throw new Error('Room data unavailable');
        return r.json();
      })
      .catch((e) => {
        requests.delete(path);
        throw e;
      });
    requests.set(path, result);
  }
  return result;
}
export function startRoom() {
  const scene = loadScene();
  // Attach rejection handlers now; consumers still receive rejected promises and can retry.
  void roomData('/data/carriage.json').catch(() => {});
  void roomData('/data/carriage-scene.json').catch(() => {});
  return scene;
}
export function forgetRoomData(path: '/data/carriage.json' | '/data/carriage-scene.json') {
  requests.delete(path);
}

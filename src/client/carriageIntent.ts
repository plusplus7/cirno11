import { isMobileCarriage } from '../shared/carriageMobile';
let dwell: ReturnType<typeof setTimeout> | undefined;
export function allowRoomPrefetch() {
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  return (
    !connection?.saveData &&
    !['2g', 'slow-2g'].includes(connection?.effectiveType || '') &&
    !isMobileCarriage(navigator.userAgent, innerWidth, matchMedia('(pointer: coarse)').matches)
  );
}
export function prefetchRoom() {
  if (allowRoomPrefetch())
    void import('./carriage/loading').then((m) => m.loadScene()).catch(() => {});
}
export function cancelRoomIntent() {
  clearTimeout(dwell);
}
export function scheduleRoomIntent() {
  cancelRoomIntent();
  if (allowRoomPrefetch()) dwell = setTimeout(prefetchRoom, 150);
}

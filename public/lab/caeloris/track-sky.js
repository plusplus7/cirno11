import { wrapLongitude } from "./earth.js";

const offset = 8 * 3600_000;

export function dayForObservation(time, routeDate, now = Date.now()) {
  const civilDate = instant => {
    if (!Number.isFinite(instant)) return null;
    const date = new Date(instant + offset);
    const year = date.getUTCFullYear();
    return year >= 0 && year <= 9999 ? date.toISOString().slice(0, 10) : null;
  };
  const recordedDate = civilDate(time);
  const recorded = recordedDate !== null;
  const routeMidnight = typeof routeDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(routeDate)
    ? Date.parse(routeDate + "T00:00:00+08:00") : NaN;
  const date = recorded ? recordedDate
    : Number.isFinite(routeMidnight) && civilDate(routeMidnight) === routeDate ? routeDate : civilDate(now);
  const midnight = Date.parse(date + "T00:00:00+08:00");
  return { date, midnight, seconds: recorded ? Math.floor((time - midnight) / 1000) : 0, recorded };
}

export function trackSamples(route) {
  let index = 0;
  return route.segments.flatMap((segment, segmentIndex) =>
    segment.map(([lon, lat, elevation, time]) => {
      const distance = route.stats.profile[index++].distance;
      return { lon, lat, elevation, time, distance, segment: segmentIndex };
    }));
}

export function closestByDistance(samples, distance) {
  if (!samples.length) return null;
  let low = 0, high = samples.length - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (samples[middle].distance < distance) low = middle + 1;
    else high = middle;
  }
  return low > 0 && distance - samples[low - 1].distance < samples[low].distance - distance
    ? samples[low - 1] : samples[low];
}

export function pickTrackSample(samples, { lon, lat }, radius = 65) {
  const scale = 111195 * Math.cos(lat * Math.PI / 180);
  let closest = null, best = radius, previous;
  for (const sample of samples) {
    const x = wrapLongitude(sample.lon - lon) * scale;
    const y = (sample.lat - lat) * 111195;
    if (previous?.sample.segment === sample.segment) {
      const dx = wrapLongitude(sample.lon - previous.sample.lon) * scale;
      const dy = y - previous.y;
      const length = dx * dx + dy * dy;
      const fraction = length ? Math.max(0, Math.min(1, -(previous.x * dx + previous.y * dy) / length)) : 0;
      const distance = Math.hypot(previous.x + fraction * dx, previous.y + fraction * dy);
      if (distance < best) {
        closest = fraction <= .5 ? previous.sample : sample;
        best = distance;
      }
    }
    const distance = Math.hypot(x, y);
    if (distance < best) {
      closest = sample;
      best = distance;
    }
    previous = { sample, x, y };
  }
  return closest;
}

const radians = Math.PI / 180;

export function distanceBetween(a, b) {
  const lat = Math.sin(((b[1] - a[1]) * radians) / 2);
  const lon = Math.sin(((b[0] - a[0]) * radians) / 2);
  return (
    12742017.6 *
    Math.asin(
      Math.sqrt(
        Math.min(
          1,
          lat * lat +
            Math.cos(a[1] * radians) * Math.cos(b[1] * radians) * lon * lon,
        ),
      ),
    )
  );
}

export function computeStats(segments) {
  const stats = {
    distance: 0,
    climb: null,
    descent: null,
    moving: null,
    elapsed: null,
    min: null,
    max: null,
    profile: [],
  };
  let firstTime = null;
  let lastTime = null;
  const addElevation = (run) => {
    if (run.length < 2) return;
    stats.climb ??= 0;
    stats.descent ??= 0;
    const median = (i) =>
      [-2, -1, 0, 1, 2]
        .map((offset) => run[Math.max(0, Math.min(run.length - 1, i + offset))])
        .sort((a, b) => a - b)[2];
    let low = median(0),
      high = low,
      direction = 0;
    for (let i = 1; i < run.length; i++) {
      const sample = median(i);
      if (direction === 0) {
        if (sample - low >= 3) {
          direction = 1;
          high = sample;
        } else if (high - sample >= 3) {
          direction = -1;
          low = sample;
        } else {
          low = Math.min(low, sample);
          high = Math.max(high, sample);
        }
      } else if (direction > 0) {
        high = Math.max(high, sample);
        if (high - sample >= 3) {
          stats.climb += high - low;
          low = sample;
          direction = -1;
        }
      } else {
        low = Math.min(low, sample);
        if (sample - low >= 3) {
          stats.descent += high - low;
          high = sample;
          direction = 1;
        }
      }
    }
    if (direction > 0) stats.climb += high - low;
    if (direction < 0) stats.descent += high - low;
  };
  for (const [segmentIndex, segment] of segments.entries()) {
    let previous;
    let run = [];
    for (const point of segment) {
      const [lon, lat, elevation, time] = point;
      if (time != null) {
        firstTime ??= time;
        lastTime = Math.max(lastTime ?? time, time);
      }
      if (previous) {
        const distance = distanceBetween(previous, point);
        stats.distance += distance;
        const gap =
          previous[3] != null && time != null ? (time - previous[3]) / 1000 : 0;
        if (gap > 0) {
          stats.moving ??= 0;
          if (gap <= 60 && distance / gap >= 0.5) stats.moving += gap;
        }
      }
      if (elevation != null) {
        run.push(elevation);
        stats.min = Math.min(stats.min ?? elevation, elevation);
        stats.max = Math.max(stats.max ?? elevation, elevation);
      } else {
        addElevation(run);
        run = [];
      }
      stats.profile.push({
        distance: stats.distance,
        elevation,
        lon,
        lat,
        segment: segmentIndex,
      });
      previous = point;
    }
    addElevation(run);
  }
  if (lastTime > firstTime) stats.elapsed = (lastTime - firstTime) / 1000;
  return stats;
}

export function summarize(routes) {
  const total = {
    count: 0,
    distance: { value: 0, count: 0 },
    climb: { value: 0, count: 0 },
    moving: { value: 0, count: 0 },
  };
  for (const route of routes) {
    if (!route.recorded || route.demo) continue;
    total.count++;
    for (const metric of ["distance", "climb", "moving"]) {
      if (route.stats[metric] == null) continue;
      total[metric].value += route.stats[metric];
      total[metric].count++;
    }
  }
  return total;
}

import gcoord from "./vendor/gcoord.mjs";
import { computeStats, distanceBetween } from "../../../../../public/lab/caeloris/stats.js";

export const maxTrailWaypoints = 10000;

export function makeTrail(input) {
  const { segments, waypoints = [], origin = {}, ...metadata } = input;
  const format = origin.format ?? input.filename?.split(".").at(-1)?.toUpperCase() ?? "";
  const candidate = ["WGS84", "GCJ-02"].includes(origin.candidate) ? origin.candidate
    : origin.originalCrs ? null
    : ["GPX", "KML", "KMZ", "FIT", "TCX", "GEOJSON"].includes(format.toUpperCase()) ? "WGS84" : null;
  const type = input.type ?? (input.recorded ? "Activity" : "Route");
  return {
    ...metadata,
    type,
    recorded: type === "Activity",
    category: input.category ?? "",
    revision: 0,
    origin: { ...origin, format, sourceFile: input.filename },
    rawSegments: segments,
    rawWaypoints: waypoints,
    segments,
    waypoints,
    coordinates: {
      status: "pending",
      candidate,
      sourceCrs: null,
      canonicalCrs: null,
      evidence: origin.originalCrs ?? (candidate ? "格式规范建议，待确认" : null),
      transformVersion: null,
      confirmedAt: null,
    },
    stats: computeStats(segments),
  };
}

export function confirmCoordinates(route, sourceCrs) {
  if (!["WGS84", "GCJ-02"].includes(sourceCrs)) throw new Error("请选择有效的源坐标系");
  if (route.coordinates.status === "confirmed" && route.coordinates.sourceCrs === sourceCrs) return route;
  const transform = ([lon, lat, elevation, time]) => {
    const pair = sourceCrs === "GCJ-02"
      ? gcoord.transform([lon, lat], gcoord.GCJ02, gcoord.WGS84)
      : [lon, lat];
    return [...pair, elevation, time];
  };
  const segments = route.rawSegments.map(segment => segment.map(transform));
  return {
    ...route,
    segments,
    waypoints: route.rawWaypoints.map(waypoint => ({ ...waypoint, point: transform(waypoint.point) })),
    stats: computeStats(segments),
    coordinates: {
      ...route.coordinates,
      status: "confirmed",
      sourceCrs,
      canonicalCrs: "WGS84",
      evidence: "user-confirmed",
      transformVersion: sourceCrs === "GCJ-02" ? "gcoord@1.0.8" : "identity@1",
      confirmedAt: new Date().toISOString(),
    },
    revision: route.revision + 1,
  };
}

function sampleTrail(segments, budget = 80) {
  const edges = [];
  let length = 0;
  for (const segment of segments) {
    for (let index = 1; index < segment.length; index++) {
      const a = segment[index - 1];
      const b = segment[index];
      const distance = distanceBetween(a, b);
      if (distance === 0) continue;
      edges.push({ a, b, start: length, distance });
      length += distance;
    }
  }
  if (!length) return [];
  const count = Math.min(budget, Math.max(2, Math.ceil(length / 60)));
  let edgeIndex = 0;
  return Array.from({ length: count + 1 }, (_, index) => {
    const offset = length * index / count;
    while (edgeIndex < edges.length - 1 && edges[edgeIndex + 1].start < offset) edgeIndex++;
    const { a, b, start, distance } = edges[edgeIndex];
    const ratio = Math.min(1, (offset - start) / distance);
    const deltaLon = (b[0] - a[0] + 540) % 360 - 180;
    return [(a[0] + deltaLon * ratio + 540) % 360 - 180, a[1] + (b[1] - a[1]) * ratio];
  });
}

export function createSimilaritySketch(segments) {
  const parts = [];
  for (const segment of segments) {
    let distance = 0;
    for (let index = 1; index < segment.length; index++) {
      distance += distanceBetween(segment[index - 1], segment[index]);
    }
    if (distance > 0) parts.push({ distance, segment });
  }
  const kept = parts.sort((a, b) => b.distance - a.distance).slice(0, 24);
  if (!kept.length) return null;
  const length = kept.reduce((total, part) => total + part.distance, 0);
  const outlines = kept.map(({ segment, distance }) =>
    sampleTrail([segment], Math.max(2, Math.floor(distance / length * 90))),
  );
  const points = outlines.flat();
  const longitudes = points.map(point => point[0]).sort((a, b) => a - b);
  let west = longitudes[0];
  let east = longitudes.at(-1);
  let largestGap = west + 360 - east;
  for (let index = 1; index < longitudes.length; index++) {
    const gap = longitudes[index] - longitudes[index - 1];
    if (gap <= largestGap) continue;
    largestGap = gap;
    west = longitudes[index];
    east = longitudes[index - 1] + 360;
  }
  return {
    south: Math.min(...points.map(point => point[1])),
    north: Math.max(...points.map(point => point[1])),
    west,
    east,
    segments: outlines,
  };
}

function coverage(samples, segments) {
  let hits = 0;
  for (const point of samples) {
    const scale = 111195 * Math.cos(point[1] * Math.PI / 180);
    const relative = ([lon, lat]) => [
      ((lon - point[0] + 540) % 360 - 180) * scale,
      (lat - point[1]) * 111195,
    ];
    const near = segments.some(segment => segment.some((end, index) => {
      const [ax, ay] = relative(segment[Math.max(0, index - 1)]);
      const [bx, by] = relative(end);
      if (Math.abs(ax - bx) > 180 * scale) return false;
      const dx = bx - ax;
      const dy = by - ay;
      const ratio = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(ax + ratio * dx, ay + ratio * dy) <= 75;
    }));
    if (near) hits++;
  }
  return samples.length ? hits / samples.length : 0;
}

export function findSimilarTrails(route, trails) {
  if (route.coordinates?.status !== "confirmed") return [];
  const samples = sampleTrail(route.segments);
  if (!samples.length) return [];
  const similar = [];
  for (const trail of trails) {
    if (route.id === trail.id || trail.coordinates?.status !== "confirmed") continue;
    const reviewed = route.reviewedSimilar?.[trail.id];
    const reciprocal = trail.reviewedSimilar?.[route.id];
    if ((reviewed?.[0] === route.revision && reviewed?.[1] === trail.revision) ||
      (reciprocal?.[0] === trail.revision && reciprocal?.[1] === route.revision)) continue;
    const forward = coverage(samples, trail.segments);
    if (forward < 0.2) continue;
    const reverse = coverage(sampleTrail(trail.segments), route.segments);
    const overlap = Math.min(forward, reverse);
    if (overlap >= 0.2 && Math.max(forward, reverse) >= 0.5) {
      similar.push({
        id: trail.id,
        name: trail.name,
        date: trail.date,
        overlap,
        differentActivityDate: (route.type === "Activity" || trail.type === "Activity") && route.date !== trail.date,
      });
    }
  }
  return similar.sort((a, b) => b.overlap - a.overlap);
}

const escapeXml = value => String(value)
  .replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tag = (name, value) => value == null || value === "" ? "" : `<${name}>${escapeXml(value)}</${name}>`;

export function exportDerivedGpx(route) {
  if (route.coordinates?.status !== "confirmed") throw new Error("请先确认源坐标系，再导出标准轨迹");
  const sample = (name, [lon, lat, elevation, timestamp], label) => {
    const date = timestamp == null ? null : new Date(timestamp);
    return `<${name} lat="${lat}" lon="${lon}">${tag("ele", elevation)}${tag("time", date && Number.isFinite(date.valueOf()) ? date.toISOString() : null)}${tag("name", label)}</${name}>`;
  };
  const segments = route.segments.map(segment => `<trkseg>${segment.map(point => sample("trkpt", point)).join("")}</trkseg>`);
  const waypoints = route.waypoints.map(({ name, point }) => sample("wpt", point, name));
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Caeloris" xmlns="http://www.topografix.com/GPX/1/1" xmlns:caeloris="https://caeloris.local/xml/1">
<metadata>${tag("name", route.name)}${tag("desc", route.notes)}<extensions>${tag("caeloris:coordinates", "WGS84")}</extensions></metadata>
${waypoints.join("\n")}<trk>${tag("name", route.name)}${tag("type", route.type)}${segments.join("\n")}</trk>
</gpx>`;
}

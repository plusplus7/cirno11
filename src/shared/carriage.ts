import type { PublicLabTool, SiteData } from "./types";

export type CarriageTarget =
  { kind: "post"; slug: string } | { kind: "photo"; id: string };
export interface CarriageVisit {
  id: string;
  title: string;
  date?: string;
}
export interface CarriagePlacement {
  id: string;
  label?: string;
  longitude: number;
  latitude: number;
  targets: CarriageTarget[];
  visits?: CarriageVisit[];
}

export function optionalPlaceLabel(value: unknown, at: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 160)
    throw new Error(`${at}.label must be nonempty text of at most 160 characters`);
  return value.trim();
}

/** Unknown places show their coordinates rather than guessing a name from content. */
export function placementLabel(point: CarriagePlacement): string {
  return point.label || `${point.latitude < 0 ? '南纬' : '北纬'}${Math.abs(point.latitude).toFixed(2)}° · ${point.longitude < 0 ? '西经' : '东经'}${Math.abs(point.longitude).toFixed(2)}°`;
}

/** Resolve against public records only; never serialize titles, bodies, or media here. */
export function resolvePlacements(
  input: unknown,
  data: Pick<SiteData, "posts" | "photos">,
): CarriagePlacement[] {
  if (!Array.isArray(input)) throw new Error("placements must be an array");
  const ids = new Set<string>();
  return input.flatMap((raw, index) => {
    const at = `placements[${index}]`;
    if (!raw || typeof raw !== "object")
      throw new Error(`${at} must be an object`);
    const p = raw as Record<string, unknown>;
    if (typeof p.id !== "string" || !/^[a-z0-9-]+$/.test(p.id))
      throw new Error(`${at}.id is invalid`);
    if (ids.has(p.id)) throw new Error(`${at}.id is duplicate`);
    ids.add(p.id);
    const label = optionalPlaceLabel(p.label, at);
    for (const [key, max] of [
      ["longitude", 180],
      ["latitude", 90],
    ] as const) {
      if (
        typeof p[key] !== "number" ||
        !Number.isFinite(p[key]) ||
        Math.abs(p[key]) > max
      )
        throw new Error(`${at}.${key} is invalid`);
    }
    if (!Array.isArray(p.targets))
      throw new Error(`${at}.targets must be an array`);
    const targets = p.targets.flatMap((rawTarget, i): CarriageTarget[] => {
      if (!rawTarget || typeof rawTarget !== "object")
        throw new Error(`${at}.targets[${i}] is invalid`);
      const t = rawTarget as Record<string, unknown>;
      if (t.kind === "post" && typeof t.slug === "string")
        return data.posts.some((post) => post.slug === t.slug)
          ? [{ kind: "post", slug: t.slug }]
          : [];
      if (t.kind === "photo" && typeof t.id === "string")
        return data.photos.some((photo) => photo.id === t.id && photo.published)
          ? [{ kind: "photo", id: t.id }]
          : [];
      throw new Error(`${at}.targets[${i}] is invalid`);
    });
    return targets.length
      ? [
          {
            id: p.id,
            ...(label === undefined ? {} : { label }),
            longitude: p.longitude as number,
            latitude: p.latitude as number,
            targets,
          },
        ]
      : [];
  });
}

/** Normalized spherical Mercator, world extent ±85.05112878 degrees. */
export function mercatorPoint(longitude: number, latitude: number) {
  const lon = ((((longitude + 180) % 360) + 360) % 360) - 180;
  const lat =
    (Math.max(-85.05112878, Math.min(85.05112878, latitude)) * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * 1000,
    y: Math.max(
      0,
      Math.min(1000, (1 - Math.asinh(Math.tan(lat)) / Math.PI) * 500),
    ),
  };
}

export {isMobileCarriage} from './carriageMobile';

export function cartridgeHref(tool: PublicLabTool): string {
  return tool.kind === "page"
    ? `/lab/${encodeURIComponent(tool.id)}`
    : tool.kind === "internal"
      ? tool.route
      : tool.url;
}

function distanceKm(a: CarriagePlacement, b: CarriagePlacement): number {
  const radians = Math.PI / 180;
  const latitude = Math.sin((b.latitude - a.latitude) * radians / 2);
  const longitude = Math.sin((b.longitude - a.longitude) * radians / 2);
  const haversine = latitude ** 2 + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * longitude ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, haversine))));
}

/** Group local overview pins, preserving every content target and owner-authored visit. */
export function groupPlacements(
  placements: CarriagePlacement[],
  separation = 80,
): CarriagePlacement[] {
  const groups: CarriagePlacement[] = [];
  const labels = new Map<CarriagePlacement, Set<string>>();
  for (const point of placements) {
    const at = mercatorPoint(point.longitude, point.latitude);
    const existing = groups.find((group) => {
      const other = mercatorPoint(group.longitude, group.latitude);
      // World-map proximity alone can merge Yunnan into Tibet (or whole countries).
      // Keep a group within 100 km of its displayed representative coordinate.
      return Math.hypot(at.x - other.x, at.y - other.y) < separation && distanceKm(group, point) <= 100;
    });
    if (!existing) {
      const group = { ...point, targets: [...point.targets], ...(point.visits ? { visits: point.visits.map((visit) => ({ ...visit })) } : {}) };
      groups.push(group);
      labels.set(group, new Set([placementLabel(point)]));
    } else {
      const names = labels.get(existing)!;
      names.add(placementLabel(point));
      existing.label = [...names].join(' / ');
      for (const target of point.targets) {
        if (
          !existing.targets.some(
            (t) => JSON.stringify(t) === JSON.stringify(target),
          )
        )
          existing.targets.push(target);
      }
      for (const visit of point.visits ?? []) {
        existing.visits ??= [];
        if (!existing.visits.some((item) => item.id === visit.id)) existing.visits.push({ ...visit });
      }
    }
  }
  return groups;
}

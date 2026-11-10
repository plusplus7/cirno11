import type { CarriagePlacement, CarriageTarget } from './carriage';
import { optionalPlaceLabel } from './carriage';
import type { SiteData } from './types';

function record(value: unknown, at: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${at} must be an object`);
  return value as Record<string, unknown>;
}
function text(value: unknown, at: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${at} must be nonempty text`);
  return value;
}
function coordinate(value: unknown, max: number, at: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > max) throw new Error(`${at} is invalid`);
  return value;
}
function canonicalDate(value: unknown, at: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${at} must use YYYY-MM-DD`);
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new Error(`${at} must be a real calendar date`);
  return value;
}

/** Explicit owner-authored visits survive without linked content; no visits are inferred. */
export function resolveTrips(input: unknown, data: Pick<SiteData, 'posts' | 'photos'>): CarriagePlacement[] {
  if (!Array.isArray(input)) throw new Error('trips must be an array');
  const ids = new Set<string>();
  const posts = new Set(data.posts.map((post) => post.slug));
  const photos = new Set(data.photos.filter((photo) => photo.published).map((photo) => photo.id));
  return input.flatMap((raw, index): CarriagePlacement[] => {
    const at = `trips[${index}]`;
    const value = record(raw, at);
    const id = text(value.id, `${at}.id`);
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`${at}.id is invalid`);
    if (ids.has(id)) throw new Error(`${at}.id is duplicate`);
    ids.add(id);
    const title = text(value.title, `${at}.title`);
    const label = optionalPlaceLabel(value.label, at);
    const longitude = coordinate(value.longitude, 180, `${at}.longitude`);
    const latitude = coordinate(value.latitude, 90, `${at}.latitude`);
    const date = value.date === undefined ? undefined : canonicalDate(value.date, `${at}.date`);
    if (typeof value.published !== 'boolean') throw new Error(`${at}.published must be boolean`);
    if (value.targets !== undefined && !Array.isArray(value.targets)) throw new Error(`${at}.targets must be an array`);
    const targets = ((value.targets ?? []) as unknown[]).flatMap((rawTarget, i): CarriageTarget[] => {
      const targetAt = `${at}.targets[${i}]`;
      const target = record(rawTarget, targetAt);
      if (target.kind === 'post') {
        const slug = text(target.slug, `${targetAt}.slug`);
        return posts.has(slug) ? [{ kind: 'post', slug }] : [];
      }
      if (target.kind === 'photo') {
        const photoId = text(target.id, `${targetAt}.id`);
        return photos.has(photoId) ? [{ kind: 'photo', id: photoId }] : [];
      }
      throw new Error(`${targetAt} must reference a post or photo`);
    });
    if (!value.published) return [];
    return [{ id: `trip-${id}`, ...(label === undefined ? {} : {label}), longitude, latitude, targets, visits: [{ id, title, ...(date === undefined ? {} : { date }) }] }];
  });
}

/** Validate the complete public wire response before callers commit any map state. */
export function resolvePublicTravelPoints(input: unknown, data: Pick<SiteData, 'posts' | 'photos'>): CarriagePlacement[] {
  if (!Array.isArray(input)) throw new Error('travel points must be an array');
  const pointIds = new Set<string>();
  const visitIds = new Set<string>();
  const posts = new Set(data.posts.map((post) => post.slug));
  const photos = new Set(data.photos.filter((photo) => photo.published).map((photo) => photo.id));
  return input.flatMap((raw, index): CarriagePlacement[] => {
    const at = `travel[${index}]`;
    const value = record(raw, at);
    const id = text(value.id, `${at}.id`);
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`${at}.id is invalid`);
    if (pointIds.has(id)) throw new Error(`${at}.id is duplicate`);
    pointIds.add(id);
    const label = optionalPlaceLabel(value.label, at);
    const longitude = coordinate(value.longitude, 180, `${at}.longitude`);
    const latitude = coordinate(value.latitude, 90, `${at}.latitude`);
    if (!Array.isArray(value.targets)) throw new Error(`${at}.targets must be an array`);
    const targets = value.targets.flatMap((rawTarget, i): CarriageTarget[] => {
      const targetAt = `${at}.targets[${i}]`;
      const target = record(rawTarget, targetAt);
      if (target.kind === 'post') {
        const slug = text(target.slug, `${targetAt}.slug`);
        return posts.has(slug) ? [{ kind: 'post', slug }] : [];
      }
      if (target.kind === 'photo') {
        const photoId = text(target.id, `${targetAt}.id`);
        return photos.has(photoId) ? [{ kind: 'photo', id: photoId }] : [];
      }
      throw new Error(`${targetAt} must reference a post or photo`);
    });
    if (value.visits !== undefined && !Array.isArray(value.visits)) throw new Error(`${at}.visits must be an array`);
    const visits = ((value.visits ?? []) as unknown[]).map((rawVisit, i) => {
      const visitAt = `${at}.visits[${i}]`;
      const visit = record(rawVisit, visitAt);
      const visitId = text(visit.id, `${visitAt}.id`);
      if (!/^[a-z0-9-]+$/.test(visitId)) throw new Error(`${visitAt}.id is invalid`);
      if (visitIds.has(visitId)) throw new Error(`${visitAt}.id is duplicate`);
      visitIds.add(visitId);
      const title = text(visit.title, `${visitAt}.title`);
      const date = visit.date === undefined ? undefined : canonicalDate(visit.date, `${visitAt}.date`);
      return { id: visitId, title, ...(date === undefined ? {} : { date }) };
    });
    if (!targets.length && !visits.length) return [];
    return [{ id, ...(label === undefined ? {} : {label}), longitude, latitude, targets, ...(visits.length ? { visits } : {}) }];
  });
}

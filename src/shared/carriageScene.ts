import type { CarriageTarget } from './carriage';
import type { SiteData } from './types';

export type CarriageSceneAsset = 'journal' | 'clamp' | 'certificate' | 'cpu' | 'archive' | 'tickets' | 'camera' | 'photo' | 'puzzle' | 'learning' | 'disks' | 'map' | 'return-ticket' | 'console' | 'album';
export type CarriageSceneSurface = 'table' | 'shelf' | 'wall';
export type CarriageSceneTier = 'table' | 'shelf' | 'wall' | 'archive' | 'keepsake';
export type CarriageSceneAction = CarriageTarget
  | { kind: 'collection'; content: 'posts' | 'photos'; targets: CarriageTarget[] }
  | { kind: 'map' }
  | { kind: 'games' }
  | { kind: 'blog' };
export interface CarriageSceneObject {
  id: string;
  label: string;
  photoSource?: string;
  surface?: CarriageSceneSurface;
  tiltX?: number;
  skewX?: number;
  tier: CarriageSceneTier;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  asset: CarriageSceneAsset;
  action: CarriageSceneAction;
}
export interface CarriageScene {
  version: 1;
  canvas: { width: number; height: number };
  sourceRevision: string;
  objects: CarriageSceneObject[];
}

const assets: readonly string[] = ['journal', 'clamp', 'certificate', 'cpu', 'archive', 'tickets', 'camera', 'photo', 'puzzle', 'learning', 'disks', 'map', 'return-ticket', 'console', 'album'];
const tiers: readonly string[] = ['table', 'shelf', 'wall', 'archive', 'keepsake'];

function record(value: unknown, at: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${at} must be an object`);
  return value as Record<string, unknown>;
}
function text(value: unknown, at: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${at} must be nonempty text`);
  return value;
}
function finite(value: unknown, at: string, min: number, max: number, positive = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (positive && value === 0)) {
    throw new Error(`${at} is invalid`);
  }
  return value;
}
function target(raw: unknown, at: string): CarriageTarget {
  const value = record(raw, at);
  if (value.kind === 'post') return { kind: 'post', slug: text(value.slug, `${at}.slug`) };
  if (value.kind === 'photo') return { kind: 'photo', id: text(value.id, `${at}.id`) };
  throw new Error(`${at} must reference a post or photo`);
}

/** Validate first, then resolve public references; artwork and actions never accept URLs or HTML. */
export function resolveCarriageScene(input: unknown, data: Pick<SiteData, 'posts' | 'photos'>): CarriageScene {
  const scene = record(input, 'scene');
  if (scene.version !== 1) throw new Error('scene.version must be 1');
  const rawCanvas = record(scene.canvas, 'scene.canvas');
  const canvas = {
    width: finite(rawCanvas.width, 'scene.canvas.width', 0, Number.MAX_SAFE_INTEGER, true),
    height: finite(rawCanvas.height, 'scene.canvas.height', 0, Number.MAX_SAFE_INTEGER, true),
  };
  const sourceRevision = text(scene.sourceRevision, 'scene.sourceRevision');
  if (!Array.isArray(scene.objects)) throw new Error('scene.objects must be an array');
  const ids = new Set<string>();
  const postSlugs = new Set(data.posts.map((post) => post.slug));
  const photoIds = new Set(data.photos.filter((photo) => photo.published).map((photo) => photo.id));
  const available = (ref: CarriageTarget) => ref.kind === 'post' ? postSlugs.has(ref.slug) : photoIds.has(ref.id);

  const objects = scene.objects.flatMap((raw, index): CarriageSceneObject[] => {
    const at = `scene.objects[${index}]`;
    const value = record(raw, at);
    const id = text(value.id, `${at}.id`);
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`${at}.id is invalid`);
    if (ids.has(id)) throw new Error(`${at}.id is duplicate`);
    ids.add(id);
    const label = text(value.label, `${at}.label`);
    if (value.evidence !== undefined) {
      if (!Array.isArray(value.evidence) || !value.evidence.length) throw new Error(`${at}.evidence must be a nonempty array`);
      value.evidence.forEach((item, i) => text(item, `${at}.evidence[${i}]`));
    }
    if (typeof value.tier !== 'string' || !tiers.includes(value.tier)) throw new Error(`${at}.tier is invalid`);
    if (typeof value.asset !== 'string' || !assets.includes(value.asset)) throw new Error(`${at}.asset is invalid`);
    const x = finite(value.x, `${at}.x`, 0, 1);
    const y = finite(value.y, `${at}.y`, 0, 1);
    const width = finite(value.width, `${at}.width`, 0, 1, true);
    const height = finite(value.height, `${at}.height`, 0, 1, true);
    if (x + width > 1 || y + height > 1) throw new Error(`${at} geometry exceeds canvas bounds`);
    const rotation = finite(value.rotation, `${at}.rotation`, -30, 30);
    const plane: Pick<CarriageSceneObject, 'surface' | 'tiltX' | 'skewX'> = {};
    if (value.surface !== undefined) {
      if (value.surface !== 'table' && value.surface !== 'shelf' && value.surface !== 'wall') throw new Error(`${at}.surface is invalid`);
      plane.surface = value.surface;
    }
    if (value.tiltX !== undefined) plane.tiltX = finite(value.tiltX, `${at}.tiltX`, 0, 65);
    if (value.skewX !== undefined) plane.skewX = finite(value.skewX, `${at}.skewX`, -25, 25);
    const rawAction = record(value.action, `${at}.action`);
    const photoSource = value.photoSource;
    if (photoSource !== undefined && (rawAction.kind !== 'photo' || typeof photoSource !== 'string' || !/^\/generated\/carriage\/photos\/[a-f0-9]{64}\.webp$/.test(photoSource))) {
      throw new Error(`${at}.photoSource is invalid`);
    }
    let action: CarriageSceneAction;
    if (rawAction.kind === 'map' || rawAction.kind === 'games' || rawAction.kind === 'blog') {
      action = { kind: rawAction.kind };
    } else if (rawAction.kind === 'collection') {
      const content = rawAction.content;
      if (content !== 'posts' && content !== 'photos') throw new Error(`${at}.action.content is invalid`);
      if (!Array.isArray(rawAction.targets)) throw new Error(`${at}.action.targets must be an array`);
      const targets = rawAction.targets.map((item, i) => {
        const ref = target(item, `${at}.action.targets[${i}]`);
        if (ref.kind !== (content === 'posts' ? 'post' : 'photo')) throw new Error(`${at}.action.targets[${i}] mismatches collection content`);
        return ref;
      }).filter(available);
      if (!targets.length) return [];
      action = { kind: 'collection', content, targets };
    } else {
      const ref = target(rawAction, `${at}.action`);
      if (!available(ref)) return [];
      action = ref;
    }
    if (value.asset === 'map' && action.kind !== 'map') throw new Error(`${at} map asset requires map action`);
    if (value.asset === 'return-ticket' && action.kind !== 'blog') throw new Error(`${at} return-ticket asset requires blog action`);
    return [{ id, label, ...plane, ...(typeof photoSource === 'string' ? { photoSource } : {}), tier: value.tier as CarriageSceneTier, x, y, width, height, rotation, asset: value.asset as CarriageSceneAsset, action }];
  });
  return { version: 1, canvas, sourceRevision, objects };
}

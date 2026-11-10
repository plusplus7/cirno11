import type { CarriagePlacement, CarriageTarget } from './carriage';
import { optionalPlaceLabel, resolvePlacements } from './carriage';
import { resolveTrips } from './carriageTrips';
export interface CarriageTrip {
  id: string; title: string; label?: string; longitude: number; latitude: number;
  published: boolean; date?: string; targets?: CarriageTarget[];
}
export interface CarriageMap { placements: CarriagePlacement[]; trips: CarriageTrip[]; }
export interface CarriageMapDocument extends CarriageMap { revision: string; }
/** Validate source without public filtering: withdrawn references remain editable by the owner. */
export function validateCarriageMap(input: unknown): CarriageMap {
  if (!input || typeof input !== 'object') throw new Error('地图必须包含地点和出行记录');
  const value = input as CarriageMap;
  if (!Array.isArray(value.placements) || !Array.isArray(value.trips)) throw new Error('地点和出行记录必须是数组');
  // Existing resolvers validate coordinates, dates, IDs and reference discriminants.
  resolvePlacements(value.placements, {posts:[],photos:[]});
  resolveTrips(value.trips, {posts:[],photos:[]});
  const targets = (items: unknown): CarriageTarget[] => {
    if (items === undefined) return [];
    if (!Array.isArray(items)) throw new Error('关联内容必须是数组');
    const seen = new Set<string>();
    return items.map(t => {
      const id = t?.kind === 'post' ? t.slug : t?.kind === 'photo' ? t.id : undefined;
      if (typeof id !== 'string' || !id.trim()) throw new Error('关联内容必须有有效的文章或照片 ID');
      const key = `${t.kind}:${id}`;
      if (seen.has(key)) throw new Error('同一地点不能重复关联相同内容');
      seen.add(key);
      return t.kind === 'post' ? {kind:'post',slug:id} : {kind:'photo',id};
    });
  };
  const labelFields = (p: {label?: string}) => {
    const label = optionalPlaceLabel(p.label, 'map');
    return label === undefined ? {} : {label};
  };
  const placements = value.placements.map(p => ({id:p.id,...labelFields(p),longitude:p.longitude,latitude:p.latitude,targets:targets(p.targets)}));
  const trips = value.trips.map(t => ({id:t.id,title:t.title,...labelFields(t),longitude:t.longitude,latitude:t.latitude,published:t.published,...(t.date === undefined ? {} : {date:t.date}),targets:targets(t.targets)}));
  const ids = [...placements.map(p => p.id),...trips.map(t => `trip-${t.id}`)];
  if (new Set(ids).size !== ids.length) throw new Error('地点与出行记录的地图 ID 冲突');
  return {placements,trips};
}

const radians = Math.PI / 180;
const earthRadius = 6371008.8;
const mercatorLimit = 85.05112878;
const validElevation = Number.isFinite;
const isCoordinate = ({ lon, lat }) =>
  Number.isFinite(lon) && Math.abs(lon) <= 180 && Number.isFinite(lat) && Math.abs(lat) <= 90;
export const wrapLongitude = lon => ((lon + 180) % 360 + 360) % 360 - 180;

export function destinationPoint({ lon, lat }, azimuth, distance) {
  const phi = lat * radians;
  const theta = azimuth * radians;
  const arc = distance / earthRadius;
  const destinationLat = Math.asin(
    Math.sin(phi) * Math.cos(arc) + Math.cos(phi) * Math.sin(arc) * Math.cos(theta),
  );
  const offset = Math.atan2(
    Math.sin(theta) * Math.sin(arc) * Math.cos(phi),
    Math.cos(arc) - Math.sin(phi) * Math.sin(destinationLat),
  );
  return { lon: wrapLongitude(lon + offset / radians), lat: destinationLat / radians };
}

export function createGridDem(grid) {
  const { west, east, south, north, width, height, values, source, datum, resolution } = grid;
  if (!isCoordinate({ lon: west, lat: south }) || !isCoordinate({ lon: east, lat: north }) ||
      west >= east || south >= north || !Number.isInteger(width) || !Number.isInteger(height) ||
      width < 2 || height < 2 || width * height > 1000000 ||
      !Array.isArray(values) || values.length !== width * height ||
      !values.every(value => value === null || (validElevation(value) && Math.abs(value) <= 12000)) ||
      typeof source !== "string" || !source.trim() || typeof datum !== "string" || !datum.trim() ||
      !Number.isFinite(resolution) || resolution <= 0) {
    throw new Error("DEM 网格的范围、尺寸、高程值或来源信息无效");
  }
  const covers = ({ lon, lat }) => lon >= west && lon <= east && lat >= south && lat <= north;
  return {
    source, datum, resolution, grid, covers, horizontalDatum: "WGS84", offline: "local-file",
    sample({ lon, lat }) {
      if (!covers({ lon, lat })) return null;
      const x = (lon - west) / (east - west) * (width - 1);
      const y = (north - lat) / (north - south) * (height - 1);
      const column = Math.min(Math.floor(x), width - 2);
      const row = Math.min(Math.floor(y), height - 2);
      const u = x - column;
      const v = y - row;
      const top = row * width + column;
      const weights = [(1-u)*(1-v), u*(1-v), (1-u)*v, u*v];
      const elevations = [values[top], values[top+1], values[top+width], values[top+width+1]];
      if (elevations.some((value, index) => weights[index] > 1e-10 && !validElevation(value))) return null;
      return elevations.reduce((total, value, index) => total + (value ?? 0) * weights[index], 0);
    },
  };
}

export const terrainTileUrl = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png";
export const terrariumElevation = (r, g, b) => r * 256 + g + b / 256 - 32768;

async function loadTerrainTile({ x, y, zoom }) {
  const url = terrainTileUrl.replace("{z}", zoom).replace("{x}", x).replace("{y}", y);
  // Store only Mapzen data requested for an active analysis. Never prefetch map imagery.
  const cache = await globalThis.caches?.open("caeloris-mapzen-dem-v1").catch(() => null);
  const cached = await cache?.match(url).catch(() => null);
  if (cached) {
    try {
      return await decodeTerrainTile(cached);
    } catch {
      await cache.delete(url).catch(() => {});
    }
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) return null;
  const cachedCopy = cache ? response.clone() : null;
  const tile = await decodeTerrainTile(response);
  if (cachedCopy) {
    try {
      await cache.put(url, cachedCopy);
      const entries = await cache.keys();
      await Promise.all(entries.slice(0, Math.max(0, entries.length - 96)).map(entry => cache.delete(entry)));
    } catch {
      // Keep the fetched DEM usable even if browser storage is unavailable or full.
    }
  }
  return tile;
}

async function decodeTerrainTile(response) {
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none" });
  try {
    if (bitmap.width !== 256 || bitmap.height !== 256) throw new Error("Unexpected Mapzen tile dimensions");
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    const { width, height, data: pixels } = context.getImageData(0, 0, canvas.width, canvas.height);
    return { width, height, pixels };
  } finally {
    bitmap.close();
  }
}

export function createTerrariumDem({ zoom = 12, loadTile = loadTerrainTile } = {}) {
  const tiles = new Map();
  const count = 2 ** zoom;
  return {
    source: "Mapzen Terrain Tiles",
    datum: "Mapzen 原生高程（多来源）",
    resolution: 2 * Math.PI * earthRadius / (count * 256),
    horizontalDatum: "WGS84 / Web Mercator",
    offline: "on-demand-cache",
    attribution: "https://github.com/tilezen/joerd/blob/master/docs/attribution.md",
    covers: ({ lat }) => Math.abs(lat) <= mercatorLimit,
    async sample({ lon, lat }) {
      if (Math.abs(lat) > mercatorLimit) return null;
      const worldX = (wrapLongitude(lon) + 180) / 360 * count;
      const worldY = Math.max(0, Math.min(count - 1e-9,
        (1 - Math.asinh(Math.tan(lat * radians)) / Math.PI) / 2 * count));
      const x = Math.floor(worldX);
      const y = Math.floor(worldY);
      const key = x + "/" + y;
      let entry = tiles.get(key);
      tiles.delete(key);
      if (!entry || entry.retryAfter <= Date.now()) {
        entry = { retryAfter: Infinity };
        entry.promise = Promise.resolve().then(() => loadTile({ x, y, zoom })).catch(() => null)
          .then(tile => {
            if (!tile) entry.retryAfter = Date.now() + 30000;
            return tile;
          });
      }
      tiles.set(key, entry);
      if (tiles.size > 96) tiles.delete(tiles.keys().next().value);
      const tile = await entry.promise;
      if (!tile) return null;
      const column = Math.min(tile.width - 1, Math.floor((worldX - x) * tile.width));
      const row = Math.min(tile.height - 1, Math.floor((worldY - y) * tile.height));
      const index = (row * tile.width + column) * 4;
      return tile.pixels[index + 3] ?
        terrariumElevation(tile.pixels[index], tile.pixels[index + 1], tile.pixels[index + 2]) : null;
    },
  };
}

const remoteDem = createTerrariumDem();
let importedDem;
export const currentDem = () => importedDem ?? remoteDem;
export function setLocalDem(grid) {
  importedDem = grid == null ? undefined : createGridDem(grid);
  return currentDem();
}

export async function queryElevation(point, { provider = currentDem(), signal } = {}) {
  const { source, datum, resolution } = provider;
  let reason;
  let elevation;
  signal?.throwIfAborted();
  if (!isCoordinate(point)) {
    reason = "invalid-coordinate";
  } else if (provider.covers?.(point) === false) {
    reason = "outside-coverage";
  } else {
    reason = "missing-elevation";
    try {
      elevation = await provider.sample(point);
    } catch {
      reason = "provider-unavailable";
    }
  }
  signal?.throwIfAborted();
  return validElevation(elevation)
    ? { status: "available", elevation, source, datum, resolution }
    : { status: "unknown", elevation: null, source, datum, resolution, reason };
}

function apparentAltitude(observer, target, distance) {
  const arc = distance / earthRadius;
  const terrainRadius = earthRadius + target;
  return Math.atan2(
    terrainRadius * Math.cos(arc) - (earthRadius + observer),
    terrainRadius * Math.sin(arc),
  ) / radians;
}

const cachedHorizons = new WeakMap();

function horizonOptions(provider, { radius = 15000, azimuthStep = 5, sampleStep } = {}) {
  const gridStep = Number.isFinite(provider.resolution) ? provider.resolution / 2 : 100;
  sampleStep ??= Math.max(10, radius / 1500, Math.min(100, gridStep));
  if (![radius, azimuthStep, sampleStep].every(Number.isFinite) ||
      radius < 100 || radius > 60000 || azimuthStep < 2 || azimuthStep > 45 ||
      sampleStep < 10 || radius / sampleStep > 1500) {
    throw new RangeError("地平线的采样范围、方位间隔或采样间隔无效");
  }
  return {
    source: provider.source,
    datum: provider.datum,
    resolution: provider.resolution,
    radius,
    azimuthStep: 360 / Math.ceil(360 / azimuthStep),
    sampleStep,
    reference: "true-north",
    refraction: "none",
  };
}

export async function computeHorizon(point, { provider = currentDem(), signal, ...options } = {}) {
  const info = horizonOptions(provider, options);
  const { radius, azimuthStep, sampleStep } = info;
  const observerHeight = point.observerHeight ?? 1.6;
  const result = { ...info, observerHeight, samples: [], elevation: null };
  if (!isCoordinate(point) || !Number.isFinite(observerHeight) || observerHeight < 0)
    return { ...result, reason: "invalid-observer" };
  if (validElevation(point.elevation) && point.datum && point.datum !== info.datum)
    return { ...result, reason: "datum-mismatch" };
  const key = JSON.stringify([point.lon, point.lat, point.elevation, point.datum, observerHeight,
    radius, azimuthStep, sampleStep]);
  let cache = cachedHorizons.get(provider);
  if (!cache) cachedHorizons.set(provider, cache = new Map());
  signal?.throwIfAborted();
  if (cache.has(key)) return cache.get(key);
  const measured = validElevation(point.elevation) && point.datum === info.datum
    ? { elevation: point.elevation } : await queryElevation(point, { provider, signal });
  const { elevation } = measured;
  if (!validElevation(elevation)) {
    return { ...result, reason: "observer-elevation-unknown", observerCoverageReason: measured.reason };
  }

  result.elevation = elevation;
  const sectors = Math.round(360 / azimuthStep);
  const steps = Math.ceil(radius / sampleStep);
  const interval = radius / steps;
  const firstDistance = Math.min(interval, provider.resolution ?? interval);
  const sampleRay = async index => {
    const azimuth = index * azimuthStep;
    let altitude = -Infinity;
    let strongestDistance;
    let count = 0;
    const distances = Array.from({ length: steps }, (_, step) => interval * (step + 1));
    if (firstDistance < interval) distances.unshift(firstDistance);
    for (const distance of distances) {
      const location = destinationPoint(point, azimuth, distance);
      const terrain = await queryElevation(location, { provider, signal });
      if (terrain.status !== "available") continue;
      count++;
      const angle = apparentAltitude(elevation + observerHeight, terrain.elevation, distance);
      if (angle > altitude) {
        altitude = angle;
        strongestDistance = distance;
      }
    }
    return {
      azimuth,
      altitude: count ? altitude : null,
      coverage: count === distances.length ? "complete" : count ? "partial" : "missing",
      distance: strongestDistance ?? null,
    };
  };
  for (let index = 0; index < sectors; index += 8) {
    const count = Math.min(8, sectors - index);
    result.samples.push(...await Promise.all(Array.from({ length: count },
      (_, offset) => sampleRay(index + offset))));
  }
  if (result.samples.every(sample => sample.coverage === "complete")) {
    cache.set(key, result);
    if (cache.size > 24) cache.delete(cache.keys().next().value);
  }
  return result;
}

export function classifyOcclusion(horizon, azimuth, altitude) {
  const { samples, azimuthStep } = horizon;
  if (!samples?.length || !Number.isFinite(azimuth) || !Number.isFinite(altitude))
    return { status: "unknown", separation: null, terrainAltitude: null };
  const index = ((azimuth % 360 + 360) % 360) / azimuthStep;
  const low = Math.floor(index) % samples.length;
  const high = Math.ceil(index) % samples.length;
  const a = samples[low];
  const b = samples[high];
  if (a.coverage !== "complete" || b.coverage !== "complete")
    return { status: "unknown", separation: null, terrainAltitude: null };
  const terrainAltitude = a.altitude + (b.altitude - a.altitude) * (index - Math.floor(index));
  const separation = altitude - terrainAltitude;
  const tolerance = Math.max(0.35, Math.abs(a.altitude - b.altitude) / 2);
  return { status: Math.abs(separation) <= tolerance ? "critical" : separation > 0 ? "clear" : "blocked",
    separation, terrainAltitude, tolerance };
}

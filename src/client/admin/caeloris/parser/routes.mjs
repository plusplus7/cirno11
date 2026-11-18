import { computeStats } from "../../../../../public/lab/caeloris/stats.js";
import { maxTrailWaypoints } from "./trail.mjs";

const maxBytes = 16 * 1024 * 1024;
const child = (element, name) =>
  Array.from(element?.children ?? []).filter((node) => node.localName === name);
const text = (element, name) =>
  child(element, name)[0]?.textContent.trim() || "";
const number = (value) =>
  value == null || !String(value).trim() || !Number.isFinite(Number(value))
    ? null
    : Number(value);
const timeValue = (value) =>
  value instanceof Date ? (Number.isFinite(value.valueOf()) ? value.valueOf() : null)
    : typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 8640000000000000 ? value
    : Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;

function decode(bytes) {
  if (bytes[0] === 255 && bytes[1] === 254)
    return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 254 && bytes[1] === 255)
    return new TextDecoder("utf-16be").decode(bytes);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function routePoint(lon, lat, elevation, time) {
  const x = number(lon),
    y = number(lat);
  if (x == null || y == null || Math.abs(x) > 180 || Math.abs(y) > 90) {
    throw new Error("轨迹坐标无效");
  }
  return [x, y, number(elevation), timeValue(time)];
}

function coordinateOrigin(declared) {
  const value = typeof declared === "string" ? declared.trim() : "";
  const normalized = value.toUpperCase().replace(/[\s_-]/g, "");
  const candidate = /^GCJ02$/.test(normalized) ? "GCJ-02"
    : !value || ["WGS84", "WGS1984", "CRS84", "EPSG:4326", "URN:OGC:DEF:CRS:EPSG::4326", "URN:OGC:DEF:CRS:OGC:1.3:CRS84"].includes(normalized)
      ? "WGS84" : null;
  return { candidate, ...(value && { originalCrs: value }) };
}

function parseXml(bytes, format, fallback, point) {
  const source = decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(source))
    throw new Error("不支持 XML 文档类型或自定义实体");
  const doc = new DOMParser().parseFromString(source, "application/xml");
  const root = doc.documentElement;
  const expectedRoot = format === "tcx" ? "TrainingCenterDatabase" : format;
  if (doc.getElementsByTagName("parsererror").length || root.localName !== expectedRoot)
    throw new Error("文件格式不正确");
  if (format === "tcx") return parseTcx(root, fallback, point);
  if (format === "gpx") {
    const sample = node => point(node.getAttribute("lon"), node.getAttribute("lat"), text(node, "ele"), text(node, "time"));
    const metadata = child(root, "metadata")[0];
    const origin = {
      creator: root.getAttribute("creator") || text(child(metadata, "author")[0], "name"),
      ...coordinateOrigin(root.getAttribute("crs") || text(child(metadata, "extensions")[0], "coordinates")),
    };
    const baseTitle = text(metadata, "name") || text(root, "name") || fallback;
    const sourceStats = doc.getElementsByTagNameNS(
      "https://www.foooooot.com/xmlschemas/sixfoot/1/track",
      "track_summary",
    )[0];
    const tracks = [...child(root, "trk"), ...child(root, "rte")];
    const waypoints = child(root, "wpt").map(node => ({ name: text(node, "name"), point: sample(node) }));
    return tracks.map(track => ({
      name: text(track, "name") || baseTitle,
      notes: text(track, "desc") || text(metadata, "desc"),
      type: track.localName === "rte" ? "Route" : routeType(text(track, "type")),
      timestamp: text(metadata, "time") || text(root, "time"),
      segments: track.localName === "trk"
        ? child(track, "trkseg").map(segment => child(segment, "trkpt").map(sample))
        : [child(track, "rtept").map(sample)],
      waypoints,
      origin,
      source: tracks.length === 1 && sourceStats ? {
        distance: number(text(sourceStats, "distance")),
        climb: number(text(sourceStats, "accum_uphill")),
        moving: number(text(sourceStats, "move_duration")),
      } : null,
    }));
  }
  const placemarks = Array.from(doc.getElementsByTagNameNS("*", "Placemark"));
  const readGeometry = (node) => {
    if (node.localName === "LineString") {
      const coordinates = text(node, "coordinates");
      return coordinates
        ? [coordinates.split(/\s+/).map((item) => point(...item.split(",")))]
        : [];
    }
    if (node.localName === "Track") {
      const times = child(node, "when");
      return [
        child(node, "coord").map((sample, i) => {
          const [lon, lat, elevation] = sample.textContent.trim().split(/\s+/);
          return point(lon, lat, elevation, times[i]?.textContent);
        }),
      ];
    }
    return ["MultiTrack", "MultiGeometry"].includes(node.localName)
      ? Array.from(node.children).flatMap(readGeometry)
      : [];
  };
  const waypoints = placemarks.flatMap(node =>
    Array.from(node.getElementsByTagNameNS("*", "Point")).flatMap(geometry => {
      const coordinates = text(geometry, "coordinates");
      return coordinates ? [{ name: text(node, "name"), point: point(...coordinates.split(",").slice(0, 3)) }] : [];
    }),
  );
  return placemarks.map(node => ({
    name: text(node, "name") || fallback,
    notes: text(node, "description"),
    segments: Array.from(node.children).flatMap(readGeometry),
    waypoints,
    origin: {
      ...coordinateOrigin(),
      altitudeMode: Array.from(node.getElementsByTagNameNS("*", "altitudeMode")).map(item => item.textContent.trim()).join(", "),
    },
  }));
}

const routeType = v => String(v ?? "").toLowerCase() === "route" ? "Route"
  : String(v ?? "").toLowerCase() === "activity" ? "Activity" : undefined;

function parseTcx(root, fallback, point) {
  const activityNodes = child(child(root, "Activities")[0], "Activity");
  const courseNodes = child(child(root, "Courses")[0], "Course");
  const sample = node => {
    const position = child(node, "Position")[0];
    return position && point(text(position, "LongitudeDegrees"), text(position, "LatitudeDegrees"),
      text(node, "AltitudeMeters"), text(node, "Time"));
  };
  const readTrack = track => child(track, "Trackpoint").map(sample).filter(Boolean);
  const origin = { ...coordinateOrigin(), creator: text(child(root, "Author")[0], "Name") };
  return [...activityNodes, ...courseNodes].map(node => {
    const type = node.localName === "Activity" ? "Activity" : "Route";
    const laps = child(node, "Lap");
    const tracks = [...child(node, "Track"), ...laps.flatMap(lap => child(lap, "Track"))];
    const distances = laps.map(lap => number(text(lap, "DistanceMeters")));
    return {
      name: text(node, "Name") || fallback,
      type,
      timestamp: text(node, "Id"),
      segments: tracks.map(readTrack),
      waypoints: child(node, "CoursePoint").flatMap(item => {
        const location = sample(item);
        return location ? [{ name: text(item, "Name"), point: location }] : [];
      }),
      origin,
      source: distances.length && distances.every(value => value != null) ?
        { distance: distances.reduce((a, b) => a + b, 0) } : null,
    };
  });
}

function parseGeoJson(bytes, fallback, point) {
  let data;
  try { data = JSON.parse(decode(bytes)); }
  catch { throw new Error("GeoJSON 文件无效"); }
  const features = data?.type === "FeatureCollection" && Array.isArray(data.features)
    ? data.features : [data?.type === "Feature" ? data : { geometry: data }];
  const items = [];
  const sharedWaypoints = new Map();
  const crs = data?.crs?.properties?.name ?? (data?.crs ? "未识别的 GeoJSON CRS 声明" : null);
  const keyFor = origin => origin.candidate ?? origin.originalCrs ?? "";
  for (const feature of features) {
    const properties = feature?.properties ?? {};
    const origin = coordinateOrigin(feature?.crs?.properties?.name ?? crs);
    const name = typeof properties.name === "string" ? properties.name : fallback;
    const waypoints = [];
    const segments = [];
    const times = properties.coordTimes ?? properties.times;
    const sample = (value, timestamp) => {
      if (!Array.isArray(value)) throw new Error("GeoJSON 坐标无效");
      return point(value[0], value[1], value[2], timestamp);
    };
    const readGeometry = (geometry, depth = 0) => {
      if (depth > 30) throw new Error("GeoJSON 几何嵌套过深");
      switch (geometry?.type) {
        case "LineString":
          segments.push(geometry.coordinates.map((value, i) => sample(value, times?.[i])));
          break;
        case "MultiLineString":
          segments.push(...geometry.coordinates.map((line, j) => line.map((value, i) => sample(value, times?.[j]?.[i]))));
          break;
        case "Point":
          waypoints.push({ name, point: sample(geometry.coordinates) });
          break;
        case "MultiPoint":
          for (const value of geometry.coordinates) waypoints.push({ name, point: sample(value) });
          break;
        case "GeometryCollection":
          for (const item of geometry.geometries) readGeometry(item, depth + 1);
          break;
      }
    };
    readGeometry(feature?.geometry);
    if (segments.length) items.push({ name, segments, waypoints, origin, type: routeType(properties.type),
      notes: typeof properties.description === "string" ? properties.description : "", timestamp: properties.time });
    else if (waypoints.length) {
      const key = keyFor(origin);
      if (!sharedWaypoints.has(key)) sharedWaypoints.set(key, []);
      for (const waypoint of waypoints) sharedWaypoints.get(key).push(waypoint);
    }
  }
  const attachments = items.reduce((sum, item) => sum + item.waypoints.length +
    (sharedWaypoints.get(keyFor(item.origin))?.length ?? 0), 0);
  if (attachments > maxTrailWaypoints) throw new Error("文件航点总数超过 10,000");
  return items.map(item => ({
    ...item, waypoints: [...item.waypoints, ...(sharedWaypoints.get(keyFor(item.origin)) ?? [])],
  }));
}

async function parseFit(bytes, fallback, point) {
  const { default: FitParser } = await import("./vendor/fit-parser.mjs");
  let data;
  try {
    data = await new FitParser({ force: false, strict: true, mode: "list" }).parseAsync(bytes);
  } catch {
    throw new Error("FIT 文件已损坏或格式不受支持");
  }
  const fileInfo = data.file_ids[0];
  const activity = fileInfo?.type === "activity";
  const course = fileInfo?.type === "course";
  const sample = row => Number.isFinite(row.position_long) && Number.isFinite(row.position_lat)
    ? point(row.position_long, row.position_lat, row.enhanced_altitude ?? row.altitude, row.timestamp) : null;
  const stops = new Set(data.events.filter(event => event.event === "timer" &&
    ["start", "stop", "stop_all", "stop_disable", "stop_disable_all"].includes(event.event_type))
    .map(event => timeValue(event.timestamp)).filter(time => time != null));
  const boundaries = [...stops].sort((a, b) => a - b);
  const segments = [[]];
  let boundary = 0;
  for (const record of data.records) {
    const location = sample(record);
    if (!location) continue;
    if (location[3] != null && boundaries[boundary] <= location[3]) {
      while (boundaries[boundary] <= location[3]) boundary++;
      if (segments.at(-1).length) segments.push([]);
    }
    segments.at(-1).push(location);
  }
  const sessions = data.sessions ?? [];
  return [{
    name: data.messages?.course?.[0]?.name || fallback,
    type: course ? "Route" : activity ? "Activity" : undefined,
    timestamp: fileInfo?.time_created,
    segments,
    waypoints: data.course_points.flatMap(row => {
      const location = sample(row);
      return location ? [{ name: row.name || "", point: location }] : [];
    }),
    origin: { ...coordinateOrigin(), creator: String(fileInfo?.manufacturer ?? "") },
    source: sessions.length === 1 ? { distance: sessions[0].total_distance, moving: sessions[0].total_timer_time } : null,
  }];
}

async function parseKmz(bytes, fallback, point) {
  if (!globalThis.fflate) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("./vendor/fflate.js", import.meta.url).href;
      script.onload = resolve;
      script.onerror = () => reject(new Error("KMZ 解压模块加载失败"));
      document.head.append(script);
    });
  }
  const fflate = globalThis.fflate;
  let totalSize = 0;
  let entryCount = 0;
  const archive = fflate.unzipSync(bytes, {
    filter(entry) {
      if (++entryCount > 2048) throw new Error("KMZ 文件条目过多");
      totalSize += entry.originalSize;
      if (totalSize > maxBytes * 4) throw new Error("KMZ 解压后超过 64 MiB");
      if (!entry.name.toLowerCase().endsWith(".kml")) return false;
      if (entry.originalSize > maxBytes) throw new Error("KMZ 内 KML 文件超过 16 MiB");
      return true;
    },
  });
  const names = Object.keys(archive);
  const primary = names.find(name => name.toLowerCase() === "doc.kml");
  return (primary ? [primary] : names.sort()).flatMap(name =>
    parseXml(archive[name], "kml", fallback, point).map(route => ({
      ...route, origin: { ...route.origin, fileEntry: name },
    })),
  );
}

const adapters = new Map([
  ...["gpx", "kml", "tcx"].map(format => [format, (bytes, fallback, point) => parseXml(bytes, format, fallback, point)]),
  ["kmz", parseKmz],
  ["fit", parseFit],
  ["geojson", parseGeoJson],
  ["json", parseGeoJson],
]);

const civilDate = (d) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((v, i) => String(v).padStart(i === 0 ? 4 : 2, "0"))
    .join("-");

export async function parseFile(file) {
  if (!file.size || file.size > maxBytes)
    throw new Error("文件为空或超过 16 MiB");
  const ext = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase() ?? "";
  const fallback = file.name.replace(/\.[^.]+$/, "");
  const adapter = adapters.get(ext);
  if (!adapter) throw new Error(`暂不支持 ${ext.toUpperCase() || "无扩展名"} 格式。支持 GPX、KML、KMZ、FIT、TCX 和 GeoJSON`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  let points = 0;
  const point = (...args) => {
    if (++points > 250000) throw new Error("轨迹超过 250,000 个采样点");
    return routePoint(...args);
  };
  const entries = (await adapter(bytes, fallback, point))
    .filter(entry => entry.segments.some(segment => segment.length));
  if (entries.length > 2048) throw new Error("文件轨迹条目超过 2,048");
  if (entries.reduce((sum, entry) => sum + entry.waypoints.length, 0) > maxTrailWaypoints)
    throw new Error("文件航点总数超过 10,000");
  const routes = entries
    .map((route) => ({
      ...route,
      segments: route.segments.filter((segment) => segment.length),
    }))
    .map((route, index) => {
      const sample = route.segments.flat().find((point) => point[3] != null);
      const stats = computeStats(route.segments);
      const type = route.type ?? (stats.elapsed != null ? "Activity" : "Route");
      const metadataTime = timeValue(route.timestamp);
      const timestamp = sample?.[3] ?? metadataTime;
      return {
        ...route,
        name: (route.name || fallback).slice(0, 512),
        origin: { ...route.origin, format: ext === "json" ? "GEOJSON" : ext.toUpperCase(),
          ...(metadataTime != null && { sourceTime: metadataTime }) },
        waypoints: route.waypoints.map(waypoint => ({ ...waypoint, name: waypoint.name.slice(0, 512) })),
        id: `route-${index}`,
        filename: file.name,
        stats,
        date: civilDate(timestamp != null ? new Date(timestamp) : new Date()),
        type,
        recorded: type === "Activity",
        tags: [],
        notes: (route.notes ?? "").slice(0, 30000),
      };
    });
  if (!routes.length) throw new Error("文件里没有可导入的轨迹");
  return { routes, file: { blob: file } };
}

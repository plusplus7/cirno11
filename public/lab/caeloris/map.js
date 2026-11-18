import { terrainTileUrl, wrapLongitude } from "./earth.js";

const mapNode = document.getElementById("map");
const fallback = document.getElementById("map-fallback");
const flight = document.getElementById("flight");
const play = document.getElementById("play");
const scrub = document.getElementById("scrub");
const speed = document.getElementById("speed");
const label = document.getElementById("map-label");

const osmStyle = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tileSize: 256,
      maxzoom: 19,
      tiles: ["https://tile.openstreetmap.de/{z}/{x}/{y}.png"],
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    },
  },
  layers: [
    { id: "paper", type: "background", paint: { "background-color": "#e8efea" } },
    { id: "osm", type: "raster", source: "osm" },
  ],
};
const dem = {
  terrain: {
    type: "raster-dem",
    encoding: "terrarium",
    tileSize: 256,
    maxzoom: 15,
    tiles: [terrainTileUrl],
    attribution:
      '© <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener noreferrer">Mapzen Terrain Tiles</a>',
  },
  experimental: {
    type: "raster-dem",
    encoding: "terrarium",
    tileSize: 512,
    url: "https://tiles.mapterhorn.com/tilejson.json",
  },
};

let map, route, mode, selection, marker, paths, bounds;
let requestedRoute, userFocused;
let observationPoint, observationMarker;
const observationListeners = new Set();
let contours = { type: "FeatureCollection", features: [] };
let hillshade = true;
let loaded = false;
let animation = 0,
  fraction = 0;

function resetFlight() {
  cancelAnimationFrame(animation);
  animation = 0;
  play.textContent = "▶";
  play.setAttribute("aria-label", "沿路线飞行");
}

function setBounds() {
  const origin = route.segments[0][0][0];
  paths = route.segments.map((segment) =>
    segment.map(([lon, lat]) => [
      origin + ((((lon - origin + 180) % 360) + 360) % 360) - 180,
      Math.max(-85, Math.min(85, lat)),
    ]),
  );
  bounds = [paths[0][0].slice(), paths[0][0].slice()];
  for (const path of paths)
    for (const point of path)
      for (let axis = 0; axis < 2; axis++) {
        bounds[0][axis] = Math.min(bounds[0][axis], point[axis]);
        bounds[1][axis] = Math.max(bounds[1][axis], point[axis]);
      }
}

function geoJson() {
  if (!route) return { type: "FeatureCollection", features: [] };
  const lines = paths.filter((path) => path.length > 1);
  const ends = [paths[0][0], paths.at(-1).at(-1)];
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: { type: "MultiLineString", coordinates: lines },
      },
      ...ends.map((point, index) => ({
        type: "Feature",
        properties: { end: index === 1 },
        geometry: { type: "Point", coordinates: point },
      })),
      ...(route.coordinates?.status === "confirmed" ? route.waypoints ?? [] : [])
        .map(({ name, point: [lon, lat] }) => ({
          type: "Feature",
          properties: { waypoint: true, name },
          geometry: { type: "Point", coordinates: [lon, lat] },
        })),
    ],
  };
}

function addHillshade(active) {
  active.addSource("shade", { ...dem[mode === "experimental" ? mode : "terrain"] });
  const firstLabel = active.getStyle().layers.find(layer => layer.type === "symbol")?.id ??
    "hike-outline";
  active.addLayer({
    id: "terrain-shade",
    source: "shade",
    type: "hillshade",
    layout: { visibility: hillshade ? "visible" : "none" },
    paint: {
      "hillshade-exaggeration": 0.34,
      "hillshade-shadow-color": "#394432",
    },
  }, firstLabel);
}

export function setEarthLayers(options) {
  if (options.hillshade !== undefined) hillshade = options.hillshade;
  if (options.contours !== undefined) contours = options.contours;
  if (!loaded || !map) return;
  map.setLayoutProperty("terrain-shade", "visibility", hillshade ? "visible" : "none");
  map.getSource("earth-contours").setData(contours);
}

function loadStyle(active, preserveView) {
  active.addSource("hike", { type: "geojson", data: geoJson() });
  for (const [id, width, color] of [
    ["hike-outline", 7, "#26372a"],
    ["hike-line", 3.8, "#f5ad65"],
  ])
    active.addLayer({
      id,
      type: "line",
      source: "hike",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-width": width, "line-color": color },
    });
  active.addLayer({
    id: "hike-ends",
    type: "circle",
    source: "hike",
    filter: ["all", ["==", ["geometry-type"], "Point"], ["!", ["has", "waypoint"]]],
    paint: {
      "circle-radius": 6,
      "circle-stroke-width": 2,
      "circle-stroke-color": "#fffef8",
      "circle-color": [
        "case",
        ["boolean", ["get", "end"], false],
        "#be6845",
        "#3c6c4b",
      ],
    },
  });
  active.addLayer({
    id: "hike-waypoints",
    type: "circle",
    source: "hike",
    filter: ["has", "waypoint"],
    paint: {
      "circle-radius": 5,
      "circle-color": "#305e8c",
      "circle-stroke-width": 2,
      "circle-stroke-color": "#fffef8",
    },
  });
  if (mode !== "local") addHillshade(active);
  active.addSource("earth-contours", { type: "geojson", data: contours });
  active.addLayer({
    id: "earth-contours",
    type: "line",
    source: "earth-contours",
    paint: { "line-color": "#694e3f", "line-width": 1.15, "line-opacity": 0.73 },
  }, "hike-outline");
  if (mode === "terrain" || mode === "experimental") {
    active.addSource("elevation", dem[mode]);
    active.setTerrain({ source: "elevation", exaggeration: 1.5 });
  }
  loaded = true;
  play.disabled = scrub.disabled = false;
  if (!preserveView) fit(false);
}

export function fit(animate = true) {
  resetFlight();
  if (!route) return;
  if (!map) return drawFallback();
  map.fitBounds(bounds, {
    padding: 57,
    maxZoom: 15,
    duration: animate ? 400 : 0,
    pitch: (mode === "map" || mode === "local") ? 0 : 54,
    bearing: (mode === "map" || mode === "local") ? 0 : -19,
  });
}

export function updateMap(next, nextMode) {
  if (next?.local) nextMode = "local";
  resetFlight();
  fraction = 0;
  scrub.value = 0;
  selection = null;
  marker?.remove();
  marker = null;
  const pending = next?.coordinates?.status === "pending";
  const nextPreview = pending && nextMode !== "map" ? null : next;
  const sameRoute = route === nextPreview ||
    Boolean(route?.id && route.id === nextPreview?.id);
  const sameRequest = requestedRoute === next || Boolean(requestedRoute?.id && requestedRoute.id === next?.id);
  if (!sameRequest) userFocused = false;
  const preserveView = sameRoute || (sameRequest && userFocused);
  const viewport = map && preserveView ? {
    center: [map.getCenter().lng, map.getCenter().lat],
    zoom: map.getZoom(),
    bearing: map.getBearing(),
  } : null;
  requestedRoute = next;
  route = nextPreview;
  if (route) setBounds();
  label.textContent = { local: "本地轨迹图", map: "2D 地图 · OpenStreetMap", terrain: "标准地形 · Mapzen",
    experimental: "实验地形 · OpenFreeMap + Mapterhorn" }[nextMode];
  if (pending && nextMode === "map") label.textContent += " · 轨迹坐标待确认";
  flight.hidden = nextMode === "local" || nextMode === "map" || !route || route.stats.distance === 0;

  if (map && mode === nextMode) {
    if (loaded) {
      map.getSource("hike").setData(geoJson());
      if (!sameRoute) fit(false);
    }
    return;
  }
  mode = nextMode;
  map?.remove();
  map = null;
  loaded = false;
  play.disabled = scrub.disabled = true;
  fallback.hidden = true;
  mapNode.hidden = false;
  try {
    globalThis.maplibregl.setWorkerUrl(new URL("./vendor/maplibre-gl-csp-worker.js", import.meta.url).href);
    const active = new globalThis.maplibregl.Map({
      container: mapNode,
      style:
        mode === "experimental"
          ? "https://tiles.openfreemap.org/styles/liberty"
          : mode === "local" ? { version:8, sources:{}, layers:[{id:"paper", type:"background", paint:{"background-color":"#e8efea"}}]} : osmStyle,
      center: viewport?.center ?? (route ? paths[0][0] : [0, 20]),
      zoom: viewport?.zoom ?? (route ? 12 : 2),
      pitch: (mode === "map" || mode === "local") ? 0 : 54,
      bearing: viewport?.bearing ?? ((mode === "map" || mode === "local") ? 0 : -19),
      maxPitch: (mode === "map" || mode === "local") ? 0 : 80,
      dragRotate: true,
      pitchWithRotate: mode !== "map",
      attributionControl: { compact: true },
    });
    map = active;
    active.addControl(
      new maplibregl.NavigationControl({
        showCompass: true,
        visualizePitch: true,
      }),
      "top-right",
    );
    active.once("style.load", () => {
      if (map === active) loadStyle(active, Boolean(viewport));
    });
    active.on("click", event => {
      if (map !== active) return;
      userFocused = true;
      const waypoint = active.getLayer("hike-waypoints") &&
        active.queryRenderedFeatures(event.point, { layers: ["hike-waypoints"] })[0];
      const [lon, lat] = waypoint?.geometry.coordinates ?? [event.lngLat.lng, event.lngLat.lat];
      const point = { lon: wrapLongitude(lon), lat };
      if (waypoint) point.name = waypoint.properties.name;
      setObservationPoint(point);
      for (const listener of observationListeners) listener(point);
    });
    setObservationPoint(observationPoint);
    active.on("error", (event) => {
      if (map !== active) return;
      if (!loaded && !event.sourceId) {
        active.remove();
        map = null;
        drawFallback();
      } else if (event.sourceId === "osm") {
        label.textContent = "部分底图未加载";
      } else if (event.sourceId === "elevation") {
        label.textContent = "高程暂不可用";
      }
    });
    for (const event of [
      "dragstart",
      "rotatestart",
      "pitchstart",
      "zoomstart",
    ]) {
      active.on(event, (event) => {
        if (event.originalEvent) {
          userFocused = true;
          resetFlight();
        }
      });
    }
    active.on("idle", () => {
      if (
        map === active && loaded &&
        (mode === "terrain" || mode === "experimental") &&
        active.isSourceLoaded("elevation") &&
        Number.isFinite(active.queryTerrainElevation(active.getCenter()))
      ) {
        label.textContent =
          mode === "terrain" ? "标准地形 · Mapzen" : "实验地形 · Mapterhorn";
      }
    });
  } catch {
    map = null;
    drawFallback();
  }
}

function drawFallback() {
  label.textContent = route ? "本地轨迹 · 地图不可用" : "地图暂不可用";
  flight.hidden = true;
  mapNode.hidden = true;
  fallback.hidden = false;
  drawRoute(fallback, route ? paths : [], selection);
}

export function onObservationPick(listener) {
  observationListeners.add(listener);
  return () => observationListeners.delete(listener);
}

export function setObservationPoint(point, { focus = false } = {}) {
  observationPoint = point;
  observationMarker?.remove();
  observationMarker = null;
  if (point && map) {
    if (focus) {
      userFocused = true;
      map.jumpTo({
        center: [point.lon, Math.max(-85, Math.min(85, point.lat))],
        zoom: Math.max(map.getZoom(), 11),
      });
    }
    observationMarker = new maplibregl.Marker({ color: "#305e8c", scale: 0.88 })
      .setLngLat([point.lon, point.lat])
      .addTo(map);
  }
}

export function drawRoute(canvas, lines, highlight) {
  const { width, height } = canvas.getBoundingClientRect();
  if (width < 1 || height < 1) return;
  const scale = devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  const positions = lines.flat();
  if (!positions.length) return;
  let west = Infinity,
    south = Infinity,
    east = -Infinity,
    north = -Infinity;
  for (const [lon, lat] of positions) {
    west = Math.min(west, lon);
    south = Math.min(south, lat);
    east = Math.max(east, lon);
    north = Math.max(north, lat);
  }
  const margin = Math.min(width, height) * 0.15;
  const zoom = Math.min(
    (width - margin * 2) / Math.max(0.00001, east - west),
    (height - margin * 2) / Math.max(0.00001, north - south),
  );
  const position = (point) => [
    width / 2 + (point[0] - (west + east) / 2) * zoom,
    height / 2 - (point[1] - (north + south) / 2) * zoom,
  ];
  ctx.strokeStyle = "#456f53";
  ctx.lineWidth = width < 50 ? 2 : 3.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const line of lines) {
    ctx.beginPath();
    if (line.length === 1) {
      ctx.arc(...position(line[0]), width < 50 ? 2 : 4, 0, Math.PI * 2);
      ctx.fillStyle = "#456f53";
      ctx.fill();
      continue;
    }
    let first = true;
    for (const point of line) {
      const [x, y] = position(point);
      if (first) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      first = false;
    }
    ctx.stroke();
  }
  if (highlight) {
    ctx.beginPath();
    ctx.arc(...position(highlight), 6, 0, Math.PI * 2);
    ctx.fillStyle = "#c96835";
    ctx.fill();
  }
}

export function setMarker(point) {
  selection = point && route ? [point.lon, point.lat] : null;
  marker?.remove();
  marker = null;
  if (!selection) return;
  if (map) {
    marker = new maplibregl.Marker({ color: "#c96835", scale: 0.72 })
      .setLngLat(selection)
      .addTo(map);
  } else drawFallback();
}

function follow(value) {
  if (!map || !route) return;
  const profile = route.stats.profile;
  const target = value * route.stats.distance;
  let left = 0,
    right = profile.length - 1;
  while (left < right) {
    const middle = (left + right) >> 1;
    if (profile[middle].distance < target) left = middle + 1;
    else right = middle;
  }
  const end = profile[left];
  const start = profile[left - 1];
  let lat = end.lat,
    lon = end.lon,
    bearing = map.getBearing();
  if (start?.segment === end.segment && end.distance > start.distance) {
    const factor = (target - start.distance) / (end.distance - start.distance);
    const dx = ((((end.lon - start.lon + 180) % 360) + 360) % 360) - 180;
    const dy = end.lat - start.lat;
    lat = start.lat + factor * dy;
    lon = start.lon + factor * dx;
    bearing =
      (Math.atan2(dx * Math.cos((lat * Math.PI) / 180), dy) * 180) / Math.PI;
  }
  map.jumpTo({ center: [lon, lat], bearing, zoom: 15.3, pitch: 63 });
}

play.addEventListener("click", () => {
  if (animation) return resetFlight();
  if (!loaded) return;
  if (fraction >= 1) fraction = 0;
  play.textContent = "Ⅱ";
  play.setAttribute("aria-label", "暂停飞行");
  let previous = performance.now();
  const advance = (time) => {
    fraction = Math.min(
      1,
      fraction + ((time - previous) * Number(speed.value)) / 60000,
    );
    previous = time;
    scrub.value = Math.round(fraction * 1000);
    follow(fraction);
    if (fraction === 1) resetFlight();
    else animation = requestAnimationFrame(advance);
  };
  animation = requestAnimationFrame(advance);
});
scrub.addEventListener("input", () => {
  resetFlight();
  fraction = Number(scrub.value) / 1000;
  follow(fraction);
});
document.getElementById("fit").addEventListener("click", () => fit());
new ResizeObserver(() => {
  if (map && mapNode.clientWidth) map.resize();
  else if (!map && !fallback.hidden) drawFallback();
}).observe(mapNode.parentElement);

import { computeStats, summarize } from "./stats.js";
import { drawRoute, onObservationPick, setMarker, setObservationPoint, updateMap } from "./map.js";
import { mountSkyPanorama } from "./sky-panorama.js";
import { dayForObservation, trackSamples, closestByDistance, pickTrackSample } from "./track-sky.js";

const $ = (id) => document.getElementById(id);
const create = (tag, content, className) => {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
};
const number = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });
const km = (meters) => [(meters / 1000).toFixed(2), "km"];
const elevation = (meters) => [number.format(meters), "m"];
const duration = (seconds) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds / 60) % 60);
  return h
    ? [h + ":" + String(m).padStart(2, "0"), "小时"]
    : [String(m), "分钟"];
};

let routes = [],
  selected = null,
  chartPoint,
  toastTimer;
const sky = mountSkyPanorama($("sky-workspace"));
const skyTime = $("sky-time");
const clock = $("sky-time-value");
const resetTime = $("sky-reset-time");
const zone = "Etc/GMT-8";
let samples = [], observation = null, observationDay = null;
let skyFrame = 0;

function renderSkyTime() {
  skyFrame = 0;
  if (!observation) {
    sky.update(null);
    clock.textContent = "请选择轨迹位置";
    return;
  }
  const seconds = Number(skyTime.value);
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
  const source = seconds === observationDay.seconds
    ? observationDay.recorded ? " · 轨迹记录时间" : " · 无记录时间"
    : "";
  clock.textContent = `${observationDay.date} ${time}${source}`;
  const { lat, lon, elevation } = observation;
  sky.update({
    observer: { lat, lon, elevation: elevation ?? null },
    utcMs: observationDay.midnight + seconds * 1000,
    timeZone: zone,
    exposureSeconds: 30,
  });
}

function markObservation() {
  setObservationPoint(observation);
  if ($("map").hidden) setMarker(chartPoint);
}

function selectObservation(point) {
  observation = point;
  chartPoint = point?.distance != null ? point : null;
  observationDay = point ? dayForObservation(point.time, selected?.date) : null;
  skyTime.disabled = resetTime.disabled = !observationDay;
  skyTime.value = observationDay?.seconds ?? 0;
  markObservation();
  drawProfile();
  if (skyFrame) cancelAnimationFrame(skyFrame);
  renderSkyTime();
}

onObservationPick(point => selectObservation(pickTrackSample(samples, point) ?? point));
skyTime.addEventListener("input", () => {
  if (!skyFrame) skyFrame = requestAnimationFrame(renderSkyTime);
});
resetTime.addEventListener("click", () => {
  if (!observationDay) return;
  skyTime.value = observationDay.seconds;
  if (skyFrame) cancelAnimationFrame(skyFrame);
  renderSkyTime();
});


function notice(message) {
  clearTimeout(toastTimer);
  $("notification").textContent = message;
  $("notification").hidden = false;
  toastTimer = setTimeout(() => {
    $("notification").hidden = true;
  }, 3200);
}

function filtered() {
  const search = $("search").value.trim().toLocaleLowerCase();
  const tag = $("tag-filter").value;
  const category = $("category-filter").value;
  const month = $("month-filter").value;
  return routes.filter(
    (route) =>
      route.name.toLocaleLowerCase().includes(search) &&
      (!tag || route.tags.includes(tag)) &&
      (!category || route.category === category) &&
      (!month || route.date.startsWith(month)),
  );
}

function renderList() {
  const tagFilter = $("tag-filter");
  const activeTag = tagFilter.value;
  const tags = [...new Set(routes.flatMap((route) => route.tags))].sort();
  tagFilter.replaceChildren(
    new Option("全部标签", ""),
    ...tags.map((tag) => new Option(tag, tag)),
  );
  if (tags.includes(activeTag)) tagFilter.value = activeTag;
  const filterCount = [tagFilter.value, $("category-filter").value, $("month-filter").value].filter(Boolean).length;
  document.querySelector(".filter-panel summary").textContent = filterCount ? `筛选路线（${filterCount}）` : "筛选路线";
  const matches = filtered();
  $("route-count").textContent = `${matches.length} 条`;
  const list = $("routes");
  list.replaceChildren();
  if (!matches.length) {
    list.append(
      create(
        "p",
        routes.length ? "没有匹配的路线" : "站主还没有公开轨迹。",
        "empty",
      ),
    );
    return;
  }
  for (const route of matches) {
    const button = create("button", undefined, "route-item");
    button.type = "button";
    button.setAttribute(
      "aria-current",
      route.id === selected?.id ? "true" : "false",
    );
    const thumbnail = create("canvas", undefined, "thumb");
    thumbnail.setAttribute("aria-hidden", "true");
    const title = create("span");
    title.append(
      create("strong", route.name),
      create(
        "small",
        `${route.local ? "本地 · " : ""}${route.date}  ·  ${km(route.stats.distance).join(" ")}`,
      ),
    );
    button.append(thumbnail, title);
    button.addEventListener("click", () => loadRoute(route));
    list.append(button);
    requestAnimationFrame(() => drawRoute(thumbnail, route.segments));
  }
}

function metric(name, amount, format, coverage) {
  const root = create("div", undefined, "metric");
  const label = create("dt", name);
  const value = create("dd", amount == null ? "—" : undefined);
  if (amount != null) {
    const [digits, unit] = format(amount);
    value.append(digits, " ", create("small", unit));
  }
  root.append(label, value);
  if (coverage) root.append(create("p", coverage));
  return root;
}

let detailRequest = 0;
const localRoutes = new Map();
let publicRoutes = [];
async function loadRoute(summary) {
  const request = ++detailRequest;
  if (!summary) return openRoute(null);
  if (localRoutes.has(summary.id)) return openRoute(localRoutes.get(summary.id));
  try {
    const response = await fetch('/api/caeloris/routes/' + encodeURIComponent(summary.id), {cache:'no-store'});
    if (!response.ok) throw new Error('轨迹暂不可用，请刷新路线库');
    const {data} = await response.json();
    if (request === detailRequest) openRoute({...data, stats:computeStats(data.segments)});
  } catch(error) {
    if (request === detailRequest) { openRoute(null); notice(error.message); }
  }
}

function openRoute(route) {
  selected = route;
  samples = route?.coordinates?.status === "confirmed" ? trackSamples(route) : [];
  $("route-title").textContent = route?.name ?? "浏览地图";
  $("route-meta").textContent = route
    ? [
        route.local ? "本地 · " + route.format : route.format,
        route.date,
        ...route.tags,
      ].join("  ·  ")
    : "";
  $("route-details").hidden = !route;
  $("trail-details").textContent = route
    ? `${samples.length} 个采样点 · ${route.waypoints.length} 个航点 · 源坐标 ${route.coordinates.sourceCrs} · 显示坐标 WGS84` : '';
  const notes = [];
  if (route?.notes) notes.push(route.notes);
  if (route?.source) {
    const parts = [
      route.source.distance == null
        ? null
        : `里程 ${km(route.source.distance).join(" ")}`,
      route.source.climb == null
        ? null
        : `累计爬升 ${elevation(route.source.climb).join(" ")}`,
      route.source.moving == null
        ? null
        : `移动用时 ${duration(route.source.moving).join(" ")}`,
    ].filter(Boolean);
    if (parts.length) notes.push(`来源统计  ·  ${parts.join("  ·  ")}`);
  }
  $("route-notes").textContent = notes.join("\n");
  $("route-notes").hidden = !notes.length;
  const stats = route?.stats ?? {};
  $("metrics").replaceChildren(
    metric("路线长度", stats.distance, km),
    metric("累计爬升", stats.climb, elevation),
    metric("最高海拔", stats.max, elevation),
    metric("移动用时", stats.moving, duration),
  );
  $("mode").hidden = Boolean(route?.local);
  updateMap(route, $("mode").value);
  selectObservation(samples[0] ?? null);
  renderList();
}

function drawProfile() {
  const canvas = $("profile");
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const factor = devicePixelRatio || 1;
  canvas.width = width * factor;
  canvas.height = height * factor;
  const ctx = canvas.getContext("2d");
  ctx.scale(factor, factor);
  const stats = selected?.stats;
  if (!stats || stats.min == null) {
    $("profile-value").textContent = chartPoint ? km(chartPoint.distance).join(" ") : "";
    ctx.font = "13px sans-serif";
    ctx.fillStyle = "#657064";
    ctx.fillText(samples.length ? "没有海拔数据 · 仍可按里程点击选点" : "没有海拔数据", 5, 36);
    if (chartPoint) {
      ctx.fillStyle = "#c96835";
      ctx.fillRect(7 + chartPoint.distance / (stats.distance || 1) * (width - 14), 47, 2, 24);
    }
    return;
  }
  const min = stats.min;
  const range = Math.max(1, stats.max - min);
  const usableWidth = width - 14;
  const usableHeight = height - 32;
  const x = (point) =>
    7 + (point.distance / (stats.distance || 1)) * usableWidth;
  const y = (point) => 9 + (1 - (point.elevation - min) / range) * usableHeight;
  ctx.strokeStyle = "#e7ecdf";
  for (let i = 0; i < 3; i++) {
    const row = 9 + (usableHeight * i) / 2;
    ctx.beginPath();
    ctx.moveTo(7, row);
    ctx.lineTo(width - 7, row);
    ctx.stroke();
  }
  const runs = [];
  let line = [];
  for (const point of stats.profile) {
    if (
      point.elevation == null ||
      (line.length && line[0].segment !== point.segment)
    ) {
      if (line.length) runs.push(line);
      line = [];
    }
    if (point.elevation != null) line.push(point);
  }
  if (line.length) runs.push(line);
  for (const part of runs) {
    const first = part[0],
      last = part.at(-1);
    ctx.beginPath();
    ctx.moveTo(x(first), y(first));
    for (const point of part) ctx.lineTo(x(point), y(point));
    ctx.strokeStyle = "#4f7557";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineTo(x(last), height - 22);
    ctx.lineTo(x(first), height - 22);
    ctx.closePath();
    ctx.fillStyle = "#dce9d466";
    ctx.fill();
  }
  ctx.fillStyle = "#627065";
  ctx.font = "11px sans-serif";
  ctx.fillText("0 km", 7, height - 5);
  const end = km(stats.distance).join(" ");
  ctx.fillText(end, width - 7 - ctx.measureText(end).width, height - 5);
  if (chartPoint) {
    ctx.beginPath();
    ctx.arc(x(chartPoint), chartPoint.elevation == null ? height - 22 : y(chartPoint), 4, 0, Math.PI * 2);
    ctx.fillStyle = "#c96835";
    ctx.fill();
    $("profile-value").textContent =
      `${km(chartPoint.distance).join(" ")} · ${chartPoint.elevation == null ? "海拔未知" : elevation(chartPoint.elevation).join(" ")}`;
  } else {
    $("profile-value").textContent =
      `${number.format(stats.min)}–${number.format(stats.max)} m`;
  }
}

function showChartPoint(event) {
  if (!samples.length) return;
  const rect = $("profile").getBoundingClientRect();
  const progress = Math.max(0, Math.min(1, (event.clientX - rect.left - 7) / Math.max(1, rect.width - 14)));
  selectObservation(closestByDistance(samples, progress * selected.stats.distance));
}

async function refresh(routeId = selected?.id) {
  const response = await fetch("/api/caeloris/routes", {cache: "no-store"});
  if (!response.ok) throw new Error("无法读取公开轨迹");
  const {data} = await response.json();
  publicRoutes = data;
  rebuildLibrary();
  if (routes.length && !selected?.local) await loadRoute(routes.find(route=>route.id === routeId) ?? routes[0] ?? null);
}

function rebuildLibrary() {
  routes = [...localRoutes.values(), ...publicRoutes].sort(
    (a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name),
  );
  const category = $("category-filter");
  const previous = category.value;
  const categories = [...new Set(routes.map(item => item.category).filter(Boolean))].sort();
  category.replaceChildren(new Option("全部分类", ""), ...categories.map(name => new Option(name)));
  category.value = categories.includes(previous) ? previous : "";
  $("empty-library").hidden = routes.length > 0;
  $("workspace").hidden = !routes.length;
  renderList();
}

$("mode").addEventListener("change", () => {
  updateMap(selected, $("mode").value);
  markObservation();
});
$("profile").addEventListener("pointerdown", showChartPoint);
$("profile").addEventListener("keydown", event => {
  const direction = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
  if (!direction || !samples.length) return;
  event.preventDefault();
  const index = Math.max(0, Math.min(samples.length - 1, samples.indexOf(chartPoint) + direction));
  selectObservation(samples[index]);
});
new ResizeObserver(drawProfile).observe($("profile"));
for (const id of ["search", "tag-filter", "month-filter", "category-filter"])
  $(id).addEventListener("input", renderList);
for (const button of document.querySelectorAll("[data-close]"))
  button.addEventListener("click", () => $(button.dataset.close).close());

$("open-summary").addEventListener("click", () => {
  const total = summarize(filtered());
  const totals = [
    ["总徒步长度", "distance", km],
    ["累计爬升", "climb", elevation],
    ["移动用时", "moving", duration],
  ];
  $("summary-metrics").replaceChildren(
    metric("路线数量", total.count, (count) => [count, "条"]),
    ...totals.map(([title, key, formatter]) =>
      metric(
        title,
        total[key].count ? total[key].value : null,
        formatter,
        `${total[key].count} / ${total.count} 条记录`,
      ),
    ),
  );
  $("summary").showModal();
});

const viewButtons = document.querySelectorAll(".views button");
for (const button of viewButtons) button.addEventListener("click", () => {
  for (const view of viewButtons) {
    const active = view === button;
    view.setAttribute("aria-pressed", String(active));
    $(view.getAttribute("aria-controls")).hidden = !active;
  }
});
$("explore-map").addEventListener("click", () => {
  $("empty-library").hidden = true;
  $("workspace").hidden = false;
  openRoute(null);
  viewButtons[0].focus();
});

const localDialog = $("local-dialog");
const localForm = $("local-form");
$("open-local").addEventListener("click", () => {
  $("local-status").textContent = "";
  localDialog.showModal();
});
$("local-cancel").addEventListener("click", () => localDialog.close());
localForm.addEventListener("submit", async event => {
  event.preventDefault();
  const files = Array.from($("local-files").files);
  const crs = $("local-crs").value;
  const errors = [];
  let first;
  for (const field of localForm.elements) field.disabled = true;
  const lock = event => event.preventDefault();
  localDialog.addEventListener("cancel", lock);
  try {
    const {parseFile} = await import("./parser/routes.js");
    const {makeTrail, confirmCoordinates} = await import("./parser/trail.js");
    for (const file of files) {
      $("local-status").textContent = "正在解析 " + file.name;
      try {
        const {routes:parsed} = await parseFile(file);
        const batch = parsed.map(item => {
          const route = confirmCoordinates(makeTrail(item), crs);
          return {...route, local:true, id:"local-" + crypto.randomUUID(), format:route.origin.format};
        });
        for (const route of batch) localRoutes.set(route.id, route);
        first ??= batch[0];
      } catch(error) { errors.push(file.name + "：" + error.message); }
    }
    if (first) {
      for (const id of ["search","tag-filter","category-filter","month-filter"]) $(id).value = "";
      rebuildLibrary();
      await loadRoute(first);
      localForm.reset();
    }
    if (!errors.length) localDialog.close();
  } catch(error) { errors.push(error.message); }
  finally {
    localDialog.removeEventListener("cancel",lock);
    for (const field of localForm.elements) field.disabled = false;
    $("local-status").textContent = errors.join("\n");
  }
});

try {
  await refresh();
} catch (error) {
  $("local-state").textContent = "服务器路线库不可用";
  notice(error.message || "无法打开路线库");
  if (!selected?.local) openRoute(null);
}

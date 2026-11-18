import {
  civilDayBounds, formatZonedDateTime, formatZonedInput, galacticVisibility, galacticWindows,
  localCivilDate, parseZonedDateTime, skyObserver, solarLunarEvents,
} from './sky.js';
import { skyScene, starTrails } from './sky-stars.js';
import { classifyOcclusion } from './earth.js';

const hour = 3600000;
const center = 210;
const radius = 190;
const svgNamespace = 'http://www.w3.org/2000/svg';

export function projectSky({azimuth, altitude}) {
  if (!Number.isFinite(altitude) || altitude < 0) return null;
  const angle = azimuth * Math.PI / 180;
  const distance = radius * (1 - altitude / 90);
  return [center + distance * Math.sin(angle), center - distance * Math.cos(angle)];
}

export function horizonLookup(horizon) {
  if (typeof horizon === 'function') return horizon;
  const samples = Array.isArray(horizon) ? horizon : horizon?.samples;
  if (!samples?.length) return () => null;
  const ordered = [...samples].sort((a,b) => a.azimuth-b.azimuth);
  const angleAt = sample => sample.coverage === 'complete' && Number.isFinite(sample.altitude) ? sample.altitude : null;
  return azimuth => {
    const direction = ((azimuth % 360) + 360) % 360;
    const after = ordered.findIndex(sample => sample.azimuth >= direction);
    const b = ordered[after === -1 ? 0 : after];
    if (b.azimuth === direction) return angleAt(b);
    const a = ordered[(after + ordered.length - 1) % ordered.length];
    if (after === -1) return between(ordered.at(-1), b);
    return between(a,b);
    function between(left,right) {
      const lo = angleAt(left), hi = angleAt(right);
      const width = (right.azimuth - left.azimuth + 360) % 360;
      if (lo === null || hi === null || width === 0) return null;
      return lo + (hi-lo) * ((direction-left.azimuth+360)%360) / width;
    }
  };
}

export function skyTerrainVisibility(target,horizon) {
  if (target.altitude < 0) return 'below-horizon';
  if (horizon?.azimuthStep) return classifyOcclusion(horizon,target.azimuth,target.altitude).status;
  return galacticVisibility(target,horizonLookup(horizon));
}

function svgElement(name,attrs,text) {
  const el=document.createElementNS(svgNamespace,name);
  Object.entries(attrs).forEach(([key,value]) => el.setAttribute(key,value));
  if (text) el.textContent=text;
  return el;
}

function pointsPath(points) {
  let visible=false;
  return points.map(point => {
    const xy=projectSky(point);
    if (!xy) {visible=false; return '';}
    const entry=(visible?'L':'M')+xy.map(n=>n.toFixed(2)).join(' ');
    visible=true;
    return entry;
  }).join('');
}

const visibilityLabels = {
  'unknown':'地形遮挡未知', clear:'地形无遮挡', blocked:'地形遮挡',
  critical:'接近地形边界', 'below-horizon':'低于理想地平线', unavailable:'当前条件不可见',
};

function positionText(point) {
  return `方位 ${point.azimuth.toFixed(1)}° / 高度 ${point.altitude.toFixed(1)}°`;
}

export function renderSky(container,{observer,utcMs,horizon,camera,exposureSeconds=camera?.exposureSeconds} = {}) {
  const scene=skyScene(observer,utcMs);
  const obstruction=horizonLookup(horizon);
  const visibility=skyTerrainVisibility(scene.galacticCenter,horizon);
  const svg=svgElement('svg',{
    viewBox:'0 0 420 420', width:'420', role:'img',
    'aria-label':'全天星图，中心为天顶，边缘为地平线，方位以真北为准',
    style:'display:block;width:100%;height:auto;max-width:28rem;margin:auto',
  });
  svg.append(svgElement('circle',{cx:center,cy:center,r:radius,fill:'#0a111c',stroke:'#648194'}));
  for (const r of [radius/3, radius*2/3]) {
    svg.append(svgElement('circle',{cx:center,cy:center,r,fill:'none',stroke:'#2b4354','stroke-dasharray':'2 5'}));
  }
  for (const [label,azimuth] of [['北',0],['东',90],['南',180],['西',270]]) {
    const [x,y]=projectSky({azimuth,altitude:5});
    svg.append(svgElement('text',{x,y,fill:'#a3bdd0','text-anchor':'middle','dominant-baseline':'middle','font-size':12},label));
  }
  const line=(points,stroke,width,dash='none',parent=svg) => parent.append(svgElement('path',{
    d:pointsPath(points), fill:'none',stroke,'stroke-width':width,'stroke-dasharray':dash,
  }));
  for (const {name,edges} of scene.constellations) {
    const group=svgElement('g',{});
    group.append(svgElement('title',{},name));
    for (const edge of edges) line(edge,'#354a66',.8,'none',group);
    svg.append(group);
  }
  line(scene.milkyWay,'#6773ab',1.7,'3 3');
  for (const boundary of scene.milkyWayBoundaries) line(boundary,'#454d74',.8,'3 5');
  if (horizon) {
    line(Array.from({length:181},(_,index) => ({
      azimuth:index*2,altitude:obstruction(index*2),
    })),'#b48c6b',1.6);
  }
  if (Number.isFinite(exposureSeconds) && exposureSeconds>0) {
    const end=utcMs+Math.min(exposureSeconds,86400)*1000;
    for (const {points} of starTrails(observer,utcMs,end,{stepSeconds:30,limit:85})) line(points,'#95c7e7',.9);
  }
  for (const star of scene.stars) {
    const position=projectSky(star);
    if (!position) continue;
    const circle=svgElement('circle',{
      cx:position[0],cy:position[1],r:Math.max(.65,2.35-star.magnitude*.35),
      fill:star.magnitude<2?'#fff9e9':'#b8c9e0',
    });
    if(star.name) circle.append(svgElement('title',{},star.name));
    svg.append(circle);
  }
  for (const [label,point,color] of [
    ['太阳',scene.sun,'#ffc771'],['月亮',scene.moon,'#efecdd'],['银河核心',scene.galacticCenter,'#d6a8fe'],
    ['北天极',scene.northPole,'#96bcff'],['南天极',scene.southPole,'#96bcff'],
  ]) {
    const position=projectSky(point);
    if (!position) continue;
    const [x,y]=position;
    svg.append(
      svgElement('circle',{cx:x,cy:y,r:4.2,fill:'none',stroke:color,'stroke-width':1.2}),
      svgElement('text',{x:x+6,y:y-4,fill:color,'font-size':10},label),
    );
  }
  const summary=document.createElement('div');
  summary.className='sky-summary';
  summary.textContent = `太阳 ${positionText(scene.sun)} · 月亮 ${positionText(scene.moon)} · 照明 ${(scene.moon.illumination*100).toFixed(0)}% · 月相角 ${scene.moon.phase.toFixed(0)}° · 银河核心 ${positionText(scene.galacticCenter)} · ${visibilityLabels[visibility]} · ${scene.astronomicalNight?'天文黑夜':'天文黑夜尚未开始或已经结束'}${scene.elevationAssumed?' · 观测高程按 0 米估算':''}`;
  container.replaceChildren(svg,summary);
  return scene;
}

export function resolveSkyTimeInput(utcMs,currentZone,wallTime,nextZone,choice) {
  if (wallTime===formatZonedInput(utcMs,currentZone)) {
    return {status:'unchanged',utcMs,wallTime:formatZonedInput(utcMs,nextZone)};
  }
  return {...parseZonedDateTime(wallTime,nextZone,choice),wallTime};
}

export function mountSky(container,{
  observer={lat:30.25,lon:120.15,elevation:null},utcMs=Date.now(),timeZone='Asia/Shanghai',resolveHorizon,
} = {}) {
  container.innerHTML=`
    <form class="sky-controls">
      <label>纬度 <input name="lat" type="number" min="-90" max="90" step="any" required></label>
      <label>经度 <input name="lon" type="number" min="-180" max="180" step="any" required></label>
      <label>海拔（米） <input name="elevation" type="number" min="-500" max="12000" step="any"></label>
      <label>本地时间 <input name="wallTime" type="datetime-local" required></label>
      <label>IANA 时区 <input name="zone" list="sky-time-zones" placeholder="Asia/Shanghai" required></label>
      <datalist id="sky-time-zones"><option value="Asia/Shanghai"><option value="Europe/Oslo"><option value="America/Santiago"><option value="America/New_York"><option value="Pacific/Auckland"><option value="UTC"></datalist>
      <label data-offset hidden>重复时间偏移 <select name="offset"><option value="">请选择</option><option value="earlier">较早的 UTC 瞬时</option><option value="later">较晚的 UTC 瞬时</option></select></label>
      <label>曝光时长（秒） <input name="exposure" type="number" min="0" max="86400" step="1" value="0"></label>
      <button type="submit">更新观测</button>
      <button name="terrain" type="button" hidden>加载机位地形</button>
    </form>
    <p data-clock aria-live="polite"></p>
    <p data-terrain-status aria-live="polite" hidden></p>
    <label>时间轴（前后各 24 小时） <input name="timeline" type="range" min="-1440" max="1440" value="0" step="1"></label>
    <div data-chart></div><div data-events></div><div data-windows></div>
    <p>星图采用真北方位与无折射高度。日月升落采用理想地平线、天体上缘和标准折射。</p>
  `;
  const form=container.querySelector('form');
  const fields=form.elements;
  const timeline=container.querySelector('[name=timeline]');
  const clock=container.querySelector('[data-clock]');
  const chart=container.querySelector('[data-chart]');
  const terrainStatus=container.querySelector('[data-terrain-status]');
  const eventsPanel=container.querySelector('[data-events]');
  const windowsPanel=container.querySelector('[data-windows]');
  const offsetField=container.querySelector('[data-offset]');
  let anchor=utcMs;
  let renderedKey=null;
  let scheduled;
  let offsetKey;
  let terrainRequest;
  let horizon;
  fields.terrain.hidden=!resolveHorizon;
  fields.zone.value=timeZone;
  fields.wallTime.value=formatZonedInput(utcMs,timeZone);
  function setObserver(next) {
    if (!next) return;
    skyObserver(next);
    if (next.lat!==observer.lat || next.lon!==observer.lon || next.elevation!==observer.elevation) resetHorizon();
    observer=next;
    fields.lat.value=observer.lat;
    fields.lon.value=observer.lon;
    fields.elevation.value=observer.elevation??'';
    draw();
  }
  function draw() {
    clock.textContent=formatZonedDateTime(utcMs,timeZone);
    renderSky(chart,{observer,utcMs,horizon,exposureSeconds:fields.exposure.valueAsNumber});
    const date=localCivilDate(utcMs,timeZone);
    const key=JSON.stringify([observer,date,timeZone]);
    if(key===renderedKey) return;
    renderedKey=key;
    const label=(time) => formatZonedDateTime(time,timeZone);
    const results=solarLunarEvents(observer,date,timeZone);
    const events=document.createElement('ul');
    for(const [name,title] of [
      ['sunrise','日出'],['sunset','日落'],['moonrise','月出'],['moonset','月落'],
      ['astronomicalDawn','天文晨光开始'],['astronomicalDusk','天文暮光结束'],
    ]) {
      const li=document.createElement('li');
      li.textContent=results[name]===null
        ? `${title} 今日无事件${results.next[name]===null?'':`，下次 ${label(results.next[name])}`}`
        : `${title} ${label(results[name])}`;
      events.append(li);
    }
    eventsPanel.replaceChildren(events);
    const {start,end}=civilDayBounds(date,timeZone);
    const windows=galacticWindows(observer,{
      startUtcMs:start,endUtcMs:end,stepSeconds:300,terrainVisibility:target=>skyTerrainVisibility(target,horizon),
    })
      .filter(({status}) => status!=='below-horizon' && status!=='unavailable');
    windowsPanel.textContent=windows.length
      ? '银河核心观测窗口 · '+windows.map(window=>`${label(window.startUtcMs)} 至 ${label(window.endUtcMs)}（${visibilityLabels[window.status]}）`).join('；')
      : '当天没有满足天文黑夜和核心在理想地平线上方的时段';
  }
  function scheduleDraw() {
    cancelAnimationFrame(scheduled);
    scheduled=requestAnimationFrame(draw);
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const nextObserver={lat:fields.lat.valueAsNumber,lon:fields.lon.valueAsNumber,
        elevation:fields.elevation.value===''?null:fields.elevation.valueAsNumber};
      skyObserver(nextObserver);
      const zone=fields.zone.value.trim();
      const key=JSON.stringify([fields.wallTime.value,zone]);
      if (offsetKey!==key) fields.offset.value='';
      const parsed=resolveSkyTimeInput(utcMs,timeZone,fields.wallTime.value,zone,fields.offset.value);
      offsetKey=parsed.status==='ambiguous' ? key : undefined;
      offsetField.hidden=offsetKey===undefined;
      if(parsed.utcMs===null) {
        clock.textContent=parsed.status==='ambiguous'
          ? `该时间重复，请选择偏移（${parsed.instants.map(time=>formatZonedDateTime(time,zone)).join(' / ')}）`
          : '该时间因时区切换不存在，请修改当地时间';
        return;
      }
      timeZone=zone;
      utcMs=anchor=parsed.utcMs;
      fields.wallTime.value=parsed.wallTime;
      timeline.value='0';
      setObserver(nextObserver);
    } catch (error) {
      clock.textContent=error.message;
    }
  });
  function resetHorizon() {
    terrainRequest?.abort();
    horizon=undefined;
    fields.terrain.disabled=false;
    terrainStatus.hidden=true;
    renderedKey=null;
  }
  fields.terrain.addEventListener('click', async () => {
    resetHorizon();
    const request=terrainRequest=new AbortController();
    fields.terrain.disabled=true;
    terrainStatus.hidden=false;
    terrainStatus.textContent='正在读取机位地形';
    draw();
    try {
      const result=await resolveHorizon(observer,{signal:request.signal});
      if (request.signal.aborted) return;
      horizon=result;
      const covered=horizon.samples.filter(sample=>sample.coverage==='complete').length;
      terrainStatus.textContent=covered ? `机位地形 · ${horizon.source} · 完整覆盖 ${covered}/${horizon.samples.length} 个方位` : '机位周围地形覆盖不足';
      renderedKey=null;
      draw();
    } catch {
      if (!request.signal.aborted) terrainStatus.textContent='机位地形不可用';
    } finally {
      if (!request.signal.aborted) fields.terrain.disabled=false;
    }
  });
  fields.zone.addEventListener('change', () => {
    try {
      const zone=fields.zone.value.trim();
      const nextWallTime=formatZonedInput(utcMs,zone);
      if (fields.wallTime.value===formatZonedInput(utcMs,timeZone)) fields.wallTime.value=nextWallTime;
      timeZone=zone;
      offsetKey=undefined;
      fields.offset.value='';
      offsetField.hidden=true;
      draw();
    } catch (error) { clock.textContent=error.message; }
  });
  timeline.addEventListener('input', () => {
    utcMs=anchor+timeline.valueAsNumber*hour/60;
    fields.wallTime.value=formatZonedInput(utcMs,timeZone);
    offsetKey=undefined;
    offsetField.hidden=true;
    scheduleDraw();
  });
  setObserver(observer);
  return {setObserver,destroy() {terrainRequest?.abort();cancelAnimationFrame(scheduled);container.replaceChildren();}};
}

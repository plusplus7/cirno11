import {
  Body, Equator, Horizon, HorizonFromVector, Illumination, MoonPhase,
  Observer, RotateVector, Rotation_EQJ_HOR, SearchAltitude, SearchRiseSet,
  Spherical, VectorFromSphere,
} from './vendor/astronomy.js';

const hour = 3600000;
const day = 24 * hour;
const formatters = new Map();
export const skyModel = Object.freeze({
  ephemeris: 'Astronomy Engine 2.1.19',
  frame: 'topocentric-airless',
  azimuth: 'clockwise-from-true-north',
  events: 'upper limb, standard refraction, ideal horizon',
  galacticCenterReference: 'Sagittarius A*, ICRS J2000',
});

function formatter(timeZone) {
  if (!formatters.has(timeZone)) {
    const value = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      timeZoneName: 'longOffset',
    });
    if (formatters.size >= 100) formatters.delete(formatters.keys().next().value);
    formatters.set(timeZone, value);
  }
  return formatters.get(timeZone);
}

function localParts(utcMs, timeZone) {
  return Object.fromEntries(
    formatter(timeZone).formatToParts(utcMs).map(({type,value}) => [type,value]),
  );
}

export function localCivilDate(utcMs, timeZone) {
  const {year,month,day} = localParts(utcMs,timeZone);
  return `${year.padStart(4,'0')}-${month}-${day}`;
}

export function formatZonedDateTime(utcMs, timeZone) {
  const p = localParts(utcMs,timeZone);
  return `${p.year.padStart(4,'0')}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second} ${p.timeZoneName} [${timeZone}]`;
}

export function formatZonedInput(utcMs, timeZone) {
  const p = localParts(utcMs,timeZone);
  return `${p.year.padStart(4,'0')}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

function wallAsUtc(text) {
  const Match = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d))?$/.exec(text);
  if (!Match || Number(Match[4]) > 23) throw new RangeError('请输入有效的本地日期和时间');
  const [,year,month,date,h,m,sec='00'] = Match;
  const stamp = `${year}-${month}-${date}T${h}:${m}:${sec}`;
  const utcMs = Date.parse(stamp+'Z');
  if (!Number.isFinite(utcMs) || new Date(utcMs).toISOString().slice(0,19) !== stamp) {
    throw new RangeError('请输入有效的本地日期和时间');
  }
  return utcMs;
}

function extractOffset(text) {
  if (text === 'GMT') return 0;
  const match = /^GMT([+-])(\d\d):(\d\d)(?::(\d\d))?$/.exec(text);
  if (!match) throw new RangeError('运行环境无法解析时区偏移');
  const [,sign,h,m,s='00'] = match;
  return (sign === '-' ? -1 : 1) * (Number(h)*3600 + Number(m)*60 + Number(s))*1000;
}

export function parseZonedDateTime(text, timeZone, disambiguation) {
  const wall = wallAsUtc(text);
  const offsets = new Set();
  // Gathering offsets on both sides keeps repeated and skipped wall times visible.
  for (let offset = -36; offset <= 36; offset += 6) {
    offsets.add(extractOffset(localParts(wall+offset*hour,timeZone).timeZoneName));
  }
  const instants = [...offsets].map(offset => wall-offset).filter(instant => {
    const p = localParts(instant,timeZone);
    return wallAsUtc(`${p.year.padStart(4,'0')}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`) === wall;
  }).sort((a,b)=>a-b);
  if (!instants.length) return {status:'nonexistent',instants,utcMs:null};
  if (instants.length === 1) return {status:'unique',instants,utcMs:instants[0]};
  return {
    status:'ambiguous', instants,
    utcMs: disambiguation==='earlier' ? instants[0] : disambiguation==='later' ? instants.at(-1) : null,
  };
}

function boundary(civilDate,timeZone) {
  const wall = wallAsUtc(`${civilDate}T00:00`);
  let lo=wall-36*hour, hi=wall+36*hour;
  while (hi-lo>1000) {
    const mid=Math.floor((lo+hi)/2000)*1000;
    if (localCivilDate(mid,timeZone)<civilDate) lo=mid;
    else hi=mid;
  }
  return hi;
}

export function civilDayBounds(civilDate,timeZone) {
  const wall = wallAsUtc(`${civilDate}T00:00`);
  const next = new Date(wall+day).toISOString().slice(0,10);
  return {start:boundary(civilDate,timeZone),end:boundary(next,timeZone)};
}

export function skyObserver({lat,lon,elevation}) {
  if (!Number.isFinite(lat) || Math.abs(lat)>90 || !Number.isFinite(lon) || Math.abs(lon)>180 ||
      (elevation!=null && (!Number.isFinite(elevation) || elevation < -500 || elevation >12000))) {
    throw new RangeError('观测点坐标或海拔无效');
  }
  return new Observer(lat,lon,elevation??0);
}

function bodyAt(body,date,observer) {
  const equatorial = Equator(body,date,observer,true,true);
  const {azimuth,altitude} = Horizon(date,observer,equatorial.ra,equatorial.dec);
  return {azimuth,altitude};
}

export function skyAt(input,utcMs) {
  if (!Number.isFinite(utcMs)) throw new RangeError('无效的 UTC 观测时间');
  const observer=skyObserver(input), date=new Date(utcMs);
  const sun=bodyAt(Body.Sun,date,observer);
  const moon={
    ...bodyAt(Body.Moon,date,observer),
    phase:MoonPhase(date), illumination:Illumination(Body.Moon,date).phase_fraction,
  };
  const rotation=Rotation_EQJ_HOR(date,observer);
  const core=VectorFromSphere(new Spherical(-29.00781,266.416837,1),date);
  const {lon:azimuth,lat:altitude}=HorizonFromVector(RotateVector(rotation,core),null);
  return {
    utcMs, sun, moon,
    galacticCenter:{azimuth,altitude},
    astronomicalNight:sun.altitude<=-18,
    northPole:{azimuth:0,altitude:observer.latitude},
    southPole:{azimuth:180,altitude:-observer.latitude},
    elevationAssumed:input.elevation==null, ...skyModel,
  };
}

export function solarLunarEvents(input,civilDate,timeZone) {
  const observer=skyObserver(input);
  const {start,end}=civilDayBounds(civilDate,timeZone);
  const definitions={
    sunrise:[Body.Sun,1], sunset:[Body.Sun,-1],
    moonrise:[Body.Moon,1], moonset:[Body.Moon,-1],
    astronomicalDawn:[Body.Sun,1,-18], astronomicalDusk:[Body.Sun,-1,-18],
  };
  const results={}, next={};
  for (const [key,[body,direction,altitude]] of Object.entries(definitions)) {
    const search=(from,limit)=>altitude===undefined
      ? SearchRiseSet(body,observer,direction,new Date(from),limit,0)
      : SearchAltitude(body,observer,direction,new Date(from),limit,altitude);
    const instant=end>start ? search(start,(end-start)/day)?.date.getTime() : null;
    results[key]=instant>=start && instant<end ? instant : null;
    if (results[key]===null) next[key]=search(end,370)?.date.getTime() ?? null;
  }
  if (end<=start) return {...results,next, sunState:'skipped',moonState:'skipped',darknessState:'skipped'};
  const noon=new Date((start+end)/2);
  const sun=bodyAt(Body.Sun,noon,observer).altitude;
  const moon=bodyAt(Body.Moon,noon,observer).altitude;
  const sunState=results.sunrise!==null || results.sunset!==null ? 'crosses' : sun>-.8333 ? 'always-above' : 'always-below';
  const moonState=results.moonrise!==null || results.moonset!==null ? 'crosses' : moon>-.83 ? 'always-above' : 'always-below';
  const darknessState=results.astronomicalDawn!==null || results.astronomicalDusk!==null ? 'crosses' : sun<=-18 ? 'all-day' : 'none';
  return {...results,next,start,end,sunState,moonState,darknessState,convention:skyModel.events};
}

export function galacticVisibility(target,horizon,tolerance=.25) {
  if (target.altitude<0) return 'below-horizon';
  const obstruction=horizon?.(target.azimuth);
  if (!Number.isFinite(obstruction)) return 'unknown';
  const clearance=target.altitude-obstruction;
  if (Math.abs(clearance)<=tolerance) return 'critical';
  return clearance<0 ? 'blocked' : 'clear';
}

export function galacticWindows(observer,{startUtcMs,endUtcMs,minAltitude=0,
  moonMaxIllumination=1, requireNight=true, horizon, terrainVisibility, stepSeconds=120}={}) {
  if (!(Number.isFinite(startUtcMs)&&Number.isFinite(endUtcMs)&&endUtcMs>=startUtcMs&&
    endUtcMs-startUtcMs<=7*day&&stepSeconds>=10&&stepSeconds<=3600)) {
    throw new RangeError('银河观测窗口须在七天以内');
  }
  const decide=(instant)=>{
    const sky=skyAt(observer,instant);
    if (sky.galacticCenter.altitude<minAltitude || (requireNight&&!sky.astronomicalNight) ||
        (sky.moon.altitude>0&&sky.moon.illumination>moonMaxIllumination)) return 'unavailable';
    return terrainVisibility ? terrainVisibility(sky.galacticCenter) : galacticVisibility(sky.galacticCenter,horizon);
  };
  const windows=[];
  let previous=startUtcMs;
  let status=decide(previous);
  let start=previous;
  for (let instant=Math.min(endUtcMs,previous+stepSeconds*1000);instant>previous;
      instant=Math.min(endUtcMs,instant+stepSeconds*1000)) {
    const next=decide(instant);
    if (next!==status) {
      let low=previous,high=instant;
      while(high-low>1000) {
        const middle=(low+high)/2;
        if(decide(middle)===status) low=middle;
        else high=middle;
      }
      windows.push({startUtcMs:start,endUtcMs:high,status});
      start=high;
      status=next;
    }
    previous=instant;
  }
  windows.push({startUtcMs:start,endUtcMs,status});
  return windows;
}

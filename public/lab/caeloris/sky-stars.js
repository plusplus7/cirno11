import {
  HorizonFromVector, MakeTime, RotateVector, Rotation_EQJ_HOR, Rotation_GAL_EQJ,
  Spherical, Vector, VectorFromSphere,
} from './vendor/astronomy.js';
import { figures, stars } from './vendor/sky-catalog.js';
import { skyAt, skyObserver } from './sky.js';

const radians = Math.PI / 180;
const masToRadians = radians / 3600000;
const galacticRotation = Rotation_GAL_EQJ();
const j2000 = MakeTime(0);

const catalog = stars.map(([id, hr, name, ra, dec, magnitude, pmra, pmdec]) => {
  const a = ra * 15 * radians, d = dec * radians;
  const x = Math.cos(a) * Math.cos(d);
  const y = Math.sin(a) * Math.cos(d);
  const z = Math.sin(d);
  return {
    id, hr, name, magnitude, x, y, z,
    vx: (-Math.sin(a) * pmra - Math.cos(a) * Math.sin(d) * pmdec) * masToRadians,
    vy: (Math.cos(a) * pmra - Math.sin(a) * Math.sin(d) * pmdec) * masToRadians,
    vz: Math.cos(d) * pmdec * masToRadians,
  };
});

const byHr = new Map(catalog.filter(star => star.hr).map(star => [star.hr, star]));
function galacticParallel(latitude) {
  return Array.from({length:73}, (_, i) => RotateVector(
    galacticRotation, VectorFromSphere(new Spherical(latitude, (i * 5) % 360, 1), j2000),
  ));
}

const galacticEquator = galacticParallel(0);
const galacticBoundaries = [-10, 10].map(galacticParallel);

function direction(vector, rotation) {
  const {lon:azimuth, lat:altitude} = HorizonFromVector(RotateVector(rotation, vector), null);
  return {azimuth, altitude};
}

function projector(observer, utcMs) {
  const time = MakeTime(new Date(utcMs));
  const rotation = Rotation_EQJ_HOR(time, observer);
  const years = time.tt / 365.25;
  return {
    vector: vector => direction(vector, rotation),
    star: ({x,y,z,vx,vy,vz}) => direction(new Vector(x+vx*years,y+vy*years,z+vz*years,time), rotation),
  };
}

export function starPositions(observer, utcMs, {limit=Infinity,maximumMagnitude=4.5} = {}) {
  const project = projector(skyObserver(observer), utcMs);
  return catalog.filter(({magnitude}) => magnitude <= maximumMagnitude).slice(0,limit)
    .map(star => ({
      id:star.id, name:star.name, magnitude:star.magnitude, ...project.star(star),
    }));
}

export function skyScene(observer, utcMs) {
  const project = projector(skyObserver(observer), utcMs);
  const constellationPositions = new Map();
  return {
    ...skyAt(observer, utcMs),
    stars: starPositions(observer, utcMs),
    constellations: figures.map(([name, edges]) => ({
      name, edges: edges.map(pair => pair.map(hr => {
        if (!constellationPositions.has(hr)) constellationPositions.set(hr, project.star(byHr.get(hr)));
        return constellationPositions.get(hr);
      })),
    })),
    milkyWay: galacticEquator.map(project.vector),
    milkyWayBoundaries: galacticBoundaries.map(boundary => boundary.map(project.vector)),
  };
}

export function starTrails(observer,startUtcMs,endUtcMs,{stepSeconds=60,limit=120} = {}) {
  if (!(Number.isFinite(startUtcMs) && Number.isFinite(endUtcMs) && endUtcMs >= startUtcMs &&
    endUtcMs - startUtcMs <= 86400000 && Number.isFinite(stepSeconds) && stepSeconds >= 1 &&
    Number.isInteger(limit) && limit >= 0 && limit <= 1000)) {
    throw new RangeError('曝光时段须在一天以内，采样间隔至少一秒');
  }
  const site = skyObserver(observer);
  const selected = catalog.slice(0,limit);
  const trails = selected.map(({id,name,magnitude}) => ({id,name,magnitude,points:[]}));
  const step = Math.max(stepSeconds*1000,Math.ceil((endUtcMs-startUtcMs)/360));
  const sample = utcMs => {
    const project = projector(site,utcMs);
    selected.forEach((star,i) => trails[i].points.push({utcMs,...project.star(star)}));
  };
  for (let instant=startUtcMs; instant<endUtcMs; instant+=step) sample(instant);
  sample(endUtcMs);
  return trails;
}

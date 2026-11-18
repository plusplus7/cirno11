import {
  CombineRotation, MakeTime, RotateVector, Rotation_EQJ_GAL, Rotation_HOR_EQJ, Vector,
} from './vendor/astronomy.js';
import { formatZonedDateTime, skyObserver } from './sky.js';
import { skyScene, starTrails } from './sky-stars.js';
import { horizonLookup, skyTerrainVisibility } from './sky-view.js';

const radians = Math.PI / 180;
const degrees = 1 / radians;
const photoUrl = new URL('./vendor/milky-way-galactic.jpg', import.meta.url).href;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const wrap = azimuth => ((azimuth % 360) + 360) % 360;
const initialView = { azimuth:180, altitude:35, fov:80 };

export function cameraBasis({ azimuth, altitude, fov }) {
  const az = azimuth * radians, alt = altitude * radians;
  const ca = Math.cos(az), sa = Math.sin(az);
  const ch = Math.cos(alt), sh = Math.sin(alt);
  // Astronomy Engine horizontal axes are north, west, up.
  return {
    forward:[ch*ca,-ch*sa,sh], right:[-sa,-ca,0], up:[-sh*ca,sh*sa,ch],
    span:Math.tan(fov*radians/2),
  };
}

function directionVector({ azimuth, altitude }) {
  const az = azimuth * radians, alt = altitude * radians;
  return [Math.cos(alt)*Math.cos(az),-Math.cos(alt)*Math.sin(az),Math.sin(alt)];
}

export function projectDirection(direction, camera, width, height) {
  if (!Number.isFinite(direction?.altitude) || !Number.isFinite(direction?.azimuth)) return null;
  const value = directionVector(direction);
  const depth = dot(value,camera.forward);
  if (depth <= .015) return null;
  const distance = height / (2 * camera.span * depth);
  return [width/2 + distance*dot(value,camera.right), height/2 - distance*dot(value,camera.up)];
}

export function galacticCamera(observer, utcMs, camera) {
  const time = MakeTime(new Date(utcMs));
  const rotation = CombineRotation(Rotation_HOR_EQJ(time,skyObserver(observer)),Rotation_EQJ_GAL());
  const rotate = direction => {
    const {x,y,z} = RotateVector(rotation,new Vector(...direction,time));
    return [x,y,z];
  };
  return {forward:rotate(camera.forward), right:rotate(camera.right), up:rotate(camera.up)};
}

export function galacticTextureUV([x,y,z]) {
  const lon = Math.atan2(y,x);
  const lat = Math.atan2(z,Math.hypot(x,y));
  return [((.5-lon/(2*Math.PI))%1+1)%1, .5-lat/Math.PI];
}

export function horizonClip(horizon) {
  const altitudeAt=horizonLookup(horizon);
  return ({azimuth,altitude})=>altitude>=Math.max(0,altitudeAt(azimuth)??0);
}

export function steerSky(view, deltaAzimuth, deltaAltitude, deltaFov=0) {
  return {
    azimuth:wrap(view.azimuth+deltaAzimuth),
    altitude:clamp(view.altitude+deltaAltitude,-89.5,89.5),
    fov:clamp(view.fov+deltaFov,18,125),
  };
}

const vertexShader = `
attribute vec2 a_position;
varying vec2 v_position;
void main() {
  v_position = a_position;
  gl_Position = vec4(a_position,0.0,1.0);
}`;

const fragmentShader = `
precision highp float;
uniform sampler2D u_sky;
uniform sampler2D u_terrain;
uniform bool u_mask;
uniform vec3 u_local_forward;
uniform vec3 u_local_right;
uniform vec3 u_local_up;
uniform vec3 u_forward;
uniform vec3 u_right;
uniform vec3 u_up;
uniform vec2 u_span;
varying vec2 v_position;
void main() {
  float x=u_span.x*v_position.x;
  float y=u_span.y*v_position.y;
  if (u_mask) {
    vec3 local=normalize(u_local_forward + x*u_local_right + y*u_local_up);
    float az=atan(-local.y,local.x);
    vec2 encoded=texture2D(u_terrain,vec2(fract(az/6.28318530718),0.5)).rg;
    float ridge=(encoded.r*65280.0+encoded.g*255.0)/65535.0;
    if (local.z<sin(ridge*1.57079632679)) {
      gl_FragColor=vec4(0.026,0.047,0.064,1.0);
      return;
    }
  }
  vec3 direction=normalize(u_forward + x*u_right + y*u_up);
  float lon=atan(direction.y,direction.x);
  float lat=asin(clamp(direction.z,-1.0,1.0));
  vec2 pos=vec2(fract(0.5-lon/6.28318530718),0.5-lat/3.14159265359);
  vec3 rgb=texture2D(u_sky,pos).rgb;
  gl_FragColor=vec4(vec3(0.016,0.022,0.04)+rgb*0.85,1.0);
}`;

function loadShader(gl,type,src) {
  const shader=gl.createShader(type);
  gl.shaderSource(shader,src);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader,gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function imageRenderer(canvas) {
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false});
  if (!gl) return null;
  const vertex=loadShader(gl,gl.VERTEX_SHADER,vertexShader);
  const fragment=loadShader(gl,gl.FRAGMENT_SHADER,fragmentShader);
  if (!vertex || !fragment) return null;
  const program=gl.createProgram();
  gl.attachShader(program,vertex);
  gl.attachShader(program,fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const vertices=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const position=gl.getAttribLocation(program,'a_position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  gl.activeTexture(gl.TEXTURE0);
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(program,'u_sky'),0);
  gl.activeTexture(gl.TEXTURE1);
  const terrain=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,terrain);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(program,'u_terrain'),1);
  const forward=gl.getUniformLocation(program,'u_forward');
  const right=gl.getUniformLocation(program,'u_right');
  const up=gl.getUniformLocation(program,'u_up');
  const span=gl.getUniformLocation(program,'u_span');
  const localForward=gl.getUniformLocation(program,'u_local_forward');
  const localRight=gl.getUniformLocation(program,'u_local_right');
  const localUp=gl.getUniformLocation(program,'u_local_up');
  const mask=gl.getUniformLocation(program,'u_mask');
  let lastTerrain=Symbol('initial terrain');
  return {
    setImage(image) {
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
      const error=gl.getError();
      return error===gl.NO_ERROR;
    },
    draw(galactic,local,profile,maskGround) {
      if (gl.isContextLost()) return;
      if (lastTerrain!==profile) {
        lastTerrain=profile;
        const altitudeAt=horizonLookup(profile);
        const width=512;
        const data=new Uint8Array(width*4);
        for (let i=0;i<width;i++) {
          const altitude=clamp(altitudeAt((i+.5)*360/width)??0,0,90);
          const packed=Math.round(altitude/90*65535);
          data[i*4]=packed>>8;
          data[i*4+1]=packed&255;
          data[i*4+3]=255;
        }
        gl.activeTexture(gl.TEXTURE1);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,1,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
      }
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform3fv(forward,galactic.forward);
      gl.uniform3fv(right,galactic.right);
      gl.uniform3fv(up,galactic.up);
      gl.uniform2f(span,local.span*canvas.width/canvas.height,local.span);
      gl.uniform3fv(localForward,local.forward);
      gl.uniform3fv(localRight,local.right);
      gl.uniform3fv(localUp,local.up);
      gl.uniform1i(mask,maskGround?1:0);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    },
    destroy() {
      gl.deleteTexture(texture);
      gl.deleteTexture(terrain);
      gl.deleteBuffer(vertices);
      gl.deleteProgram(program);
    },
  };
}

const parallels = [-60,-30,30,60].map(altitude =>
  Array.from({length:121},(_,i) => ({altitude,azimuth:i*3}))
);
const meridians = Array.from({length:12},(_,index) =>
  Array.from({length:61},(_,i) => ({altitude:-90+i*3,azimuth:index*30}))
);
const geometricHorizon = Array.from({length:121},(_,i) => ({altitude:0,azimuth:i*3}));
const directions = [
  ['北',0], ['东北',45], ['东',90], ['东南',135], ['南',180], ['西南',225], ['西',270], ['西北',315],
];
const terrainLabels = {
  unknown:'地形遮挡未知', blocked:'山体遮挡', clear:'地形无遮挡',
  critical:'接近地形边界', 'below-horizon':'低于理想地平线',
};

function drawOverlay(ctx,width,height,scene,view,layers,horizon,trails) {
  const camera = cameraBasis(view);
  const terrain=Array.isArray(horizon)?horizon:horizon?.samples;
  const isVisible=horizonClip(horizon);
  const projection = point => projectDirection(point,camera,width,height);
  const skyProjection = point => !layers.horizon || isVisible(point) ? projection(point) : null;
  const visible = (point,margin=12) => point && point[0]>-margin && point[0]<width+margin &&
    point[1]>-margin && point[1]<height+margin;
  function line(points,color,lineWidth,dash=[],project=projection) {
    ctx.beginPath();
    let connected=false;
    for (const point of points) {
      const pixel=project(point);
      if (!visible(pixel,Math.max(width,height)*2)) {
        connected=false;
        continue;
      }
      if (connected) ctx.lineTo(...pixel);
      else ctx.moveTo(...pixel);
      connected=true;
    }
    ctx.strokeStyle=color;
    ctx.lineWidth=lineWidth;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function label(text,position,color) {
    ctx.font='500 11px system-ui,sans-serif';
    ctx.lineWidth=3;
    ctx.strokeStyle='rgba(4,9,17,0.9)';
    ctx.strokeText(text,position[0]+6,position[1]-5);
    ctx.fillStyle=color;
    ctx.fillText(text,position[0]+6,position[1]-5);
  }
  if (layers.grid) {
    for (const path of [...parallels,...meridians]) line(path,'rgba(110,155,187,0.4)',1,[2,6],skyProjection);
  }
  if (layers.constellations) {
    for (const {name,edges} of scene.constellations) {
      edges.forEach(edge=>line(edge,'rgba(108,162,220,.65)',1,[],skyProjection));
      if (layers.labels) {
        const point=edges.flat().map(skyProjection).filter(p=>visible(p,0));
        if (point.length>=3) {
          const center=point.reduce(([x,y],[a,b])=>[x+a/point.length,y+b/point.length],[0,0]);
          label(name,center,'#a0c3ec');
        }
      }
    }
  }
  if (layers.horizon) {
    line(geometricHorizon,'rgba(144,196,203,.72)',1.15,[4,5]);
    if (terrain?.length) {
      const top=[...terrain,{...terrain[0],azimuth:terrain[0].azimuth+360}].map(sample=>
        sample.coverage==='complete' ? sample : {...sample,altitude:null});
      line(top,'rgba(139,223,167,.94)',1.6);
    }
    for (const [name,azimuth] of directions) {
      const position=projection({azimuth,altitude:0});
      if (visible(position)) label(name,position,'#b9e3dc');
    }
  }
  if (layers.stars) {
    for (const star of scene.stars) {
      const point=skyProjection(star);
      if (!visible(point)) continue;
      const radius=clamp(2.7-star.magnitude*.49,.5,3.3);
      ctx.beginPath();
      ctx.arc(...point,radius,0,2*Math.PI);
      ctx.fillStyle=star.magnitude<1.5 ? '#fff3d1' : 'rgba(219,233,252,.82)';
      ctx.fill();
      if (layers.labels && star.name && star.magnitude<1 && view.fov<=85) label(star.name,point,'#e2ebff');
    }
  }
  for (const {points} of trails) line(points,'rgba(157,219,237,.78)',1,[],skyProjection);
  for (const [name,point,color] of [
    ['太阳',scene.sun,'#f9c381'], ['月亮',scene.moon,'#d9eaff'], ['银河核心',scene.galacticCenter,'#ffbf7b'],
    ['北天极',scene.northPole,'#8fb8f0'], ['南天极',scene.southPole,'#8fb8f0'],
  ]) {
    if (!layers.labels && name.endsWith('天极')) continue;
    const position=skyProjection(point);
    if (!visible(position)) continue;
    ctx.beginPath();
    ctx.arc(...position,name==='银河核心'?6:4,0,2*Math.PI);
    ctx.strokeStyle=color;
    ctx.lineWidth=1.3;
    ctx.stroke();
    if (layers.labels) label(name,position,color);
  }
}

export function mountSkyPanorama(container) {
  container.innerHTML=`
    <section class="sky-panorama" aria-label="全天星空预览">
      <div class="sky-panorama-toolbar" aria-label="星空图层">
        <button type="button" data-sky-center>定位银河</button>
        <button type="button" data-sky-reset>重置视角</button>
        <button type="button" data-sky-zoom="in" aria-label="放大星图" title="放大星图">＋</button>
        <button type="button" data-sky-zoom="out" aria-label="缩小星图" title="缩小星图">−</button>
        <details class="layers"><summary>图层</summary><div>
        <label><input type="checkbox" name="imagery" checked>银河影像</label>
        <label><input type="checkbox" name="stars" checked>恒星</label>
        <label><input type="checkbox" name="constellations" checked>星座</label>
        <label><input type="checkbox" name="labels" checked>标签</label>
        <label><input type="checkbox" name="grid">网格</label>
        <label><input type="checkbox" name="horizon" checked>地平线</label>
        <label><input type="checkbox" name="trails">星轨</label></div></details>
      </div>
      <div class="sky-panorama-stage" tabindex="0" role="region" aria-label="透视全天星图，拖动或用方向键查看，滚轮或加减键缩放" style="position:relative;overflow:hidden;touch-action:none;background:#080e1b;min-height:22rem">
        <canvas class="sky-panorama-image" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%"></canvas>
        <canvas class="sky-panorama-overlay" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%"></canvas>
      </div>
      <output class="sky-panorama-view" aria-live="off"></output>
      <div class="sky-panorama-readout" role="status"></div>
      <div class="sky-panorama-credit"><a href="https://svs.gsfc.nasa.gov/4851/" target="_blank" rel="noopener noreferrer">银河影像 · NASA SVS / Ernie Wright / ESA Gaia</a><span data-sky-imagery-status></span></div>
    </section>`;
  const stage=container.querySelector('.sky-panorama-stage');
  const imageCanvas=container.querySelector('.sky-panorama-image');
  const overlay=container.querySelector('.sky-panorama-overlay');
  const context=overlay.getContext('2d');
  const readout=container.querySelector('.sky-panorama-readout');
  const viewOutput=container.querySelector('.sky-panorama-view');
  const notice=container.querySelector('[data-sky-imagery-status]');
  const center=container.querySelector('[data-sky-center]');
  const reset=container.querySelector('[data-sky-reset]');
  const controls=container.querySelector('.sky-panorama-toolbar');
  const layerFields=[...controls.querySelectorAll('input[type=checkbox]')];
  const layers=() => Object.fromEntries(layerFields.map(({name,checked})=>[name,checked]));
  const events=new AbortController();
  const eventOptions={signal:events.signal};
  let camera={...initialView}, scene=null, state=null, trails=null, pointer=null, frame=0;
  let renderer=imageRenderer(imageCanvas), imageLoaded=false;
  let sizedWidth=0, sizedHeight=0, pixelRatio=1;
  const image=new Image();
  const refresh=()=>{
    if (!frame) frame=requestAnimationFrame(draw);
  };
  function loadTexture() {
    imageLoaded=renderer?.setImage(image)??false;
    notice.textContent=imageLoaded?'':' · 银河影像不可用，仍可查看星图';
    refresh();
  }
  image.addEventListener('load',loadTexture,eventOptions);
  image.addEventListener('error',()=>{
    notice.textContent=' · 银河影像不可用，仍可查看星图';
    refresh();
  },eventOptions);
  if (renderer) image.src=photoUrl;
  else notice.textContent=' · 当前环境无法绘制银河影像';
  imageCanvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    imageLoaded=false;
    notice.textContent=' · 当前环境无法绘制银河影像';
    refresh();
  },eventOptions);
  imageCanvas.addEventListener('webglcontextrestored',()=>{
    renderer=imageRenderer(imageCanvas);
    if (image.complete && image.naturalWidth>0) loadTexture();
  },eventOptions);
  function draw() {
    frame=0;
    if (!context || !sizedWidth || !sizedHeight) return;
    context.setTransform(pixelRatio,0,0,pixelRatio,0,0);
    context.clearRect(0,0,sizedWidth,sizedHeight);
    const options=layers();
    const renderImage=scene && imageLoaded && options.imagery;
    imageCanvas.hidden=!renderImage;
    viewOutput.value=scene
      ? `方位 ${camera.azimuth.toFixed(0)}° · 仰角 ${camera.altitude.toFixed(0)}° · 垂直视场 ${camera.fov.toFixed(0)}°`
      : '';
    if (!scene) return;
    const basis=cameraBasis(camera);
    if (renderImage) renderer.draw(galacticCamera(state.observer,state.utcMs,basis),basis,state.horizon,options.horizon);
    if (options.trails && trails===null && state.exposureSeconds>0 && state.exposureSeconds<=86400) {
      const exposure=state.exposureSeconds;
      trails=starTrails(state.observer,state.utcMs,state.utcMs+exposure*1000,{
        stepSeconds:Math.max(1,exposure/160), limit:120,
      });
    }
    drawOverlay(context,sizedWidth,sizedHeight,scene,camera,options,state.horizon,
      options.trails ? trails??[] : []);
  }
  function resize() {
    const {width,height}=stage.getBoundingClientRect();
    sizedWidth=width;
    sizedHeight=height;
    pixelRatio=Math.min(window.devicePixelRatio||1,2);
    for (const canvas of [imageCanvas,overlay]) {
      canvas.width=Math.round(width*pixelRatio);
      canvas.height=Math.round(height*pixelRatio);
    }
    refresh();
  }
  const resizeObserver=new ResizeObserver(resize);
  resizeObserver.observe(stage);
  center.disabled=true;
  reset.addEventListener('click',()=>{
    camera={...initialView};
    refresh();
  },eventOptions);
  center.addEventListener('click',()=>{
    if (!scene) return;
    camera={...scene.galacticCenter,fov:camera.fov};
    refresh();
  },eventOptions);
  controls.addEventListener('change',refresh,eventOptions);
  for (const button of controls.querySelectorAll('[data-sky-zoom]')) {
    button.addEventListener('click',()=>{
      camera=steerSky(camera,0,0,button.dataset.skyZoom==='in'?-8:8);
      refresh();
    },eventOptions);
  }
  stage.addEventListener('pointerdown',event=>{
    if (event.button!==0 || pointer || !scene) return;
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
    stage.setPointerCapture(event.pointerId);
    stage.dataset.dragging='true';
  },eventOptions);
  stage.addEventListener('pointermove',event=>{
    if (event.pointerId!==pointer?.id) return;
    const scale=camera.fov/Math.max(sizedHeight,1);
    camera=steerSky(camera,(pointer.x-event.clientX)*scale,(event.clientY-pointer.y)*scale);
    pointer.x=event.clientX;
    pointer.y=event.clientY;
    refresh();
  },eventOptions);
  function finishPointer(event) {
    if (event.pointerId!==pointer?.id) return;
    pointer=null;
    delete stage.dataset.dragging;
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) stage.addEventListener(type,finishPointer,eventOptions);
  stage.addEventListener('wheel',event=>{
    if (!scene) return;
    event.preventDefault();
    const scale=event.deltaMode===1?4:event.deltaMode===2?20:1;
    camera=steerSky(camera,0,0,clamp(event.deltaY*scale*.055,-15,15));
    refresh();
  },{...eventOptions,passive:false});
  stage.addEventListener('keydown',event=>{
    if (!scene) return;
    const step=camera.fov/8;
    const actions={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,step],ArrowDown:[0,-step],
      '+':[0,0,-8],'=':[0,0,-8],'-':[0,0,8]};
    if (event.key==='Home') camera={...initialView};
    else if (actions[event.key]) camera=steerSky(camera,...actions[event.key]);
    else return;
    event.preventDefault();
    refresh();
  },eventOptions);
  function update(next) {
    state=next;
    trails=null;
    scene=next ? skyScene(next.observer,next.utcMs) : null;
    center.disabled=!scene;
    if (!scene) readout.textContent='选择观测点并设置观测时间。';
    else {
      const time=formatZonedDateTime(next.utcMs,next.timeZone??'UTC');
      const galactic=scene.galacticCenter;
      const status=terrainLabels[skyTerrainVisibility(galactic,next.horizon)];
      readout.textContent=`${time} · 银河核心 方位 ${galactic.azimuth.toFixed(1)}° / 高度 ${galactic.altitude.toFixed(1)}° · ${status} · ${scene.astronomicalNight?'天文黑夜':'当前无天文黑夜'}`;
    }
    refresh();
  }
  update(null);
  return {
    update,
    destroy() {
      events.abort();
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      renderer?.destroy();
      container.replaceChildren();
    },
  };
}

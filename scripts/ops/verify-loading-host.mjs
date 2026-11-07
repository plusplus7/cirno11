#!/usr/bin/env node
/** Read-only public HTTPS transport/cache checks. Never writes owner content. */
import tls from 'node:tls';
import http2 from 'node:http2';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export const isHashedGenerated=path=>/^\/generated\/(?:images\/home-entry-[0-9a-f]{10}(?:-[0-9]+)?\.(?:avif|webp|jpg)|carriage\/photos\/[0-9a-f]{64}\.webp|covers\/[0-9a-f]{20}-[0-9]+\.(?:avif|webp|jpg))$/i.test(path);
export function policyErrors(path,status,headers){
 const cache=(headers['cache-control']||'').toLowerCase();const errors=[];
 if(path.startsWith('/api/')){
  if(!cache.includes('no-store')||cache.includes('public')||/s-maxage\s*=\s*[1-9]/.test(cache))errors.push('Owner/session API must prohibit public caching');
 }else if(status===200&&(isHashedGenerated(path)||path.startsWith('/static/'))){
  const age=cache.match(/(?:^|[,\s])max-age\s*=\s*(\d+)/);
  if(!cache.includes('immutable')||!age||Number(age[1])<31536000)errors.push('Hashed asset must have immutable one-year cache');
 }else if(status===200&&path.startsWith('/media/')){
  const age=cache.match(/(?:^|[,\s])max-age\s*=\s*(\d+)/);
  if(cache.includes('immutable')||!age||Number(age[1])>3600||!cache.includes('must-revalidate'))errors.push('Mutable media must use bounded revalidating cache');
 }else if(status===200){
  if(!cache.includes('no-cache')||cache.includes('immutable'))errors.push('Stable HTML/data/generated names must revalidate');
 }
 return errors;
}
export function negotiate(origin,protocols=['h2','http/1.1']){
 return new Promise((resolve,reject)=>{
  const u=new URL(origin);const socket=tls.connect({host:u.hostname,port:Number(u.port)||443,servername:u.hostname,ALPNProtocols:protocols,rejectUnauthorized:true},()=>{const protocol=socket.alpnProtocol;socket.end();resolve(protocol);});
  socket.setTimeout(15000,()=>socket.destroy(new Error('TLS negotiation timeout')));socket.once('error',reject);
 });
}
export function http2Home(origin){
 return new Promise((resolve,reject)=>{
  const session=http2.connect(origin);session.setTimeout(15000,()=>session.destroy(new Error('HTTP/2 request timeout')));session.once('error',reject);
  const req=session.request({':path':'/',':method':'HEAD'});req.once('error',reject);req.on('response',headers=>{const result={protocol:session.alpnProtocol,status:headers[':status']};req.close();session.close();resolve(result);});req.end();
 });
}
function strings(value){if(typeof value==='string')return[value];if(Array.isArray(value))return value.flatMap(strings);if(value&&typeof value==='object')return Object.values(value).flatMap(strings);return[];}
async function main(){
 const args=process.argv.slice(2);const value=(key,fallback)=>{const i=args.indexOf(key);return i<0?fallback:args[i+1];};
 const base=new URL(value('--base','https://plusplus7.com'));if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash)throw Error('Use a credential-free HTTPS origin');
 const report={origin:base.origin,checkedAt:new Date().toISOString(),transport:{},responses:[],errors:[]};
 for(const [kind,protocols] of [['preferred',['h2','http/1.1']],['legacy',['http/1.1']]]){
  try{report.transport[kind]=await negotiate(base.origin,protocols);}catch(e){report.errors.push(kind+' TLS probe: '+e.message);}
 }
 if(report.transport.preferred!=='h2')report.errors.push('HTTP/2 ALPN not negotiated');
 if(report.transport.legacy!=='http/1.1')report.errors.push('HTTP/1.1 compatibility not negotiated');
 if(report.transport.preferred==='h2')try{report.transport.http2=await http2Home(base.origin);if(report.transport.http2.protocol!=='h2'||report.transport.http2.status!==200)report.errors.push('Actual HTTP/2 home request failed');}catch(e){report.errors.push('HTTP/2 home probe: '+e.message);}
 async function check(path,expected=200,{method='HEAD',cookie}={}){
  try{
   const headers={'Accept-Encoding':'gzip'};if(cookie)headers.Cookie=cookie;
   const r=await fetch(new URL(path,base),{method,headers,signal:AbortSignal.timeout(20000)});
   const metadata={path,status:r.status,headers:Object.fromEntries(['cache-control','content-encoding','vary','content-type'].map(k=>[k,r.headers.get(k)]))};report.responses.push(metadata);
   if(r.status!==expected)report.errors.push(path+': expected '+expected+', got '+r.status);
   report.errors.push(...policyErrors(path,r.status,metadata.headers).map(e=>path+': '+e));
   if(method==='GET'){const body=await r.text();return {body,headers:metadata.headers};}
   await r.body?.cancel();return {};
  }catch(e){report.errors.push(path+': '+e.message);return {};}
 }
 for(const path of ['/','/blog/','/photos/','/lab/','/about/','/lab/carriage/','/plusplus7_admin_portal'])await check(path);
 const manifestResponse=await check('/data/manifest.json',200,{method:'GET'});
 const sceneResponse=await check('/data/carriage-scene.json',200,{method:'GET'});
 await check('/data/carriage.json');await check('/api/session',200,{method:'GET'});await check('/api/carriage-map',401,{method:'GET'});
 let manifest={},scene={};try{manifest=JSON.parse(manifestResponse.body||'{}');scene=JSON.parse(sceneResponse.body||'{}');}catch{report.errors.push('Public manifest/scene JSON unavailable');}
 const candidates=[...strings(manifest),...strings(scene)].flatMap(s=>s.match(/\/generated\/[a-zA-Z0-9/_\-.]+/g)||[]).filter(isHashedGenerated);
 const unique=[...new Set(candidates)];for(const namespace of ['images/','covers/','carriage/photos/']){const found=unique.find(p=>p.startsWith('/generated/'+namespace));if(found)await check(found);else report.errors.push('No immutable public sample for /generated/'+namespace);}
 const media=manifest.photos?.find(p=>p.published&&p.thumbnailUrl?.startsWith('/media/'))?.thumbnailUrl;
 if(media)await check(media);else report.errors.push('No real published media sample');
 const home=await fetch(base,{signal:AbortSignal.timeout(20000)}).then(r=>r.text());
 const asset=[...home.matchAll(/(?:src|href)="([^"\s]+\.js)"/g)].map(m=>m[1]).find(p=>p.startsWith('/static/'));
 if(asset){const response=await check(asset,200,{method:'GET'});if(response.headers?.['content-encoding']!=='gzip')report.errors.push('Text asset gzip not preserved');if(!/accept-encoding/i.test(response.headers?.vary||''))report.errors.push('Compressed asset is missing Vary: Accept-Encoding');}
 const envName=value('--owner-cookie-env','');if(envName){if(!process.env[envName])report.errors.push('Owner cookie environment variable is empty');else await check('/api/carriage-map',200,{method:'GET',cookie:process.env[envName]});}
 const output=value('--output','');if(output)await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));if(report.errors.length)process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('Hosting verification failed: '+e.message);process.exitCode=1;});

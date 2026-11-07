import type {PhotoEntry,PublicPostSummary,SiteData} from './types';

export const radioChannels = [
  {id:'all',name:'全波段',description:'让不同年份的自己，偶然相遇。'},
  {id:'far',name:'去远方',description:'山野、公路，和沿途留下的光。'},
  {id:'craft',name:'拆开世界',description:'沿着一个问题，走进事物的内部。'},
  {id:'life',name:'留点闲暇',description:'游戏、音乐，和认真生活的小事。'},
] as const;
export type RadioChannel=typeof radioChannels[number]['id'];
export type RadioState={channel:RadioChannel;minutes:5|15|'all';edition:number;item:string};
export type RadioItem={id:string;kind:'post';post:PublicPostSummary;title:string;date:string;channel:RadioChannel;reason:string;minutes:number}
 | {id:string;kind:'photo';photo:PhotoEntry;title:string;date:string;channel:RadioChannel;reason:string;minutes:number};
export type Journey={items:RadioItem[];readingMinutes:number;overBudget:boolean};

export function buildRadioCatalog(data:Pick<SiteData,'posts'|'photos'>):RadioItem[] {
  const posts:RadioItem[]=data.posts.map(post=>{
    const technical=post.title.match(/Clawclamp|CT日志|证书|算法|机器学习|梯度下降|逻辑回归|密码学|Codeforces|Leetcode|Meltdown|Spectre|Volatile|BCTF|威尔逊|互质|ACM\/ICPC/i)?.[0]
      ||post.tags.find(t=>/^(Security|安全|Algorithm|Linux|Math|Leetcode|Codeforces|Machine Learning)$/i.test(t));
    const travel=post.title.match(/旅行|游记|转山|自驾|环游|公路|土耳其/)?.[0];
    const channel=technical?'craft':travel?'far':'life';
    return {id:`post:${post.slug}`,kind:'post',post,title:post.title,date:post.date,channel,reason:technical?`标题或标签包含「${technical}」`:travel?`标题包含「${travel}」`:`原文标签：${post.tags.join('、')||'日常记录'}`,minutes:Math.max(1,Math.ceil(post.readingMinutes||1))};
  });
  const photos:RadioItem[]=data.photos.filter(p=>p.published).map(photo=>({id:`photo:${photo.id}`,kind:'photo',photo,title:photo.title,date:photo.date,channel:'far',reason:`摄影地点：${photo.location||'未标注'}`,minutes:0}));
  return [...posts,...photos].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}

function rotate<T>(items:T[],edition:number):T[]{const offset=items.length?edition%items.length:0;return [...items.slice(offset),...items.slice(0,offset)];}
export function composeJourney(catalog:RadioItem[],state:RadioState):Journey {
  const eligible=catalog.filter(item=>state.channel==='all'||item.channel===state.channel);
  const posts=rotate(eligible.filter(i=>i.kind==='post'),state.edition);
  const photos=rotate(eligible.filter(i=>i.kind==='photo'),state.edition);
  let selected:RadioItem[]=[],readingMinutes=0;
  for(const post of posts){
    if(state.minutes==='all'||(selected.length<4&&readingMinutes+post.minutes<=state.minutes)){selected.push(post);readingMinutes+=post.minutes;}
  }
  if(!selected.length&&posts.length){selected=[posts.reduce((best,p)=>p.minutes<best.minutes?p:best)];readingMinutes=selected[0].minutes;}
  const pictures=state.minutes==='all'?[...photos]:photos.slice(0,2);
  const items:RadioItem[]=[];
  if(pictures.length)items.push(pictures.shift()!);
  selected.forEach((post,index)=>{items.push(post);if(index%2===1&&pictures.length)items.push(pictures.shift()!);});
  items.push(...pictures);
  return {items,readingMinutes,overBudget:state.minutes!=='all'&&readingMinutes>state.minutes};
}

export function parseRadioState(search:string):RadioState {
  const p=new URLSearchParams(search.length>4096?'':search);
  const channel=radioChannels.find(c=>c.id===p.get('channel'))?.id||'all';
  const time=p.get('minutes');const minutes=time==='5'?5:time==='all'?'all':15;
  const raw=p.get('edition')||'0';const edition=/^\d{1,4}$/.test(raw)?Number(raw):0;
  const candidate=p.get('item')||'';const item=candidate.length<=256&&/^(post|photo):[A-Za-z0-9._-]+$/.test(candidate)?candidate:'';
  return {channel,minutes,edition,item};
}
export function radioSearch(state:RadioState):string {
  const p=new URLSearchParams({channel:state.channel,minutes:String(state.minutes),edition:String(state.edition)});
  if(state.item)p.set('item',state.item);return '?'+p.toString();
}
export function parsePocket(raw:string|null,catalog:RadioItem[]):string[]{
  if(!raw||raw.length>20000)return [];
  try{const values:unknown=JSON.parse(raw);if(!Array.isArray(values))return [];const ids=new Set(catalog.map(i=>i.id));return [...new Set(values.filter((v):v is string=>typeof v==='string'&&ids.has(v)))].slice(0,200);}catch{return [];}
}

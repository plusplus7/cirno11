declare module '*caeloris/stats.js' {
  export function computeStats(segments: (number|null)[][][]): {distance:number;climb:number|null;moving:number|null};
}

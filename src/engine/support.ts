import { projectLonLat } from './geoProjection';
import { lifeEntries } from './life';
import type { Point } from '../types/schema';

export const supportEvent='evt_1948_huaihai_stub';
export const railwayEntry=lifeEntries.find(item=>item.region==='suxian' && item.railway==='rail_jinpu')!;
export const totals=lifeEntries.find(item=>item.topic==='logistics' && item.date==='1949-01-10')!;
export const rearAreas=[
  {name:'鲁中南',point:projectLonLat([118.25,35.65]),source:'https://shandong-chorography.org/database/a/section/50/article/58/'},
  {name:'苏北',point:projectLonLat([119.42,33.67]),source:'https://www.81.cn/js_208592/jdt_208593/16267896.html'}
];

// Region centres are diagram anchors only. Stop well outside the city markers.
// No daily path, supply depot or throughput is inferred from these points.
export function supportDirections(regions:Record<string,Point>,zoom:number) {
  if (zoom<1.45 || zoom>4.2 || !regions.xuzhou || !regions.suxian) return [];
  const {xuzhou,suxian}=regions;
  return rearAreas.map((area,i)=>{
    const ratio=i===0 ? .12 : .68;
    const dx=xuzhou.x+(suxian.x-xuzhou.x)*ratio-area.point.x;
    const dy=xuzhou.y+(suxian.y-xuzhou.y)*ratio-area.point.y;
    return {...area,end:{x:area.point.x+dx*.73,y:area.point.y+dy*.73},
      angle:Math.atan2(dy,dx)*180/Math.PI};
  });
}

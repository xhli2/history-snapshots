import type { LonLat, RailwayLine } from '../types/schema';
import { defaultHistory } from './historicalContext';
import { railwayProgress } from './life';

// Project onto edges, not just station vertices. A schematic anchor farther
// than 0.3 degrees from the corridor is too uncertain to snap to this line.
function locate(line: RailwayLine, point: LonLat) {
  const cos=Math.cos(point[1]*Math.PI/180);
  let best: {index:number; edge:number; t:number; at:LonLat; distance:number}|undefined;
  line.segments.forEach(({coords},index)=>{
    for(let edge=0;edge+1<coords.length;edge++){
      const a=coords[edge],b=coords[edge+1];
      const x=(b[0]-a[0])*cos,y=b[1]-a[1];
      const length=x*x+y*y;
      if(!length)continue;
      const t=Math.max(0,Math.min(1,((point[0]-a[0])*cos*x+(point[1]-a[1])*y)/length));
      const at:LonLat=[a[0]+(b[0]-a[0])*t,a[1]+y*t];
      const distance=Math.hypot((point[0]-at[0])*cos,point[1]-at[1]);
      if(!best||distance<best.distance)best={index,edge,t,at,distance};
    }
  });
  return best && best.distance<=0.3 ? best : undefined;
}

// A geometry match indicates an axis of movement, not proof of train travel.
export function railLeg(lines:RailwayLine[],id:string,start:LonLat,end:LonLat,date:string,history=defaultHistory){
  const {corridor,segmentVisible}=history;
  const line=lines.find(l=>l.id===id);
  if(!line)return;
  const a=locate(line,start),b=locate(line,end);
  if(!a||!b)return;
  const reverse=a.index>b.index || (a.index===b.index && a.edge+a.t>b.edge+b.t);
  const [from,to]=reverse?[b,a]:[a,b];
  const path:LonLat[]=[reverse?end:start,from.at];
  const used:string[]=[];
  for(let i=from.index;i<=to.index;i++){
    const seg=line.segments[i];
    const first=i===from.index?from.edge+from.t:0;
    const last=i===to.index?to.edge+to.t:seg.coords.length-1;
    if(i>from.index){
      const prior=line.segments[i-1];
      const tail=prior.coords[prior.coords.length-1];
      if(prior.toRegionId!==seg.fromRegionId || !tail || !seg.coords.length ||
          Math.hypot(tail[0]-seg.coords[0][0],tail[1]-seg.coords[0][1])>0.001)return;
    }
    if(first===last)continue;
    if(corridor(seg.id)||!segmentVisible(id,seg,date)||seg.coords.length<2)return;
    used.push(seg.id);
    for(let j=Math.floor(first)+1;j<=last;j++)path.push(seg.coords[j]);
  }
  if(!used.length)return;
  if(used.includes('jp_suxian_bengbu') && used.includes('jp_bengbu_nanjing') &&
     railwayProgress(date,id).bridge==='pending')return;
  path.push(to.at,reverse?start:end);
  const coords=path.filter((p,i)=>!i||Math.hypot(p[0]-path[i-1][0],p[1]-path[i-1][1])>1e-8);
  if(coords.length<2)return;
  return {coords:reverse?coords.reverse():coords,segments:reverse?used.reverse():used,line:line.name};
}

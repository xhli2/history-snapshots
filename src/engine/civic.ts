import type {Point,LonLat} from '../types/schema';
import {labelSpace} from './mapLayout';

// Modes describe what the evidence permits us to draw. No mode changes ownership.
export const templates={
  treaty:{name:'条约',color:'#7ef3dc',stop:true},
  rights:{name:'租界与权益',color:'#efb47f',stop:false},
  institution:{name:'机构',color:'#b9d697',stop:false},
  finance:{name:'财政金融',color:'#ffcf70',stop:false},
  transport:{name:'交通',color:'#82dfed',stop:false},
  meeting:{name:'会议与运动',color:'#b8d5ff',stop:false},
  transition:{name:'政权变化',color:'#ffc1ac',stop:true}
};
export type Facility='school'|'factory'|'customs';
export type InstitutionChange={
  id:string; name:string; facility:Facility;
  phase:'筹设'|'开办'|'施工'|'迁址'|'建成'|'停办'|'成果';
  location:string;
};
// Replace prior site/status as a unit. A closed institution stays in the event log.
export function institutionsAt<T extends {date:string;change?:InstitutionChange}>(rows:readonly T[],day:string){
  const current=new Map<string,T & {change:InstitutionChange}>();
  for(const row of rows){
    const change=row.change;
    if(row.date>day || !change)continue;
    if(change.phase==='停办')current.delete(change.id);
    else current.set(change.id,{...row,change});
  }
  return Array.from(current.values());
}

export type CivicKind=keyof typeof templates;
export interface CivicField<Id extends string=string>{
  title:string;
  body:string;
  from?:string;
  until?:string;
  sites?:readonly Id[];
  effect?:'ports'|'focus'|'badge';
  facility?:Facility;
  // Geometry must come from evidence, never from the order of the site list.
  geometry?:{type:'boundary'|'flow'|'line'|'cut';coords:LonLat[];source:string};
}
export interface CivicPlan<Id extends string=string>{
  kind:CivicKind;
  from:string;
  until?:string;
  source:string;
  fields:readonly CivicField<Id>[];
  stop?:boolean;
}
export function civicAt<Id extends string>(plan:CivicPlan<Id>,day:string){
  if(day<plan.from || (plan.until && day>plan.until) || !plan.source.trim())return;
  const fields=plan.fields.filter(f=>(!f.from||day>=f.from)&&(!f.until||day<=f.until));
  if(!fields.length)return;
  return {fields,kind:plan.kind,source:plan.source,style:templates[plan.kind],
    stop:day===plan.from && (plan.stop??templates[plan.kind].stop)};
}

// Only a forward playback step can interrupt the clock. Scrubbing reconstructs state.
export function firstStop<T extends {date:string;stop?:boolean}>(rows:readonly T[],from:string,to:string,enabled:boolean){
  if(!enabled||to<=from)return;
  return rows.reduce<T|undefined>((best,r)=>r.stop&&r.date>from&&r.date<=to&&(!best||r.date<best.date)?r:best,undefined);
}

export function civicLabel(place:ReturnType<typeof labelSpace>['place'],point:Point,text:string){
  const half=text.length*4+10;
  const pos=place(point,half,9,[[half+12,-17],[-half-12,-17],[half+12,17],[-half-12,17],
    [0,-35],[0,35],[half+25,0],[-half-25,0]]);
  return pos && {dx:pos[0]-half+7,dy:pos[1]};
}

// Interpolate through the recorded anchors. Limiting tangents avoids loops near tight bends.
export function smoothPath(pts:readonly Point[]){
  function handle(i:number,sign:number){
    const p=pts[i],a=pts[i-1]??p,b=pts[i+1]??p;
    const dx=b.x-a.x,dy=b.y-a.y;
    const k=sign*Math.min(Math.hypot(p.x-a.x,p.y-a.y),Math.hypot(p.x-b.x,p.y-b.y))/(3*(Math.hypot(dx,dy)||1));
    return (p.x+k*dx).toFixed(2)+' '+(p.y+k*dy).toFixed(2);
  }
  return pts.map((p,i)=>(i?'C'+handle(i-1,1)+' '+handle(i,-1)+' ':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join(' ');
}

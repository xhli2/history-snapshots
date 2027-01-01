import type { UnitState, Point, ActiveStageBattle, RegionState, HistoricalEvent } from '../types/schema';

export function anchoredPan(pan: Point, anchor: Point, ratio: number): Point {
  return {
    x: anchor.x + (pan.x - anchor.x) * ratio,
    y: anchor.y + (pan.y - anchor.y) * ratio,
  };
}

// All boxes use half extents in the unscaled label coordinate system.
export function labelSpace(scale: number, bounds?: {left:number;right:number;top:number;bottom:number}) {
  // Only compare labels in overlapping horizontal strips. Keep the exact box
  // test so bin boundaries do not change placement or the one-pixel gutter.
  type Box = {x:number;y:number;w:number;h:number};
  const rows = new Map<number,Box[]>();
  const row = (y:number)=>Math.floor(y/32);
  function reserve(pt:Point,w:number,h:number,dx=0,dy=0) {
    const box={x:pt.x/scale+dx,y:pt.y/scale+dy,w,h};
    for (let i=row(box.y-h); i<=row(box.y+h); i++) {
      const band=rows.get(i);
      if (band) band.push(box);
      else rows.set(i,[box]);
    }
  }
  function overlaps(x:number,y:number,w:number,h:number) {
    for (let i=row(y-h-1); i<=row(y+h+1); i++) {
      const band=rows.get(i);
      if (band?.some(b=>Math.abs(x-b.x)<b.w+w+1 && Math.abs(y-b.y)<b.h+h+1)) return true;
    }
    return false;
  }
  function place(pt: Point, w: number, h: number, candidates: number[][]) {
    for (const offset of candidates) {
      const [dx, dy] = offset;
      const x = pt.x / scale + dx, y = pt.y / scale + dy;
      if (bounds && (x-w<bounds.left || x+w>bounds.right || y-h<bounds.top || y+h>bounds.bottom)) continue;
      if (overlaps(x,y,w,h)) continue;
      reserve(pt, w, h, dx, dy);
      return offset;
    }
  }
  return { reserve, place };
}

// Symbol size encodes elapsed stage time, never a measured siege perimeter.
export function assaultGlyph(progress:number,zoom:number) {
  const elapsed=Math.max(0,Math.min(1,progress));
  const compact=zoom<2.5;
  const r=(compact?12:17)-(compact?2:4)*elapsed;
  const segment=2*Math.PI*r/(compact?3:4);
  const ink=segment*(.45+.38*elapsed);
  return {r,dash:ink+' '+(segment-ink)};
}

export function mapPeriod(start:string,end:string|undefined,today:string,monthly=false) {
  const first=monthly ? start.slice(0,7) : start;
  if (!end || end===start) return first;
  if (today<end) return first+' 起';
  const last=monthly ? end.slice(0,7) : end;
  return first===last ? first : first+' 至 '+last;
}

export const zoomPresets=[1,1.69,2.8,4.2,6];

export function cityLabelMetrics(characters:number,minor:boolean,major:boolean,frontier:boolean,dual:boolean) {
  const font=minor?10:major?12.8:frontier?11:11.4;
  const badge=dual?18:0;
  return {font,badge,halfWidth:Math.ceil((characters*font+badge)/2)+3};
}

type Detail='全国'|'区域'|'战区'|'战术';
export function mapDetail(zoom:number,previous?:Detail):Detail {
  if(previous==='区域' && zoom>=1.41 && zoom<1.45)return previous;
  if(previous==='战区' && zoom>=2.45 && zoom<2.5)return previous;
  if(previous==='战术' && zoom>=3.94 && zoom<4)return previous;
  return zoom < 1.45 ? '全国' : zoom < 2.5 ? '区域' : zoom < 4 ? '战区' : '战术';
}

// A formation can cover multiple axes. Only merge the arc for this exact task.
export function blockingSymbols(events:HistoricalEvent[], battles:ActiveStageBattle[], regions:RegionState[], zoom:number) {
  const hideBar = new Set<string>(), hideArc = new Set<string>();
  for (const b of battles) {
    if (b.kind!=='blocking') continue;
    const stage = events.find(e=>e.id===b.eventId)?.childStages?.find(s=>s.id===b.stageId);
    const region = regions.find(r=>r.region.id===stage?.regionId);
    if (!region?.encircledLabel || (region.encirclementStage ?? 2)<2 || !region.arcSegments) continue;
    const arc = region.arcSegments.find(a=>a.task==='blocking' && b.actors?.includes(a.unitId)
      && stage?.arcSegments?.some(seg=>seg.id===a.id) && a.label.split(/[（(]/)[0]===b.label);
    if (!arc) continue;
    if (zoom < 2.5) hideBar.add(b.id);
    else hideArc.add(arc.id);
  }
  const arcs = regions.filter(r=>r.encircledLabel && (r.encirclementStage??2)>=2)
    .flatMap(r=>r.arcSegments??[]).filter(a=>!hideArc.has(a.id));
  return {hideBar,hideArc,
    siege:arcs.some(a=>a.task==='siege'),
    blockingArc:arcs.some(a=>a.task==='blocking'),
    blockingBar:regions.some(r=>r.encircledLabel && r.blockingPoint && !r.arcSegments?.some(a=>a.task==='blocking')) || battles.some(b=>b.kind==='blocking' && !hideBar.has(b.id))};

}

// Center a comparison on its two subjects instead of an unrelated nearby city.
export function guideFrame(points:Point[], fallback:Point, center:Point, zoom:number) {
  const point = points.length===2
    ? {x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2}
    : fallback;
  return zoom===1 ? {x:0,y:0} : {x:(center.x-point.x)*zoom,y:(center.y-point.y)*zoom};
}

// One cue per long, completed leg. Keep clear of both endpoint counters.
export function routeDirections(points:Point[], scale:number) {
  const cues: (Point & {angle:number})[] = [];
  let fallback, longest = 14*scale;
  for (let i=1;i<points.length;i++) {
    const a=points[i-1], p=points[i], dx=p.x-a.x, dy=p.y-a.y;
    const length=Math.hypot(dx,dy);
    const cue={x:a.x+dx/2,y:a.y+dy/2,angle:Math.atan2(dy,dx)*180/Math.PI};
    if ([points[0],points[points.length-1],...cues].some(q=>Math.hypot(q.x-cue.x,q.y-cue.y)<23*scale)) continue;
    if (length>=52*scale) cues.push(cue);
    // A long march can consist entirely of short recorded legs.
    else if (length>longest) { longest=length; fallback=cue; }
  }
  return cues.length || !fallback ? cues : [fallback];
}

// End the cue behind the counter. Long legs repeat the direction without
// extending the route past today's interpolated position.
export function marchCues(length:number,kind:keyof typeof movementStyles) {
  const tail=kind==='pursuit' ? 23 : 18;
  const offsets:number[]=[];
  for(let distance=0;distance+tail+4<=length && offsets.length<4;distance+=76) offsets.push(distance);
  return offsets;
}

export const movementStyles = {
  march: {label:'行军',dash:[5,2],arrow:'M-17 -4 L-11 0 L-17 4'},
  pursuit: {label:'追击或追堵',dash:[8,2,2,2],arrow:'M-23 -4 L-17 0 L-23 4 M-17 -4 L-11 0 L-17 4'},
  withdraw: {label:'撤出',dash:[2,3],arrow:'M-18 -5 L-11 0 L-18 5 Z'},
};

export function focusUnitName(u:UnitState, campaignId:string|undefined, zoom:number, date:string) {
  return !!campaignId && zoom>=2.5 && u.unit.campaignId===campaignId &&
    u.unit.role==='main' && !u.inResolutionWindow && !u.encircled &&
    (!!u.introLabelOpacity || !!u.unit.keyframes?.some(frame=>frame.date===date));
}

// Labels from independent layers share a budget at coincident map anchors.
// A selected or hovered object can still be inspected on demand.
export function hotspotLabels(scale:number) {
  const accepted: {point:Point; text:string}[]=[];
  return (point:Point,text:string) => {
    const near=accepted.filter(a=>Math.hypot(a.point.x-point.x,a.point.y-point.y)<=6*scale);
    if (near.length>=2 || near.some(a=>a.text===text)) return false;
    accepted.push({point,text});
    return true;
  };
}

export function campaignBattles(battles:ActiveStageBattle[], focus?:string) {
  if (focus) return battles.filter(b=>b.eventId===focus);
  // Prefer the local, later phase when a larger campaign covers the same city.
  const overlaps=(b:ActiveStageBattle)=>b.kind==='objective' && battles.some(other=>
    other.eventId!==b.eventId && other.x===b.x && other.y===b.y && other.kind!=='objective' && !other.siteOnly);
  return battles.some(overlaps) ? battles.filter(b=>!overlaps(b)) : battles;

}

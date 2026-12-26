import type { Point, ActiveStageBattle, RegionState, HistoricalEvent } from '../types/schema';

export function anchoredPan(pan: Point, anchor: Point, ratio: number): Point {
  return {
    x: anchor.x + (pan.x - anchor.x) * ratio,
    y: anchor.y + (pan.y - anchor.y) * ratio,
  };
}

// All boxes use half extents in the unscaled label coordinate system.
export function labelSpace(scale: number) {
  const boxes: { x:number; y:number; w:number; h:number }[] = [];
  function reserve(pt: Point, w: number, h: number, dx = 0, dy = 0) {
    boxes.push({ x: pt.x / scale + dx, y: pt.y / scale + dy, w, h });
  }
  function place(pt: Point, w: number, h: number, candidates: number[][]) {
    for (const offset of candidates) {
      const [dx, dy] = offset;
      const x = pt.x / scale + dx, y = pt.y / scale + dy;
      if (boxes.some(b => Math.abs(x-b.x) < b.w+w+1 && Math.abs(y-b.y) < b.h+h+1)) continue;
      reserve(pt, w, h, dx, dy);
      return offset;
    }
  }
  return { reserve, place };
}

export function mapDetail(zoom:number) {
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
  return {hideBar,hideArc};
}
